import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import InvestigationWorkspace from './InvestigationWorkspace';

function renderWorkspace() {
  return render(
    <MemoryRouter>
      <InvestigationWorkspace />
    </MemoryRouter>
  );
}

describe('InvestigationWorkspace Live Threat Intelligence workflow', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('renders Live Threat Intelligence Lookup exactly once with no BoundaryDNS section', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ ok: true, apiConfigured: true }),
    });
    globalThis.fetch = fetchMock;

    renderWorkspace();

    // Live Threat Intelligence Lookup renders once with all expected Screenshot 2 UI elements
    expect(screen.getAllByText('Live Threat Intelligence Lookup')).toHaveLength(1);
    expect(screen.getByText('LIVE INTEL')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /New Analysis/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Analyze/i })).toBeInTheDocument();
    expect(screen.getByText('Threat Intelligence Findings')).toBeInTheDocument();
    expect(screen.getByText('Threat Activity Globe')).toBeInTheDocument();
    expect(screen.getByText('Investigation Actions')).toBeInTheDocument();

    expect(await screen.findByText('API Connected')).toBeInTheDocument();

    // BoundaryDNS UI and API calls are completely absent
    expect(screen.queryByText(/BoundaryDNS/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Check Domain/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/dns\.boundarylogiclabs\.com/i)).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalledWith(
      expect.stringContaining('boundarylogiclabs'),
      expect.anything()
    );
  });

  it('runs VirusTotal threat lookup via /api/threat-lookup and filters findings', async () => {
    globalThis.fetch = vi.fn((url) => {
      if (String(url).includes('/api/health')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ ok: true, apiConfigured: true }),
        });
      }
      if (String(url).includes('/api/threat-lookup')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            found: true,
            target: 'phish-login.example',
            targetType: 'domain',
            provider: 'VirusTotal API v3',
            riskStatus: 'Malicious',
            stats: { malicious: 3, suspicious: 1, harmless: 60, undetected: 4, total: 68 },
            categories: ['Phishing'],
            findings: [
              { engine: 'Kaspersky', status: 'Malicious', category: 'phishing', source: 'Kaspersky' },
              { engine: 'ESET', status: 'Clean', category: 'clean', source: 'ESET' },
            ],
            checkedAt: '2026-12-18T12:00:00.000Z',
          }),
        });
      }
      return Promise.reject(new Error(`Unexpected fetch URL: ${url}`));
    });

    renderWorkspace();

    const input = screen.getByPlaceholderText(/Enter domain or URL \(e\.g\. example\.com\)/i);
    fireEvent.change(input, { target: { value: 'phish-login.example' } });
    fireEvent.click(screen.getByRole('button', { name: /Analyze/i }));

    await waitFor(() => {
      expect(screen.getByText('4 / 68 flagged')).toBeInTheDocument();
    });
    expect(screen.getByText('2 entries')).toBeInTheDocument();
  });
});
