import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Provider } from 'react-redux';
import { store } from './store/store';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';

// Eager public entry & authentication pages
import Landing from './pages/Landing';
import Login from './pages/Login';
import SignUp from './pages/SignUp';
import ForgotPassword from './pages/ForgotPassword';

import ProtectedRoute from './components/layout/ProtectedRoute';
import DashboardLayout from './components/layout/DashboardLayout';
import Loader from './components/common/Loader';
import RouteErrorBoundary from './components/common/RouteErrorBoundary';

import { ROUTES } from './constants/routes';

// Lazy-loaded protected core & incident pages
const Dashboard = lazy(() => import('./pages/Dashboard'));
const IncidentCommandCenter = lazy(() => import('./pages/IncidentCommandCenter'));
const InvestigationWorkspace = lazy(() => import('./pages/InvestigationWorkspace'));
const IncidentResolutionReport = lazy(() => import('./pages/IncidentResolutionReport'));
const Profile = lazy(() => import('./pages/Profile'));
const Settings = lazy(() => import('./pages/Settings'));

// Lazy-loaded feature pages
const ScreenshotAnalyzer = lazy(() => import('./pages/features/ScreenshotAnalyzer'));
const PhishingSimulator = lazy(() => import('./pages/features/PhishingSimulator'));
const PhishingChallenge = lazy(() => import('./modules/phishing-challenge/PhishingChallenge'));
const PasswordSecurity = lazy(() => import('./pages/PasswordSecurity'));
const CyberRescue = lazy(() => import('./pages/features/CyberRescue'));
const SecurityCenter = lazy(() => import('./pages/features/SecurityCenter'));
const ComingSoonFeature = lazy(() => import('./pages/features/ComingSoonFeature'));
const VisualPhishingLab = lazy(() => import('./pages/features/VisualPhishingLab'));
const EmailForensicsLab = lazy(() => import('./pages/features/EmailForensicsLab'));
const EmailAccountDiscovery = lazy(() => import('./pages/features/EmailAccountDiscovery'));
const WebcamSecurityLab = lazy(() => import('./pages/features/WebcamSecurityLab'));

// Lazy-loaded teammate Web Security pages
const URLScanner = lazy(() => import('./components/URLScanner'));
const QRSecurityPage = lazy(() => import('./modules/qr-security/QRSecurityPage'));
const FakeWebsiteChallenge = lazy(() => import('./modules/fake-website-challenge/FakeWebsiteChallenge'));

function App() {
  return (
    <Provider store={store}>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <BrowserRouter>
              <RouteErrorBoundary>
                <Suspense
                  fallback={
                    <div className="min-h-screen flex items-center justify-center bg-bg">
                      <Loader size="lg" label="Loading CyberShield workspace..." />
                    </div>
                  }
                >
                  <Routes>

              {/* Public Routes */}
              <Route path={ROUTES.HOME} element={<Landing />} />
              <Route path={ROUTES.LOGIN} element={<Login />} />
              <Route path={ROUTES.SIGNUP} element={<SignUp />} />
              <Route path={ROUTES.FORGOT_PASSWORD} element={<ForgotPassword />} />

              {/* Teammate Web Security Routes moved inside DashboardLayout */}

              {/* Protected Application Routes */}
              <Route element={<ProtectedRoute />}>
                <Route element={<DashboardLayout />}>

                  <Route path={ROUTES.DASHBOARD} element={<Dashboard />} />
                  <Route path={ROUTES.INCIDENTS} element={<IncidentCommandCenter />} />
                  <Route path="/app/investigation-center" element={<Navigate to={ROUTES.INCIDENTS} replace />} />
                  <Route path="/app/investigation" element={<Navigate to={ROUTES.INCIDENTS} replace />} />
                  <Route path={ROUTES.INVESTIGATE} element={<InvestigationWorkspace />} />
                  <Route path={`${ROUTES.INVESTIGATE}/:incidentId`} element={<InvestigationWorkspace />} />
                  <Route path={ROUTES.INCIDENT_REPORT} element={<IncidentResolutionReport />} />
                  <Route path={`${ROUTES.INCIDENT_REPORT}/:incidentId`} element={<IncidentResolutionReport />} />
                  <Route
                    path={ROUTES.SCREENSHOT_ANALYZER}
                    element={<ScreenshotAnalyzer />}
                  />
                  <Route
                    path={ROUTES.PHISHING_SIMULATOR}
                    element={<PhishingSimulator />}
                  />
                  <Route
                    path={ROUTES.PHISHING_CHALLENGE}
                    element={<PhishingChallenge />}
                  />
                  
                  {/* Teammate Web Security Routes */}
                  <Route
                    path={ROUTES.URL_SCANNER}
                    element={<URLScanner />}
                  />
                  <Route
                    path={ROUTES.QR_SCANNER}
                    element={<QRSecurityPage />}
                  />
                  <Route path="/web-security/challenge" element={<FakeWebsiteChallenge />} />
                  <Route
                    path={ROUTES.PASSWORD_LAB}
                    element={<PasswordSecurity />}
                  />
                  <Route
                    path={ROUTES.PASSWORD_SECURITY}
                    element={<PasswordSecurity />}
                  />
                  <Route
                    path={ROUTES.SECURITY_CENTER}
                    element={<SecurityCenter />}
                  />
                  <Route
                    path={ROUTES.CYBER_RESCUE}
                    element={<CyberRescue />}
                  />

                  <Route
                    path={ROUTES.VISUAL_PHISHING}
                    element={<VisualPhishingLab />}
                  />
                  <Route
                    path={ROUTES.EMAIL_FORENSICS}
                    element={<EmailForensicsLab />}
                  />
                  <Route
                    path={ROUTES.EMAIL_DISCOVERY}
                    element={<EmailAccountDiscovery />}
                  />
                  <Route
                    path={ROUTES.WEBCAM_SECURITY}
                    element={<WebcamSecurityLab />}
                  />
                  <Route
                    path="/app/coming-soon/visual-phishing"
                    element={<Navigate to={ROUTES.VISUAL_PHISHING} replace />}
                  />
                  <Route
                    path="/app/coming-soon/webcam-security"
                    element={<Navigate to={ROUTES.WEBCAM_SECURITY} replace />}
                  />
                  {/* REVERSIBLE REMOVAL: Threat Intel & Threat Map routes disabled on deployed site */}
                  {/* To restore, remove these two redirect routes or set ENABLE_THREAT_INTEL/MAP to true */}
                  <Route
                    path="/app/coming-soon/threat-intel"
                    element={<Navigate to={ROUTES.HOME} replace />}
                  />
                  <Route
                    path="/app/coming-soon/threat-map"
                    element={<Navigate to={ROUTES.HOME} replace />}
                  />
                  <Route
                    path="/app/coming-soon/*"
                    element={<ComingSoonFeature />}
                  />

                  <Route path={ROUTES.PROFILE} element={<Profile />} />
                  <Route path={ROUTES.SETTINGS} element={<Settings />} />

                </Route>
              </Route>

              {/* Redirect unknown routes */}
              <Route
                path="*"
                element={<Navigate to={ROUTES.HOME} replace />}
              />

                  </Routes>
                </Suspense>
              </RouteErrorBoundary>
            </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  </Provider>
  );
}

export default App;