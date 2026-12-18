import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import ComingSoonFeature, {
  ENABLE_THREAT_INTEL,
  ENABLE_THREAT_MAP,
  LiveThreatMapPreview,
} from './ComingSoonFeature';
import RouteErrorBoundary from '../../components/common/RouteErrorBoundary';
import ProtectedRoute from '../../components/layout/ProtectedRoute';
import ComingSoonLanding from '../../components/landing/ComingSoon';
import { AuthProvider } from '../../context/AuthContext';
import {
  COMING_SOON_LINKS,
  ROUTES,
  SIDEBAR_LINKS,
  SIDEBAR_SECTIONS,
} from '../../constants/routes';
import { parseUserIntent } from '../../services/voiceNavigationService';

const copilotSpy = vi.fn();
const webcamPreviewSpy = vi.fn();
const threatIntelSpy = vi.fn();
const threatMapSpy = vi.fn();

vi.mock('framer-motion', async () => {
  const React = await import('react');
  const stripMotionProps = ({
    initial,
    animate,
    exit,
    transition,
    whileHover,
    whileTap,
    whileInView,
    viewport,
    variants,
    ...rest
  }) => {
    void initial;
    void animate;
    void exit;
    void transition;
    void whileHover;
    void whileTap;
    void whileInView;
    void viewport;
    void variants;
    return rest;
  };
  return {
    AnimatePresence: ({ children }) => React.createElement(React.Fragment, null, children),
    motion: new Proxy(
      {},
      {
        get: (_, tag) =>
          React.forwardRef(({ children, ...props }, ref) =>
            React.createElement(tag, { ...stripMotionProps(props), ref }, children)
          ),
      }
    ),
  };
});

vi.mock('../../components/security/AICopilotChat', async () => {
  copilotSpy();
  return {
    default: function MockCopilot() {
      return <div data-testid="mock-copilot">Mock Copilot Loaded</div>;
    },
  };
});

vi.mock('./WebcamSecurityLabPreview', () => {
  webcamPreviewSpy();
  return {
    default: () => <div data-testid="mock-webcam-preview">Mock Webcam Preview</div>,
  };
});

vi.mock('../../components/security/threat-intel/ThreatIntelligenceDashboard', () => {
  threatIntelSpy();
  return {
    default: () => <div data-testid="mock-threat-intel">Mock Threat Intel Loaded</div>,
  };
});

vi.mock('../../components/security/threat-map/LiveThreatMap', () => {
  threatMapSpy();
  return {
    default: ({ isCompact }) => (
      <div data-testid="mock-threat-map" data-compact={String(Boolean(isCompact))}>
        Mock Threat Map Loaded
      </div>
    ),
  };
});

describe('ComingSoonFeature lazy splitting, restored threat modules & navigation', () => {
  beforeEach(() => {
    localStorage.clear();
    copilotSpy.mockClear();
    webcamPreviewSpy.mockClear();
    threatIntelSpy.mockClear();
    threatMapSpy.mockClear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('enables Real-Time Threat Intelligence and loads only ThreatIntelligenceDashboard inside Suspense', async () => {
    expect(ENABLE_THREAT_INTEL).toBe(true);
    expect(ENABLE_THREAT_MAP).toBe(true);

    localStorage.setItem(
      'cybershield-user',
      JSON.stringify({ id: 'u1', name: 'Analyst', email: 'analyst@cybershield.test' })
    );

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={[ROUTES.THREAT_INTEL]}>
          <Routes>
            <Route path={ROUTES.HOME} element={<div>Home Redirect Target</div>} />
            <Route element={<ProtectedRoute />}>
              <Route path="/app/coming-soon/*" element={<ComingSoonFeature />} />
            </Route>
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    );

    expect(await screen.findByTestId('mock-threat-intel')).toBeInTheDocument();
    expect(screen.queryByText('Home Redirect Target')).not.toBeInTheDocument();
    expect(threatIntelSpy).toHaveBeenCalled();
    expect(threatMapSpy).not.toHaveBeenCalled();
    expect(copilotSpy).not.toHaveBeenCalled();
    expect(webcamPreviewSpy).not.toHaveBeenCalled();
  });

  it('enables Live Cyber Threat Map route and LiveThreatMapPreview cleanly', async () => {
    localStorage.setItem(
      'cybershield-user',
      JSON.stringify({ id: 'u1', name: 'Analyst', email: 'analyst@cybershield.test' })
    );

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={[ROUTES.THREAT_MAP]}>
          <Routes>
            <Route path={ROUTES.HOME} element={<div>Home Redirect Target</div>} />
            <Route element={<ProtectedRoute />}>
              <Route path="/app/coming-soon/*" element={<ComingSoonFeature />} />
            </Route>
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    );

    const mapNode = await screen.findByTestId('mock-threat-map');
    expect(mapNode).toBeInTheDocument();
    expect(mapNode).toHaveAttribute('data-compact', 'false');
    expect(threatMapSpy).toHaveBeenCalled();
    expect(threatIntelSpy).not.toHaveBeenCalled();

    render(<LiveThreatMapPreview isCompact={true} />);
    await waitFor(() => {
      expect(screen.getAllByTestId('mock-threat-map').length).toBeGreaterThanOrEqual(2);
    });
  });

  it('restores sidebar config, landing-page navigation, and voice navigation for Threat Intel & Map', async () => {
    const sectionPaths = SIDEBAR_SECTIONS.flatMap((s) => s.links.map((l) => l.path));
    expect(sectionPaths).toEqual(
      expect.arrayContaining([ROUTES.THREAT_INTEL, ROUTES.THREAT_MAP])
    );
    expect(SIDEBAR_LINKS.map((l) => l.path)).toEqual(
      expect.arrayContaining([ROUTES.THREAT_INTEL, ROUTES.THREAT_MAP])
    );
    expect(COMING_SOON_LINKS.map((l) => l.path)).toEqual(
      expect.arrayContaining([ROUTES.THREAT_INTEL, ROUTES.THREAT_MAP])
    );

    const intelIntent = parseUserIntent('open real time threat intelligence');
    expect(intelIntent.type).toBe('NAVIGATE');
    expect(intelIntent.destination?.path).toBe(ROUTES.THREAT_INTEL);

    const mapIntent = parseUserIntent('open live cyber threat map');
    expect(mapIntent.type).toBe('NAVIGATE');
    expect(mapIntent.destination?.path).toBe(ROUTES.THREAT_MAP);

    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<ComingSoonLanding />} />
          <Route path="/app/coming-soon/*" element={<ComingSoonFeature />} />
        </Routes>
      </MemoryRouter>
    );

    fireEvent.click(screen.getByText('Real-Time Threat Intelligence'));
    expect(await screen.findByTestId('mock-threat-intel')).toBeInTheDocument();
  });

  it('renders Suspense fallback and loads only AICopilotChat when /app/coming-soon/ai-copilot is active', async () => {
    render(
      <MemoryRouter initialEntries={['/app/coming-soon/ai-copilot']}>
        <RouteErrorBoundary>
          <ComingSoonFeature />
        </RouteErrorBoundary>
      </MemoryRouter>
    );

    expect(await screen.findByTestId('mock-copilot')).toBeInTheDocument();
    expect(copilotSpy).toHaveBeenCalled();
    expect(webcamPreviewSpy).not.toHaveBeenCalled();
    expect(threatIntelSpy).not.toHaveBeenCalled();
    expect(threatMapSpy).not.toHaveBeenCalled();
  });

  it('recovers gracefully via RouteErrorBoundary if a child module throws during render', async () => {
    const consoleErr = vi.spyOn(console, 'error').mockImplementation(() => {});

    function BrokenLazyChild() {
      throw new Error('Dynamic chunk load failure');
    }

    render(
      <RouteErrorBoundary resetKey="/broken">
        <BrokenLazyChild />
      </RouteErrorBoundary>
    );

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/Module Failed to Load/i);
    });
    expect(screen.getByText(/Dynamic chunk load failure/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Try Again/i })).toBeInTheDocument();
    consoleErr.mockRestore();
  });
});

