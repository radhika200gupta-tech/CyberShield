import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AnalysisHistory from './AnalysisHistory';
import EvidenceMatrix from './EvidenceMatrix';
import ImageInspectionViewer from './ImageInspectionViewer';

describe('Visual Phishing components', () => {
  it('renders OCR_FAILED, INSUFFICIENT_EVIDENCE, and scored badges accurately in AnalysisHistory', () => {
    const history = [
      {
        id: 'scan-1',
        fileName: 'corrupt-capture.png',
        status: 'OCR_FAILED',
        score: 0,
        date: '10:00 AM',
        topIndicator: 'OCR Processing Failed',
      },
      {
        id: 'scan-2',
        fileName: 'blank.png',
        status: 'INSUFFICIENT_EVIDENCE',
        score: 0,
        date: '10:05 AM',
        topIndicator: 'Inconclusive / Insufficient Text',
      },
      {
        id: 'scan-3',
        fileName: 'phishing-email.png',
        status: 'ANALYZED',
        score: 85,
        date: '10:10 AM',
        topIndicator: 'Credential / Password Harvesting',
      },
    ];

    render(<AnalysisHistory history={history} onClear={() => {}} />);

    expect(screen.getByText('OCR FAILED')).toBeInTheDocument();
    expect(screen.getByText('INSUFFICIENT EVIDENCE')).toBeInTheDocument();
    expect(screen.getByText('CRITICAL')).toBeInTheDocument();
    expect(screen.queryByText('LOW')).not.toBeInTheDocument();
  });

  it('exposes accessible toggle buttons with aria-expanded in EvidenceMatrix', async () => {
    const user = userEvent.setup();
    const result = {
      isInsufficientEvidence: false,
      indicators: [
        {
          id: 'URGENCY',
          category: 'Urgency & Coercive Pressure',
          severity: 'High',
          matchedText: 'urgent',
        },
      ],
      allRulesEvaluated: [
        {
          id: 'URGENCY',
          category: 'Urgency & Coercive Pressure',
          severity: 'High',
          detected: true,
          matchedText: 'urgent',
          description: 'Artificial time pressure.',
          whySuspicious: 'Victims rush without verifying.',
          recommendation: 'Pause before clicking.',
        },
      ],
    };

    render(<EvidenceMatrix result={result} />);

    const toggleButton = screen.getByRole('button', { name: /Urgency & Coercive Pressure/i });
    expect(toggleButton).toHaveAttribute('aria-expanded', 'false');

    await user.click(toggleButton);
    expect(toggleButton).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Artificial time pressure.')).toBeInTheDocument();

    await user.click(toggleButton);
    expect(toggleButton).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Artificial time pressure.')).not.toBeInTheDocument();
  });

  it('zooms with top-left origin and resets zoom when a new screenshot loads in ImageInspectionViewer', async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <ImageInspectionViewer
        imageUrl="blob:first-image"
        matchingWords={[]}
        showOverlay={true}
      />
    );

    const img = screen.getByAltText('Screenshot Under Inspection');
    fireEvent.load(img);

    expect(screen.getByRole('button', { name: '100%' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Zoom in' }));
    expect(screen.getByRole('button', { name: '125%' })).toBeInTheDocument();

    const scaledStage = img.parentElement;
    expect(scaledStage).toHaveClass('origin-top-left');
    expect(scaledStage).toHaveStyle({ transform: 'scale(1.25)' });

    // Loading a new image resets zoom to 100%
    rerender(
      <ImageInspectionViewer
        imageUrl="blob:second-image"
        matchingWords={[]}
        showOverlay={true}
      />
    );
    fireEvent.load(screen.getByAltText('Screenshot Under Inspection'));
    expect(screen.getByRole('button', { name: '100%' })).toBeInTheDocument();
  });

  it('keeps the uploaded preview image optically stable without blur or layout transitions while analyzing', () => {
    const { rerender } = render(
      <ImageInspectionViewer
        imageUrl="blob:stable-image"
        matchingWords={[]}
        showOverlay={true}
        isAnalyzing={true}
        ocrProgress="Extracting visible text..."
      />
    );

    const img = screen.getByAltText('Screenshot Under Inspection');
    expect(img).toHaveClass('opacity-100');
    expect(img).not.toHaveClass('transition-all');
    expect(img).not.toHaveClass('blur-[1px]');
    expect(img.parentElement).not.toHaveClass('transition-transform');
    expect(screen.getByText('Extracting visible text...')).toBeInTheDocument();

    rerender(
      <ImageInspectionViewer
        imageUrl="blob:replaced-image"
        matchingWords={[]}
        showOverlay={true}
        isAnalyzing={false}
      />
    );

    const updatedImg = screen.getByAltText('Screenshot Under Inspection');
    expect(updatedImg).toHaveAttribute('src', 'blob:replaced-image');
    expect(updatedImg).toHaveClass('opacity-100');
  });
});

