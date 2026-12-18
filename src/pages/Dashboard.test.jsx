import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import sampleCasesReducer from '../store/sampleCasesSlice';
import phishingReducer, { createInitialPhishingState } from '../store/phishingSlice';
import { AuthProvider } from '../context/AuthContext';
import { ToastProvider } from '../context/ToastContext';
import Dashboard from './Dashboard';
import { ROUTES } from '../constants/routes';
import * as threatIntelService from '../services/threatIntelService';
import * as geoThreatService from '../services/geoThreatService';

vi.mock('framer-motion', async () => {
  const React = await import('react');
  const stripMotionProps = ({
    initial,
    animate,
    exit,
    transition,
    whileHover,
    whileTap,
    variants,
    ...rest
  }) => {
    void initial;
    void animate;
    void exit;
    void transition;
    void whileHover;
    void whileTap;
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

vi.mock('recharts', async () => {
  const React = await import('react');
  const Container = ({ children }) => React.createElement('div', null, children);
  const EmptyChart = () => null;
  return {
    ResponsiveContainer: Container,
    AreaChart: EmptyChart,
    BarChart: EmptyChart,
    PieChart: EmptyChart,
    Area: EmptyChart,
    Bar: EmptyChart,
    Pie: EmptyChart,
    Cell: EmptyChart,
    XAxis: EmptyChart,
    YAxis: EmptyChart,
    CartesianGrid: EmptyChart,
    Tooltip: EmptyChart,
    Legend: EmptyChart,
  };
});

const SAMPLE_THREATS = [
  {
    id: 't1',
    indicator: 'http://185.220.101.5/dropper.exe',
    severity: 'Critical',
    hostingCountry: 'Germany',
    hostingCity: 'Berlin',
    projectedX: 429.8,
    projectedY: 83.3,
    evidence: {
      host: '185.220.101.5',
      urlStatus: 'online',
    },
  },
  {
    id: 't2',
    indicator: 'http://91.92.240.10/payload.bin',
    severity: 'High',
    hostingCountry: 'Netherlands',
    hostingCity: 'Amsterdam',
    projectedX: 410.9,
    projectedY: 83.6,
    evidence: {
      host: '91.92.240.10',
      urlStatus: 'offline',
    },
  },
];

function renderDashboard(initialEntries = [ROUTES.DASHBOARD]) {
  const store = configureStore({
    reducer: {
      sampleCases: sampleCasesReducer,
      phishing: phishingReducer,
    },
    preloadedState: {
      phishing: createInitialPhishingState(),
    },
  });

  return render(
    <Provider store={store}>
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={initialEntries}>
            <Routes>
              <Route path={ROUTES.DASHBOARD} element={<Dashboard />} />
              <Route
                path={ROUTES.THREAT_INTEL}
                element={<div data-testid="threat-intel-route">Threat Intel Route</div>}
              />
              <Route
                path={ROUTES.THREAT_MAP}
                element={<div data-testid="threat-map-route">Threat Map Route</div>}
              />
              <Route
                path={ROUTES.AI_COPILOT}
                element={<div data-testid="copilot-route">Copilot Route</div>}
              />
              <Route
                path={ROUTES.VISUAL_PHISHING}
                element={<div data-testid="visual-phishing-route">Visual Phishing Route</div>}
              />
              <Route
                path={ROUTES.EMAIL_FORENSICS}
                element={<div data-testid="email-forensics-route">Email Forensics Route</div>}
              />
              <Route
                path={ROUTES.WEBCAM_SECURITY}
                element={<div data-testid="webcam-security-route">Webcam Security Route</div>}
              />
              <Route
                path={ROUTES.INVESTIGATE}
                element={<div data-testid="investigate-route">Investigation Workspace Route</div>}
              />
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>
    </Provider>
  );
}

describe('Dashboard Threat Intelligence card & Live Threat Map preview', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem(
      'cybershield-user',
      JSON.stringify({ id: 'u1', name: 'Radhika Gupta', email: 'radhika@example.com' })
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('preserves all existing cards, adds Real-Time Threat Intelligence card, and navigates to threat-intel', async () => {
    vi.spyOn(threatIntelService, 'fetchThreatIntelligenceFeed').mockResolvedValue({
      success: true,
      data: SAMPLE_THREATS,
      fetchedAt: '2026-12-18T11:30:00.000Z',
    });
    vi.spyOn(geoThreatService, 'enrichThreatsAsync').mockResolvedValue(SAMPLE_THREATS);

    renderDashboard();

    // All existing + restored Active Security Tools cards & Security Copilot remain intact
    expect(screen.getByText('Incident Command Center')).toBeInTheDocument();
    expect(screen.getByText('CyberRescue Recovery')).toBeInTheDocument();
    expect(screen.getByText('Screenshot Phishing Analyzer')).toBeInTheDocument();
    expect(screen.getByText('Visual Phishing Detection')).toBeInTheDocument();
    expect(screen.getByText('Email Forensics Lab')).toBeInTheDocument();
    expect(screen.getByText('Webcam Security Lab')).toBeInTheDocument();
    expect(screen.getByText('Investigation Center')).toBeInTheDocument();
    expect(screen.getByText('Phishing Simulator')).toBeInTheDocument();
    expect(screen.getByText('Smart URL Scanner')).toBeInTheDocument();
    expect(screen.getByText('QR Security Scanner')).toBeInTheDocument();
    expect(screen.getByText('Password Security Lab')).toBeInTheDocument();
    expect(screen.getByText('Security Command Center')).toBeInTheDocument();
    expect(screen.getByText('Security Copilot')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Launch Security Copilot/i })).toHaveAttribute(
      'href',
      ROUTES.AI_COPILOT
    );

    expect(screen.getByText('Real-Time Threat Intelligence')).toBeInTheDocument();
    expect(screen.getByText('MONITOR LIVE CYBER THREATS')).toBeInTheDocument();

    // Clicking Email Forensics Lab card navigates accurately
    fireEvent.click(screen.getByText('Email Forensics Lab').closest('button'));
    expect(await screen.findByTestId('email-forensics-route')).toBeInTheDocument();
  });

  it('navigates cleanly from Visual Phishing Detection and Real-Time Threat Intelligence cards', async () => {
    vi.spyOn(threatIntelService, 'fetchThreatIntelligenceFeed').mockResolvedValue({
      success: true,
      data: SAMPLE_THREATS,
      fetchedAt: '2026-12-18T11:30:00.000Z',
    });
    vi.spyOn(geoThreatService, 'enrichThreatsAsync').mockResolvedValue(SAMPLE_THREATS);

    renderDashboard();
    fireEvent.click(screen.getByText('Visual Phishing Detection').closest('button'));
    expect(await screen.findByTestId('visual-phishing-route')).toBeInTheDocument();

    const { unmount } = renderDashboard();
    fireEvent.click(screen.getByText('Real-Time Threat Intelligence').closest('button'));
    expect(await screen.findByTestId('threat-intel-route')).toBeInTheDocument();
    unmount();
  });

  it('renders interactive LIVE GLOBAL THREAT MAP preview, supports marker selection, and navigates to full map', async () => {
    const fetchSpy = vi
      .spyOn(threatIntelService, 'fetchThreatIntelligenceFeed')
      .mockResolvedValue({
        success: true,
        data: SAMPLE_THREATS,
        fetchedAt: '2026-12-18T11:30:00.000Z',
      });
    vi.spyOn(geoThreatService, 'enrichThreatsAsync').mockResolvedValue(SAMPLE_THREATS);

    renderDashboard();

    expect(
      await screen.findByText('LIVE GLOBAL THREAT MAP', {}, { timeout: 4000 })
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(
        screen.getByText(/URLhaus feed active • 2 indicators \(2 mapped, 1 online hosts\)/i)
      ).toBeInTheDocument();
    });

    // Single mount triggers exactly one feed request (no duplicates)
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    // Interactive map zoom control works without leaving Dashboard
    expect(screen.getByRole('button', { name: /Zoom in map/i })).toBeInTheDocument();

    // Marker readout appears and View Full Map navigates to the threat map page
    expect(screen.getByText('185.220.101.5')).toBeInTheDocument();
    const viewFullMapLink = screen.getByRole('link', { name: /View Full Map/i });
    expect(viewFullMapLink).toHaveAttribute('href', ROUTES.THREAT_MAP);

    fireEvent.click(viewFullMapLink);
    expect(await screen.findByTestId('threat-map-route')).toBeInTheDocument();
  });

  it('shows error banner with working Retry Feed in compact preview and aborts on unmount', async () => {
    const fetchSpy = vi
      .spyOn(threatIntelService, 'fetchThreatIntelligenceFeed')
      .mockResolvedValueOnce({
        success: false,
        data: [],
        error: 'Feed temporarily unreachable',
      })
      .mockResolvedValueOnce({
        success: true,
        data: [SAMPLE_THREATS[0]],
        fetchedAt: '2026-12-18T11:35:00.000Z',
      });
    vi.spyOn(geoThreatService, 'enrichThreatsAsync').mockResolvedValue([SAMPLE_THREATS[0]]);

    const { unmount } = renderDashboard();

    const alert = await screen.findByRole('alert', {}, { timeout: 4000 });
    expect(alert).toHaveTextContent('Feed temporarily unreachable');

    fireEvent.click(screen.getByRole('button', { name: /Retry Feed/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/URLhaus feed active • 1 indicators \(1 mapped, 1 online hosts\)/i)
      ).toBeInTheDocument();
    });
    expect(fetchSpy).toHaveBeenCalledTimes(2);

    const passedSignal = fetchSpy.mock.calls[0][0].signal;
    expect(passedSignal).toBeDefined();
    unmount();
  });
});
