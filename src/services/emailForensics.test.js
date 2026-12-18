import {
  extractUrlsFromContent,
  parseEmailAddress,
  parseRawEmail,
} from './emailForensicsParser';
import { analyzeParsedEmail } from './emailForensicsAnalyzer';

describe('emailForensicsParser and emailForensicsAnalyzer', () => {
  it('rejects empty and malformed non-RFC5322 inputs cleanly', () => {
    expect(parseRawEmail('')).toEqual(
      expect.objectContaining({ isValid: false, error: expect.stringMatching(/empty/i) })
    );
    expect(parseRawEmail('just some random body text without headers')).toEqual(
      expect.objectContaining({ isValid: false, error: expect.stringMatching(/Malformed/i) })
    );
  });

  it('parses angle-bracket, plain, and invalid non-email strings accurately', () => {
    expect(parseEmailAddress('"PayPal Security" <alert@fake-pay.test>')).toEqual({
      name: 'PayPal Security',
      address: 'alert@fake-pay.test',
      domain: 'fake-pay.test',
      raw: '"PayPal Security" <alert@fake-pay.test>',
    });

    expect(parseEmailAddress('user@example.com')).toEqual({
      name: '',
      address: 'user@example.com',
      domain: 'example.com',
      raw: 'user@example.com',
    });

    expect(parseEmailAddress('Display Name Only')).toEqual({
      name: 'Display Name Only',
      address: '',
      domain: '',
      raw: 'Display Name Only',
    });
  });

  it('unfolds multi-line headers, merges multiple Authentication-Results, reverses hops, and extracts URLs', () => {
    const rawEmail = [
      'Received: from mx2.example.com (198.51.100.2) by inbox.example.com with ESMTPS; Tue, 10 Dec 2026 10:05:00 +0000',
      'Received: from origin.sender.test (203.0.113.9) by mx2.example.com with ESMTP; Tue, 10 Dec 2026 10:00:00 +0000',
      'Authentication-Results: mx2.example.com; dkim=fail header.d=fake-domain.test',
      'Authentication-Results: inbox.example.com; spf=fail smtp.mailfrom=bounce@fake-domain.test; dmarc=fail header.from=paypal.com',
      'From: "PayPal Support"',
      ' <security@fake-domain.test>',
      'Reply-To: attacker@gmail.com',
      'Subject: Urgent Action',
      '',
      'Click http://192.0.2.44/verify or www.safe-portal.test now.',
    ].join('\n');

    const parsed = parseRawEmail(rawEmail);
    expect(parsed.isValid).toBe(true);
    expect(parsed.from.name).toBe('PayPal Support');
    expect(parsed.from.address).toBe('security@fake-domain.test');
    expect(parsed.replyTo.address).toBe('attacker@gmail.com');
    expect(parsed.authResults.spf.status).toBe('FAIL');
    expect(parsed.authResults.dkim.status).toBe('FAIL');
    expect(parsed.authResults.dmarc.status).toBe('FAIL');
    expect(parsed.receivedHops).toHaveLength(2);
    expect(parsed.receivedHops[0].ips).toContain('203.0.113.9');
    expect(parsed.receivedHops[1].delaySeconds).toBe(300);

    const analysis = analyzeParsedEmail(parsed);
    expect(analysis.scoreAvailable).toBe(true);
    expect(analysis.risk.level).toBe('high');
    expect(analysis.findings.map((f) => f.id)).toEqual(
      expect.arrayContaining([
        'spf-fail',
        'dkim-fail',
        'dmarc-fail',
        'reply-to-mismatch',
        'brand-spoof-paypal',
        'suspicious-urls',
      ])
    );
  });

  it('marks authentic aligned headers as low risk and incomplete headers as unavailable score', () => {
    const partial = parseRawEmail('From: alice@example.com\nSubject: Quick note');
    const partialAnalysis = analyzeParsedEmail(partial);
    expect(partialAnalysis.scoreAvailable).toBe(false);
    expect(partialAnalysis.risk.level).toBe('unavailable');

    const authentic = parseRawEmail([
      'Authentication-Results: mx.example.com; spf=pass smtp.mailfrom=example.com; dkim=pass header.d=example.com; dmarc=pass header.from=example.com',
      'From: Alice <alice@example.com>',
      'To: Bob <bob@example.com>',
      'Subject: Weekly Status',
      '',
      'See https://intranet.example.com/status',
    ].join('\n'));

    const cleanAnalysis = analyzeParsedEmail(authentic);
    expect(cleanAnalysis.scoreAvailable).toBe(true);
    expect(cleanAnalysis.threatScore).toBe(0);
    expect(cleanAnalysis.risk.level).toBe('low');
    expect(extractUrlsFromContent('Visit www.example.com.')).toEqual([
      {
        url: 'https://www.example.com',
        domain: 'www.example.com',
        isHttpOnly: false,
        isIpAddress: false,
      },
    ]);
  });

  it('produces calibrated Evidence Matrix statuses without saturating partial failures and supports discovery enrichment', () => {
    const partialFail = parseRawEmail([
      'Authentication-Results: mx.example.com; spf=softfail; dkim=pass; dmarc=pass',
      'From: Alerts <alerts@partner-mail.example>',
      'Reply-To: support@other-vendor.example',
      'Subject: Account Check',
    ].join('\n'));

    const moderate = analyzeParsedEmail(partialFail);
    expect(moderate.scoreAvailable).toBe(true);
    expect(moderate.threatScore).toBe(20);
    expect(moderate.risk.level).toBe('medium');

    const matrixStatuses = Object.fromEntries(moderate.evidenceMatrix.map((m) => [m.id, m.status]));
    expect(matrixStatuses['matrix-spf']).toBe('Suspicious');
    expect(matrixStatuses['matrix-dkim']).toBe('Verified');
    expect(matrixStatuses['matrix-dmarc']).toBe('Verified');
    expect(matrixStatuses['matrix-routing']).toBe('Not Available');
    expect(matrixStatuses['matrix-sender-osint']).toBe('Not Checked');

    const enriched = analyzeParsedEmail(partialFail, {
      discoveryResult: {
        email: 'alerts@partner-mail.example',
        domainInfo: { domain: 'mailinator.com', isDisposable: true },
        exposure: { status: 'CLEAN' },
        counts: { confirmed: 0 },
      },
    });
    expect(enriched.threatScore).toBe(32);
    expect(
      enriched.evidenceMatrix.find((m) => m.id === 'matrix-sender-osint')?.status
    ).toBe('Failed');
  });
});

