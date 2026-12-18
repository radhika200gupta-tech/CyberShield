import { useNavigate } from 'react-router-dom';
import {
  FiCamera, FiCrosshair, FiLink, FiMaximize, FiKey, FiShield,
  FiLifeBuoy, FiCompass, FiActivity, FiSearch, FiArrowRight, FiEye, FiMail, FiVideo
} from 'react-icons/fi';
import { ROUTES } from '../../constants/routes';
import { prefetchRouteChunk } from '../../utils/routePrefetch';

const ACTIONS = [
  { icon: FiCompass, title: 'Incident Command Center', description: 'Triage & investigate security incidents', path: ROUTES.INCIDENTS, borderColor: 'border-l-primary', iconColor: 'text-primary' },
  { icon: FiLifeBuoy, title: 'CyberRescue Recovery', description: 'Emergency cybercrime recovery assistant', path: ROUTES.CYBER_RESCUE, borderColor: 'border-l-primary', iconColor: 'text-primary' },
  { icon: FiCamera, title: 'Screenshot Phishing Analyzer', description: 'Analyze screenshots for threats', path: ROUTES.SCREENSHOT_ANALYZER, borderColor: 'border-l-primary', iconColor: 'text-primary' },
  { icon: FiEye, title: 'Visual Phishing Detection', description: 'Inspect fake brands & visual traps', path: ROUTES.VISUAL_PHISHING, borderColor: 'border-l-accent', iconColor: 'text-accent' },
  { icon: FiMail, title: 'Email Forensics Lab', description: 'Inspect RFC headers, SPF/DKIM & sender', path: ROUTES.EMAIL_FORENSICS, borderColor: 'border-l-primary', iconColor: 'text-primary' },
  { icon: FiCrosshair, title: 'Phishing Simulator', description: 'Practice threat detection', path: ROUTES.PHISHING_SIMULATOR, borderColor: 'border-l-accent', iconColor: 'text-accent' },
  { icon: FiLink, title: 'Smart URL Scanner', description: 'Scan links for reputation risk', path: ROUTES.URL_SCANNER, borderColor: 'border-l-primary', iconColor: 'text-primary' },
  { icon: FiMaximize, title: 'QR Security Scanner', description: 'Analyze QR code destinations', path: ROUTES.QR_SCANNER, borderColor: 'border-l-primary', iconColor: 'text-primary' },
  { icon: FiKey, title: 'Password Security Lab', description: 'Check strength & entropy', path: ROUTES.PASSWORD_LAB, borderColor: 'border-l-accent', iconColor: 'text-accent' },
  { icon: FiVideo, title: 'Webcam Security Lab', description: 'Audit camera permissions & stream safety', path: ROUTES.WEBCAM_SECURITY, borderColor: 'border-l-primary', iconColor: 'text-primary' },
  { icon: FiShield, title: 'Security Command Center', description: 'Monitor overall risk', path: ROUTES.SECURITY_CENTER, borderColor: 'border-l-accent', iconColor: 'text-accent' },
  { icon: FiActivity, title: 'Real-Time Threat Intelligence', description: 'MONITOR LIVE CYBER THREATS', path: ROUTES.THREAT_INTEL, borderColor: 'border-l-accent', iconColor: 'text-accent' },
  { icon: FiSearch, title: 'Investigation Center', description: 'Open active incident workspace', path: ROUTES.INVESTIGATE, borderColor: 'border-l-primary', iconColor: 'text-primary' },
];

export default function QuickActions() {
  const navigate = useNavigate();
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 mb-4">
        <div className="w-1.5 h-1.5 bg-accent rounded-full animate-pulse" />
        <h2 className="text-xs font-semibold text-text-muted uppercase tracking-widest">Active Security Tools</h2>
      </div>
      
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 w-full min-w-0">
        {ACTIONS.map((action) => (
          <button
            type="button"
            key={action.title}
            onClick={() => navigate(action.path)}
            onMouseEnter={() => prefetchRouteChunk(action.path)}
            onFocus={() => prefetchRouteChunk(action.path)}
            className={`flex items-center justify-between p-4 bg-bg-elevated/40 hover:bg-surface border border-border/50 border-l-2 ${action.borderColor} rounded-r-xl rounded-l-sm text-left group transition-all w-full min-w-0 cursor-pointer`}
          >
            <div className="flex items-center gap-3 min-w-0 flex-1 mr-2">
              <div className={`p-2 rounded bg-surface/50 border border-border/50 ${action.iconColor} shrink-0`}>
                <action.icon size={16} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-text-primary text-sm group-hover:text-accent transition-colors break-words">{action.title}</p>
                <p className="text-[10px] text-text-muted mt-0.5 uppercase tracking-wide truncate">{action.description}</p>
              </div>
            </div>
            <FiArrowRight className="text-text-muted group-hover:text-accent group-hover:translate-x-1 transition-all shrink-0" size={14} />
          </button>
        ))}
      </div>
    </div>
  );
}
