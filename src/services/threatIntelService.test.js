import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  fetchThreatIntelligenceFeed,
  PUBLIC_TWEETFEED_FALLBACK_URL,
} from './threatIntelService';

describe('threatIntelService REST API integration', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('parses URLhaus proxy CSV responses and reverses records newest-first', async () => {
    const urlhausCsv = [
      '# abuse.ch URLhaus Database Dump',
      '# Last updated: 2026-12-13 10:00:00 (UTC)',
      '# id,dateadded,url,url_status,last_online,threat,tags,urlhaus_link,reporter',
      '"101","2026-12-13 09:00:00","https://bad1.example/a.exe","online","2026-12-13 09:00:00","malware_download","lumma","https://urlhaus.abuse.ch/url/101/","alice"',
      '"102","2026-12-13 09:30:00","https://bad2.example/login","online","2026-12-13 09:30:00","phishing","phish","https://urlhaus.abuse.ch/url/102/","bob"',
    ].join('\n');

    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({
        'content-type': 'text/csv',
        'x-threat-source': 'abuse.ch URLhaus',
      }),
      text: async () => urlhausCsv,
    });

    const result = await fetchThreatIntelligenceFeed();
    expect(result.success).toBe(true);
    expect(result.isProxy).toBe(true);
    expect(result.isGenuinelyEmpty).toBe(false);
    expect(result.providerLastUpdated).toBe('2026-12-13 10:00:00 (UTC)');
    expect(result.data).toHaveLength(2);
    expect(result.data[0].indicator).toBe('https://bad2.example/login');
  });

  it('marks recognized URLhaus header with zero data rows as genuinely empty', async () => {
    const emptyHeaderCsv = [
      '# abuse.ch URLhaus Database Dump',
      '# Last updated: 2026-12-13 10:00:00 (UTC)',
      '# id,dateadded,url,url_status,last_online,threat,tags,urlhaus_link,reporter',
    ].join('\n');

    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'text/csv' }),
      text: async () => emptyHeaderCsv,
    });

    const result = await fetchThreatIntelligenceFeed();
    expect(result.success).toBe(true);
    expect(result.isGenuinelyEmpty).toBe(true);
    expect(result.data).toEqual([]);
  });

  it('falls back to TweetFeed public feed when proxy returns SPA HTML or 502 error', async () => {
    const tweetFeedCsv =
      '2026-12-13 08:15:00,researcher1,url,https://phish.example.test/auth,#phishing,https://x.com/example/status/1';

    globalThis.fetch = vi.fn((url) => {
      if (url === PUBLIC_TWEETFEED_FALLBACK_URL) {
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'text/csv' }),
          text: async () => tweetFeedCsv,
        });
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'text/html' }),
        text: async () => '<!doctype html><html><div id="root"></div></html>',
      });
    });

    const result = await fetchThreatIntelligenceFeed();
    expect(result.success).toBe(true);
    expect(result.isProxy).toBe(false);
    expect(result.data).toHaveLength(1);
    expect(result.data[0].indicator).toBe('https://phish.example.test/auth');
  });

  it('returns clean failure state when both proxy and fallback fail', async () => {
    globalThis.fetch = vi.fn().mockRejectedValue(new Error('Network offline'));

    const result = await fetchThreatIntelligenceFeed();
    expect(result.success).toBe(false);
    expect(result.data).toEqual([]);
    expect(result.error).toMatch(/Network offline/i);
  });

  it('propagates AbortError immediately without calling fallback', async () => {
    const abortErr = Object.assign(new Error('Aborted'), { name: 'AbortError' });
    const fetchMock = vi.fn().mockRejectedValue(abortErr);
    globalThis.fetch = fetchMock;

    const controller = new AbortController();
    await expect(
      fetchThreatIntelligenceFeed({ signal: controller.signal })
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('aborts hung feed requests after timeoutMs and falls back cleanly without hanging', async () => {
    const tweetFeedCsv =
      '2026-12-13 08:15:00,researcher1,url,https://timed-fallback.example/login,#phishing,https://x.com/example/status/2';

    globalThis.fetch = vi.fn((url, opts) => {
      if (url === PUBLIC_TWEETFEED_FALLBACK_URL) {
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'text/csv' }),
          text: async () => tweetFeedCsv,
        });
      }
      return new Promise((_, reject) => {
        opts?.signal?.addEventListener('abort', () => {
          reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }));
        });
      });
    });

    const result = await fetchThreatIntelligenceFeed({ timeoutMs: 25 });
    expect(result.success).toBe(true);
    expect(result.isProxy).toBe(false);
    expect(result.data[0].indicator).toBe('https://timed-fallback.example/login');
  });
});
