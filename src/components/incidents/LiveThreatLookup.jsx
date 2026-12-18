import { useState, useEffect, useMemo } from 'react';
import { FiSearch, FiAlertCircle, FiAlertTriangle, FiDatabase, FiTag, FiClock, FiPlus, FiBookmark, FiCheck, FiCrosshair } from 'react-icons/fi';
import Button from '../common/Button';
import { WORLD_MAP_PATH } from '../common/WorldMapData';

const API_BASE = import.meta.env.VITE_API_URL || '';
const FILTERS = ['All', 'Malicious', 'Suspicious', 'Clean'];
const PILL = { Malicious: 'text-rose-400 bg-rose-500/15 border-rose-500/35', Suspicious: 'text-amber-300 bg-amber-500/15 border-amber-500/35', Clean: 'text-[#24D8C5] bg-[#24D8C5]/15 border-[#24D8C5]/35', Unknown: 'text-[#71869B] bg-[#0d1622] border-[#1B2B38]' };
const BADGES = { connected: ['API Connected', 'text-[#20C997] border-[#164e3f] bg-[#0a231f]', 'bg-[#20C997]'], 'no-key': ['API Key Missing', 'text-amber-300 border-amber-500/35 bg-amber-500/10', 'bg-amber-400'], checking: ['Checking API...', 'text-[#71869B] border-[#1B2B38] bg-[#070b12]', 'bg-[#71869B]'], offline: ['API Unavailable', 'text-rose-400 border-rose-500/35 bg-rose-500/10', 'bg-rose-400'] };
const GLOBE_NODES = [[92, 86], [136, 76], [164, 96], [110, 148], [182, 134]];
const GLOBE_ARCS = ['M92,86 Q114,58 136,76', 'M92,86 Q128,62 164,96', 'M136,76 Q152,80 164,96', 'M92,86 Q96,118 110,148', 'M136,76 Q162,102 182,134'];

export default function LiveThreatLookup({ inv, onSaveEvidence, onAddTimeline }) {
  const [query, setQuery] = useState(''), [filter, setFilter] = useState('All'), [loading, setLoading] = useState(false), [error, setError] = useState(''), [result, setResult] = useState(null), [apiState, setApiState] = useState('checking');

  useEffect(() => {
    let on = true;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    fetch(`${API_BASE}/api/health`, { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => {
        if (on) setApiState(d?.ok && d?.apiConfigured ? 'connected' : d?.ok ? 'no-key' : 'offline');
      })
      .catch(() => {
        if (on) setApiState('offline');
      })
      .finally(() => clearTimeout(timer));
    return () => {
      on = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, []);

  const filtered = useMemo(() => (!result?.findings ? [] : filter === 'All' ? result.findings : result.findings.filter((f) => f.status === filter)), [result, filter]);
  const evSaved = Boolean(result && inv?.evidence?.some((e) => e.source === result.provider && e.title?.toLowerCase() === result.target?.toLowerCase()));
  const tlSaved = Boolean(result && inv?.timeline?.some((t) => t.title === `Threat lookup: ${result.target}` && t.description?.includes(result.provider)));

  const handleAnalyze = async (e) => {
    if (e) e.preventDefault();
    const target = query.trim();
    if (!target) { setError('Please enter a domain or URL to analyze.'); return; }
    if (loading) return;
    setError(''); setLoading(true);
    const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 12000);
    try {
      const res = await fetch(`${API_BASE}/api/threat-lookup`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ target }), signal: controller.signal });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || (res.status === 502 ? 'Backend server unreachable (HTTP 502). Start it with "npm run server".' : `Request failed (HTTP ${res.status})`));
      setResult(data); setFilter('All');
    } catch (err) {
      setResult(null); setError(err.name === 'AbortError' ? 'Lookup timed out after 12s — if using a sleeping free-tier backend, please retry in a few seconds.' : (err.message || 'Unable to reach threat intelligence backend.'));
    } finally { clearTimeout(timer); setLoading(false); }
  };

  const handleSaveEv = () => {
    if (!result || evSaved || !onSaveEvidence) return;
    const summary = result.stats ? `${result.stats.malicious} malicious, ${result.stats.suspicious} suspicious of ${result.stats.total} engines` : 'No prior records';
    onSaveEvidence({ id: `ev-vt-${Date.now()}`, title: result.target, type: 'URL', source: result.provider, description: `${result.riskStatus} verdict (${summary}).`, relevance: result.riskStatus === 'Malicious' ? 'High' : result.riskStatus === 'Suspicious' ? 'Medium' : 'Low', timestamp: new Date(result.checkedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) });
  };

  const handleAddTl = () => {
  if (!result || tlSaved || !onAddTimeline) return;

  const summary = result.stats
    ? `${result.stats.malicious}/${result.stats.total} malicious`
    : 'No records';

  onAddTimeline({
    id: `tl-vt-${Date.now()}`,
    title: `Threat lookup: ${result.target}`,
    type: 'Detection',
    description: `${result.provider} outcome: ${result.riskStatus} (${summary}).`,
    timestamp: new Date().toISOString()
  });
};

  const [badgeLabel, badgeCls, dotCls] = BADGES[apiState];
  const statusTone = result ? (PILL[result.riskStatus] || PILL.Unknown) : 'text-[#71869B] bg-[#0d1622] border-[#1B2B38]';
  const cards = [
    ['RISK STATUS', result ? result.riskStatus : '—', FiAlertCircle, true, result ? statusTone : 'text-[#71869B] bg-[#0d1622] border-[#1B2B38]'],
    ['DETECTION SUMMARY', result ? (result.stats ? `${result.stats.malicious + result.stats.suspicious} / ${result.stats.total} flagged` : 'Not available') : '—', FiAlertTriangle, true, result?.stats?.malicious ? 'text-rose-400 bg-rose-500/10 border-rose-500/30' : 'text-[#71869B] bg-[#0d1622] border-[#1B2B38]'],
    ['PRIMARY SOURCE', result ? result.provider : 'VirusTotal API v3', FiDatabase, false, 'text-[#71869B]'],
    ['CATEGORIES', result ? (result.categories?.length ? result.categories.slice(0, 3).join(', ') : 'Not available') : '—', FiTag, false, 'text-[#71869B]'],
    ['CHECKED AT', result?.checkedAt ? new Date(result.checkedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '—', FiClock, false, 'text-[#71869B]'],
  ];

  return (
    <section className="w-full min-w-0 bg-[#05080D] border border-[#1B2B38] rounded-2xl p-4 sm:p-5 shadow-lg space-y-4 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0"><FiCrosshair size={17} /></div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2"><h3 className="font-display font-bold text-base text-[#F1F5F9]">Live Threat Intelligence Lookup</h3><span className="font-mono text-[10px] text-[#A5B5C7] bg-[#0D151E] border border-[#1B2B38] px-2 py-0.5 rounded-full">LIVE INTEL</span></div>
            <p className="text-xs text-[#71869B]">Analyze any domain or URL for real-time threat intelligence.</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button type="button" size="sm" variant="primary" icon={FiPlus} onClick={() => { setQuery(''); setResult(null); setError(''); setFilter('All'); }} className="!bg-[#24D8C5] !text-[#05080D] !font-semibold !py-1.5 !px-3 !text-xs">New Analysis</Button>
          <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border ${badgeCls}`}><span className={`w-2 h-2 rounded-full ${dotCls}`} />{badgeLabel}</span>
        </div>
      </div>

      <form onSubmit={handleAnalyze} className="bg-[#0b101b] border border-[#1B2B38] rounded-xl p-2.5 sm:p-3 flex flex-wrap items-center gap-2.5 min-w-0">
        <div className="relative flex-1 min-w-[210px]"><FiSearch size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#71869B]" /><input type="text" value={query} onChange={(e) => { setQuery(e.target.value); if (error) setError(''); }} disabled={loading} placeholder="Enter domain or URL (e.g. example.com)" className="w-full h-9 bg-[#070b12] border border-[#1B2B38] rounded-lg pl-9 pr-3 text-xs text-[#F1F5F9] placeholder:text-[#71869B] focus:border-[#36C9E8] outline-none" /></div>
        <Button type="submit" variant="accent" size="sm" isLoading={loading} disabled={loading} icon={FiSearch} className="!bg-[#36C9E8] !text-[#05080D] !font-semibold !h-9 !px-4 !text-xs shrink-0">Analyze</Button>
        <div className="flex flex-wrap items-center gap-1.5 shrink-0 ml-auto">{FILTERS.map((f) => <button key={f} type="button" onClick={() => setFilter(f)} className={`h-8 px-2.5 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${filter === f ? 'border-amber-400/70 bg-amber-500/15 text-amber-300' : 'border-[#1B2B38] bg-[#070b12] text-[#A5B5C7] hover:text-[#F1F5F9]'}`}>{f}</button>)}</div>
      </form>

      {error && <div role="alert" className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/35 text-rose-300 text-xs flex items-center gap-2"><FiAlertTriangle size={14} className="shrink-0" /><span>{error}</span></div>}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {cards.map(([label, val, Icon, boxed, iconTone]) => (
          <div key={label} className="bg-[#0b101b] border border-[#1B2B38] rounded-xl p-3.5 min-h-[82px] flex flex-col justify-between min-w-0">
            <div className="flex items-center justify-between gap-2"><span className="text-[10px] font-mono uppercase tracking-wider text-[#71869B]">{label}</span><span className={boxed ? `w-6 h-6 rounded-md border flex items-center justify-center shrink-0 ${iconTone}` : `shrink-0 ${iconTone}`}><Icon size={13} /></span></div>
            <p className="text-sm font-semibold text-[#F1F5F9] truncate" title={val}>{val}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
        <div className="lg:col-span-5 bg-[#0b101b] border border-[#1B2B38] rounded-xl p-4 flex flex-col min-h-[245px] min-w-0">
          <div className="flex items-center justify-between mb-3"><h4 className="font-display font-semibold text-sm text-[#F1F5F9]">Threat Intelligence Findings</h4><span className="text-xs font-mono text-[#36C9E8]">{result ? `${filtered.length} entries` : 'Live Feed'}</span></div>
          {loading ? <p className="text-xs text-[#71869B] my-auto text-center">Querying VirusTotal API v3...</p> : !result ? <p className="text-xs text-[#71869B] my-auto text-center">Enter a domain or URL above to inspect engine findings.</p> : !result.found || filtered.length === 0 ? <p className="text-xs text-[#71869B] my-auto text-center">{!result.found ? 'No VirusTotal threat intelligence record found for this target.' : `No ${filter.toLowerCase()} findings in provider response.`}</p> : (
            <div className="overflow-y-auto max-h-52 divide-y divide-[#1B2B38]/60 pr-1">
              <div className="grid grid-cols-12 pb-2 text-[11px] text-[#71869B]"><span className="col-span-4">Status</span><span className="col-span-8">Category</span></div>
              {filtered.map((r) => (
                <div key={r.engine} className="grid grid-cols-12 items-start py-2.5 gap-2">
                  <div className="col-span-4"><span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-medium border ${PILL[r.status]}`}>{r.status}</span></div>
                  <div className="col-span-8 min-w-0"><p className="text-xs font-medium text-[#F1F5F9] truncate" title={r.category}>{r.category}</p><p className="text-[11px] text-[#71869B] truncate">Source: {r.source}</p></div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-4 bg-[#0b101b] border border-[#1B2B38] rounded-xl p-4 flex flex-col justify-between min-h-[245px] min-w-0">
          <div className="flex items-center justify-between mb-2"><h4 className="font-display font-semibold text-sm text-[#F1F5F9]">Threat Activity Globe</h4><span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#070b12] border border-[#1B2B38] text-[#71869B]">Illustrative</span></div>
          <div className="relative bg-[#04070d] border border-[#1B2B38]/80 rounded-xl flex-1 flex items-center justify-center overflow-hidden p-2">
            <span className="absolute top-2 left-2 w-3.5 h-3.5 border-t border-l border-[#36C9E8]/45" /><span className="absolute top-2 right-2 w-3.5 h-3.5 border-t border-r border-[#36C9E8]/45" /><span className="absolute bottom-2 left-2 w-3.5 h-3.5 border-b border-l border-[#36C9E8]/45" /><span className="absolute bottom-2 right-2 w-3.5 h-3.5 border-b border-r border-[#36C9E8]/45" />
            <svg viewBox="0 0 260 210" className="w-full max-w-[235px] h-auto" aria-label="Illustrative Threat Activity Globe">
              <defs>
                <clipPath id="vtGlobeClip"><circle cx="130" cy="105" r="86" /></clipPath>
                <radialGradient id="vtAtm" cx="50%" cy="50%" r="50%"><stop offset="68%" stopColor="#0ea5e9" stopOpacity="0.22" /><stop offset="100%" stopColor="#04070d" stopOpacity="0" /></radialGradient>
                <radialGradient id="vtSphere" cx="38%" cy="32%" r="68%"><stop offset="0%" stopColor="#0c3c6e" /><stop offset="55%" stopColor="#061936" /><stop offset="100%" stopColor="#020814" /></radialGradient>
                <radialGradient id="vtRim" cx="35%" cy="32%" r="65%"><stop offset="65%" stopColor="#020814" stopOpacity="0" /><stop offset="100%" stopColor="#020814" stopOpacity="0.72" /></radialGradient>
              </defs>
              <circle cx="130" cy="105" r="102" fill="url(#vtAtm)" />
              <circle cx="130" cy="105" r="86" fill="url(#vtSphere)" />
              <g clipPath="url(#vtGlobeClip)">
                {[32, 58, 84].map((rx) => <ellipse key={rx} cx="130" cy="105" rx={rx} ry="86" fill="none" stroke="#1d4ed8" strokeOpacity="0.22" strokeWidth="0.6" />)}
                {[60, 105, 150].map((y) => <line key={y} x1="40" y1={y} x2="220" y2={y} stroke="#1d4ed8" strokeOpacity="0.2" strokeWidth="0.6" />)}
                <path d={WORLD_MAP_PATH} transform="translate(18, 28) scale(0.28, 0.45)" fill="#0284c7" fillOpacity="0.38" stroke="#38bdf8" strokeOpacity="0.72" strokeWidth="1.2" />
                <circle cx="130" cy="105" r="86" fill="url(#vtRim)" />
                {GLOBE_ARCS.map((d) => <path key={d} d={d} fill="none" stroke="#fda4af" strokeOpacity="0.6" strokeWidth="0.85" />)}
                {GLOBE_NODES.map(([cx, cy]) => <g key={`${cx}-${cy}`}><circle cx={cx} cy={cy} r="5.5" fill="#F04452" fillOpacity="0.28" /><circle cx={cx} cy={cy} r="2.3" fill="#F04452" /></g>)}
              </g>
              <circle cx="130" cy="105" r="86" fill="none" stroke="#38bdf8" strokeOpacity="0.4" strokeWidth="1.1" />
            </svg>
          </div>
          <p className="text-[10px] text-[#71869B] text-center mt-2">Illustrative threat activity visualization (no target geolocation)</p>
        </div>

        <div className="lg:col-span-3 bg-[#0b101b] border border-[#1B2B38] rounded-xl p-4 flex flex-col justify-between min-h-[245px] min-w-0">
          <div className="space-y-2.5">
            <h4 className="font-display font-semibold text-sm text-[#F1F5F9] mb-3">Investigation Actions</h4>
            <button type="button" disabled={!result || evSaved} onClick={handleSaveEv} className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg bg-[#070b12] hover:bg-[#121C27] border border-[#1B2B38] hover:border-[#24D8C5]/50 text-xs font-medium text-[#F1F5F9] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">{evSaved ? <FiCheck size={14} className="text-[#24D8C5] shrink-0" /> : <FiBookmark size={14} className="text-[#A5B5C7] shrink-0" />}<span>{evSaved ? 'Saved to Evidence' : 'Save Result to Evidence'}</span></button>
            <button type="button" disabled={!result || tlSaved} onClick={handleAddTl} className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg bg-[#070b12] hover:bg-[#121C27] border border-[#1B2B38] hover:border-[#36C9E8]/50 text-xs font-medium text-[#F1F5F9] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">{tlSaved ? <FiCheck size={14} className="text-[#36C9E8] shrink-0" /> : <FiClock size={14} className="text-[#A5B5C7] shrink-0" />}<span>{tlSaved ? 'Added to Timeline' : 'Add to Timeline'}</span></button>
          </div>
          <p className="text-[11px] text-[#71869B] pt-2">{result ? 'Persist verified VirusTotal intelligence to this incident dossier.' : 'Run a lookup to enable Evidence and Timeline actions.'}</p>
        </div>
      </div>
    </section>
  );
}
