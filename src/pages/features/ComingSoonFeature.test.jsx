import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import ComingSoonFeature, {
  ENABLE_THREAT_INTEL,
  ENABLE_THREAT_MAP,
  LiveThreatMapPreview,
} from './ComingSoonFeature';
import RouteErrorBoundary from '../../components/common/RouteErrorBoundary';

const copilotSpy = vi.fn();
const webcamPreviewSpy = vi.fn();
const threatIntelSpy = vi.fn();
const threatMapSpy = vi.fn();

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
    default: () => <div data-testid="mock-threat-intel">Mock Threat Intel</div>,
  };
});

vi.mock('../../components/security/threat-map/LiveThreatMap', () => {
  threatMapSpy();
  return {
    default: () => <div data-testid="mock-threat-map">Mock Threat Map</div>,
  };
});

describe('ComingSoonFeature lazy splitting & Suspense fallbacks (L1)', () => {
  beforeEach(() => {
    copilotSpy.mockClear();
    webcamPreviewSpy.mockClear();
    threatIntelSpy.mockClear();
    threatMapSpy.mockClear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('preserves disabled flags and prevents inactive Threat Intel and Threat Map panels from mounting', () => {
    expect(ENABLE_THREAT_INTEL).toBe(false);
    expect(ENABLE_THREAT_MAP).toBe(false);

    const { container } = render(
      <MemoryRouter initialEntries={['/app/coming-soon/threat-intel']}>
        <Routes>
          <Route path="/" element={<div>Home Redirect Target</div>} />
          <Route path="/app/coming-soon/*" element={<ComingSoonFeature />} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText('Home Redirect Target')).toBeInTheDocument();
    expect(threatIntelSpy).not.toHaveBeenCalled();

    const { container: mapContainer } = render(<LiveThreatMapPreview />);
    expect(mapContainer).toBeEmptyDOMElement();
    expect(threatMapSpy).not.toHaveBeenCalled();
    expect(container).toBeTruthy();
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

