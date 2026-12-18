import { useState, useRef, useEffect, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import Tesseract from 'tesseract.js';
import { FiCamera, FiUploadCloud, FiShield, FiType, FiAlertCircle, FiCheckCircle, FiFileText, FiClock, FiLock, FiKey, FiCreditCard, FiLink, FiEye, FiActivity, FiX } from 'react-icons/fi';
import Card from '../../components/common/Card';
import Button from '../../components/common/Button';
import PageHeader from '../../components/common/PageHeader';
import { ROUTES } from '../../constants/routes';
import { useToast } from '../../context/ToastContext';
import { setTransferredScreenshot, consumeTransferredScreenshot } from '../../services/imageHandoffService';
import { visualPhishingService } from '../../services/visualPhishingService';

const ACCEPTED_IMAGE_MIME_TYPES = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];

const validateScreenshotFile = (file) => {
  if (!file || !(file instanceof Blob)) {
    return {
      valid: false,
      error: 'No valid image file was detected. Please upload a PNG, JPG, JPEG, or WEBP screenshot.',
    };
  }

  const fileType = (file.type || '').toLowerCase();
  if (fileType && !ACCEPTED_IMAGE_MIME_TYPES.includes(fileType)) {
    return {
      valid: false,
      error: `Unsupported file type (${file.type}). Please upload a PNG, JPG, JPEG, or WEBP screenshot.`,
    };
  }

  if (file.size === 0) {
    return {
      valid: false,
      error: 'The selected file is empty (0 bytes). Please choose a valid screenshot.',
    };
  }

  return visualPhishingService.validateFile(file);
};

const PHISHING_RULES = [
  {
    category: "Urgency / Pressure",
    pattern: /(urgent|immediately|act now|expires|expiring|suspended|within \d+ (minutes|hours)|limited time)/i,
    severity: "high",
    points: 30,
    description: "The screenshot contains language designed to create panic or urgency.",
    recommendation: "Take your time. Do not let urgency force you into clicking links or providing info."
  },
  {
    category: "Credential Request",
    pattern: /(verify your account|verify account|confirm your account|login|sign in|credentials|verify your identity|password|username)/i,
    severity: "high",
    points: 30,
    description: "The screenshot appears to request account credentials.",
    recommendation: "Avoid entering credentials until the sender and domain are verified."
  },
  {
    category: "Authentication Code Request",
    pattern: /(verify code|verification code|authentication code|authentication|security code|one time code|one-time code|one time password|otp|enter code|enter verification code|confirmation code)/i,
    severity: "medium",
    points: 20,
    description: "The content appears to involve an authentication or verification code.",
    recommendation: "Never share verification codes or OTPs with anyone, even support."
  },
  {
    category: "Financial / Payment",
    pattern: /(payment|bank|credit card|debit card|transaction|refund|invoice)/i,
    severity: "medium",
    points: 20,
    description: "The text references financial transactions or payment methods.",
    recommendation: "Verify payment requests through an official channel, not through emailed links."
  },
  {
    category: "Suspicious Link",
    pattern: /(http:\/\/|bit\.ly|tinyurl|t\.co)/i,
    severity: "medium",
    points: 20,
    description: "A shortened or unencrypted (HTTP) link was detected.",
    recommendation: "Do not open suspicious or shortened links. Always check the full destination URL."
  },
  {
    category: "Sensitive Information",
    pattern: /(pin|cvv|security number|card number|bank details)/i,
    severity: "high",
    points: 30,
    description: "The screenshot requests highly sensitive security codes or financial info.",
    recommendation: "Never share PINs, CVVs, or full card numbers."
  }
];

const analyzeTextForPhishing = (text) => {
  let score = 0;
  const indicators = [];
  const recommendations = new Set();

  if (!text) return { score: 0, indicators: [], recommendations: [] };

  // Normalize OCR text: lowercase, safely handle punctuation (preserve URL chars and hyphens), and collapse whitespace
  const normalizedText = text.toLowerCase().replace(/[^\w\s:/.-]/g, ' ').replace(/\s+/g, ' ').trim();

  PHISHING_RULES.forEach(rule => {
    if (rule.pattern.test(normalizedText)) {
      score += rule.points;
      indicators.push({
        category: rule.category,
        description: rule.description,
        severity: rule.severity
      });
      recommendations.add(rule.recommendation);
    }
  });

  return {
    score: Math.min(score, 100),
    indicators,
    recommendations: Array.from(recommendations)
  };
};

const getRiskLevel = (score) => {
  if (score < 30) return { label: 'Low', color: 'text-success' };
  if (score < 60) return { label: 'Medium', color: 'text-warning' };
  if (score < 80) return { label: 'High', color: 'text-danger' };
  return { label: 'Critical', color: 'text-danger' };
};

export default function ScreenshotAnalyzer() {
  const navigate = useNavigate();
  const location = useLocation();
  const { showToast } = useToast();
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [ocrProgress, setOcrProgress] = useState(null);
  const [extractedText, setExtractedText] = useState(null);
  const [analysisResults, setAnalysisResults] = useState(null);
  const [validationError, setValidationError] = useState(null);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState(0);
  const [copilotHandoffReceived, setCopilotHandoffReceived] = useState(false);
  const [pendingAutoScan, setPendingAutoScan] = useState(false);

  const fileInputRef = useRef(null);
  const isMountedRef = useRef(true);
  const isAnalyzingRef = useRef(false);
  const analysisSessionRef = useRef(0);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      analysisSessionRef.current += 1;
      isAnalyzingRef.current = false;
    };
  }, []);

  const applyValidatedFile = useCallback((file, { fromHandoff = false, autoScan = false } = {}) => {
    const validation = validateScreenshotFile(file);
    if (!validation.valid) {
      setValidationError(validation.error);
      showToast(validation.error, 'danger');
      return false;
    }

    let nextPreviewUrl;
    try {
      nextPreviewUrl = URL.createObjectURL(file);
    } catch {
      const msg = 'Unable to read the selected image file. Please try another screenshot.';
      setValidationError(msg);
      showToast(msg, 'danger');
      return false;
    }

    analysisSessionRef.current += 1;
    isAnalyzingRef.current = false;
    setSelectedFile(file);
    setPreviewUrl(nextPreviewUrl);
    setIsAnalyzing(false);
    setOcrProgress(null);
    setExtractedText(null);
    setAnalysisResults(null);
    setValidationError(null);
    setError(null);
    setActiveTab(0);
    setCopilotHandoffReceived(fromHandoff);
    setPendingAutoScan(Boolean(autoScan));
    return true;
  }, [showToast]);

  const handleAnalyze = useCallback(async (fileOverride = null) => {
    const targetFile = fileOverride instanceof Blob ? fileOverride : selectedFile;
    if (!targetFile || isAnalyzingRef.current) return;

    const validation = validateScreenshotFile(targetFile);
    if (!validation.valid) {
      setValidationError(validation.error);
      showToast(validation.error, 'danger');
      return;
    }

    const sessionId = ++analysisSessionRef.current;
    isAnalyzingRef.current = true;
    setIsAnalyzing(true);
    setOcrProgress('Initializing OCR engine...');
    setValidationError(null);
    setError(null);
    setExtractedText(null);
    setAnalysisResults(null);
    setActiveTab(0);

    try {
      const result = await Tesseract.recognize(
        targetFile,
        'eng',
        {
          logger: (m) => {
            if (!isMountedRef.current || analysisSessionRef.current !== sessionId) return;
            if (m.status === 'recognizing text') {
              setOcrProgress(`Analyzing... ${Math.round(m.progress * 100)}%`);
            } else {
              setOcrProgress(m.status);
            }
          }
        }
      );

      if (!isMountedRef.current || analysisSessionRef.current !== sessionId) return;

      const text = (result?.data?.text || '').trim();
      setExtractedText(text);
      setAnalysisResults(analyzeTextForPhishing(text));
      setOcrProgress('Complete');
    } catch (err) {
      console.error(err);
      if (!isMountedRef.current || analysisSessionRef.current !== sessionId) return;
      const errMsg = 'An error occurred during text extraction. Please try again with a clearer image.';
      setError(errMsg);
      showToast(errMsg, 'danger');
    } finally {
      if (analysisSessionRef.current === sessionId || !isMountedRef.current) {
        isAnalyzingRef.current = false;
      }
      if (isMountedRef.current && analysisSessionRef.current === sessionId) {
        setIsAnalyzing(false);
      }
    }
  }, [selectedFile, showToast]);

  // Consume transferred screenshot from AI Copilot or other security modules
  useEffect(() => {
    const timer = setTimeout(() => {
      const stateFile = location.state?.transferredFile;
      const shouldAuto = Boolean(location.state?.autoScan);
      const handoffFile = stateFile || consumeTransferredScreenshot();

      if (handoffFile) {
        applyValidatedFile(handoffFile, { fromHandoff: true, autoScan: shouldAuto });
        if (stateFile || location.state?.autoScan) {
          navigate(location.pathname, { replace: true, state: {} });
        }
      }
    }, 0);

    return () => clearTimeout(timer);
  }, [location.pathname, location.state, navigate, applyValidatedFile]);

  // Trigger autoScan once selectedFile state is committed (prevents stale closure)
  useEffect(() => {
    if (!pendingAutoScan || !selectedFile) return;

    const timer = setTimeout(() => {
      setPendingAutoScan(false);
      handleAnalyze(selectedFile);
    }, 150);

    return () => clearTimeout(timer);
  }, [pendingAutoScan, selectedFile, handleAnalyze]);

  const handleOpenVisualPhishing = () => {
    if (selectedFile) {
      setTransferredScreenshot(selectedFile);
    }
    navigate(ROUTES.VISUAL_PHISHING, {
      state: selectedFile ? { transferredFile: selectedFile } : undefined
    });
  };

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    applyValidatedFile(file);
  };

  const handleDragEnter = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isAnalyzing) setIsDragging(true);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isAnalyzing && !isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!e.currentTarget.contains(e.relatedTarget)) {
      setIsDragging(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (isAnalyzing) return;

    const file = e.dataTransfer?.files?.[0];
    if (!file) {
      const msg = 'No image file detected in drop. Please drop a PNG, JPG, JPEG, or WEBP screenshot.';
      setValidationError(msg);
      showToast(msg, 'danger');
      return;
    }

    applyValidatedFile(file);
  };

  const handleRemove = (e) => {
    e.stopPropagation();
    analysisSessionRef.current += 1;
    isAnalyzingRef.current = false;
    setPendingAutoScan(false);
    setSelectedFile(null);
    setPreviewUrl(null);
    setIsAnalyzing(false);
    setOcrProgress(null);
    setExtractedText(null);
    setAnalysisResults(null);
    setValidationError(null);
    setError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-8 max-w-7xl w-full min-w-0 mx-auto">
      <PageHeader 
        title="Analyze Screenshots"
        description="Analyze screenshots for suspicious phishing signals and security indicators."
        badge="Browser-based analysis"
        icon={<FiCamera />}
      />

      {/* Copilot Handoff Banner */}
      {copilotHandoffReceived && (
        <div className="flex items-center justify-between p-4 rounded-xl bg-accent/10 border border-accent/40 text-text-primary text-sm shadow-sm animate-fade-in">
          <div className="flex items-center gap-3 min-w-0">
            <span className="p-2 rounded-lg bg-accent/20 text-accent shrink-0">
              <FiCamera size={18} />
            </span>
            <div>
              <p className="font-semibold text-text-primary">Screenshot Received from Security Copilot</p>
              <p className="text-xs text-text-secondary">Your image has been transferred and is ready for analysis. Click "Analyze Screenshot" below to run OCR text extraction.</p>
            </div>
          </div>
          <button
            onClick={() => setCopilotHandoffReceived(false)}
            className="text-text-muted hover:text-text-primary p-1.5 cursor-pointer rounded-lg hover:bg-surface transition-colors"
            title="Dismiss notification"
          >
            <FiX size={16} />
          </button>
        </div>
      )}

      {/* Validation Error Banner */}
      {validationError && (
        <div role="alert" className="flex items-center justify-between gap-3 p-4 rounded-xl bg-danger/10 border border-danger/30 text-danger text-sm shadow-sm">
          <div className="flex items-center gap-3 min-w-0">
            <FiAlertCircle size={18} className="shrink-0" />
            <p className="font-medium break-words">{validationError}</p>
          </div>
          <button
            type="button"
            onClick={() => setValidationError(null)}
            className="text-danger/80 hover:text-danger p-1 cursor-pointer rounded-lg hover:bg-danger/10 transition-colors shrink-0"
            aria-label="Dismiss validation error"
          >
            <FiX size={16} />
          </button>
        </div>
      )}

      {/* Main Upload Section */}
      <Card className="p-1.5 sm:p-2 w-full min-w-0">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-4 w-full min-w-0">
          {/* Left: Upload Area */}
          {previewUrl ? (
            <div className="p-4 sm:p-8 flex flex-col items-center justify-center text-center border-2 border-border rounded-xl bg-surface min-h-[350px] sm:min-h-[400px] w-full min-w-0">
              <img src={previewUrl} alt="Screenshot Preview" className="max-h-[220px] sm:max-h-[260px] max-w-full object-contain rounded-lg shadow-sm border border-border mb-6" />
              <p className="text-sm font-medium text-text-primary truncate max-w-full px-4 mb-4">
                {selectedFile?.name}
              </p>
              <Button variant="outline" onClick={handleRemove} disabled={isAnalyzing}>
                Clear Screenshot
              </Button>
            </div>
          ) : (
            <div
              className={`p-6 sm:p-10 flex flex-col items-center justify-center text-center border-2 border-dashed rounded-xl transition-colors cursor-pointer group min-h-[350px] sm:min-h-[400px] w-full min-w-0 ${
                isDragging
                  ? 'border-accent bg-accent/10'
                  : 'border-border bg-surface hover:bg-surface-hover hover:border-primary/50'
              }`}
              onClick={() => !isAnalyzing && fileInputRef.current?.click()}
              onDragEnter={handleDragEnter}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
            >
              <input
                type="file"
                aria-label="Upload screenshot file"
                className="hidden"
                ref={fileInputRef}
                accept="image/png, image/jpeg, image/jpg, image/webp"
                onChange={handleFileChange}
                disabled={isAnalyzing}
              />
              <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
                <FiUploadCloud size={28} className="text-primary" />
              </div>
              <h3 className="text-lg font-medium text-text-primary mb-2">Upload a screenshot</h3>
              <p className="text-sm text-text-secondary mb-1">
                {isDragging ? 'Release to upload screenshot' : 'Drop your screenshot here or choose a file'}
              </p>
              <p className="text-xs text-text-muted mb-8">PNG, JPG, JPEG, or WEBP (max 10 MB)</p>
              <Button variant="primary" disabled={isAnalyzing} onClick={(e) => {
                e.stopPropagation();
                fileInputRef.current?.click();
              }}>
                Choose Screenshot
              </Button>
            </div>
          )}

          {/* Right: Analysis Preview */}
          <div className="p-6 sm:p-10 flex flex-col items-center justify-center text-center bg-bg-elevated rounded-xl min-h-[350px] sm:min-h-[400px] w-full min-w-0">
            {isAnalyzing ? (
              <>
                <div className="w-16 h-16 rounded-full bg-surface border border-border flex items-center justify-center mb-6">
                  <FiShield size={28} className="text-accent" />
                </div>
                <h3 className="text-lg font-medium text-text-primary mb-2">Analyzing Screenshot</h3>
                <p className="text-sm text-text-secondary max-w-xs mb-6 capitalize">
                  {ocrProgress || 'Initializing engine...'}
                </p>
                <div className="w-full max-w-xs h-1.5 bg-border rounded-full overflow-hidden">
                  <div className="h-full bg-accent animate-pulse w-full" />
                </div>
              </>
            ) : error ? (
              <>
                <div className="w-16 h-16 rounded-full bg-surface border border-border flex items-center justify-center mb-6">
                  <FiAlertCircle size={28} className="text-danger" />
                </div>
                <h3 className="text-lg font-medium text-danger mb-2">Analysis Failed</h3>
                <p className="text-sm text-text-secondary max-w-xs">{error}</p>
                <div className="mt-8">
                  <Button variant="outline" onClick={() => handleAnalyze()}>Try Again</Button>
                </div>
              </>
            ) : analysisResults ? (
              <>
                <div className="text-xs font-mono text-text-muted mb-4 uppercase tracking-wider">Frontend Heuristic Analysis</div>
                <div className="w-24 h-24 rounded-full bg-surface border-4 border-border flex items-center justify-center mb-4 relative">
                  <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 100 100">
                    <circle cx="50" cy="50" r="46" fill="none" stroke="currentColor" strokeWidth="8" className="text-border opacity-50" />
                    <circle
                      cx="50" cy="50" r="46" fill="none" stroke="currentColor" strokeWidth="8"
                      strokeDasharray={`${(analysisResults.score / 100) * 289} 289`}
                      className={getRiskLevel(analysisResults.score).color}
                    />
                  </svg>
                  <span className={`text-2xl font-display font-bold ${getRiskLevel(analysisResults.score).color}`}>
                    {analysisResults.score}
                  </span>
                </div>
                <h3 className={`text-xl font-medium mb-1 ${getRiskLevel(analysisResults.score).color}`}>
                  {getRiskLevel(analysisResults.score).label} Risk
                </h3>
                <p className="text-sm text-text-secondary max-w-xs">
                  {analysisResults.indicators.length} suspicious indicator(s) found.
                </p>
                <div className="mt-6">
                  <Button variant="outline" onClick={() => handleAnalyze()}>Re-Analyze</Button>
                </div>
              </>
            ) : (
              <>
                <div className="w-16 h-16 rounded-full bg-surface border border-border flex items-center justify-center mb-6">
                  <FiShield size={28} className={previewUrl ? "text-accent" : "text-text-muted"} />
                </div>
                <h3 className="text-lg font-medium text-text-primary mb-2">
                  {previewUrl ? 'Ready to Analyze' : 'Waiting for Screenshot'}
                </h3>
                <p className="text-sm text-text-secondary max-w-xs">
                  {previewUrl
                    ? 'Click below to begin extracting text and detecting threats.'
                    : 'Upload a screenshot to begin security analysis.'}
                </p>
                {previewUrl && (
                  <div className="mt-8">
                    <Button variant="primary" onClick={() => handleAnalyze()}>Analyze Screenshot</Button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </Card>

      {/* 3 Small Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 w-full min-w-0">
        {[
          { icon: FiType, title: 'OCR Analysis', desc: 'Extract visible text from screenshots.', color: 'text-primary bg-primary/10' },
          { icon: FiAlertCircle, title: 'Threat Indicators', desc: 'Identify suspicious phrases, links and requests.', color: 'text-danger bg-danger/10' },
          { icon: FiCheckCircle, title: 'Risk Assessment', desc: 'Understand the potential security risk.', color: 'text-success bg-success/10' },
        ].map((item) => (
          <Card key={item.title} className="p-5 flex items-start gap-4 min-w-0 w-full">
            <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${item.color}`}>
              <item.icon size={18} />
            </div>
            <div className="min-w-0 flex-1">
              <h4 className="text-sm font-medium text-text-primary mb-1 break-words">{item.title}</h4>
              <p className="text-xs text-text-secondary leading-relaxed break-words">{item.desc}</p>
            </div>
          </Card>
        ))}
      </div>

      {/* Security Analysis Tabs */}
      <div className="w-full min-w-0">
        <h3 className="text-lg font-display font-semibold text-text-primary mb-4">Security Analysis</h3>
        <Card className="overflow-hidden w-full min-w-0">
          <div className="flex border-b border-border px-2 overflow-x-auto scrollbar-none">
            {['Detected Indicators', 'Extracted Text', 'Recommendations'].map((tab, i) => (
              <button
                key={tab}
                onClick={() => setActiveTab(i)}
                className={`px-4 py-3 text-sm font-medium border-b-2 transition-colors shrink-0 whitespace-nowrap ${activeTab === i
                    ? 'border-accent text-accent'
                    : 'border-transparent text-text-secondary hover:text-text-primary hover:border-border'
                  }`}
              >
                {tab}
              </button>
            ))}
          </div>
          <div className="p-4 sm:p-8 w-full min-w-0">
            {activeTab === 0 && analysisResults ? (
              <div className="text-left space-y-4 max-h-[400px] overflow-y-auto pr-2 w-full min-w-0">
                {analysisResults.indicators.length > 0 ? (
                  analysisResults.indicators.map((ind, i) => (
                    <div key={i} className="p-4 rounded-lg border border-border bg-surface flex items-start gap-4 min-w-0 w-full">
                      <div className={`mt-1.5 shrink-0 w-2 h-2 rounded-full ${ind.severity === 'high' ? 'bg-danger' : 'bg-warning'}`} />
                      <div className="min-w-0 flex-1">
                        <h5 className="text-sm font-medium text-text-primary mb-1 break-words">{ind.category}</h5>
                        <p className="text-sm text-text-secondary break-words">{ind.description}</p>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="text-center py-8">
                    <FiCheckCircle size={32} className="mx-auto text-success mb-3" />
                    <h5 className="font-medium text-text-primary mb-1">No suspicious indicators detected</h5>
                    <p className="text-sm text-text-secondary">No obvious phishing signs were found by the current rules.</p>
                  </div>
                )}
              </div>
            ) : activeTab === 1 && extractedText !== null ? (
              <div className="text-left bg-surface border border-border p-4 sm:p-6 rounded-lg max-h-[400px] overflow-y-auto overflow-x-auto w-full min-w-0">
                {extractedText ? (
                  <pre className="text-sm text-text-secondary whitespace-pre-wrap font-mono break-words break-all max-w-full">
                    {extractedText}
                  </pre>
                ) : (
                  <p className="text-sm text-text-muted italic text-center py-4">No readable text detected in this screenshot.</p>
                )}
              </div>
            ) : activeTab === 2 && analysisResults ? (
              <div className="text-left space-y-3 max-h-[400px] overflow-y-auto pr-2 w-full min-w-0">
                {analysisResults.recommendations.length > 0 ? (
                  analysisResults.recommendations.map((rec, i) => (
                    <div key={i} className="p-4 rounded-lg bg-primary/10 border border-primary/20 flex items-start gap-3 min-w-0 w-full">
                      <FiAlertCircle className="text-primary mt-0.5 shrink-0" size={16} />
                      <p className="text-sm text-text-primary min-w-0 flex-1 break-words">{rec}</p>
                    </div>
                  ))
                ) : (
                  <div className="text-center py-8">
                    <p className="text-sm text-text-secondary">No specific recommendations at this time. Stay vigilant.</p>
                  </div>
                )}
              </div>
            ) : (
              <div className="text-center py-8">
                <div className="w-12 h-12 rounded-full bg-surface border border-border flex items-center justify-center mx-auto mb-4">
                  <FiFileText size={20} className="text-text-muted" />
                </div>
                <h4 className="text-text-primary font-medium mb-1">
                  {activeTab === 1 ? 'Extracted text will appear here.' : 'No analysis results yet.'}
                </h4>
                <p className="text-sm text-text-secondary">Upload a screenshot and run analysis to begin.</p>
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* Advanced Investigation Call-to-Action */}
      {(selectedFile || analysisResults) && (
        <Card className="p-5 sm:p-6 border border-accent/30 bg-surface/80 hover:border-accent/50 transition-colors w-full min-w-0 shadow-sm animate-fade-in">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0 flex-1">
              <div className="w-10 h-10 rounded-xl bg-accent/10 border border-accent/25 flex items-center justify-center shrink-0 text-accent mt-0.5">
                <FiEye size={20} />
              </div>
              <div className="min-w-0 flex-1">
                <h4 className="text-sm font-semibold text-text-primary mb-1">
                  Want to investigate further?
                </h4>
                <p className="text-xs text-text-secondary leading-relaxed">
                  Explore detailed evidence, suspicious text highlights, and rule-by-rule findings in the Visual Phishing Detection Lab.
                </p>
              </div>
            </div>
            <Button
              variant="accent"
              onClick={handleOpenVisualPhishing}
              className="text-xs font-semibold px-4 py-2.5 shrink-0 self-start sm:self-auto cursor-pointer"
            >
              Open Visual Phishing Detection &rarr;
            </Button>
          </div>
        </Card>
      )}

      {/* NEW INFORMATIONAL SECTION: What We Analyze */}
      <div className="pt-8 border-t border-border mt-12 w-full min-w-0">
        <h3 className="text-xl font-display font-semibold text-text-primary mb-2">What We Analyze</h3>
        <p className="text-sm text-text-secondary mb-6 max-w-2xl">
          The analyzer extracts visible text from your screenshot and evaluates it against known phishing patterns and social engineering tactics.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 w-full min-w-0">
          {[
            { icon: FiClock, title: 'Urgency & Pressure', desc: 'Checks for language designed to create panic or force immediate action.' },
            { icon: FiLock, title: 'Credential Requests', desc: 'Looks for text requesting passwords, usernames, or account verification.' },
            { icon: FiKey, title: 'Authentication Codes', desc: 'Identifies requests for OTPs, security codes, or 2FA tokens.' },
            { icon: FiCreditCard, title: 'Financial Information', desc: 'Detects references to bank details, credit cards, or transactions.' },
            { icon: FiLink, title: 'Suspicious Links', desc: 'Examines extracted text for unencrypted HTTP links or common URL shorteners.' },
            { icon: FiEye, title: 'Sensitive Data', desc: 'Looks for requests for PINs, CVVs, or personal security details.' }
          ].map((item, idx) => (
            <Card key={idx} className="p-5 flex items-start gap-4 bg-surface/50 hover:bg-surface transition-colors min-w-0 w-full">
              <div className="w-10 h-10 rounded-lg bg-bg-elevated border border-border flex items-center justify-center shrink-0">
                <item.icon className="text-accent" size={18} />
              </div>
              <div className="min-w-0 flex-1">
                <h4 className="text-sm font-medium text-text-primary mb-1 break-words">{item.title}</h4>
                <p className="text-xs text-text-secondary leading-relaxed break-words">{item.desc}</p>
              </div>
            </Card>
          ))}
        </div>
      </div>

      {/* NEW INFORMATIONAL SECTION: Workflow & Results */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 sm:gap-8 mt-8 pb-12 w-full min-w-0">
        
        {/* How It Works */}
        <div className="min-w-0 w-full">
          <h3 className="text-xl font-display font-semibold text-text-primary mb-4">How It Works</h3>
          <Card className="p-0 overflow-hidden bg-surface/50 w-full min-w-0">
            <div className="divide-y divide-border w-full min-w-0">
              {[
                { step: '1', title: 'Upload Screenshot', desc: 'Your image is loaded securely in your browser.' },
                { step: '2', title: 'Text Extraction (OCR)', desc: 'The engine reads all visible text from the image.' },
                { step: '3', title: 'Pattern Matching', desc: 'Extracted text is evaluated against phishing heuristics.' },
                { step: '4', title: 'Risk Assessment', desc: 'A final security verdict and score is generated.' }
              ].map((item, idx) => (
                <div key={idx} className="p-4 flex items-center gap-4 min-w-0 w-full">
                  <div className="w-8 h-8 rounded-full bg-bg-elevated border border-border flex items-center justify-center shrink-0 text-xs font-bold text-text-muted font-mono">
                    {item.step}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h5 className="text-sm font-medium text-text-primary break-words">{item.title}</h5>
                    <p className="text-xs text-text-secondary break-words">{item.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>

        {/* What Results Include */}
        <div className="min-w-0 w-full">
          <h3 className="text-xl font-display font-semibold text-text-primary mb-4">What Results Include</h3>
          <Card className="p-6 bg-surface/50 h-full w-full min-w-0">
            <div className="space-y-5 w-full min-w-0">
              <div className="flex items-start gap-3 min-w-0 w-full">
                <FiActivity className="text-primary shrink-0 mt-0.5" size={18} />
                <div className="min-w-0 flex-1">
                  <h5 className="text-sm font-medium text-text-primary mb-1 break-words">Risk Assessment</h5>
                  <p className="text-xs text-text-secondary break-words">A quantified security score from 0-100 indicating the threat level.</p>
                </div>
              </div>
              <div className="flex items-start gap-3 min-w-0 w-full">
                <FiAlertCircle className="text-warning shrink-0 mt-0.5" size={18} />
                <div className="min-w-0 flex-1">
                  <h5 className="text-sm font-medium text-text-primary mb-1 break-words">Detected Indicators</h5>
                  <p className="text-xs text-text-secondary break-words">A detailed breakdown of every suspicious phrase or pattern found in the text.</p>
                </div>
              </div>
              <div className="flex items-start gap-3 min-w-0 w-full">
                <FiFileText className="text-text-muted shrink-0 mt-0.5" size={18} />
                <div className="min-w-0 flex-1">
                  <h5 className="text-sm font-medium text-text-primary mb-1 break-words">Extracted Text</h5>
                  <p className="text-xs text-text-secondary break-words">The raw OCR output so you can verify exactly what the engine analyzed.</p>
                </div>
              </div>
              <div className="flex items-start gap-3 min-w-0 w-full">
                <FiCheckCircle className="text-success shrink-0 mt-0.5" size={18} />
                <div className="min-w-0 flex-1">
                  <h5 className="text-sm font-medium text-text-primary mb-1 break-words">Security Recommendations</h5>
                  <p className="text-xs text-text-secondary break-words">Actionable advice on how to handle the specific threats detected.</p>
                </div>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
