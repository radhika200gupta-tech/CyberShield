import { ROUTES } from '../constants/routes';

const ROUTE_LOADERS = {
  [ROUTES.DASHBOARD]: () => import('../pages/Dashboard'),
  [ROUTES.INCIDENTS]: () => import('../pages/IncidentCommandCenter'),
  [ROUTES.INVESTIGATE]: () => import('../pages/InvestigationWorkspace'),
  [ROUTES.INCIDENT_REPORT]: () => import('../pages/IncidentResolutionReport'),
  [ROUTES.SCREENSHOT_ANALYZER]: () => import('../pages/features/ScreenshotAnalyzer'),
  [ROUTES.VISUAL_PHISHING]: () => import('../pages/features/VisualPhishingLab'),
  [ROUTES.EMAIL_FORENSICS]: () => import('../pages/features/EmailForensicsLab'),
  [ROUTES.EMAIL_DISCOVERY]: () => import('../pages/features/EmailAccountDiscovery'),
  [ROUTES.WEBCAM_SECURITY]: () => import('../pages/features/WebcamSecurityLab'),
  [ROUTES.PHISHING_SIMULATOR]: () => import('../pages/features/PhishingSimulator'),
  [ROUTES.PHISHING_CHALLENGE]: () => import('../modules/phishing-challenge/PhishingChallenge'),
  [ROUTES.URL_SCANNER]: () => import('../components/URLScanner'),
  [ROUTES.QR_SCANNER]: () => import('../modules/qr-security/QRSecurityPage'),
  [ROUTES.PASSWORD_LAB]: () => import('../pages/PasswordSecurity'),
  [ROUTES.PASSWORD_SECURITY]: () => import('../pages/PasswordSecurity'),
  [ROUTES.CYBER_RESCUE]: () => import('../pages/features/CyberRescue'),
  [ROUTES.SECURITY_CENTER]: () => import('../pages/features/SecurityCenter'),
  [ROUTES.AI_COPILOT]: () => import('../components/security/AICopilotChat'),
  [ROUTES.THREAT_INTEL]: () => import('../components/security/threat-intel/ThreatIntelligenceDashboard'),
  [ROUTES.THREAT_MAP]: () => import('../components/security/threat-map/LiveThreatMap'),
  [ROUTES.PROFILE]: () => import('../pages/Profile'),
  [ROUTES.SETTINGS]: () => import('../pages/Settings'),
};

const prefetchedRoutes = new Set();

/**
 * Warms the lazy-loaded ES module chunk for a route on hover/focus so click navigation is instant.
 */
export function prefetchRouteChunk(path) {
  if (!path || import.meta.env?.MODE === 'test' || prefetchedRoutes.has(path)) {
    return;
  }
  const loader = ROUTE_LOADERS[path];
  if (typeof loader !== 'function') return;

  prefetchedRoutes.add(path);
  loader().catch(() => {
    // Allow retry on next interaction if network hiccupped during speculative prefetch
    prefetchedRoutes.delete(path);
  });
}
