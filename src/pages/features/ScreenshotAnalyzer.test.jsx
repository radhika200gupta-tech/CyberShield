import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import Tesseract from 'tesseract.js';
import { ToastProvider } from '../../context/ToastContext';
import ScreenshotAnalyzer from './ScreenshotAnalyzer';

vi.mock('tesseract.js', () => ({
  default: {
    recognize: vi.fn(),
  },
}));

function renderScreenshotAnalyzer(initialEntry = '/app/screenshot-analyzer') {
  return render(
    <ToastProvider>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/app/screenshot-analyzer" element={<ScreenshotAnalyzer />} />
          <Route path="/app/visual-phishing" element={<div>Visual Phishing Lab</div>} />
        </Routes>
      </MemoryRouter>
    </ToastProvider>
  );
}

describe('ScreenshotAnalyzer', () => {
  beforeEach(() => {
    Tesseract.recognize.mockReset();
  });

  it('rejects unsupported file types with a visible alert and toast', () => {
    const { container } = renderScreenshotAnalyzer();
    const input = container.querySelector('input[type="file"]');

    const badFile = new File(['plain text'], 'notes.txt', { type: 'text/plain' });
    fireEvent.change(input, { target: { files: [badFile] } });

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(/Unsupported file type \(text\/plain\)/i);
    expect(screen.queryByAltText('Screenshot Preview')).not.toBeInTheDocument();
    expect(Tesseract.recognize).not.toHaveBeenCalled();
  });

  it('rejects files larger than 10 MB with a clear size limit error', () => {
    const { container } = renderScreenshotAnalyzer();
    const input = container.querySelector('input[type="file"]');

    const oversizedFile = new File(['x'], 'large-capture.png', { type: 'image/png' });
    Object.defineProperty(oversizedFile, 'size', { value: 11 * 1024 * 1024 });

    fireEvent.change(input, { target: { files: [oversizedFile] } });

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(/exceeds the 10 MB limit/i);
    expect(screen.queryByAltText('Screenshot Preview')).not.toBeInTheDocument();
    expect(Tesseract.recognize).not.toHaveBeenCalled();
  });

  it('uploads a valid screenshot, shows loading progress, runs OCR, and displays indicators and tabs', async () => {
    const user = userEvent.setup();
    let resolveOcr;
    Tesseract.recognize.mockImplementation((_file, _lang, opts) => {
      opts?.logger?.({ status: 'recognizing text', progress: 0.5 });
      return new Promise((resolve) => {
        resolveOcr = resolve;
      });
    });

    const { container } = renderScreenshotAnalyzer();
    const input = container.querySelector('input[type="file"]');
    const validPng = new File(['fake-png-bytes'], 'urgent-login.png', { type: 'image/png' });

    fireEvent.change(input, { target: { files: [validPng] } });

    expect(screen.getByAltText('Screenshot Preview')).toBeInTheDocument();
    expect(screen.getByText('urgent-login.png')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Analyze Screenshot' }));

    expect(screen.getByText('Analyzing Screenshot')).toBeInTheDocument();
    expect(screen.getByText('Analyzing... 50%')).toBeInTheDocument();

    resolveOcr({
      data: {
        text: 'URGENT: Verify your account password immediately at http://bit.ly/reset-now',
      },
    });

    await waitFor(() => {
      expect(screen.getByText('Critical Risk')).toBeInTheDocument();
    });

    expect(screen.getByText('80')).toBeInTheDocument();
    expect(screen.getByText('3 suspicious indicator(s) found.')).toBeInTheDocument();
    expect(screen.getByText('Urgency / Pressure')).toBeInTheDocument();
    expect(screen.getByText('Credential Request')).toBeInTheDocument();
    expect(screen.getByText('Suspicious Link')).toBeInTheDocument();

    // Verify Extracted Text tab & Recommendations tab
    await user.click(screen.getByRole('button', { name: 'Extracted Text' }));
    expect(screen.getByText(/http:\/\/bit\.ly\/reset-now/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Recommendations' }));
    expect(screen.getByText(/Avoid entering credentials until the sender/i)).toBeInTheDocument();
  });

  it('supports drag-and-drop upload and reports empty drop errors', () => {
    renderScreenshotAnalyzer();
    const dropText = screen.getByText('Drop your screenshot here or choose a file');
    const dropzone = dropText.closest('div');

    // Empty drop shows validation alert
    fireEvent.dragOver(dropzone);
    expect(screen.getByText('Release to upload screenshot')).toBeInTheDocument();
    fireEvent.drop(dropzone, { dataTransfer: { files: [] } });
    expect(screen.getByRole('alert')).toHaveTextContent(/No image file detected in drop/i);

    // Valid WEBP drop renders preview
    const webpFile = new File(['webp-bytes'], 'alert.webp', { type: 'image/webp' });
    fireEvent.drop(dropzone, { dataTransfer: { files: [webpFile] } });
    expect(screen.getByAltText('Screenshot Preview')).toBeInTheDocument();
    expect(screen.getByText('alert.webp')).toBeInTheDocument();
  });

  it('displays OCR failure state and recovers when Try Again is clicked', async () => {
    const user = userEvent.setup();
    Tesseract.recognize
      .mockRejectedValueOnce(new Error('WASM worker crashed'))
      .mockResolvedValueOnce({ data: { text: 'Hello team, weekly newsletter attached.' } });

    const { container } = renderScreenshotAnalyzer();
    const input = container.querySelector('input[type="file"]');
    const validPng = new File(['bytes'], 'newsletter.png', { type: 'image/png' });

    fireEvent.change(input, { target: { files: [validPng] } });
    await user.click(screen.getByRole('button', { name: 'Analyze Screenshot' }));

    await waitFor(() => {
      expect(screen.getByText('Analysis Failed')).toBeInTheDocument();
    });
    expect(
      screen.getAllByText(/An error occurred during text extraction/i).length
    ).toBeGreaterThanOrEqual(1);

    await user.click(screen.getByRole('button', { name: 'Try Again' }));
    await waitFor(() => {
      expect(screen.getByText('Low Risk')).toBeInTheDocument();
    });
    expect(Tesseract.recognize).toHaveBeenCalledTimes(2);
  });

  it('automatically scans transferred screenshot when autoScan route state is true', async () => {
    Tesseract.recognize.mockResolvedValueOnce({
      data: {
        text: 'Enter your one-time password OTP to confirm payment transaction.',
      },
    });

    const handoffFile = new File(['handoff-bytes'], 'copilot-handoff.png', {
      type: 'image/png',
    });

    renderScreenshotAnalyzer({
      pathname: '/app/screenshot-analyzer',
      state: { transferredFile: handoffFile, autoScan: true },
    });

    expect(await screen.findByText('Screenshot Received from Security Copilot')).toBeInTheDocument();

    await waitFor(() => {
      expect(Tesseract.recognize).toHaveBeenCalledTimes(1);
    });
    expect(Tesseract.recognize).toHaveBeenCalledWith(
      handoffFile,
      'eng',
      expect.objectContaining({ logger: expect.any(Function) })
    );

    await waitFor(() => {
      expect(screen.getByText('High Risk')).toBeInTheDocument();
    });
    expect(screen.getByText('70')).toBeInTheDocument();
    expect(screen.getByText('Credential Request')).toBeInTheDocument();
    expect(screen.getByText('Authentication Code Request')).toBeInTheDocument();
    expect(screen.getByText('Financial / Payment')).toBeInTheDocument();
  });
});

