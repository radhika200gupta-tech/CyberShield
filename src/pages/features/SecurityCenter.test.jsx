import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import SecurityCenter from './SecurityCenter';

const SAMPLE_NEWS = [
  {
    objectID: '101',
    title: 'Zero-Day Vulnerability Patched in Enterprise Firewall',
    author: 'alice_sec',
    created_at: '2026-12-14T12:00:00Z',
    created_at_i: 1797249600,
    url: 'https://example.com/zero-day-firewall',
  },
  {
    objectID: '102',
    title: 'Phishing Campaign Targets Cloud Admin Accounts',
    author: 'bob_analyst',
    created_at: '2026-12-13T12:00:00Z',
    created_at_i: 1797163200,
    url: 'https://example.com/phishing-campaign',
  },
];

describe('SecurityCenter - Cybersecurity News', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('API successfully fetches and displays news', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => ({ hits: SAMPLE_NEWS }),
    });

    render(<SecurityCenter />);

    expect(
      await screen.findByText('Zero-Day Vulnerability Patched in Enterprise Firewall')
    ).toBeInTheDocument();
    expect(
      screen.getByText('Phishing Campaign Targets Cloud Admin Accounts')
    ).toBeInTheDocument();
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy).toHaveBeenCalledWith(
      'https://hn.algolia.com/api/v1/search_by_date?query=cybersecurity&tags=story',
      expect.objectContaining({ method: 'GET' })
    );
  });

  it('API failure is handled properly', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('Network error'));

    render(<SecurityCenter />);

    expect(await screen.findByText('Unable to fetch cybersecurity news')).toBeInTheDocument();
    expect(screen.getByText('Network error')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });

  it('Empty API response is handled', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => ({ hits: [] }),
    });

    render(<SecurityCenter />);

    expect(
      await screen.findByText('No cybersecurity news available right now.')
    ).toBeInTheDocument();
  });

  it('News articles are displayed correctly', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      json: async () => ({ hits: [SAMPLE_NEWS[0]] }),
    });

    render(<SecurityCenter />);

    const titleLink = await screen.findByRole('link', {
      name: 'Zero-Day Vulnerability Patched in Enterprise Firewall',
    });
    expect(titleLink).toHaveAttribute('href', 'https://example.com/zero-day-firewall');
    expect(titleLink).toHaveAttribute('target', '_blank');

    expect(screen.getByText('alice_sec')).toBeInTheDocument();
    expect(screen.getByText('Dec 14, 2026')).toBeInTheDocument();

    const readArticleLink = screen.getByRole('link', { name: /read article/i });
    expect(readArticleLink).toHaveAttribute('href', 'https://example.com/zero-day-firewall');
    expect(readArticleLink).toHaveAttribute('target', '_blank');
  });
});
