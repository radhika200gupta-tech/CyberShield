const VT_BASE = 'https://www.virustotal.com/api/v3';
const DOMAIN_RE = /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;

export function parseTarget(raw) {
  const input = typeof raw === 'string' ? raw.trim() : '';
  if (!input) throw Object.assign(new Error('Please enter a domain or URL.'), { status: 400 });
  if (/^[a-z][a-z0-9+.-]*:/i.test(input)) {
    let url;
    try { url = new URL(input); } catch { throw Object.assign(new Error('Invalid URL format.'), { status: 400 }); }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') throw Object.assign(new Error(`Unsupported protocol: ${url.protocol}`), { status: 400 });
    if (!DOMAIN_RE.test(url.hostname)) throw Object.assign(new Error('Invalid URL hostname.'), { status: 400 });
    return { type: 'url', value: url.href };
  }
  const host = input.toLowerCase();
  if (DOMAIN_RE.test(host)) return { type: 'domain', value: host };
  if (input.includes('/')) return parseTarget(`https://${input}`);
  throw Object.assign(new Error('Enter a valid domain (e.g. example.com) or http/https URL.'), { status: 400 });
}

function normalizeVt(target, targetType, data) {
  const attr = data?.data?.attributes;
  if (!attr) return { found: false, target, targetType, provider: 'VirusTotal API v3', riskStatus: 'Unknown', stats: null, categories: [], findings: [], details: {}, checkedAt: new Date().toISOString() };
  const s = attr.last_analysis_stats || {}, mal = s.malicious || 0, sus = s.suspicious || 0, harm = s.harmless || 0, undet = s.undetected || 0, total = mal + sus + harm + undet;
  const riskStatus = mal > 0 ? 'Malicious' : sus > 0 ? 'Suspicious' : total > 0 ? 'Clean' : 'Unknown';
  const categories = [...new Set([...Object.values(attr.categories || {}), ...(attr.tags || [])])].slice(0, 6);
  const rank = { Malicious: 0, Suspicious: 1, Clean: 2 };
  const findings = Object.entries(attr.last_analysis_results || {}).filter(([, r]) => ['malicious', 'suspicious', 'harmless', 'undetected'].includes(r?.category))
    .map(([engine, r]) => ({ engine, status: r.category === 'malicious' ? 'Malicious' : r.category === 'suspicious' ? 'Suspicious' : 'Clean', category: r.result || r.category, source: engine }))
    .sort((a, b) => rank[a.status] - rank[b.status]).slice(0, 40);
  return { found: true, target, targetType, provider: 'VirusTotal API v3', riskStatus, stats: { malicious: mal, suspicious: sus, harmless: harm, undetected: undet, total }, categories, findings, details: { reputation: attr.reputation ?? null, registrar: attr.registrar || null, tld: attr.tld || null, finalUrl: attr.last_final_url || null }, checkedAt: attr.last_analysis_date ? new Date(attr.last_analysis_date * 1000).toISOString() : new Date().toISOString() };
}

export async function lookupThreat(rawTarget, { fetchFn = fetch, apiKey = process.env.VT_API_KEY, timeoutMs = 9000 } = {}) {
  const { type, value } = parseTarget(rawTarget);
  if (!apiKey) throw Object.assign(new Error('VirusTotal API key is not configured on the backend.'), { status: 503 });
  const endpoint = type === 'domain' ? `${VT_BASE}/domains/${encodeURIComponent(value)}` : `${VT_BASE}/urls/${Buffer.from(value).toString('base64url')}`;
  const controller = new AbortController(), timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchFn(endpoint, { headers: { 'x-apikey': apiKey, Accept: 'application/json' }, signal: controller.signal });
    if (res.status === 404) return normalizeVt(value, type, null);
    if (!res.ok) { const body = await res.json().catch(() => null); const msg = res.status === 401 || res.status === 403 ? `VirusTotal rejected API key (HTTP ${res.status}). Check VT_API_KEY in backend/.env.` : (body?.error?.message || `VirusTotal API returned HTTP ${res.status}`); throw Object.assign(new Error(msg), { status: res.status === 429 ? 429 : 502 }); }
    return normalizeVt(value, type, await res.json());
  } catch (err) {
    if (err.name === 'AbortError') throw Object.assign(new Error('Threat intelligence lookup timed out.'), { status: 504 });
    throw err.status ? err : Object.assign(new Error(err.message || 'Failed to reach VirusTotal API.'), { status: 502 });
  } finally { clearTimeout(timer); }
}
