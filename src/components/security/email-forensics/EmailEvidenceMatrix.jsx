import {
  FiCheckCircle,
  FiAlertTriangle,
  FiXCircle,
  FiMinusCircle,
  FiSearch,
  FiInfo
} from 'react-icons/fi';

const STATUS_STYLES = {
  Verified: {
    badge: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30',
    icon: FiCheckCircle,
  },
  Suspicious: {
    badge: 'bg-amber-500/10 text-amber-400 border-amber-500/30',
    icon: FiAlertTriangle,
  },
  Failed: {
    badge: 'bg-rose-500/10 text-rose-400 border-rose-500/30',
    icon: FiXCircle,
  },
  'Not Available': {
    badge: 'bg-zinc-500/10 text-zinc-400 border-zinc-500/30',
    icon: FiMinusCircle,
  },
  'Not Checked': {
    badge: 'bg-accent/10 text-accent border-accent/30',
    icon: FiSearch,
  },
};

export default function EmailEvidenceMatrix({
  matrix = [],
  scoreAvailable = false,
  threatScore = null,
  onRunSenderDiscovery,
}) {
  if (!Array.isArray(matrix) || matrix.length === 0) {
    return null;
  }

  return (
    <section
      aria-label="Forensic Evidence Matrix"
      className="bg-bg-elevated/90 border border-border rounded-xl p-5 sm:p-6 shadow-sm space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-border/70">
        <div>
          <h3 className="text-sm sm:text-base font-semibold text-text-primary flex items-center gap-2">
            <span>Calibrated Evidence Matrix</span>
            <span className="text-[11px] font-mono font-normal px-2 py-0.5 rounded bg-bg-surface border border-border text-text-muted">
              {matrix.length} Signals
            </span>
          </h3>
          <p className="text-xs text-text-secondary mt-0.5">
            Transparent weighted heuristic contributions. Missing or unchecked telemetry adds 0 penalty.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs font-mono">
          <span className="px-2.5 py-1 rounded-lg bg-bg-surface border border-border/70 text-text-secondary">
            Total Score:{' '}
            <strong className="text-text-primary">
              {scoreAvailable && threatScore !== null ? `${threatScore} / 100` : 'Unavailable'}
            </strong>
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {matrix.map((item) => {
          const style = STATUS_STYLES[item.status] || STATUS_STYLES['Not Available'];
          const Icon = style.icon;

          return (
            <div
              key={item.id}
              className="p-3.5 rounded-lg bg-bg-surface/80 border border-border/60 flex flex-col justify-between gap-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-[11px] font-mono uppercase tracking-wider text-text-muted block">
                    {item.category}
                  </span>
                  <h4 className="text-xs sm:text-sm font-semibold text-text-primary">
                    {item.signal}
                  </h4>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-mono font-semibold border ${style.badge}`}
                  >
                    <Icon size={11} />
                    {item.status}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded text-[11px] font-mono border ${
                      item.weight > 0
                        ? 'bg-rose-500/10 text-rose-300 border-rose-500/30'
                        : 'bg-bg-elevated text-text-muted border-border/60'
                    }`}
                  >
                    {item.weight > 0 ? `+${item.weight} pts` : '0 pts'}
                  </span>
                </div>
              </div>

              <p className="text-xs text-text-secondary leading-relaxed">
                {item.summary}
              </p>

              <div className="flex items-center justify-between gap-2 pt-1 text-[11px] font-mono text-text-muted">
                <span>Source: {item.source}</span>
                {item.id === 'matrix-sender-osint' &&
                  item.status === 'Not Checked' &&
                  typeof onRunSenderDiscovery === 'function' && (
                    <button
                      type="button"
                      onClick={onRunSenderDiscovery}
                      className="text-accent hover:text-accent-hover underline cursor-pointer"
                    >
                      Run Investigate Sender
                    </button>
                  )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex items-start gap-2 pt-2 border-t border-border/50 text-xs text-text-muted">
        <FiInfo size={14} className="text-accent shrink-0 mt-0.5" />
        <span>
          This heuristic indicator reflects observed structural anomalies and public registry signals, not a statistical probability of compromise.
        </span>
      </div>
    </section>
  );
}
