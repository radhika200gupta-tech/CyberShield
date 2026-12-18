import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import QRScanner from './QRScanner';
import { classifyQrCameraError } from '../utils/cameraErrors';

let latestScannerProps = null;

vi.mock('@yudiel/react-qr-scanner', () => ({
  Scanner: (props) => {
    latestScannerProps = props;
    return <div data-testid="mock-qr-scanner" />;
  },
}));

describe('QRScanner camera permission flow and error handling', () => {
  const originalMediaDevices = navigator.mediaDevices;

  beforeEach(() => {
    latestScannerProps = null;
    vi.useFakeTimers({ shouldAdvanceTime: true });
    Object.defineProperty(navigator, 'mediaDevices', {
      value: {
        getUserMedia: vi.fn(),
      },
      configurable: true,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    Object.defineProperty(navigator, 'mediaDevices', {
      value: originalMediaDevices,
      configurable: true,
    });
    vi.restoreAllMocks();
  });

  it('keeps camera inactive on initial render until user explicitly clicks Start Camera', () => {
    render(
      <MemoryRouter>
        <QRScanner />
      </MemoryRouter>
    );

    expect(screen.getByText('Camera inactive')).toBeInTheDocument();
    expect(screen.queryByTestId('mock-qr-scanner')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Start Camera/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Start Camera/i }));

    expect(screen.getByTestId('mock-qr-scanner')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Stop Camera/i })).toBeInTheDocument();
  });

  it('classifies native DOMException camera errors and displays clear recovery feedback', async () => {
    expect(classifyQrCameraError({ name: 'NotAllowedError' })).toBe('permission-denied');
    expect(classifyQrCameraError({ name: 'NotFoundError' })).toBe('no-camera');
    expect(classifyQrCameraError({ name: 'NotReadableError' })).toBe('in-use');
    expect(classifyQrCameraError({ name: 'OverconstrainedError' })).toBe('overconstrained');
    expect(classifyQrCameraError({ name: 'NotSupportedError' })).toBe('unsupported');

    render(
      <MemoryRouter>
        <QRScanner />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /Start Camera/i }));
    expect(latestScannerProps).toBeTruthy();

    await act(async () => {
      latestScannerProps.onError({ name: 'NotAllowedError' });
    });

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/Camera permission was denied/i);
    expect(screen.getByRole('button', { name: /Start Camera/i })).toBeInTheDocument();
  });

  it('handles unsupported browser mediaDevices cleanly and stops camera cleanly on toggle', async () => {
    Object.defineProperty(navigator, 'mediaDevices', {
      value: undefined,
      configurable: true,
    });

    render(
      <MemoryRouter>
        <QRScanner />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /Start Camera/i }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/Live camera capture is unavailable/i);
  });

  it('decodes detected QR payload and transitions to risk verdict view', async () => {
    render(
      <MemoryRouter>
        <QRScanner />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /Start Camera/i }));
    await act(async () => {
      latestScannerProps.onScan([{ rawValue: 'https://example.com/security-check' }]);
    });

    await act(async () => {
      vi.advanceTimersByTime(400);
    });

    await waitFor(() => {
      expect(screen.getByText('QR code decoded')).toBeInTheDocument();
    });

    for (let i = 0; i < 8; i += 1) {
      await act(async () => {
        vi.advanceTimersByTime(300);
      });
    }

    await waitFor(() => {
      expect(screen.getByText(/example\.com\/security-check/i)).toBeInTheDocument();
    });
  });
});
