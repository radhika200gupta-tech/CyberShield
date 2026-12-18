import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import WebcamSecurityLab from './WebcamSecurityLab';
import { visionService } from '../../services/visionService';

function createMockStream(trackOverrides = {}) {
  const track = {
    kind: 'video',
    enabled: true,
    readyState: 'live',
    stop: vi.fn(() => {
      track.readyState = 'ended';
    }),
    getSettings: vi.fn(() => ({ width: 1280, height: 720, frameRate: 30 })),
    ...trackOverrides,
  };

  return {
    track,
    stream: {
      getTracks: vi.fn(() => [track]),
      getVideoTracks: vi.fn(() => [track]),
    },
  };
}

function makeReadyVideo(videoEl, { readyState = 2, videoWidth = 1280, videoHeight = 720 } = {}) {
  Object.defineProperty(videoEl, 'readyState', {
    value: readyState,
    configurable: true,
  });
  Object.defineProperty(videoEl, 'videoWidth', {
    value: videoWidth,
    configurable: true,
  });
  Object.defineProperty(videoEl, 'videoHeight', {
    value: videoHeight,
    configurable: true,
  });
}

describe('WebcamSecurityLab and visionService lifecycle', () => {
  const originalMediaDevices = navigator.mediaDevices;
  const originalPermissions = navigator.permissions;
  const originalPlay = HTMLMediaElement.prototype.play;

  beforeEach(() => {
    visionService.stopCamera();
    HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue(undefined);

    Object.defineProperty(navigator, 'permissions', {
      value: {
        query: vi.fn().mockResolvedValue({ state: 'prompt' }),
      },
      configurable: true,
    });
  });

  afterEach(() => {
    visionService.stopCamera();
    Object.defineProperty(navigator, 'mediaDevices', {
      value: originalMediaDevices,
      configurable: true,
    });
    Object.defineProperty(navigator, 'permissions', {
      value: originalPermissions,
      configurable: true,
    });
    HTMLMediaElement.prototype.play = originalPlay;
    vi.restoreAllMocks();
  });

  it('requires explicit user consent on mount and initializes stream cleanly on START CAMERA click', async () => {
    const { stream } = createMockStream();
    const getUserMedia = vi.fn().mockResolvedValue(stream);
    Object.defineProperty(navigator, 'mediaDevices', {
      value: {
        getUserMedia,
        enumerateDevices: vi.fn().mockResolvedValue([{ kind: 'videoinput', label: '' }]),
      },
      configurable: true,
    });

    const { container } = render(<WebcamSecurityLab />);
    expect(getUserMedia).not.toHaveBeenCalled();

    const videoEl = container.querySelector('video');
    makeReadyVideo(videoEl, { readyState: 0 });

    fireEvent.click(screen.getByRole('button', { name: /START CAMERA/i }));

    await waitFor(() => {
      expect(getUserMedia).toHaveBeenCalledTimes(1);
    });

    await act(async () => {
      makeReadyVideo(videoEl, { readyState: 2 });
      videoEl.onloadedmetadata?.();
    });

    expect(await screen.findByText(/LIVE STREAM/i)).toBeInTheDocument();
    expect(screen.getByText(/CAMERA: ACTIVE/i)).toBeInTheDocument();
    expect(videoEl.srcObject).toBe(stream);
  });

  it('displays unsupported browser error cleanly when navigator.mediaDevices is unavailable', async () => {
    Object.defineProperty(navigator, 'mediaDevices', {
      value: undefined,
      configurable: true,
    });

    render(<WebcamSecurityLab />);
    fireEvent.click(screen.getByRole('button', { name: /START CAMERA/i }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/CAMERA API UNSUPPORTED/i);
  });

  it('handles permission denied, no camera found, and camera already in use errors', async () => {
    const getUserMedia = vi
      .fn()
      .mockRejectedValueOnce(Object.assign(new Error('Denied'), { name: 'NotAllowedError' }))
      .mockRejectedValueOnce(Object.assign(new Error('Missing'), { name: 'NotFoundError' }))
      .mockRejectedValueOnce(Object.assign(new Error('Busy'), { name: 'NotReadableError' }));

    Object.defineProperty(navigator, 'mediaDevices', {
      value: {
        getUserMedia,
        enumerateDevices: vi.fn().mockResolvedValue([]),
      },
      configurable: true,
    });

    render(<WebcamSecurityLab />);

    fireEvent.click(screen.getByRole('button', { name: /START CAMERA/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/CAMERA PERMISSION DENIED/i);

    fireEvent.click(screen.getByRole('button', { name: /RETRY/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/NO CAMERA DETECTED/i);

    fireEvent.click(screen.getByRole('button', { name: /RETRY/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/CAMERA ALREADY IN USE/i);
  });

  it('prevents duplicate camera initialization while a startup request is in flight', async () => {
    let resolveMedia;
    const { stream, track } = createMockStream();
    const getUserMedia = vi.fn(
      () =>
        new Promise((resolve) => {
          resolveMedia = resolve;
        })
    );

    Object.defineProperty(navigator, 'mediaDevices', {
      value: {
        getUserMedia,
        enumerateDevices: vi.fn().mockResolvedValue([]),
      },
      configurable: true,
    });

    const { container } = render(<WebcamSecurityLab />);
    const videoEl = container.querySelector('video');
    makeReadyVideo(videoEl, { readyState: 2 });

    const startBtn = screen.getByRole('button', { name: /START CAMERA/i });
    const turnOnBtn = screen.getByRole('button', { name: /Turn On Camera/i });

    fireEvent.click(startBtn);
    fireEvent.click(startBtn);
    fireEvent.click(turnOnBtn);

    expect(getUserMedia).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveMedia(stream);
    });

    expect(await screen.findByText(/LIVE STREAM/i)).toBeInTheDocument();
    expect(track.stop).not.toHaveBeenCalled();
  });

  it('stops all active media tracks when STOP is clicked or when component unmounts', async () => {
    const { stream, track } = createMockStream();
    const getUserMedia = vi.fn().mockResolvedValue(stream);

    Object.defineProperty(navigator, 'mediaDevices', {
      value: {
        getUserMedia,
        enumerateDevices: vi.fn().mockResolvedValue([{ kind: 'videoinput', label: 'Webcam' }]),
      },
      configurable: true,
    });

    const { container, unmount } = render(<WebcamSecurityLab />);
    const videoEl = container.querySelector('video');
    makeReadyVideo(videoEl, { readyState: 2 });

    fireEvent.click(screen.getByRole('button', { name: /START CAMERA/i }));
    expect(await screen.findByText(/LIVE STREAM/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^STOP$/i }));
    expect(track.stop).toHaveBeenCalledTimes(1);
    expect(videoEl.srcObject).toBeNull();
    expect(screen.getAllByText(/CAMERA OFFLINE/i).length).toBeGreaterThanOrEqual(2);

    // Re-start and unmount cleanly without clicking STOP
    const second = createMockStream();
    getUserMedia.mockResolvedValueOnce(second.stream);
    fireEvent.click(screen.getByRole('button', { name: /START CAMERA/i }));
    expect(await screen.findByText(/LIVE STREAM/i)).toBeInTheDocument();

    unmount();
    expect(second.track.stop).toHaveBeenCalledTimes(1);
  });

  it('releases late-resolving MediaStream tracks if stopped/unmounted before getUserMedia settles', async () => {
    let resolveLateStream;
    const { stream, track } = createMockStream();
    const getUserMedia = vi.fn(
      () =>
        new Promise((resolve) => {
          resolveLateStream = resolve;
        })
    );

    Object.defineProperty(navigator, 'mediaDevices', {
      value: {
        getUserMedia,
        enumerateDevices: vi.fn().mockResolvedValue([]),
      },
      configurable: true,
    });

    const { container, unmount } = render(<WebcamSecurityLab />);
    const videoEl = container.querySelector('video');
    makeReadyVideo(videoEl, { readyState: 2 });

    fireEvent.click(screen.getByRole('button', { name: /START CAMERA/i }));
    expect(getUserMedia).toHaveBeenCalledTimes(1);

    // Unmount before user approves or hardware resolves
    unmount();

    await act(async () => {
      resolveLateStream(stream);
    });

    expect(track.stop).toHaveBeenCalledTimes(1);
  });

  it('handles video readiness failure gracefully and stores valid snapshots in memory', async () => {
    const { stream } = createMockStream();
    Object.defineProperty(navigator, 'mediaDevices', {
      value: {
        getUserMedia: vi.fn().mockResolvedValue(stream),
        enumerateDevices: vi.fn().mockResolvedValue([]),
      },
      configurable: true,
    });

    const { container } = render(<WebcamSecurityLab />);
    const videoEl = container.querySelector('video');
    // Metadata loaded (readyState 1) enough to initialize, but frame dimensions not yet ready (0x0)
    makeReadyVideo(videoEl, { readyState: 1, videoWidth: 0, videoHeight: 0 });

    fireEvent.click(screen.getByRole('button', { name: /START CAMERA/i }));
    expect(await screen.findByText(/LIVE STREAM/i)).toBeInTheDocument();

    // Capture while stream dimensions/readiness are insufficient -> explicit warning
    fireEvent.click(screen.getByRole('button', { name: /^CAPTURE$/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/not ready yet/i);

    // Now simulate valid live video frame and working 2d canvas capture
    makeReadyVideo(videoEl, { readyState: 2, videoWidth: 1280, videoHeight: 720 });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage: vi.fn(),
      getImageData: vi.fn(() => ({ data: new Uint8ClampedArray(4) })),
    });
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/jpeg;base64,MOCKJPEG');

    fireEvent.click(screen.getByRole('button', { name: /^CAPTURE$/i }));

    expect(await screen.findByText('1 / 12')).toBeInTheDocument();
    const thumbImg = screen.getByAltText(/Snapshot /i);
    expect(thumbImg).toHaveAttribute('src', 'data:image/jpeg;base64,MOCKJPEG');

    // Open modal and close via Escape key
    fireEvent.click(thumbImg.parentElement);
    expect(await screen.findByRole('dialog')).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('stops acquired tracks cleanly if video playback rejects during initialization', async () => {
    const { stream, track } = createMockStream();
    Object.defineProperty(navigator, 'mediaDevices', {
      value: {
        getUserMedia: vi.fn().mockResolvedValue(stream),
        enumerateDevices: vi.fn().mockResolvedValue([]),
      },
      configurable: true,
    });
    HTMLMediaElement.prototype.play = vi
      .fn()
      .mockRejectedValue(Object.assign(new Error('Playback blocked'), { name: 'NotAllowedError' }));

    const { container } = render(<WebcamSecurityLab />);
    const videoEl = container.querySelector('video');
    makeReadyVideo(videoEl, { readyState: 2 });

    fireEvent.click(screen.getByRole('button', { name: /START CAMERA/i }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/CAMERA PERMISSION DENIED/i);
    expect(track.stop).toHaveBeenCalledTimes(1);
    expect(track.readyState).toBe('ended');
  });

  it('falls back to generic { video: true } constraints if HD video constraints throw OverconstrainedError', async () => {
    const { stream } = createMockStream();
    const getUserMedia = vi
      .fn()
      .mockRejectedValueOnce(Object.assign(new Error('Overconstrained'), { name: 'OverconstrainedError' }))
      .mockResolvedValueOnce(stream);

    Object.defineProperty(navigator, 'mediaDevices', {
      value: {
        getUserMedia,
        enumerateDevices: vi.fn().mockResolvedValue([]),
      },
      configurable: true,
    });

    const { container } = render(<WebcamSecurityLab />);
    const videoEl = container.querySelector('video');
    makeReadyVideo(videoEl, { readyState: 2 });

    fireEvent.click(screen.getByRole('button', { name: /START CAMERA/i }));

    await waitFor(() => {
      expect(getUserMedia).toHaveBeenCalledTimes(2);
    });
    expect(getUserMedia).toHaveBeenNthCalledWith(2, { video: true });
    expect(await screen.findByText(/LIVE STREAM/i)).toBeInTheDocument();
  });
});
