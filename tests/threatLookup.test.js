// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createElement } from 'react';
import request from 'supertest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { app } from '../backend/server.js';
import { lookupThreat, parseTarget } from '../backend/services/threatService.js';
import { default as LiveThreatLookup } from '../src/components/incidents/LiveThreatLookup.jsx';

import InvestigationWorkspace from '../src/pages/InvestigationWorkspace.jsx';

const VT_OK = { data: { attributes: { last_analysis_stats: { malicious: 2, suspicious: 1, harmless: 60, undetected: 5 }, categories: { alpha: 'Phishing' }, tags: ['phishing'], reputation: -42, last_analysis_date: 1733660000, last_analysis_results: { Kaspersky: { category: 'malicious', result: 'phishing' }, ESET: { category: 'harmless', result: 'clean' } } } } };

describe('Backend Threat Lookup', () => {
  it('validates endpoints, input, provider results, empty, auth failure and timeout', async () => {
    expect((await request(app).get('/api/health')).body).toMatchObject({ ok: true, provider: 'VirusTotal API v3' });
    expect((await request(app).post('/api/threat-lookup').send({ target: '   ' })).status).toBe(400);
    expect((await request(app).post('/api/threat-lookup').send({ target: 'ftp://bad.example.com' })).status).toBe(400);
    expect(() => parseTarget('javascript:alert(1)')).toThrow();
    const okRes = await lookupThreat('evil.com', { apiKey: 'k', fetchFn: vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => VT_OK }) });
    expect(okRes).toMatchObject({ found: true, riskStatus: 'Malicious', stats: { malicious: 2 } });
    expect(await lookupThreat('https://clean.example.com/a', { apiKey: 'k', fetchFn: vi.fn().mockResolvedValue({ ok: false, status: 404 }) })).toMatchObject({ found: false, riskStatus: 'Unknown' });
    await expect(lookupThreat('evil.com', { apiKey: 'k', fetchFn: vi.fn().mockResolvedValue({ ok: false, status: 401, json: async () => ({}) }) })).rejects.toMatchObject({ status: 502 });
    await expect(lookupThreat('evil.com', { apiKey: 'k', fetchFn: vi.fn().mockRejectedValue(Object.assign(new Error('Aborted'), { name: 'AbortError' })) })).rejects.toMatchObject({ status: 504 });
  });
});

describe('LiveThreatLookup Component', () => {
  beforeEach(() => vi.restoreAllMocks());
  afterEach(() => cleanup());

  it('renders states, filters findings, and invokes Evidence/Timeline callbacks without duplicates', async () => {
    const onSaveEvidence = vi.fn(), onAddTimeline = vi.fn();
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ ok: true, apiConfigured: true }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ found: true, target: 'evil.com', targetType: 'domain', provider: 'VirusTotal API v3', riskStatus: 'Malicious', stats: { malicious: 2, suspicious: 0, harmless: 60, undetected: 5, total: 67 }, categories: ['Phishing'], findings: [{ engine: 'Kaspersky', status: 'Malicious', category: 'phishing', source: 'Kaspersky' }, { engine: 'ESET', status: 'Clean', category: 'clean', source: 'ESET' }], details: { reputation: -42 }, checkedAt: '2026-12-08T12:00:00.000Z' }) })
      .mockResolvedValueOnce({ ok: false, status: 502, json: async () => { throw new Error('not json'); } })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ found: false, target: 'unknown.example', targetType: 'domain', provider: 'VirusTotal API v3', riskStatus: 'Unknown', stats: null, categories: [], findings: [], details: {}, checkedAt: '2026-12-08T12:00:00.000Z' }) }));

    const inv = { evidence: [], timeline: [] };
    const { rerender } = render(createElement(LiveThreatLookup, { inv, onSaveEvidence, onAddTimeline }));
    await waitFor(() => expect(screen.getByText('API Connected')).toBeTruthy());
    const input = screen.getByPlaceholderText(/Enter domain or URL/i);
    fireEvent.change(input, { target: { value: 'evil.com' } });
    fireEvent.click(screen.getByRole('button', { name: /Analyze/i }));
    await waitFor(() => expect(screen.getByText('2 / 67 flagged')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Clean' }));
    expect(screen.getByText('1 entries')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Save Result to Evidence/i }));
    fireEvent.click(screen.getByRole('button', { name: /Add to Timeline/i }));
    expect(onSaveEvidence).toHaveBeenCalledTimes(1);
    expect(onAddTimeline).toHaveBeenCalledTimes(1);
    rerender(createElement(LiveThreatLookup, { inv: { evidence: [onSaveEvidence.mock.calls[0][0]], timeline: [onAddTimeline.mock.calls[0][0]] }, onSaveEvidence, onAddTimeline }));
    const tlItem = onAddTimeline.mock.calls[0][0];
    expect(tlItem.timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(Math.abs(Date.now() - Date.parse(tlItem.timestamp))).toBeLessThan(10000);
    expect(tlItem.timestamp).not.toBe('2026-12-08T12:00:00.000Z');
    rerender(createElement(LiveThreatLookup, { inv: { evidence: [onSaveEvidence.mock.calls[0][0]], timeline: [tlItem] }, onSaveEvidence, onAddTimeline }));
    expect(screen.getByRole('button', { name: /Saved to Evidence/i }).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: /Analyze/i }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('HTTP 502'));
    fireEvent.change(input, { target: { value: 'unknown.example' } });
    fireEvent.click(screen.getByRole('button', { name: /Analyze/i }));
    await waitFor(() => expect(screen.getByText(/No VirusTotal threat intelligence record found/i)).toBeTruthy());
  });

  it('sorts timeline newest first and renders ISO timestamps in local time inside InvestigationWorkspace', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ ok: true, apiConfigured: true })
    }));

    localStorage.clear();

    const nowIso = new Date().toISOString();

    localStorage.setItem('cybershield_investigations_v1', JSON.stringify({
      'INC-0007': {
        notes: '',
        checklist: [true, false, false, false, false],
        checklistTimes: [],
        evidence: [],
        findings: [],
        relationships: [],
        timeline: [
          { id: 'tl-old', title: 'Legacy event', type: 'Detection', description: 'Old', timestamp: '08:35' },
          { id: 'tl-new', title: 'Threat lookup: wikipedia.org', type: 'Detection', description: 'VT', timestamp: nowIso }
        ]
      }
    }));

    render(createElement(MemoryRouter, null, createElement(InvestigationWorkspace)));

    const expected = new Date(nowIso).toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });

    const titles = screen.getAllByText(/Threat lookup: wikipedia\.org|Legacy event/)
      .map((el) => el.textContent);

    expect(titles[0]).toBe('Threat lookup: wikipedia.org');
    expect(screen.getByText(expected)).toBeTruthy();
    expect(screen.getByText('08:35')).toBeTruthy();
  });
});