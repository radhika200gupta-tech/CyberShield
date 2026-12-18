import { createWorker } from 'tesseract.js';
import { 
  analyzePhishingHeuristics, 
  getRiskLevel, 
  extractWordsFromBlocks 
} from '../utils/phishingHeuristics.js';

/**
 * Verify image decodability and apply offscreen canvas preprocessing
 * for optimal optical character recognition without altering the original inspection view.
 */
export async function verifyAndPreprocessImage(file) {
  return new Promise((resolve, reject) => {
    // Pass-through in non-browser / SSR environment
    if (typeof window === 'undefined' || typeof Image === 'undefined') {
      resolve({
        processedSource: file,
        scaleFactor: 1,
        naturalWidth: 0,
        naturalHeight: 0
      });
      return;
    }

    let objectUrl;
    try {
      objectUrl = URL.createObjectURL(file);
    } catch {
      reject(new Error("Unable to create local URL for screenshot file."));
      return;
    }

    const img = new Image();

    img.onload = () => {
      try {
        const naturalWidth = img.naturalWidth || img.width;
        const naturalHeight = img.naturalHeight || img.height;

        if (naturalWidth === 0 || naturalHeight === 0) {
          URL.revokeObjectURL(objectUrl);
          reject(new Error("Screenshot has 0x0 dimensions and cannot be processed."));
          return;
        }

        // Determine optimal OCR scaling factor
        // Small screenshots (< 1000px) benefit from high-quality upscaling (up to 2.5x)
        // Very large images (> 2400px) are scaled down to preserve memory and speed
        let scaleFactor = 1;
        if (naturalWidth < 1000) {
          scaleFactor = Math.min(2.5, 1400 / naturalWidth);
        } else if (naturalWidth > 2400) {
          scaleFactor = 2400 / naturalWidth;
        }

        const targetWidth = Math.round(naturalWidth * scaleFactor);
        const targetHeight = Math.round(naturalHeight * scaleFactor);

        const canvas = document.createElement('canvas');
        canvas.width = targetWidth;
        canvas.height = targetHeight;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });

        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          resolve({
            processedSource: file,
            scaleFactor: 1,
            naturalWidth,
            naturalHeight
          });
          return;
        }

        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

        // Preprocessing: mild contrast normalization to sharpen character boundaries
        const imageData = ctx.getImageData(0, 0, targetWidth, targetHeight);
        const data = imageData.data;
        const contrastFactor = 1.15; // +15% contrast boost
        const intercept = 128 * (1 - contrastFactor);

        for (let i = 0; i < data.length; i += 4) {
          const gray = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
          const adjusted = Math.min(255, Math.max(0, gray * contrastFactor + intercept));
          data[i] = adjusted;
          data[i + 1] = adjusted;
          data[i + 2] = adjusted;
        }
        ctx.putImageData(imageData, 0, 0);

        canvas.toBlob((blob) => {
          URL.revokeObjectURL(objectUrl);
          if (blob) {
            resolve({
              processedSource: blob,
              scaleFactor,
              naturalWidth,
              naturalHeight
            });
          } else {
            resolve({
              processedSource: canvas,
              scaleFactor,
              naturalWidth,
              naturalHeight
            });
          }
        }, 'image/png');

      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve({
          processedSource: file,
          scaleFactor: 1,
          naturalWidth: img.naturalWidth || 0,
          naturalHeight: img.naturalHeight || 0
        });
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Screenshot decode failed. The file appears to be corrupted, truncated, or an unreadable graphic format."));
    };

    img.src = objectUrl;
  });
}

/**
 * Visual Phishing Detection Service
 * Coordinates optical character recognition (OCR) via Tesseract.js WASM worker
 * and runs explainable phishing heuristics on extracted text.
 */
class VisualPhishingService {
  constructor() {
    this.isAnalyzing = false;
    this.worker = null;
    this.workerPromise = null;
    this.activeLogger = null;
  }

  /**
   * Validate uploaded image file format (PNG, JPG, WEBP) and size (<= 10MB)
   */
  validateFile(file) {
    if (!file) {
      return { valid: false, error: 'No file was provided.' };
    }

    const acceptedTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
    const fileType = file.type ? file.type.toLowerCase() : '';
    const fileName = file.name ? file.name.toLowerCase() : '';
    
    const isValidFormat = acceptedTypes.includes(fileType) || 
      fileName.endsWith('.png') || 
      fileName.endsWith('.jpg') || 
      fileName.endsWith('.jpeg') || 
      fileName.endsWith('.webp');

    if (!isValidFormat) {
      return {
        valid: false,
        error: 'Unsupported file format. Please upload a PNG, JPG, JPEG, or WEBP screenshot.'
      };
    }

    // 10MB limit
    const maxSizeBytes = 10 * 1024 * 1024;
    if (file.size > maxSizeBytes) {
      const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
      return {
        valid: false,
        error: `File size exceeds the 10 MB limit (${sizeMb} MB). Please select a smaller screenshot.`
      };
    }

    return { valid: true };
  }

  /**
   * Format byte count to human-readable string (B, KB, MB)
   */
  formatBytes(bytes) {
    if (!bytes || bytes === 0) return '0 B';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  /**
   * Get or initialize reusable Tesseract WASM worker instance
   */
  async getWorker(onProgress = () => {}) {
    if (this.worker) {
      return this.worker;
    }

    if (this.workerPromise) {
      return this.workerPromise;
    }

    this.workerPromise = (async () => {
      try {
        onProgress('Initializing Tesseract OCR engine (WASM worker)...', 10);
        const worker = await createWorker('eng', 1, {
          logger: message => {
            if (this.activeLogger) {
              this.activeLogger(message);
            }
          }
        });
        this.worker = worker;
        return worker;
      } catch (err) {
        this.worker = null;
        throw err;
      } finally {
        this.workerPromise = null;
      }
    })();

    return this.workerPromise;
  }

  /**
   * Terminate and clean up Tesseract worker
   */
  async terminateWorker() {
    if (this.worker) {
      try {
        await this.worker.terminate();
      } catch (e) {
        console.warn("Error terminating OCR worker:", e);
      } finally {
        this.worker = null;
      }
    }
  }

  /**
   * Create an explicit OCR_FAILED result state
   */
  createFailedResult(file, errorMessage) {
    const risk = getRiskLevel(0, false, 'OCR_FAILED');
    return {
      id: Date.now().toString(),
      fileName: file?.name || 'unknown-screenshot',
      fileSize: this.formatBytes(file?.size || 0),
      status: 'OCR_FAILED',
      text: '',
      confidence: 0,
      wordsCount: 0,
      isUnreadable: true,
      isInsufficientEvidence: false,
      score: 0,
      displayScore: 'N/A',
      risk,
      indicators: [],
      matchingWords: [],
      detectedUrls: [],
      allRulesEvaluated: [],
      scoringBreakdown: {
        baseScore: 0,
        compoundingBonus: 0,
        rawScore: 0,
        finalScore: 0,
        isCapped: false,
        detectedRules: []
      },
      textSignals: 0,
      urlSignals: 0,
      urgencyCount: 0,
      credentialCount: 0,
      urlCount: 0,
      impersonationCount: 0,
      financialCount: 0,
      accountPressureCount: 0,
      processingTime: '0.0',
      date: new Date().toLocaleString(),
      error: errorMessage
    };
  }

  /**
   * Run OCR text extraction and heuristic analysis on an image file
   */
  async analyzeImage(file, onProgress = () => {}, onTimelineEvent = () => {}) {
    if (this.isAnalyzing) {
      throw new Error("Another visual analysis is already running. Please wait for it to finish.");
    }

    const validation = this.validateFile(file);
    if (!validation.valid) {
      throw new Error(validation.error);
    }

    this.isAnalyzing = true;
    const startTime = performance.now();

    try {
      // Step 1: Log initialization events
      onTimelineEvent({ 
        id: 'evt-load', 
        time: new Date().toLocaleTimeString(), 
        msg: `Screenshot loaded: ${file.name} (${this.formatBytes(file.size)})`, 
        type: 'info' 
      });

      // Step 2: Image decoding and preprocessing
      onTimelineEvent({ 
        id: 'evt-prep', 
        time: new Date().toLocaleTimeString(), 
        msg: 'Decoding image and preparing optimal resolution canvas...', 
        type: 'info' 
      });
      onProgress('Verifying and preprocessing screenshot...', 15);

      const { processedSource, scaleFactor, naturalWidth, naturalHeight } = 
        await verifyAndPreprocessImage(file);

      // Step 3: Initialize / acquire OCR worker
      onTimelineEvent({ 
        id: 'evt-init', 
        time: new Date().toLocaleTimeString(), 
        msg: `Initializing Tesseract OCR engine (Source dimensions: ${naturalWidth}×${naturalHeight}px)...`, 
        type: 'info' 
      });

      // Set up progress logger for this specific analysis run
      this.activeLogger = (message) => {
        if (message.status === 'recognizing text') {
          const progressPct = Math.round((message.progress || 0) * 100);
          onProgress(`Extracting visible text... ${progressPct}%`, progressPct);
        } else if (message.status === 'loading tesseract core') {
          onProgress('Loading optical engine...', 25);
        } else if (message.status === 'initializing api') {
          onProgress('Configuring character dictionary...', 35);
        } else {
          const pct = message.progress ? Math.round(message.progress * 100) : 0;
          onProgress(message.status, pct);
        }
      };

      const worker = await this.getWorker(onProgress);

      // Step 4: Execute OCR recognition with blocks enabled
      onProgress('Executing optical character recognition...', 40);
      const ocrResult = await worker.recognize(
        processedSource,
        {},
        { text: true, blocks: true }
      );

      const rawText = ocrResult?.data?.text?.trim() || "";
      const confidence = Math.round(ocrResult?.data?.confidence || 0);

      // Extract words and bounding boxes, normalizing back to original image dimensions
      const words = extractWordsFromBlocks(ocrResult?.data?.blocks, scaleFactor);
      const rawWords = rawText ? rawText.split(/\s+/).filter(Boolean) : [];
      const wordsCount = words.length > 0 ? words.length : rawWords.length;

      onTimelineEvent({ 
        id: 'evt-text', 
        time: new Date().toLocaleTimeString(), 
        msg: `Text extraction complete (${wordsCount} words, ${confidence}% confidence)`, 
        type: wordsCount > 0 ? 'success' : 'warning' 
      });

      // Step 5: Run explainable heuristics engine
      onTimelineEvent({ 
        id: 'evt-heur', 
        time: new Date().toLocaleTimeString(), 
        msg: 'Evaluating phishing heuristics (urgency, credentials, OTP, links)...', 
        type: 'info' 
      });
      
      const analysis = analyzePhishingHeuristics(ocrResult, words);

      if (analysis.indicators.length > 0) {
        for (let idx = 0; idx < analysis.indicators.length; idx++) {
          const indicator = analysis.indicators[idx];
          onTimelineEvent({
            id: `evt-ind-${idx}-${Date.now()}`,
            time: new Date().toLocaleTimeString(),
            msg: `FLAGGED: ${indicator.category} [${indicator.severity.toUpperCase()}] — "${indicator.matchedText}"`,
            type: indicator.severity === 'High' ? 'error' : 'warning'
          });
        }
      } else if (analysis.status === 'INSUFFICIENT_EVIDENCE') {
        onTimelineEvent({ 
          id: 'evt-unreadable', 
          time: new Date().toLocaleTimeString(), 
          msg: 'Insufficient readable text extracted to establish conclusive heuristic assessment. Marked INSUFFICIENT EVIDENCE.', 
          type: 'warning' 
        });
      } else {
        onTimelineEvent({ 
          id: 'evt-clean', 
          time: new Date().toLocaleTimeString(), 
          msg: `No standard phishing indicators flagged across ${wordsCount} readable words. Classified as LOW RISK.`, 
          type: 'success' 
        });
      }

      const processingTime = ((performance.now() - startTime) / 1000).toFixed(1);

      onTimelineEvent({ 
        id: 'evt-done', 
        time: new Date().toLocaleTimeString(), 
        msg: `Analysis complete in ${processingTime}s — Assessment: ${analysis.risk.label} (${analysis.displayScore === 'N/A' ? 'N/A' : analysis.score + '/100'})`, 
        type: 'success' 
      });

      // Step 6: Assemble comprehensive results payload
      const finalResult = {
        id: Date.now().toString(),
        fileName: file.name,
        fileSize: this.formatBytes(file.size),
        status: analysis.status,
        text: rawText,
        confidence,
        wordsCount,
        isUnreadable: wordsCount === 0 || rawText.length === 0,
        isInsufficientEvidence: analysis.isInsufficientEvidence,
        score: analysis.score,
        displayScore: analysis.displayScore,
        risk: analysis.risk,
        indicators: analysis.indicators,
        matchingWords: analysis.matchingWords,
        detectedUrls: analysis.detectedUrls,
        allRulesEvaluated: analysis.allRulesEvaluated,
        scoringBreakdown: analysis.scoringBreakdown,
        textSignals: analysis.textSignals,
        urlSignals: analysis.urlSignals,
        urgencyCount: analysis.urgencyCount,
        credentialCount: analysis.credentialCount,
        urlCount: analysis.urlCount,
        impersonationCount: analysis.impersonationCount,
        financialCount: analysis.financialCount,
        accountPressureCount: analysis.accountPressureCount,
        processingTime,
        date: new Date().toLocaleString()
      };

      this.saveToHistory(finalResult);
      return finalResult;

    } catch (err) {
      console.error("Visual Phishing OCR error:", err);
      // Clean up damaged worker on error
      await this.terminateWorker();

      onTimelineEvent({ 
        id: 'evt-err', 
        time: new Date().toLocaleTimeString(), 
        msg: `Analysis failed: ${err.message || 'OCR extraction error'}`, 
        type: 'error' 
      });
      throw err;
    } finally {
      this.activeLogger = null;
      this.isAnalyzing = false;
    }
  }

  /**
   * Save lightweight summary to localStorage for history retrieval
   */
  saveToHistory(result) {
    try {
      const history = this.getHistory();
      const lightweight = {
        id: result.id,
        fileName: result.fileName,
        fileSize: result.fileSize,
        status: result.status,
        score: result.score,
        displayScore: result.displayScore,
        date: result.date,
        riskLabel: result.risk?.label || 'UNKNOWN',
        riskColor: result.risk?.color || 'text-text-muted',
        topIndicator: result.indicators?.length > 0 
          ? result.indicators[0].category 
          : result.status === 'INSUFFICIENT_EVIDENCE' 
            ? 'Inconclusive / Insufficient Text' 
            : result.status === 'OCR_FAILED'
              ? 'OCR Processing Failed'
              : 'Clean / Low Risk',
        indicatorsCount: result.indicators?.length || 0
      };
      const updated = [lightweight, ...history.filter(h => h.id !== result.id)].slice(0, 10);
      localStorage.setItem('visualPhishingHistory', JSON.stringify(updated));
    } catch (e) {
      console.warn("Could not save to history", e);
    }
  }

  getHistory() {
    try {
      const hist = localStorage.getItem('visualPhishingHistory');
      return hist ? JSON.parse(hist) : [];
    } catch {
      return [];
    }
  }

  clearHistory() {
    try {
      localStorage.removeItem('visualPhishingHistory');
    } catch {
      // ignore
    }
  }
}

export const visualPhishingService = new VisualPhishingService();
