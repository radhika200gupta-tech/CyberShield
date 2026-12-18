/**
 * Email Account Discovery & Exposure Intelligence Service
 * 
 * Performs ethical, explainable OSINT footprint discovery inspired by BehindTheEmail:
 * - RFC 5322 Email Syntax Validation & Structure Analysis
 * - Subaddressing / Plus-Tag Alias Detection (RFC 5233)
 * - Disposable / Burner Domain Detection
 * - Live Gravatar / Universal Avatar Hash Verification (Pure MD5)
 * - Live Public OpenPGP Keyserver Verification (keys.openpgp.org)
 * - Live Public GitHub Developer Profile Discovery (GitHub Search API)
 * - Domain Mail Infrastructure Classification (Google Workspace, M365, etc.)
 * - Guarded Platform Enumeration Indicators (LinkedIn, Spotify)
 * - Safe Breach Exposure Intelligence & HIBP API v3 Phase 3 Interface
 */

import { md5 } from '../utils/md5.js';
import { SAMPLE_DISCOVERY_SCENARIOS } from '../data/sampleEmailDiscoveryData.js';

// Common disposable / burner email domains
const DISPOSABLE_DOMAINS = new Set([
  'mailinator.com', 'guerrillamail.com', 'tempmail.com', '10minutemail.com',
  'sharklasers.com', 'throwawaymail.com', 'yopmail.com', 'trashmail.com',
  'fakeinbox.com', 'getairmail.com', 'dispostable.com', 'temp-mail.org',
  'fakemailgenerator.com', 'crazymailing.com', 'maildrop.cc', 'inboxkitten.com',
  'burnermail.io', 'mytemp.email', 'nada.ltd', 'emailondeck.com',
  'generator.email', 'mohmal.com', 'getnada.com', 'tempail.com'
]);

// Well-known consumer mail provider domains
const CONSUMER_PROVIDERS = {
  'gmail.com': { name: 'Google Gmail Consumer', type: 'google' },
  'googlemail.com': { name: 'Google Gmail Consumer', type: 'google' },
  'outlook.com': { name: 'Microsoft Outlook Consumer', type: 'microsoft' },
  'hotmail.com': { name: 'Microsoft Hotmail Consumer', type: 'microsoft' },
  'live.com': { name: 'Microsoft Live Consumer', type: 'microsoft' },
  'msn.com': { name: 'Microsoft MSN Consumer', type: 'microsoft' },
  'yahoo.com': { name: 'Yahoo Mail Consumer', type: 'yahoo' },
  'ymail.com': { name: 'Yahoo Mail Consumer', type: 'yahoo' },
  'aol.com': { name: 'AOL Mail Consumer', type: 'yahoo' },
  'proton.me': { name: 'Proton Mail (Encrypted)', type: 'proton' },
  'protonmail.com': { name: 'Proton Mail (Encrypted)', type: 'proton' },
  'icloud.com': { name: 'Apple iCloud Mail', type: 'apple' },
  'me.com': { name: 'Apple iCloud Mail', type: 'apple' },
  'mac.com': { name: 'Apple iCloud Mail', type: 'apple' },
  'fastmail.com': { name: 'Fastmail Consumer', type: 'fastmail' }
};

/**
 * Validate email address format against RFC 5322 basics
 */
export function validateEmailAddress(email) {
  if (!email || typeof email !== 'string') {
    return { valid: false, error: 'Email address cannot be empty.' };
  }

  const trimmed = email.trim();
  if (!trimmed) {
    return { valid: false, error: 'Email address cannot be empty.' };
  }

  if (trimmed.length > 254) {
    return { valid: false, error: 'Email address exceeds maximum permitted length (254 characters).' };
  }

  // RFC 5322 compatible regex
  const emailRegex = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;
  if (!emailRegex.test(trimmed)) {
    return { valid: false, error: 'Please enter a valid email address (e.g. user@example.com).' };
  }

  const parts = trimmed.split('@');
  if (parts.length !== 2 || !parts[1].includes('.')) {
    return { valid: false, error: 'Email must contain a valid domain with a top-level extension.' };
  }

  return { valid: true, email: trimmed.toLowerCase(), domain: parts[1].toLowerCase() };
}

/**
 * BehindTheEmail-inspired Email Syntax & Structure Analysis
 * Identifies subaddressing / plus-tags (RFC 5233), local part lengths, and IDN/punycode
 */
export function analyzeEmailStructure(email) {
  if (!email) return null;
  const clean = email.trim().toLowerCase();
  const [localPart, domain] = clean.split('@');

  // Subaddressing / plus-tag check (RFC 5233)
  const plusIndex = localPart ? localPart.indexOf('+') : -1;
  const hasSubaddress = plusIndex !== -1;
  const baseLocalPart = hasSubaddress ? localPart.slice(0, plusIndex) : localPart;
  const subaddressTag = hasSubaddress ? localPart.slice(plusIndex + 1) : null;
  const baseEmail = hasSubaddress ? `${baseLocalPart}@${domain}` : clean;

  // Domain TLD
  const domainParts = domain ? domain.split('.') : [];
  const tld = domainParts.length > 1 ? `.${domainParts.slice(1).join('.')}` : '';

  // Non-ASCII or Punycode indicator
  const isPunycode = domain ? domain.startsWith('xn--') || /[^\u0020-\u007E]/.test(clean) : false;

  return {
    email: clean,
    localPart,
    domain,
    hasSubaddress,
    baseLocalPart,
    subaddressTag,
    baseEmail,
    tld,
    isPunycode,
    length: clean.length,
    localPartLength: localPart ? localPart.length : 0
  };
}

/**
 * Analyze domain characteristics: disposable check, provider classification
 */
export function analyzeEmailDomain(domain) {
  if (!domain) return null;

  const cleanDomain = domain.toLowerCase().trim();
  const isDisposable = DISPOSABLE_DOMAINS.has(cleanDomain);
  const consumer = CONSUMER_PROVIDERS[cleanDomain];

  if (isDisposable) {
    return {
      domain: cleanDomain,
      isDisposable: true,
      providerType: 'disposable',
      providerName: 'Disposable / Burner Email Service',
      mxDescription: 'Domain is cataloged on active disposable email blocklists.',
      riskWarning: 'Disposable email addresses are anonymous, short-lived, and frequently used to evade identification or conduct unauthorized testing.'
    };
  }

  if (consumer) {
    return {
      domain: cleanDomain,
      isDisposable: false,
      providerType: consumer.type,
      providerName: consumer.name,
      mxDescription: `Consumer public mailbox ecosystem operated by ${consumer.name}.`
    };
  }

  // Custom corporate / institutional domain
  return {
    domain: cleanDomain,
    isDisposable: false,
    providerType: 'corporate',
    providerName: 'Custom Enterprise / Institutional Domain',
    mxDescription: `Privately hosted or federated business domain (${cleanDomain}).`
  };
}

/**
 * Build URL-encoded public investigation links and fallbacks for a target sender.
 * Never invents handles or builds broken URLs from empty values.
 */
export function buildSenderLookupLinks(email = '', domain = '', senderName = '') {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const hasValidAt = cleanEmail.includes('@') && !cleanEmail.startsWith('@') && !cleanEmail.endsWith('@');
  const extractedLocal = hasValidAt ? cleanEmail.split('@')[0].trim() : '';
  const extractedDomain = hasValidAt ? cleanEmail.split('@')[1].trim() : '';
  const cleanDomain = String(domain || extractedDomain).trim().toLowerCase();
  const cleanSenderName = String(senderName || '').trim().replace(/^["']|["']$/g, '');

  const encodedEmail = cleanEmail ? encodeURIComponent(cleanEmail) : '';
  const encodedDomain = cleanDomain ? encodeURIComponent(cleanDomain) : '';
  const emailHash = cleanEmail ? md5(cleanEmail) : '';
  const peopleQuery = cleanSenderName || (hasValidAt ? cleanEmail : '');
  const spotifyQuery = cleanSenderName || extractedLocal || (cleanEmail || '');

  return {
    gravatarProfile: emailHash ? `https://gravatar.com/${emailHash}` : null,
    gravatarVerify: encodedEmail ? `https://gravatar.com/site/check/${encodedEmail}` : null,
    openpgpSearch: encodedEmail ? `https://keys.openpgp.org/search?q=${encodedEmail}` : null,
    openpgpHome: 'https://keys.openpgp.org/',
    githubUserSearch: encodedEmail ? `https://github.com/search?q=${encodedEmail}&type=users` : null,
    githubNameSearch: cleanSenderName
      ? `https://github.com/search?q=${encodeURIComponent(cleanSenderName)}&type=users`
      : null,
    whoisCom: encodedDomain ? `https://www.whois.com/whois/${encodedDomain}` : null,
    whoisIcann: encodedDomain ? `https://lookup.icann.org/en/lookup?name=${encodedDomain}` : null,
    mxToolbox: encodedDomain ? `https://mxtoolbox.com/SuperTool.aspx?action=mx%3a${encodedDomain}` : null,
    googleDigMx: encodedDomain ? `https://toolbox.googleapps.com/apps/dig/#MX/${encodedDomain}` : null,
    googleDigTxt: encodedDomain ? `https://toolbox.googleapps.com/apps/dig/#TXT/${encodedDomain}` : null,
    linkedinPeopleSearch: peopleQuery
      ? `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(peopleQuery)}`
      : null,
    linkedinWebFallback: peopleQuery
      ? `https://duckduckgo.com/?q=${encodeURIComponent(`"${peopleQuery}" site:linkedin.com`)}`
      : null,
    spotifySearch: spotifyQuery
      ? `https://open.spotify.com/search/${encodeURIComponent(spotifyQuery)}`
      : null,
    spotifyWebFallback: spotifyQuery
      ? `https://duckduckgo.com/?q=${encodeURIComponent(`"${spotifyQuery}" site:open.spotify.com`)}`
      : null,
    webMentionSearch: encodedEmail
      ? `https://duckduckgo.com/?q=${encodeURIComponent(`"${cleanEmail}"`)}`
      : null,
  };
}

/**
 * Perform a live check for a Gravatar public avatar
 * Loads the avatar image with d=404 client-side
 */
export async function checkGravatarAvatar(email) {
  const cleanEmail = email.trim().toLowerCase();
  const emailHash = md5(cleanEmail);
  const avatarUrl = `https://www.gravatar.com/avatar/${emailHash}?d=404&s=120`;
  const links = buildSenderLookupLinks(cleanEmail);

  return new Promise((resolve) => {
    if (typeof Image === 'undefined') {
      resolve({
        status: 'UNKNOWN',
        evidence: 'Image element constructor not available in non-browser environment',
        hash: emailHash,
        profileUrl: links.gravatarVerify,
        sourceType: 'unavailable'
      });
      return;
    }

    // Timeout safeguard after 3.5 seconds
    const timeout = setTimeout(() => {
      resolve({
        status: 'UNKNOWN',
        evidence: 'Gravatar avatar check timed out or network blocked request',
        hash: emailHash,
        profileUrl: links.gravatarVerify,
        sourceType: 'live_api'
      });
    }, 3500);

    const img = new Image();
    img.onload = () => {
      clearTimeout(timeout);
      resolve({
        status: 'CONFIRMED',
        evidence: 'Public avatar confirmed on Gravatar hash registry (HTTP 200 image loaded)',
        avatarUrl,
        hash: emailHash,
        profileUrl: links.gravatarProfile,
        fallbackUrl: links.gravatarVerify,
        sourceType: 'live_api'
      });
    };

    img.onerror = () => {
      clearTimeout(timeout);
      resolve({
        status: 'NO_MATCH',
        evidence: 'No public avatar registered on Gravatar for this email hash (HTTP 404 response)',
        hash: emailHash,
        profileUrl: links.gravatarVerify,
        sourceType: 'live_api'
      });
    };

    img.src = avatarUrl;
  });
}

/**
 * Perform live check on OpenPGP public key directory (keys.openpgp.org)
 * Strictly follows official lookup requirements:
 * - 200 OK -> CONFIRMED (active verified public key)
 * - 404 Not Found -> NO_MATCH (No Match Reported)
 * - Network/CORS failure -> UNAVAILABLE
 */
function createLinkedAbortController(externalSignal, timeoutMs = 3500) {
  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    cleanup: () => {
      clearTimeout(timeoutId);
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onExternalAbort);
      }
    }
  };
}

export async function checkOpenPgpKey(email, options = {}) {
  const cleanEmail = email.trim().toLowerCase();
  const searchUrl = `https://keys.openpgp.org/search?q=${encodeURIComponent(cleanEmail)}`;
  const { signal, cleanup } = createLinkedAbortController(options.signal, 3500);

  try {
    const url = `https://keys.openpgp.org/vks/v1/by-email/${encodeURIComponent(cleanEmail)}`;
    const response = await fetch(url, {
      method: 'GET',
      headers: { 'Accept': 'application/json' },
      signal
    });

    if (response.status === 200) {
      return {
        status: 'CONFIRMED',
        evidence: 'Active OpenPGP cryptographic public key confirmed on keys.openpgp.org directory',
        profileUrl: searchUrl,
        sourceType: 'live_api',
        explanation: 'The keys.openpgp.org registry requires email confirmation before associating a cryptographic key with an email address.',
        limitations: 'Confirms that the key owner verified email control with the registry. Does not indicate recent mailbox activity or key usage frequency.'
      };
    } else if (response.status === 404) {
      return {
        status: 'NO_MATCH',
        evidence: 'No public key listed in keys.openpgp.org for this email address (HTTP 404 response)',
        profileUrl: searchUrl,
        sourceType: 'live_api',
        explanation: 'No public OpenPGP key is registered for this email address in the keys.openpgp.org directory.',
        limitations: 'The user may not utilize PGP encryption, or may publish their key on alternate or internal keyservers.'
      };
    } else {
      return {
        status: 'UNKNOWN',
        evidence: `Keyserver returned HTTP status ${response.status}`,
        profileUrl: searchUrl,
        sourceType: 'live_api',
        explanation: 'Unable to conclude registry status due to unexpected keyserver response.',
        limitations: 'Anomalous registry response code.'
      };
    }
  } catch (err) {
    if (options.signal?.aborted) {
      throw err;
    }
    // Network or CORS limitation
    return {
      status: 'UNAVAILABLE',
      evidence: 'Direct browser query to keys.openpgp.org timed out or was blocked by network policy',
      profileUrl: searchUrl,
      sourceType: 'unavailable',
      explanation: 'Public keyserver query could not be completed directly from this browser session.',
      limitations: 'A failed network connection does not indicate that no public key exists.'
    };
  } finally {
    cleanup();
  }
}

/**
 * Perform live check on GitHub Public Developer Search API
 * Discovers whether a public GitHub profile exposes or references this email address.
 * Gracefully handles unauthenticated rate limiting (10 req/min).
 */
export async function checkGitHubPublicProfile(email, options = {}) {
  const cleanEmail = email.trim().toLowerCase();
  const searchUrl = `https://github.com/search?q=${encodeURIComponent(cleanEmail)}&type=users`;
  const { signal, cleanup } = createLinkedAbortController(options.signal, 3500);

  try {
    const url = `https://api.github.com/search/users?q=${encodeURIComponent(cleanEmail)}+in:email`;
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Accept': 'application/vnd.github.v3+json'
      },
      signal
    });

    if (response.status === 200) {
      const data = await response.json();
      if (data && data.total_count > 0 && Array.isArray(data.items) && data.items.length > 0) {
        const topUser = data.items[0];
        return {
          status: 'POSSIBLE_MATCH',
          evidence: `Public GitHub profile found matching email query: @${topUser.login} (ID: ${topUser.id})`,
          profileUrl: topUser.html_url,
          avatarUrl: topUser.avatar_url,
          username: topUser.login,
          sourceType: 'live_api',
          explanation: `A public GitHub account (@${topUser.login}) was discovered with this email referenced in public profile metadata.`,
          limitations: 'Public search matches public profile metadata. A matching reference suggests association but does not guarantee the account is actively controlled.'
        };
      } else {
        return {
          status: 'NO_MATCH',
          evidence: `GitHub user search returned 0 public profiles for query "${cleanEmail} in:email"`,
          profileUrl: searchUrl,
          sourceType: 'live_api',
          explanation: 'No public GitHub profiles listing this email address were found in the public user directory.',
          limitations: 'Users who keep their email address private or utilize GitHub no-reply privacy emails will not appear in public email searches.'
        };
      }
    } else if (response.status === 403 || response.status === 429) {
      return {
        status: 'UNKNOWN',
        evidence: `GitHub search API unauthenticated rate limit reached (HTTP ${response.status})`,
        profileUrl: searchUrl,
        sourceType: 'live_api',
        explanation: 'GitHub limits unauthenticated searches to 10 requests per minute to prevent user scraping.',
        limitations: 'Public search could not be completed without an authenticated personal access token.'
      };
    } else {
      return {
        status: 'UNKNOWN',
        evidence: `GitHub API returned HTTP status ${response.status}`,
        profileUrl: searchUrl,
        sourceType: 'live_api',
        explanation: 'GitHub public user search was unable to return definitive results.',
        limitations: 'Platform API status check inconclusive.'
      };
    }
  } catch (err) {
    if (options.signal?.aborted) {
      throw err;
    }
    return {
      status: 'UNAVAILABLE',
      evidence: 'GitHub search API query could not be completed from browser session',
      profileUrl: searchUrl,
      sourceType: 'unavailable',
      explanation: 'Browser network policy or connection timeout prevented live GitHub search.',
      limitations: 'Client-side connectivity limitation.'
    };
  } finally {
    cleanup();
  }
}

/**
 * Execute Full Account Discovery Investigation
 * Combines live checks, structure analysis, domain heuristics, rate-limit indicators, and exposure summary.
 */
export async function discoverEmailFootprint(inputEmail, options = {}) {
  const { isSample = false, sampleId = null, senderName = '', onProgress = () => {}, signal = null } = options;

  // 1. If sample scenario is selected, load curated demonstration data
  if (isSample && sampleId) {
    onProgress('Loading demonstration scenario telemetry...');
    await new Promise(r => setTimeout(r, 350));
    
    const sample = SAMPLE_DISCOVERY_SCENARIOS.find(s => s.id === sampleId) || SAMPLE_DISCOVERY_SCENARIOS[0];
    
    onProgress('Synthesizing evidence and platform status indicators...');
    await new Promise(r => setTimeout(r, 250));

    // Ensure sample services are explicitly marked as demo results
    const markedServices = (sample.services || []).map(svc => ({
      ...svc,
      sourceType: svc.sourceType || 'demo'
    }));

    return {
      email: sample.email,
      timestamp: new Date().toISOString(),
      isSample: true,
      sampleScenarioTitle: sample.title,
      emailIntelligence: sample.emailIntelligence || analyzeEmailStructure(sample.email),
      domainInfo: sample.domainInfo,
      services: markedServices,
      publicProfiles: sample.publicProfiles,
      exposure: sample.exposure,
      counts: {
        confirmed: markedServices.filter(s => s.status === 'CONFIRMED').length,
        possible: markedServices.filter(s => s.status === 'POSSIBLE_MATCH').length,
        noMatch: markedServices.filter(s => s.status === 'NO_MATCH').length,
        unknown: markedServices.filter(s => s.status === 'UNKNOWN' || s.status === 'INCONCLUSIVE').length,
        unavailable: markedServices.filter(s => s.status === 'UNAVAILABLE').length
      }
    };
  }

  // 2. Validate input email
  const validation = validateEmailAddress(inputEmail);
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  const { email, domain } = validation;

  // 3. Stage 1: BehindTheEmail Structure & Subaddressing Analysis
  onProgress('Validating RFC 5322 syntax & analyzing domain infrastructure...');
  const emailIntelligence = analyzeEmailStructure(email);
  const domainInfo = analyzeEmailDomain(domain);

  // 4. Concurrent Live Checks: Gravatar, OpenPGP Keyserver, and GitHub Search API
  onProgress('Querying Gravatar, OpenPGP, and GitHub public registries...');
  const [gravatarResult, pgpResult, githubResult] = await Promise.all([
    checkGravatarAvatar(email),
    checkOpenPgpKey(email, { signal }),
    checkGitHubPublicProfile(email, { signal })
  ]);

  if (signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }

  onProgress('Evaluating platform rate limits & service footprint indicators...');

  const services = [];

  const senderLinks = buildSenderLookupLinks(email, domain, senderName);

  // Service 1: Gravatar / WordPress.com
  services.push({
    id: 'gravatar',
    name: 'Gravatar / WordPress.com',
    category: 'Identity & Avatars',
    status: gravatarResult.status,
    evidence: gravatarResult.evidence,
    timestamp: 'Live Query',
    avatarUrl: gravatarResult.avatarUrl,
    profileUrl: gravatarResult.profileUrl,
    fallbackUrl: senderLinks.gravatarVerify,
    actionLabel: gravatarResult.status === 'CONFIRMED' ? 'View Gravatar Profile' : 'Gravatar Email Check',
    fallbackLabel: gravatarResult.status === 'CONFIRMED' ? 'Email Check' : null,
    sourceType: gravatarResult.sourceType,
    explanation:
      gravatarResult.status === 'CONFIRMED'
        ? 'Gravatar stores public avatars indexed by MD5 email hashes. A live HTTP 200 image response confirms an active account exists.'
        : 'No public avatar matched the computed MD5 hash. Opening Gravatar lets you verify manually by email without hitting a 404 profile page.',
    limitations: 'Gravatar confirms account registration, but does not provide account activity or password security status.'
  });

  // Service 2: OpenPGP Public Key Registry (Strictly named per requirement 3.B)
  services.push({
    id: 'openpgp',
    name: 'OpenPGP Public Key Registry',
    category: 'Cryptographic Registries',
    status: pgpResult.status,
    evidence: pgpResult.evidence,
    timestamp: 'Live Query',
    profileUrl: pgpResult.profileUrl,
    fallbackUrl: senderLinks.openpgpHome,
    actionLabel: 'OpenPGP Key Search',
    fallbackLabel: 'Keyserver Home',
    sourceType: pgpResult.sourceType,
    explanation: pgpResult.explanation,
    limitations: pgpResult.limitations
  });

  // Service 3: GitHub Developer Platform (Live query result; never fabricates /username)
  const hasVerifiedGitHubProfile =
    githubResult.status === 'POSSIBLE_MATCH' && Boolean(githubResult.username && githubResult.profileUrl);
  services.push({
    id: 'github',
    name: 'GitHub Developer Platform',
    category: 'Developer Platforms',
    status: githubResult.status,
    evidence: githubResult.evidence,
    timestamp: 'Live Query',
    avatarUrl: githubResult.avatarUrl,
    profileUrl: hasVerifiedGitHubProfile ? githubResult.profileUrl : senderLinks.githubUserSearch,
    fallbackUrl: hasVerifiedGitHubProfile ? senderLinks.githubUserSearch : senderLinks.githubNameSearch,
    actionLabel: hasVerifiedGitHubProfile ? 'View GitHub Match' : 'GitHub User Search',
    fallbackLabel: hasVerifiedGitHubProfile
      ? 'GitHub Search'
      : senderLinks.githubNameSearch
      ? 'Search by Name'
      : null,
    sourceType: githubResult.sourceType,
    explanation: githubResult.explanation,
    limitations: githubResult.limitations
  });

  // Service 4: Email Syntax & Domain Federation (WHOIS Lookup)
  services.push({
    id: 'email-structure',
    name: 'Email Syntax & Domain Federation',
    category: 'Structure & Federation',
    status: 'CONFIRMED',
    evidence: emailIntelligence.hasSubaddress
      ? `Subaddressed alias detected: tag "+${emailIntelligence.subaddressTag}", base mailbox "${emailIntelligence.baseEmail}"`
      : `RFC 5322 compliant syntax on domain "${domain}" (${domainInfo.providerName})`,
    timestamp: 'Local Analysis',
    profileUrl: senderLinks.whoisCom,
    fallbackUrl: senderLinks.whoisIcann,
    actionLabel: 'WHOIS Domain Lookup',
    fallbackLabel: 'ICANN Lookup',
    sourceType: 'local_analysis',
    explanation: emailIntelligence.hasSubaddress
      ? `Uses RFC 5233 subaddressing (+${emailIntelligence.subaddressTag}). Emails route to ${emailIntelligence.baseEmail}.`
      : `Domain routes through ${domainInfo.providerName}. Standard canonical email structure.`,
    limitations: 'Valid syntax and routing configuration confirm structure, but do not guarantee individual recipient mailbox acceptance.'
  });

  // Service 5: Google / Google Workspace (Local consumer-domain heuristic — no browser DNS MX query)
  if (domainInfo.providerType === 'google') {
    services.push({
      id: 'google',
      name: 'Google / Gmail Ecosystem',
      category: 'Consumer & Workspace',
      status: 'POSSIBLE_MATCH',
      evidence: `Domain "${domain}" matches known Google consumer mail domain list (heuristic only; no live DNS/MX query performed)`,
      timestamp: 'Domain Heuristic',
      profileUrl: senderLinks.googleDigMx,
      fallbackUrl: senderLinks.mxToolbox,
      actionLabel: 'Google Dig MX',
      fallbackLabel: 'MXToolbox',
      sourceType: 'local_analysis',
      explanation: 'Domain matches Google consumer mail routing heuristics locally. No live DNS MX or mailbox check was executed.',
      limitations: 'Google does not expose an unauthenticated API to confirm whether an individual consumer or workspace mailbox exists or is active.'
    });
  } else {
    services.push({
      id: 'google',
      name: 'Google / Gmail Ecosystem',
      category: 'Consumer & Workspace',
      status: 'UNKNOWN',
      evidence: `Domain "${domain}" is not on the local Google consumer domain list; live MX lookup requires a DNS resolver`,
      timestamp: 'Not Checked',
      profileUrl: senderLinks.googleDigMx,
      fallbackUrl: senderLinks.mxToolbox,
      actionLabel: 'Google Dig MX',
      fallbackLabel: 'MXToolbox',
      sourceType: 'local_analysis',
      explanation: 'Custom and enterprise domains can host mail on Google Workspace without matching consumer domain names. DNS MX routing was not queried in-browser.',
      limitations: 'Browser-side lookup cannot query DNS MX records directly; this status is inconclusive rather than negative.'
    });
  }

  // Service 6: Microsoft 365 / Entra ID (Local consumer-domain heuristic — no browser DNS MX query)
  if (domainInfo.providerType === 'microsoft') {
    services.push({
      id: 'microsoft',
      name: 'Microsoft 365 / Entra ID',
      category: 'Enterprise Productivity',
      status: 'POSSIBLE_MATCH',
      evidence: `Domain "${domain}" matches known Microsoft consumer mail domain list (heuristic only; no live DNS/MX or tenant query performed)`,
      timestamp: 'Domain Heuristic',
      profileUrl: senderLinks.mxToolbox,
      fallbackUrl: senderLinks.googleDigTxt,
      actionLabel: 'MXToolbox Lookup',
      fallbackLabel: 'Google Dig TXT',
      sourceType: 'local_analysis',
      explanation: 'Domain matches Microsoft consumer mail heuristics locally (Outlook/Hotmail/Live/MSN). This does not verify an enterprise Microsoft 365 tenant or active mailbox.',
      limitations: 'Proves consumer domain match only. Individual mailbox status and enterprise tenant federation require authenticated DNS/directory queries.'
    });
  } else {
    services.push({
      id: 'microsoft',
      name: 'Microsoft 365 / Entra ID',
      category: 'Enterprise Productivity',
      status: 'UNKNOWN',
      evidence: `Domain "${domain}" is not on the local Microsoft consumer domain list; Microsoft 365 tenant/MX routing was not queried`,
      timestamp: 'Not Checked',
      profileUrl: senderLinks.mxToolbox,
      fallbackUrl: senderLinks.googleDigTxt,
      actionLabel: 'MXToolbox Lookup',
      fallbackLabel: 'Google Dig TXT',
      sourceType: 'local_analysis',
      explanation: 'Custom domains may still use Microsoft 365 / Exchange Online. Because browser-side checks do not run DNS MX queries, tenant status is inconclusive.',
      limitations: 'A custom domain or personal consumer Microsoft account cannot be ruled out without live DNS or authenticated directory lookup.'
    });
  }

  // Service 7: LinkedIn Professional Network (People Search + Web Search Fallback; Login Required)
  services.push({
    id: 'linkedin',
    name: 'LinkedIn Professional Network',
    category: 'Professional Networks',
    status: 'UNAVAILABLE',
    evidence: 'Direct automated lookup restricted; manual people search requires LinkedIn sign-in',
    timestamp: 'Login Required',
    profileUrl: senderLinks.linkedinPeopleSearch,
    fallbackUrl: senderLinks.linkedinWebFallback,
    actionLabel: 'LinkedIn People Search',
    fallbackLabel: 'Web Search Fallback',
    requiresLogin: true,
    requiresManualVerification: true,
    sourceType: 'unavailable',
    explanation:
      'LinkedIn restricts unauthenticated profile discovery and redirects people search through a login wall. Opening search results does not confirm an account exists.',
    limitations: 'Requires manual LinkedIn authentication or reviewing the public search fallback.'
  });

  // Service 8: Spotify Media (Guarded; Manual Search Only)
  services.push({
    id: 'spotify',
    name: 'Spotify Media',
    category: 'Entertainment & Media',
    status: 'UNAVAILABLE',
    evidence: 'Direct email account enumeration restricted by platform defenses',
    timestamp: 'Manual Search Only',
    profileUrl: senderLinks.spotifySearch,
    fallbackUrl: senderLinks.spotifyWebFallback,
    actionLabel: 'Spotify Web Search',
    fallbackLabel: 'Web Search Fallback',
    requiresManualVerification: true,
    sourceType: 'unavailable',
    explanation:
      'Spotify does not verify email addresses publicly. Web search uses sender display name or local-part keywords and does not prove email ownership.',
    limitations: 'Public keyword matches do not verify an account is tied to the target email address.'
  });

  // Aggregate Public Profiles collection
  const publicProfiles = [];

  // Gravatar Profile
  if (gravatarResult.status === 'CONFIRMED' && gravatarResult.avatarUrl) {
    publicProfiles.push({
      source: 'Gravatar Public Registry',
      displayName: `Gravatar User (${email.split('@')[0]})`,
      avatarUrl: gravatarResult.avatarUrl,
      verified: true,
      type: 'Universal Avatar Image',
      details: 'Active public avatar confirmed on Automattic / Gravatar hash registry.',
      url: gravatarResult.profileUrl
    });
  }

  // OpenPGP Key Profile
  if (pgpResult.status === 'CONFIRMED') {
    publicProfiles.push({
      source: 'OpenPGP Key Directory',
      displayName: `Verified Keyholder (${email})`,
      verified: true,
      type: 'Cryptographic Public Key',
      details: 'Active email-verified public key published on keys.openpgp.org.',
      url: pgpResult.profileUrl
    });
  }

  // GitHub User Profile
  if (githubResult.status === 'POSSIBLE_MATCH' && githubResult.username) {
    publicProfiles.push({
      source: 'GitHub Developer Platform',
      displayName: `@${githubResult.username} (Public Developer)`,
      avatarUrl: githubResult.avatarUrl,
      verified: false,
      type: 'Developer Profile Reference',
      details: `Public user matching "${email}" discovered on GitHub.`,
      url: githubResult.profileUrl
    });
  }

  // Exposure Intelligence (Default unconfigured state as required in Section 3.C)
  const exposure = {
    status: 'UNAVAILABLE',
    provider: 'No Provider Configured',
    lastCheck: null,
    summary: 'Exposure checks unavailable — no provider configured.',
    notice: 'An authorized breach-monitoring provider (such as Have I Been Pwned API v3) is required for live exposure checks. CyberShield adheres to strict privacy ethics and does not query third-party breach dumps without verified authorized credentials.',
    hibpSpec: {
      endpoint: 'GET https://haveibeenpwned.com/api/v3/breachedaccount/{account}?truncateResponse=false',
      header: 'hibp-api-key: <32-character-api-key>',
      userAgent: 'Mandatory descriptive application string per HIBP ToS',
      rateLimit: '600 to 100,000 requests/minute (subject to paid plan; HTTP 429 with Retry-After)',
      architectureNote: 'In client-side Phase 2, direct queries are omitted to protect API secrets and honor browser CORS boundaries. Phase 3 will introduce an authenticated backend proxy.'
    },
    records: []
  };

  return {
    email,
    timestamp: new Date().toISOString(),
    isSample: false,
    sampleScenarioTitle: null,
    emailIntelligence,
    domainInfo,
    services,
    publicProfiles,
    exposure,
    counts: {
      confirmed: services.filter(s => s.status === 'CONFIRMED').length,
      possible: services.filter(s => s.status === 'POSSIBLE_MATCH').length,
      noMatch: services.filter(s => s.status === 'NO_MATCH').length,
      unknown: services.filter(s => s.status === 'UNKNOWN' || s.status === 'INCONCLUSIVE').length,
      unavailable: services.filter(s => s.status === 'UNAVAILABLE').length
    }
  };
}
