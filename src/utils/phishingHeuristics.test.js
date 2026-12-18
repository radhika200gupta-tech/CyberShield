import {
  analyzePhishingHeuristics,
  extractUrls,
  extractWordsFromBlocks,
  getRiskLevel,
} from './phishingHeuristics';

describe('phishingHeuristics', () => {
  it('classifies empty or ultra-short unreadable text as INSUFFICIENT_EVIDENCE', () => {
    const empty = analyzePhishingHeuristics('   ');
    expect(empty.status).toBe('INSUFFICIENT_EVIDENCE');
    expect(empty.displayScore).toBe('N/A');
    expect(empty.isInsufficientEvidence).toBe(true);
    expect(empty.risk.label).toBe('INSUFFICIENT EVIDENCE');

    const twoShortWords = analyzePhishingHeuristics('hi ok');
    expect(twoShortWords.status).toBe('INSUFFICIENT_EVIDENCE');
    expect(twoShortWords.score).toBe(0);
  });

  it('classifies clean readable multi-word text as ANALYZED with score 0', () => {
    const clean = analyzePhishingHeuristics(
      'Order confirmation for ergonomic keyboard delivered on Tuesday.'
    );
    expect(clean.status).toBe('ANALYZED');
    expect(clean.score).toBe(0);
    expect(clean.indicators).toEqual([]);
    expect(clean.risk.label).toBe('LOW RISK');
    expect(clean.risk.color).toBe('text-success');
  });

  it('triggers SUSPICIOUS_URL even when a benign URL is also present in the screenshot', () => {
    const result = analyzePhishingHeuristics(
      'Visit https://example.com for details or sign in via t.co/verify-now'
    );

    const urlRule = result.indicators.find((i) => i.id === 'SUSPICIOUS_URL');
    expect(urlRule).toBeDefined();
    expect(result.detectedUrls).toContain('https://example.com');
    expect(result.score).toBe(25);
  });

  it('detects suspicious @/TLD fallback when benign URL is extracted first', () => {
    const result = analyzePhishingHeuristics(
      'Reference: https://company.org — reply to support@login-portal.xyz'
    );

    const urlRule = result.indicators.find((i) => i.id === 'SUSPICIOUS_URL');
    expect(urlRule).toBeDefined();
    expect(result.score).toBe(25);
  });

  it('applies compounding multi-signal escalation and caps score at 100', () => {
    const multi = analyzePhishingHeuristics(
      'URGENT: PayPal Security detected unauthorized access. Enter your password and 6-digit OTP code immediately at http://192.168.1.50/login to claim your refund.'
    );

    expect(multi.indicators.length).toBeGreaterThanOrEqual(5);
    expect(multi.scoringBreakdown.compoundingBonus).toBe(20);
    expect(multi.scoringBreakdown.rawScore).toBeGreaterThan(100);
    expect(multi.scoringBreakdown.isCapped).toBe(true);
    expect(multi.score).toBe(100);
    expect(multi.risk.label).toBe('CRITICAL RISK');
  });

  it('extracts and normalizes bounding boxes from Tesseract blocks using scaleFactor', () => {
    const blocks = [
      {
        paragraphs: [
          {
            lines: [
              {
                words: [
                  { text: 'URGENT', confidence: 92.6, bbox: { x0: 20, y0: 40, x1: 120, y1: 80 } },
                  { text: '   ', confidence: 0, bbox: { x0: 0, y0: 0, x1: 0, y1: 0 } },
                ],
              },
            ],
          },
        ],
      },
    ];

    const words = extractWordsFromBlocks(blocks, 2);
    expect(words).toEqual([
      { text: 'URGENT', confidence: 93, bbox: { x0: 10, y0: 20, x1: 60, y1: 40 } },
    ]);
  });

  it('maps OCR_FAILED, INSUFFICIENT_EVIDENCE, and numeric score tiers accurately', () => {
    expect(getRiskLevel(0, false, 'OCR_FAILED').label).toBe('OCR FAILED');
    expect(getRiskLevel(0, false, 'OCR_FAILED').color).toBe('text-danger');
    expect(getRiskLevel(0, true, 'INSUFFICIENT_EVIDENCE').label).toBe('INSUFFICIENT EVIDENCE');
    expect(getRiskLevel(15).color).toBe('text-warning');
    expect(getRiskLevel(40).label).toBe('MODERATE RISK');
    expect(getRiskLevel(65).label).toBe('HIGH RISK');
    expect(getRiskLevel(85).label).toBe('CRITICAL RISK');
    expect(extractUrls('Check https://portal.example.com/auth, please.')).toEqual([
      'https://portal.example.com/auth',
    ]);
  });
});

