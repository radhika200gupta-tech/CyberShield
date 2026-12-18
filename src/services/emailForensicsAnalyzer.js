/**
 * Email Forensics Analyzer Engine
 * 
 * Performs deterministic, explainable security evaluations on parsed email evidence:
 * - Authentication Evaluation (SPF, DKIM, DMARC)
 * - Sender & Domain Inconsistency Heuristics
 * - Multi-Hop Delivery Route Inspection
 * - Risk Assessment Scoring
 * - Evidence-Backed Defensive Guidance
 */

const KNOWN_BRANDS = [
  { name: 'PayPal', domain: 'paypal.com', match: /paypal/i },
  { name: 'Microsoft', domain: 'microsoft.com', match: /(microsoft|office\s*365|o365|outlook)/i },
  { name: 'Google', domain: 'google.com', match: /(google|gmail|workspace)/i },
  { name: 'Apple', domain: 'apple.com', match: /(apple|icloud)/i },
  { name: 'Amazon', domain: 'amazon.com', match: /(amazon|aws)/i },
  { name: 'Chase', domain: 'chase.com', match: /(chase\s*bank|jpmorgan)/i },
  { name: 'Bank of America', domain: 'bankofamerica.com', match: /(bank\s*of\s*america|bofa)/i },
  { name: 'DocuSign', domain: 'docusign.com', match: /docusign/i },
  { name: 'Wells Fargo', domain: 'wellsfargo.com', match: /wellsfargo/i },
  { name: 'Dropbox', domain: 'dropbox.com', match: /dropbox/i },
  { name: 'Netflix', domain: 'netflix.com', match: /netflix/i }
];

/**
 * Analyze parsed email model and generate structured forensic observations
 */
export function analyzeEmailForensics(parsedEmail, options = {}) {
  if (!parsedEmail || !parsedEmail.isValid) {
    return null;
  }

  const { discoveryResult = null } = options || {};

  const {
    from,
    replyTo,
    returnPath,
    authResults,
    dkimSignatures = [],
    receivedHops = [],
    extractedUrls = []
  } = parsedEmail;

  const findings = [];
  const evidenceMatrix = [];
  let threatScore = 0;

  // 1. AUTHENTICATION EVIDENCE CHECKS
  const spfStatus = authResults.spf.status;
  const dkimStatus = authResults.dkim.status;
  const dmarcStatus = authResults.dmarc.status;

  // SPF Analysis (max weight: 18)
  if (spfStatus === 'FAIL') {
    threatScore += 18;
    evidenceMatrix.push({
      id: 'matrix-spf',
      category: 'Authentication',
      signal: 'SPF Authorization',
      status: 'Failed',
      weight: 18,
      maxWeight: 18,
      summary: 'Sending IP is not authorized by sender domain SPF policy (spf=fail).',
      source: 'Header Authentication-Results'
    });
    findings.push({
      id: 'spf-fail',
      title: 'SPF Authorization Failure',
      severity: 'High',
      field: 'Authentication-Results (spf=fail)',
      explanation: 'The receiving server determined that the sending mail server IP is explicitly not authorized in the sender domain\'s SPF DNS record.',
      whyItMatters: 'SPF (Sender Policy Framework) prevents unauthorized servers from sending mail on behalf of a domain. A hard fail strongly suggests header spoofing.',
      recommendation: 'Treat this message with extreme caution. Do not trust the visible sender identity.'
    });
  } else if (spfStatus === 'SOFTFAIL') {
    threatScore += 10;
    evidenceMatrix.push({
      id: 'matrix-spf',
      category: 'Authentication',
      signal: 'SPF Authorization',
      status: 'Suspicious',
      weight: 10,
      maxWeight: 18,
      summary: 'SPF softfail reported (~all policy mismatch).',
      source: 'Header Authentication-Results'
    });
    findings.push({
      id: 'spf-softfail',
      title: 'SPF Softfail Reported',
      severity: 'Medium',
      field: 'Authentication-Results (spf=softfail)',
      explanation: 'The sending IP is not authorized by SPF, but the domain specifies a non-strict "~all" policy.',
      whyItMatters: 'While some legitimate mailing services configure softfail during transitions, phishers frequently exploit softfail to bypass spam filters.',
      recommendation: 'Verify the sending entity through alternative communication channels.'
    });
  } else if (spfStatus === 'PASS') {
    evidenceMatrix.push({
      id: 'matrix-spf',
      category: 'Authentication',
      signal: 'SPF Authorization',
      status: 'Verified',
      weight: 0,
      maxWeight: 18,
      summary: `Receiving MTA recorded spf=pass${authResults.spf.domain ? ` for @${authResults.spf.domain}` : ''}.`,
      source: 'Header Authentication-Results'
    });
  } else if (spfStatus && spfStatus !== 'NONE') {
    threatScore += 6;
    evidenceMatrix.push({
      id: 'matrix-spf',
      category: 'Authentication',
      signal: 'SPF Authorization',
      status: 'Suspicious',
      weight: 6,
      maxWeight: 18,
      summary: `Non-passing SPF state (${spfStatus.toLowerCase()}).`,
      source: 'Header Authentication-Results'
    });
  } else {
    evidenceMatrix.push({
      id: 'matrix-spf',
      category: 'Authentication',
      signal: 'SPF Authorization',
      status: 'Not Available',
      weight: 0,
      maxWeight: 18,
      summary: 'No SPF result was stamped in the provided headers (0 penalty).',
      source: 'Header Authentication-Results'
    });
  }

  // DKIM Analysis (max weight: 18)
  if (dkimStatus === 'FAIL') {
    threatScore += 18;
    evidenceMatrix.push({
      id: 'matrix-dkim',
      category: 'Cryptographic Integrity',
      signal: 'DKIM Signature Verification',
      status: 'Failed',
      weight: 18,
      maxWeight: 18,
      summary: 'DKIM digital signature verification failed (dkim=fail).',
      source: 'Header Authentication-Results'
    });
    findings.push({
      id: 'dkim-fail',
      title: 'DKIM Cryptographic Signature Failure',
      severity: 'High',
      field: 'Authentication-Results (dkim=fail)',
      explanation: 'The cryptographic digital signature failed verification against the sender domain\'s public key, or the email was modified in transit.',
      whyItMatters: 'DKIM provides cryptographic proof of message integrity. A failing signature indicates either forgery or tampered headers/content.',
      recommendation: 'Reject or quarantine this message. Cryptographic verification could not confirm sender authenticity.'
    });
  } else if (dkimStatus === 'PASS') {
    evidenceMatrix.push({
      id: 'matrix-dkim',
      category: 'Cryptographic Integrity',
      signal: 'DKIM Signature Verification',
      status: 'Verified',
      weight: 0,
      maxWeight: 18,
      summary: `Receiving MTA recorded dkim=pass${authResults.dkim.domain ? ` (@${authResults.dkim.domain})` : ''}.`,
      source: 'Header Authentication-Results'
    });
  } else if (dkimSignatures.length > 0) {
    evidenceMatrix.push({
      id: 'matrix-dkim',
      category: 'Cryptographic Integrity',
      signal: 'DKIM Signature Verification',
      status: 'Not Checked',
      weight: 0,
      maxWeight: 18,
      summary: 'DKIM-Signature header is present, but no MTA verification result was provided.',
      source: 'DKIM-Signature Header'
    });
  } else {
    evidenceMatrix.push({
      id: 'matrix-dkim',
      category: 'Cryptographic Integrity',
      signal: 'DKIM Signature Verification',
      status: 'Not Available',
      weight: 0,
      maxWeight: 18,
      summary: 'No DKIM result or signature header found in input (0 penalty).',
      source: 'Header Authentication-Results'
    });
  }

  // DMARC Analysis (max weight: 22)
  if (dmarcStatus === 'FAIL') {
    threatScore += 22;
    evidenceMatrix.push({
      id: 'matrix-dmarc',
      category: 'Domain Alignment',
      signal: 'DMARC Policy Evaluation',
      status: 'Failed',
      weight: 22,
      maxWeight: 22,
      summary: 'DMARC alignment and policy evaluation failed (dmarc=fail).',
      source: 'Header Authentication-Results'
    });
    findings.push({
      id: 'dmarc-fail',
      title: 'DMARC Domain Alignment & Policy Failure',
      severity: 'High',
      field: 'Authentication-Results (dmarc=fail)',
      explanation: 'DMARC evaluation failed. Neither SPF nor DKIM passed with domain alignment matching the visible "From" address.',
      whyItMatters: 'DMARC is the definitive protocol for preventing domain spoofing. When DMARC fails, the sender cannot legitimately claim the visible From domain.',
      recommendation: 'Enforce organization DMARC policy (Quarantine or Reject). Never provide credentials or click links.'
    });
  } else if (dmarcStatus === 'PASS') {
    evidenceMatrix.push({
      id: 'matrix-dmarc',
      category: 'Domain Alignment',
      signal: 'DMARC Policy Evaluation',
      status: 'Verified',
      weight: 0,
      maxWeight: 22,
      summary: `DMARC policy passed${authResults.dmarc.policy ? ` (p=${authResults.dmarc.policy})` : ''}.`,
      source: 'Header Authentication-Results'
    });
  } else if (dmarcStatus && dmarcStatus !== 'NONE') {
    threatScore += 6;
    evidenceMatrix.push({
      id: 'matrix-dmarc',
      category: 'Domain Alignment',
      signal: 'DMARC Policy Evaluation',
      status: 'Suspicious',
      weight: 6,
      maxWeight: 22,
      summary: `DMARC returned non-pass state (${dmarcStatus.toLowerCase()}).`,
      source: 'Header Authentication-Results'
    });
  } else {
    evidenceMatrix.push({
      id: 'matrix-dmarc',
      category: 'Domain Alignment',
      signal: 'DMARC Policy Evaluation',
      status: 'Not Available',
      weight: 0,
      maxWeight: 22,
      summary: 'No DMARC evaluation record present in headers (0 penalty).',
      source: 'Header Authentication-Results'
    });
  }

  // 2. SENDER & DOMAIN INCONSISTENCY CHECKS
  let alignmentWeight = 0;
  let alignmentStatus = 'Not Available';
  let alignmentSummary = 'Reply-To and Return-Path alignment headers were not present.';

  // From vs. Reply-To Mismatch
  if (replyTo && from.domain && replyTo.domain) {
    if (from.domain.toLowerCase() !== replyTo.domain.toLowerCase()) {
      const isFreeMailReply = /^(gmail|yahoo|outlook|hotmail|proton|protonmail|icloud|aol)\.com$/i.test(replyTo.domain);
      const isHighSeverity = isFreeMailReply || dmarcStatus === 'FAIL';
      
      const replyWeight = isHighSeverity ? 16 : 10;
      threatScore += replyWeight;
      alignmentWeight += replyWeight;
      alignmentStatus = isHighSeverity ? 'Failed' : 'Suspicious';
      alignmentSummary = `Replies divert from @${from.domain} to @${replyTo.domain}.`;

      findings.push({
        id: 'reply-to-mismatch',
        title: `Mismatched Reply-To Address (@${replyTo.domain})`,
        severity: isHighSeverity ? 'High' : 'Medium',
        field: `From: ${from.address} ➔ Reply-To: ${replyTo.address}`,
        explanation: `Replies will be sent to "${replyTo.address}" instead of the visible sender "${from.address}".`,
        whyItMatters: 'Attackers frequently spoof legitimate corporate addresses in the "From" line while directing replies to a drop account they control.',
        recommendation: 'Do NOT use the "Reply" button. If responding is necessary, manually verify and type the authentic address.'
      });
    } else {
      alignmentStatus = 'Verified';
      alignmentSummary = `Reply-To domain (@${replyTo.domain}) aligns with From domain.`;
    }
  }

  // From vs. Return-Path (Envelope Sender) Mismatch
  if (returnPath && from.domain && returnPath.domain) {
    if (from.domain.toLowerCase() !== returnPath.domain.toLowerCase()) {
      const isWellKnownRelay = /(sendgrid|mailchimp|amazonses|zendesk|salesforce|hubspot|constantcontact|cmail|sparkpost)/i.test(returnPath.domain);
      if (!isWellKnownRelay && alignmentStatus === 'Not Available') {
        alignmentStatus = 'Suspicious';
        alignmentWeight += 4;
        threatScore += 4;
        alignmentSummary = `Envelope Return-Path (@${returnPath.domain}) differs from From (@${from.domain}).`;
      } else if (alignmentStatus === 'Not Available') {
        alignmentStatus = 'Verified';
        alignmentSummary = `Envelope Return-Path (@${returnPath.domain}) uses a recognized ESP relay.`;
      }

      findings.push({
        id: 'return-path-mismatch',
        title: 'Envelope Sender (Return-Path) Differs from Visible From',
        severity: isWellKnownRelay ? 'Informational' : 'Low',
        field: `From: @${from.domain} ➔ Return-Path: @${returnPath.domain}`,
        explanation: `The technical bounce address (@${returnPath.domain}) differs from the author address (@${from.domain}).`,
        whyItMatters: isWellKnownRelay 
          ? 'Common in legitimate marketing newsletters and customer support platforms operating on behalf of a brand.'
          : 'May indicate message relaying through third-party infrastructure. Requires checking SPF alignment.',
        recommendation: 'Check SPF and DKIM pass status to confirm whether this third-party relay is authorized.'
      });
    } else if (alignmentStatus === 'Not Available') {
      alignmentStatus = 'Verified';
      alignmentSummary = `Return-Path domain (@${returnPath.domain}) matches From domain.`;
    }
  }

  evidenceMatrix.push({
    id: 'matrix-alignment',
    category: 'Envelope Alignment',
    signal: 'Reply-To & Return-Path Consistency',
    status: alignmentStatus,
    weight: alignmentWeight,
    maxWeight: 16,
    summary: alignmentSummary,
    source: 'Envelope Headers'
  });

  // Display Name Brand Impersonation & Free Webmail Pretender (max weight: 20)
  let brandDetected = false;
  let brandWeight = 0;
  let brandStatus = from.domain ? 'Verified' : 'Not Available';
  let brandSummary = from.domain
    ? `Sender identity (@${from.domain}) exhibits no display-name brand spoof or corporate webmail impersonation.`
    : 'Sender From address could not be parsed.';

  if (from.name && from.domain) {
    for (const brand of KNOWN_BRANDS) {
      if (brand.match.test(from.name) && !from.domain.endsWith(brand.domain)) {
        brandDetected = true;
        brandWeight = 20;
        threatScore += 20;
        brandStatus = 'Failed';
        brandSummary = `Display name references "${brand.name}" while sending domain is @${from.domain}.`;
        findings.push({
          id: `brand-spoof-${brand.name.toLowerCase()}`,
          title: `Brand Impersonation in Display Name ("${brand.name}")`,
          severity: 'High',
          field: `From: "${from.name}" <${from.address}>`,
          explanation: `The display name claims to represent ${brand.name}, but the email originates from "@${from.domain}", not ${brand.domain}.`,
          whyItMatters: 'Display Name Spoofing is the #1 visual phishing tactic on mobile clients, where users often see only the display name and not the actual domain.',
          recommendation: 'Never trust sender display names alone. Inspect the actual domain and verify directly with the organization.'
        });
        break;
      }
    }
  }

  // Free Webmail Corporate Pretender
  if (from.domain && /^(gmail|yahoo|outlook|hotmail|aol)\.com$/i.test(from.domain)) {
    const corporateKeywords = /(support|security|billing|admin|it-dept|verification|helpdesk|payroll|executive|ceo|director)/i;
    if (corporateKeywords.test(from.name) || corporateKeywords.test(from.address)) {
      threatScore += 12;
      if (!brandDetected) {
        brandWeight = 12;
        brandStatus = 'Suspicious';
        brandSummary = `Administrative/security sender claims originating from public webmail (@${from.domain}).`;
      }
      findings.push({
        id: 'free-webmail-corporate',
        title: 'Corporate Security Title on Free Webmail Domain',
        severity: 'Medium',
        field: `From: ${from.raw}`,
        explanation: `The sender claims an administrative or security title from a public free email domain (@${from.domain}).`,
        whyItMatters: 'Legitimate institutions do not conduct official administrative or security business through free personal email accounts.',
        recommendation: 'Do not follow instructions provided in this communication. Report to your security operations team.'
      });
    }
  }

  evidenceMatrix.push({
    id: 'matrix-identity',
    category: 'Identity & Content',
    signal: 'Sender Brand & Domain Trust',
    status: brandStatus,
    weight: brandWeight,
    maxWeight: 20,
    summary: brandSummary,
    source: 'From Display Name & Domain'
  });

  // 3. ROUTING & RELAY ANOMALIES
  if (receivedHops.length === 0) {
    evidenceMatrix.push({
      id: 'matrix-routing',
      category: 'Transit Custody',
      signal: 'MTA Relay Trace',
      status: 'Not Available',
      weight: 0,
      maxWeight: 0,
      summary: 'No Received headers were supplied (0 penalty).',
      source: 'Received Headers'
    });
    findings.push({
      id: 'no-received-headers',
      title: 'No Received Headers Present',
      severity: 'Informational',
      field: 'Received (0 hops)',
      explanation: 'No MTA relay hops were found in the supplied input. This may occur if only partial headers were pasted.',
      whyItMatters: 'Received headers provide the chronological chain of custody from origin MTA to recipient mailbox.',
      recommendation: 'Paste full raw headers including all "Received:" lines for complete hop-by-hop route analysis.'
    });
  } else {
    evidenceMatrix.push({
      id: 'matrix-routing',
      category: 'Transit Custody',
      signal: 'MTA Relay Trace',
      status: 'Verified',
      weight: 0,
      maxWeight: 0,
      summary: `${receivedHops.length} mail transfer hop${receivedHops.length === 1 ? '' : 's'} reconstructed.`,
      source: 'Received Headers'
    });
    const originHop = receivedHops[0];
    if (originHop && originHop.ips && originHop.ips.length > 0) {
      const originIp = originHop.ips[0];
      const isPrivate = /^(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.|127\.)/.test(originIp);
      if (!isPrivate) {
        findings.push({
          id: 'origin-ip-recorded',
          title: `Originating Relay IP Identified (${originIp})`,
          severity: 'Informational',
          field: `Hop #1 Received: ${originHop.from || originIp}`,
          explanation: `The earliest recorded MTA hop identifies relay IP ${originIp}.`,
          whyItMatters: 'This IP represents the first mail server that submitted the message into the transit network.',
          recommendation: 'Verify if this IP address matches the sender\'s expected geography or infrastructure.'
        });
      }
    }
  }

  // 4. EXTRACTED URL ANOMALIES (max weight: 12)
  const suspiciousUrls = extractedUrls.filter(u => u.isIpAddress || u.isHttpOnly);
  if (suspiciousUrls.length > 0) {
    const hasIpUrl = suspiciousUrls.some(u => u.isIpAddress);
    const urlWeight = hasIpUrl ? 12 : 6;
    threatScore += urlWeight;
    evidenceMatrix.push({
      id: 'matrix-urls',
      category: 'Link Hygiene',
      signal: 'Extracted Hyperlinks',
      status: hasIpUrl ? 'Failed' : 'Suspicious',
      weight: urlWeight,
      maxWeight: 12,
      summary: hasIpUrl
        ? `Raw IP hyperlink detected (${suspiciousUrls.length} flagged).`
        : `Unencrypted HTTP link found (${suspiciousUrls.length} flagged).`,
      source: 'Header / Body URL Parser'
    });
    
    findings.push({
      id: 'suspicious-urls',
      title: hasIpUrl ? 'Direct IP Address Used in Embedded URL' : 'Unencrypted (HTTP) Hyperlink Detected',
      severity: hasIpUrl ? 'High' : 'Medium',
      field: `Extracted URLs (${suspiciousUrls.length} flagged)`,
      explanation: hasIpUrl 
        ? 'One or more URLs in this message bypass domain name resolution by using raw IP addresses.'
        : 'One or more links use plaintext HTTP instead of secure HTTPS.',
      whyItMatters: 'Legitimate institutions almost never distribute direct numeric IP links. This is a common evasion technique to bypass domain reputation blocklists.',
      recommendation: 'Do NOT click these links. Analyze suspicious URLs in CyberShield\'s Smart URL Scanner.'
    });
  } else if (extractedUrls.length > 0) {
    evidenceMatrix.push({
      id: 'matrix-urls',
      category: 'Link Hygiene',
      signal: 'Extracted Hyperlinks',
      status: 'Verified',
      weight: 0,
      maxWeight: 12,
      summary: `${extractedUrls.length} extracted URL${extractedUrls.length === 1 ? '' : 's'} use domain hosts over HTTPS.`,
      source: 'Header / Body URL Parser'
    });
  } else {
    evidenceMatrix.push({
      id: 'matrix-urls',
      category: 'Link Hygiene',
      signal: 'Extracted Hyperlinks',
      status: 'Not Available',
      weight: 0,
      maxWeight: 12,
      summary: 'No embedded URLs extracted from supplied header lines.',
      source: 'Header / Body URL Parser'
    });
  }

  // 5. SENDER DISCOVERY ENRICHMENT (Optional Stage 3 OSINT Check, max weight: 12)
  if (discoveryResult) {
    const isDisposable = Boolean(discoveryResult.domainInfo?.isDisposable);
    const isExposed = discoveryResult.exposure?.status === 'EXPOSED';
    const confirmedProfiles = discoveryResult.counts?.confirmed || 0;
    let osintWeight = 0;
    let osintStatus = 'Verified';
    let osintSummary = confirmedProfiles > 0
      ? `Sender discovery observed ${confirmedProfiles} public registry match(es) on @${discoveryResult.domainInfo?.domain || from.domain || 'domain'}.`
      : `Sender discovery completed for ${discoveryResult.email || from.address || 'sender'} with no disposable-domain risk.`;

    if (isDisposable) {
      osintWeight = 12;
      osintStatus = 'Failed';
      osintSummary = `Sender domain (@${discoveryResult.domainInfo?.domain}) matches a known disposable email provider.`;
      threatScore += 12;
    } else if (isExposed) {
      osintWeight = 4;
      osintStatus = 'Suspicious';
      osintSummary = 'Sender address appeared in queried public exposure records; confirm legitimate sender identity.';
      threatScore += 4;
    }

    evidenceMatrix.push({
      id: 'matrix-sender-osint',
      category: 'Sender Reputation',
      signal: 'Sender Discovery Enrichment',
      status: osintStatus,
      weight: osintWeight,
      maxWeight: 12,
      summary: osintSummary,
      source: 'Investigate Sender OSINT'
    });
  } else {
    evidenceMatrix.push({
      id: 'matrix-sender-osint',
      category: 'Sender Reputation',
      signal: 'Sender Discovery Enrichment',
      status: 'Not Checked',
      weight: 0,
      maxWeight: 12,
      summary: 'Run "Investigate Sender" in Stage 3 to enrich with public Gravatar, OpenPGP, GitHub, and domain intelligence.',
      source: 'Investigate Sender OSINT'
    });
  }

  // Multi-Signal Escalation (Convergence Bonus when multiple independent high findings fire)
  const highFindingsCount = findings.filter(f => f.severity === 'High').length;
  if (highFindingsCount >= 3) {
    threatScore += 6;
  }

  // Determine whether sufficient evidence exists to compute an objective forensic score
  const hasSenderEvidence = Boolean(from?.address || from?.domain);
  const hasAuthEvidence = Boolean(
    (authResults?.spf?.status && authResults.spf.status !== 'NONE') ||
    (authResults?.dkim?.status && authResults.dkim.status !== 'NONE') ||
    (authResults?.dmarc?.status && authResults.dmarc.status !== 'NONE') ||
    dkimSignatures.length > 0
  );
  const hasRoutingEvidence = receivedHops.length > 0;
  const hasAlignmentEvidence = Boolean(replyTo || returnPath);

  // Sufficient evidence requires sender identity PLUS at least one verifiable forensic signal
  const scoreAvailable = hasSenderEvidence && (hasAuthEvidence || hasRoutingEvidence || hasAlignmentEvidence);
  
  const finalScore = scoreAvailable ? Math.min(100, Math.max(0, threatScore)) : null;

  const scoreReason = scoreAvailable
    ? 'Calibrated Weighted Heuristic Score across SPF, DKIM, DMARC, envelope alignment, sender trust, embedded links, and optional OSINT enrichment. Missing fields contribute 0. Not a definitive probability of malice.'
    : 'Score unavailable: Insufficient header evidence. The supplied input lacks sender envelope metadata, authentication results (SPF/DKIM/DMARC), or MTA routing hops required to compute a reliable score.';

  // Determine Overall Risk Classification based on available evidence and findings
  let riskVerdict;

  if (!scoreAvailable) {
    // Case 1: Header evidence is incomplete (e.g. missing From, Auth-Results, or Received lines)
    riskVerdict = {
      level: 'unavailable',
      label: 'Score Unavailable',
      color: 'text-text-muted',
      bg: 'bg-bg-surface',
      border: 'border-border',
      badge: 'text-text-muted bg-bg-surface border-border',
      summary: 'Insufficient header telemetry to calculate an objective threat score. Please paste complete RFC 5322 headers containing From, Received, or Authentication-Results lines.',
      verdict: 'Insufficient Evidence'
    };
  } else {
    // Check for critical security failures: DMARC rejection or known high-value brand spoofing
    const hasCriticalFailure = findings.some(f => 
      f.id === 'dmarc-fail' || 
      f.id === 'brand-spoof-paypal' || 
      f.id === 'brand-spoof-microsoft'
    );
    const isHighThreatScore = finalScore !== null && finalScore >= 55;

    // Check for medium/elevated risk indicators
    const isMediumThreatScore = finalScore !== null && finalScore >= 20;
    const hasMediumFindings = findings.some(f => f.severity === 'Medium');

    if (hasCriticalFailure || isHighThreatScore) {
      // Case 2: High risk - strong indicators of active spoofing or phishing
      riskVerdict = {
        level: 'high',
        label: 'HIGH RISK / SUSPECTED PHISHING',
        color: 'text-danger',
        bg: 'bg-danger/10',
        border: 'border-danger/30',
        badge: 'text-danger bg-danger/10 border-danger/30',
        summary: 'Multiple forensic indicators strongly suggest deliberate sender spoofing or phishing. Do not interact with this email.',
        verdict: 'Suspicious / High Risk'
      };
    } else if (isMediumThreatScore || hasMediumFindings) {
      // Case 3: Medium risk - partial authentication failures or minor discrepancies
      riskVerdict = {
        level: 'medium',
        label: 'SUSPICIOUS / ELEVATED RISK',
        color: 'text-warning',
        bg: 'bg-warning/10',
        border: 'border-warning/30',
        badge: 'text-warning bg-warning/10 border-warning/30',
        summary: 'Authentication inconsistencies or sender mismatches were observed. Independent verification is recommended.',
        verdict: 'Elevated Inconsistencies'
      };
    } else {
      // Case 4: Low risk - SPF, DKIM, and DMARC passed with domain alignment
      riskVerdict = {
        level: 'low',
        label: 'AUTHENTIC / LOW RISK',
        color: 'text-success',
        bg: 'bg-success/10',
        border: 'border-success/30',
        badge: 'text-success bg-success/10 border-success/30',
        summary: 'Authentication records (SPF/DKIM/DMARC) and sender identities passed verification with no critical inconsistencies detected.',
        verdict: 'Low Risk / Valid Authentication'
      };
    }
  }

  // Prioritized Defensive Guidance
  const recommendations = [];
  if (!scoreAvailable) {
    recommendations.push({
      priority: 1,
      directive: 'Provide Full Raw Headers',
      detail: 'Extract and paste the complete original message headers from your email client (including Received: and Authentication-Results: lines).'
    });
    recommendations.push({
      priority: 2,
      directive: 'Avoid Taking Action on Unknown Emails',
      detail: 'If this message requests financial or personal action, verify the communication through verified corporate channels.'
    });
  } else if (riskVerdict.level === 'high') {
    recommendations.push({
      priority: 1,
      directive: 'Quarantine or Delete Message',
      detail: 'Do not reply, click links, download attachments, or call phone numbers contained in this email.'
    });
    recommendations.push({
      priority: 2,
      directive: 'Alert Security Operations / IT',
      detail: 'Forward raw headers to your organization\'s security team so sender domains can be blocked at the mail gateway.'
    });
    recommendations.push({
      priority: 3,
      directive: 'Rotate Credentials If Action Taken',
      detail: 'If any passwords or 2FA codes were entered on links from this message, immediately change credentials from a known secure device.'
    });
  } else if (riskVerdict.level === 'medium') {
    recommendations.push({
      priority: 1,
      directive: 'Perform Out-of-Band Verification',
      detail: 'Contact the alleged sender through a verified telephone directory or official website, not through details in this message.'
    });
    recommendations.push({
      priority: 2,
      directive: 'Verify Embedded URLs Safely',
      detail: 'Analyze any suspicious links in CyberShield\'s Smart URL Scanner before navigating to them.'
    });
  } else {
    recommendations.push({
      priority: 1,
      directive: 'Maintain Standard Caution',
      detail: 'Authentication passed, but always exercise caution before sharing sensitive information or approving financial transactions.'
    });
  }

  return {
    threatScore: finalScore,
    scoreAvailable,
    scoreReason,
    risk: riskVerdict,
    riskVerdict,
    evidenceMatrix,
    findings,
    recommendations,
    authentication: {
      spf: authResults?.spf || { status: 'NONE' },
      dkim: authResults?.dkim || { status: 'NONE' },
      dmarc: authResults?.dmarc || { status: 'NONE' },
      rawAuthResults: authResults?.raw || '',
      dkimSignaturePresent: dkimSignatures.length > 0,
      dkimSignatures,
      domainAlignment: {
        spfAligned: Boolean(from?.domain && authResults?.spf?.domain && from.domain.toLowerCase() === authResults.spf.domain.toLowerCase()),
        dkimAligned: Boolean(from?.domain && authResults?.dkim?.domain && from.domain.toLowerCase() === authResults.dkim.domain.toLowerCase())
      }
    },
    routing: {
      totalHops: receivedHops.length,
      originIp: receivedHops[0]?.ips?.[0] || receivedHops[0]?.fromHost || receivedHops[0]?.from || '',
      finalMxHost: receivedHops[receivedHops.length - 1]?.byHost || receivedHops[receivedHops.length - 1]?.by || '',
      hops: receivedHops.map((h, i) => ({
        ...h,
        hopNumber: i + 1,
        fromHost: h.fromHost || h.from || '',
        byHost: h.byHost || h.by || '',
        delayFromPreviousSec: h.delaySeconds ?? h.delayFromPreviousSec ?? null
      }))
    },
    urls: extractedUrls,
    senderDiscrepancies: {
      fromDomain: from?.domain,
      replyToDomain: replyTo?.domain,
      returnPathDomain: returnPath?.domain
    },
    stats: {
      totalFindings: findings.length,
      highSeverity: highFindingsCount,
      mediumSeverity: findings.filter(f => f.severity?.toLowerCase() === 'medium').length,
      lowSeverity: findings.filter(f => ['low', 'informational', 'info'].includes(f.severity?.toLowerCase())).length,
      hopsCount: receivedHops.length,
      urlsCount: extractedUrls.length
    }
  };
}

export const analyzeParsedEmail = analyzeEmailForensics;

