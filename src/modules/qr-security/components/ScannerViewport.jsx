import { useEffect, useRef } from 'react';
import { Scanner } from '@yudiel/react-qr-scanner';
import ScannerOverlay from './ScannerOverlay';
import ScanStatus from './ScanStatus';
import { classifyQrCameraError } from '../utils/cameraErrors';

/**
 * ScannerViewport
 *
 * Displays the live camera feed and decodes QR codes using @yudiel/react-qr-scanner.
 * Renders the custom CyberShield scan-line overlay and status indicator on top.
 */
export default function ScannerViewport({ enabled = true, paused = false, onDetect, onError }) {
  const viewportRef = useRef(null);

  const isMediaSupported =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices) &&
    typeof navigator.mediaDevices.getUserMedia === 'function';

  useEffect(() => {
    if (enabled && !isMediaSupported) {
      onError?.('unsupported');
    }
  }, [enabled, isMediaSupported, onError]);

  // Release any leftover tracks attached to the inner video element on disable/unmount
  useEffect(() => {
    const containerEl = viewportRef.current;
    return () => {
      const videoEl = containerEl?.querySelector?.('video');
      const stream = videoEl?.srcObject;
      if (stream && typeof stream.getTracks === 'function') {
        stream.getTracks().forEach((track) => {
          if (track && typeof track.stop === 'function') {
            track.stop();
          }
        });
      }
      if (videoEl) {
        videoEl.srcObject = null;
      }
    };
  }, [enabled]);

  function handleScan(detectedCodes) {
    if (paused || !enabled) return;
    if (detectedCodes && detectedCodes.length > 0) {
      const text = detectedCodes[0]?.rawValue;
      if (text) {
        onDetect?.(text);
      }
    }
  }

  function handleError(error) {
    onError?.(classifyQrCameraError(error));
  }

  if (!enabled || !isMediaSupported) {
    return null;
  }

  return (
    <div ref={viewportRef} className="relative w-full aspect-square sm:aspect-[4/3] rounded-lg overflow-hidden bg-bg-elevated">
      <Scanner
        onScan={handleScan}
        onError={handleError}
        paused={paused}
        formats={['qr_code']}
        scanDelay={300}
        constraints={{
          facingMode: 'environment',
        }}
        components={{ finder: false }}
        styles={{
          container: { width: '100%', height: '100%', position: 'absolute', top: 0, left: 0 },
          video: { width: '100%', height: '100%', objectFit: 'cover' },
        }}
      />

      <ScannerOverlay active={!paused} detected={paused} />

      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 pointer-events-none">
        <ScanStatus
          state={paused ? 'detected' : 'active'}
          label={paused ? 'QR detected' : 'Position QR inside frame'}
        />
      </div>
    </div>
  );
}
