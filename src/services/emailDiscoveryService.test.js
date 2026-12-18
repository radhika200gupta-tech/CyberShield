import { vi } from 'vitest';
import {
  analyzeEmailStructure,
  buildSenderLookupLinks,
  discoverEmailFootprint,
  validateEmailAddress,
} from './emailDiscoveryService';

describe('emailDiscoveryService', () => {
  const originalFetch = globalThis.fetch;
  const originalImage = globalThis.Image;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    globalThis.Image = originalImage;
  });

  it('validates email syntax and analyzes RFC 5233 subaddressing structure', () => {
    expect(validateEmailAddress('')).toEqual({
      valid: false,
      error: 'Email address cannot be empty.',
    });
    expect(validateEmailAddress('not-an-email').valid).toBe(false);
    expect(validateEmailAddress('Alice+work@Example.COM')).toEqual({
      valid: true,
      email: 'alice+work@example.com',
      domain: 'example.com',
    });

    const structure = analyzeEmailStructure('Alice+alerts@example.com');
    expect(structure.hasSubaddress).toBe(true);
    expect(structure.subaddressTag).toBe('alerts');
    expect(structure.baseEmail).toBe('alice@example.com');
  });

  it('never labels local provider heuristics as Active DNS and marks custom domains Not Checked', async () => {
    globalThis.Image = class MockImage {
      set src(_val) {
        setTimeout(() => this.onerror?.(), 0);
      }
    };
    globalThis.fetch = vi.fn().mockResolvedValue({
      status: 404,
      json: async () => ({}),
    });

    const gmailResult = await discoverEmailFootprint('user@gmail.com');
    const googleSvc = gmailResult.services.find((s) => s.id === 'google');
    const msSvc = gmailResult.services.find((s) => s.id === 'microsoft');

    expect(googleSvc.status).toBe('POSSIBLE_MATCH');
    expect(googleSvc.timestamp).toBe('Domain Heuristic');
    expect(googleSvc.sourceType).toBe('local_analysis');
    expect(JSON.stringify(gmailResult.services)).not.toMatch(/Active DNS/i);
    expect(msSvc.status).toBe('UNKNOWN');
    expect(msSvc.timestamp).toBe('Not Checked');

    const corpResult = await discoverEmailFootprint('analyst@custom-corp.io');
    expect(corpResult.services.find((s) => s.id === 'google').status).toBe('UNKNOWN');
    expect(corpResult.services.find((s) => s.id === 'microsoft').status).toBe('UNKNOWN');
  });

  it('handles live API success, rate-limit, and network failure states transparently', async () => {
    globalThis.Image = class MockImage {
      set src(_val) {
        setTimeout(() => this.onload?.(), 0);
      }
    };
    globalThis.fetch = vi.fn((url) => {
      if (url.includes('keys.openpgp.org')) {
        return Promise.resolve({ status: 200 });
      }
      if (url.includes('api.github.com')) {
        return Promise.reject(new Error('Network timeout'));
      }
      return Promise.resolve({ status: 404 });
    });

    const res = await discoverEmailFootprint('dev@outlook.com');
    const gravatar = res.services.find((s) => s.id === 'gravatar');
    const openpgp = res.services.find((s) => s.id === 'openpgp');
    const github = res.services.find((s) => s.id === 'github');
    const microsoft = res.services.find((s) => s.id === 'microsoft');

    expect(gravatar.status).toBe('CONFIRMED');
    expect(gravatar.sourceType).toBe('live_api');
    expect(openpgp.status).toBe('CONFIRMED');
    expect(openpgp.sourceType).toBe('live_api');
    expect(github.status).toBe('UNAVAILABLE');
    expect(github.sourceType).toBe('unavailable');
    // Consumer outlook.com is POSSIBLE_MATCH heuristic, not CONFIRMED M365 tenant
    expect(microsoft.status).toBe('POSSIBLE_MATCH');
    expect(microsoft.timestamp).toBe('Domain Heuristic');
  });

  it('rejects invalid email addresses and labels sample demo scenarios cleanly', async () => {
    await expect(discoverEmailFootprint('invalid-email')).rejects.toThrow(/valid email/i);

    const demo = await discoverEmailFootprint('sarah.engineer@cloudforge.io', {
      isSample: true,
      sampleId: 'developer-public-footprint',
    });
    expect(demo.isSample).toBe(true);
    expect(demo.services.every((s) => s.timestamp !== 'Active DNS' && s.timestamp !== 'Verified Live')).toBe(
      true
    );
  });

  it('propagates external AbortSignal and marks GitHub 429 rate limits as UNKNOWN with evidence', async () => {
    globalThis.Image = class MockImage {
      set src(_val) {
        setTimeout(() => this.onerror?.(), 0);
      }
    };
    globalThis.fetch = vi.fn((url) => {
      if (url.includes('api.github.com')) {
        return Promise.resolve({ status: 429 });
      }
      return Promise.resolve({ status: 404 });
    });

    const rateRes = await discoverEmailFootprint('ratelimit@custom-corp.io');
    const githubSvc = rateRes.services.find((s) => s.id === 'github');
    expect(githubSvc.status).toBe('UNKNOWN');
    expect(githubSvc.evidence).toMatch(/rate limit/i);

    const controller = new AbortController();
    controller.abort();
    await expect(
      discoverEmailFootprint('aborted@custom-corp.io', { signal: controller.signal })
    ).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('generates URL-encoded sender lookup links and honest manual verification fallbacks instead of generic homepages', async () => {
    const links = buildSenderLookupLinks('Alice+tag@Custom-Corp.io');
    expect(links.whoisIcann).toBe('https://lookup.icann.org/en/lookup?q=custom-corp.io');
    expect(links.googleDigMx).toBe('https://toolbox.googleapps.com/apps/dig/#MX/custom-corp.io');
    expect(links.githubUserSearch).toBe('https://github.com/search?q=alice%2Btag%40custom-corp.io&type=users');
    expect(links.gravatarVerify).toBe('https://en.gravatar.com/site/check/alice%2Btag%40custom-corp.io');

    globalThis.Image = class MockImage {
      set src(_val) {
        setTimeout(() => this.onerror?.(), 0);
      }
    };
    globalThis.fetch = vi.fn().mockRejectedValue(new Error('Offline'));

    const res = await discoverEmailFootprint('alice+tag@custom-corp.io');
    const whoisSvc = res.services.find((s) => s.id === 'email-structure');
    const linkedinSvc = res.services.find((s) => s.id === 'linkedin');
    const spotifySvc = res.services.find((s) => s.id === 'spotify');
    const githubSvc = res.services.find((s) => s.id === 'github');

    expect(whoisSvc.profileUrl).toContain('lookup.icann.org');
    expect(whoisSvc.fallbackUrl).toContain('mxtoolbox.com');
    expect(githubSvc.profileUrl).toContain('alice%2Btag%40custom-corp.io');
    expect(linkedinSvc.profileUrl).toBeNull();
    expect(linkedinSvc.manualSearchUrl).toContain('duckduckgo.com');
    expect(linkedinSvc.requiresManualVerification).toBe(true);
    expect(spotifySvc.profileUrl).toBeNull();
    expect(spotifySvc.requiresManualVerification).toBe(true);
  });
});

