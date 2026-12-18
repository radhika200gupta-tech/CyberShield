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

  it('builds URL-encoded lookup & fallback destinations for all services and guards empty inputs', async () => {
    const emptyLinks = buildSenderLookupLinks('', '', '');
    expect(emptyLinks.githubUserSearch).toBeNull();
    expect(emptyLinks.linkedinPeopleSearch).toBeNull();
    expect(emptyLinks.whoisCom).toBeNull();
    expect(emptyLinks.gravatarVerify).toBeNull();
    expect(emptyLinks.openpgpSearch).toBeNull();
    expect(emptyLinks.googleDigMx).toBeNull();
    expect(emptyLinks.mxToolbox).toBeNull();

    const links = buildSenderLookupLinks('Alice+ops&1@Sub.Custom-Corp.io', '', 'Alice O\'Connor');
    expect(links.whoisCom).toBe('https://www.whois.com/whois/sub.custom-corp.io');
    expect(links.whoisIcann).toBe('https://lookup.icann.org/en/lookup?name=sub.custom-corp.io');
    expect(links.googleDigMx).toBe('https://toolbox.googleapps.com/apps/dig/#MX/sub.custom-corp.io');
    expect(links.mxToolbox).toBe('https://mxtoolbox.com/SuperTool.aspx?action=mx%3asub.custom-corp.io');
    expect(links.githubUserSearch).toBe(
      'https://github.com/search?q=alice%2Bops%261%40sub.custom-corp.io&type=users'
    );
    expect(links.githubNameSearch).toBe("https://github.com/search?q=Alice%20O'Connor&type=users");
    expect(links.gravatarVerify).toBe(
      'https://gravatar.com/site/check/alice%2Bops%261%40sub.custom-corp.io'
    );
    expect(links.openpgpSearch).toBe(
      'https://keys.openpgp.org/search?q=alice%2Bops%261%40sub.custom-corp.io'
    );
    expect(links.linkedinPeopleSearch).toBe(
      "https://www.linkedin.com/search/results/people/?keywords=Alice%20O'Connor"
    );
    expect(links.linkedinWebFallback).toBe(
      `https://duckduckgo.com/?q=${encodeURIComponent('"Alice O\'Connor" site:linkedin.com')}`
    );

    globalThis.Image = class MockImage {
      set src(_val) {
        setTimeout(() => this.onerror?.(), 0);
      }
    };
    globalThis.fetch = vi.fn().mockRejectedValue(new Error('Offline'));

    const res = await discoverEmailFootprint('alice+tag@custom-corp.io', {
      senderName: 'Alice Tag',
    });
    const whoisSvc = res.services.find((s) => s.id === 'email-structure');
    const gravatarSvc = res.services.find((s) => s.id === 'gravatar');
    const openpgpSvc = res.services.find((s) => s.id === 'openpgp');
    const googleSvc = res.services.find((s) => s.id === 'google');
    const msSvc = res.services.find((s) => s.id === 'microsoft');
    const linkedinSvc = res.services.find((s) => s.id === 'linkedin');
    const spotifySvc = res.services.find((s) => s.id === 'spotify');
    const githubSvc = res.services.find((s) => s.id === 'github');

    expect(whoisSvc.profileUrl).toBe('https://www.whois.com/whois/custom-corp.io');
    expect(whoisSvc.fallbackUrl).toBe('https://lookup.icann.org/en/lookup?name=custom-corp.io');
    expect(gravatarSvc.profileUrl).toBe(
      'https://gravatar.com/site/check/alice%2Btag%40custom-corp.io'
    );
    expect(openpgpSvc.profileUrl).toBe(
      'https://keys.openpgp.org/search?q=alice%2Btag%40custom-corp.io'
    );
    expect(openpgpSvc.fallbackUrl).toBe('https://keys.openpgp.org/');
    expect(googleSvc.profileUrl).toBe('https://toolbox.googleapps.com/apps/dig/#MX/custom-corp.io');
    expect(msSvc.profileUrl).toBe('https://mxtoolbox.com/SuperTool.aspx?action=mx%3acustom-corp.io');
    expect(githubSvc.profileUrl).toBe(
      'https://github.com/search?q=alice%2Btag%40custom-corp.io&type=users'
    );
    expect(githubSvc.fallbackUrl).toBe('https://github.com/search?q=Alice%20Tag&type=users');
    expect(linkedinSvc.profileUrl).toBe(
      'https://www.linkedin.com/search/results/people/?keywords=Alice%20Tag'
    );
    expect(linkedinSvc.fallbackUrl).toContain('duckduckgo.com');
    expect(linkedinSvc.requiresLogin).toBe(true);
    expect(linkedinSvc.status).toBe('UNAVAILABLE');
    expect(spotifySvc.profileUrl).toContain('open.spotify.com/search/Alice%20Tag');
    expect(spotifySvc.requiresManualVerification).toBe(true);
  });

  it('uses verified GitHub profile URL only when GitHub API returns an actual match', async () => {
    globalThis.Image = class MockImage {
      set src(_val) {
        setTimeout(() => this.onload?.(), 0);
      }
    };
    globalThis.fetch = vi.fn((url) => {
      if (url.includes('api.github.com')) {
        return Promise.resolve({
          status: 200,
          json: async () => ({
            total_count: 1,
            items: [
              {
                login: 'verified-dev',
                id: 42,
                html_url: 'https://github.com/verified-dev',
                avatar_url: 'https://avatars.githubusercontent.com/u/42?v=4',
              },
            ],
          }),
        });
      }
      return Promise.resolve({ status: 404 });
    });

    const matched = await discoverEmailFootprint('dev@custom-corp.io');
    const githubSvc = matched.services.find((s) => s.id === 'github');
    expect(githubSvc.status).toBe('POSSIBLE_MATCH');
    expect(githubSvc.profileUrl).toBe('https://github.com/verified-dev');
    expect(githubSvc.fallbackUrl).toBe('https://github.com/search?q=dev%40custom-corp.io&type=users');
  });
});

