import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  FileUp,
  ScanText,
  Loader2,
  Copy,
  Check,
  Download,
  RefreshCw,
  AlertCircle,
  FileText,
  Trash2,
  Image as ImageIcon,
  Plus,
  ZoomIn,
  ZoomOut,
  CheckCircle2,
  SearchX,
} from 'lucide-react';
import Tesseract from 'tesseract.js';
import { useLanguage } from '../../contexts/LanguageContext';
import { emitDocumentCleared, emitDocumentDirty } from '../../contexts/UnsavedChangesContext';

type ScanStatus = 'queued' | 'checking' | 'extracting' | 'done' | 'no-text' | 'error';

interface ImageScanItem {
  id: string;
  file: File;
  previewUrl: string;
  status: ScanStatus;
  stageMessage: string;
  progress: number;
  hasText: boolean | null;
  extractedText: string;
  detectedLanguage?: string;
  errorMessage?: string;
}

const LANGUAGE_OPTIONS = [
  { value: 'auto', label: 'Auto-Detect (Recommended)', tessCode: 'eng' },
  { value: 'English', label: 'English', tessCode: 'eng' },
  { value: 'Spanish', label: 'Spanish', tessCode: 'spa' },
  { value: 'French', label: 'French', tessCode: 'fra' },
  { value: 'German', label: 'German', tessCode: 'deu' },
  { value: 'Portuguese', label: 'Portuguese', tessCode: 'por' },
  { value: 'Italian', label: 'Italian', tessCode: 'ita' },
  { value: 'Arabic', label: 'Arabic', tessCode: 'ara' },
  { value: 'Hindi', label: 'Hindi', tessCode: 'hin' },
  { value: 'Urdu', label: 'Urdu', tessCode: 'urd' },
];

const ACCEPTED_IMAGE_REGEX = /\.(png|jpe?g|webp|bmp|gif|tiff?|avif|svg)$/i;

function createItemId(): string {
  return `img_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

async function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode the selected image file.'));
    img.src = src;
  });
}

function isCanvasUniformBlank(ctx: CanvasRenderingContext2D, width: number, height: number): boolean {
  const sampleW = Math.min(width, 96);
  const sampleH = Math.min(height, 96);
  const data = ctx.getImageData(0, 0, sampleW, sampleH).data;
  if (data.length < 4) return true;

  let sum = 0;
  let sumSq = 0;
  const stepX = Math.max(1, Math.floor(width / sampleW));
  const stepY = Math.max(1, Math.floor(height / sampleH));
  let count = 0;

  // Read downsampled grid directly from full canvas if smaller, otherwise sample drawn pixels
  const full = ctx.getImageData(0, 0, width, height).data;
  for (let y = 0; y < height; y += stepY) {
    for (let x = 0; x < width; x += stepX) {
      const idx = (y * width + x) * 4;
      const lum = 0.299 * full[idx] + 0.587 * full[idx + 1] + 0.114 * full[idx + 2];
      sum += lum;
      sumSq += lum * lum;
      count++;
    }
  }
  if (count === 0) return true;
  const mean = sum / count;
  const variance = sumSq / count - mean * mean;
  return variance < 2.2;
}

async function prepareImagePayloads(previewUrl: string): Promise<{
  isBlank: boolean;
  apiBase64: string;
  apiMime: string;
  ocrCanvasUrl: string;
  ocrHighContrastUrl: string;
}> {
  const img = await loadImageElement(previewUrl);
  const srcW = Math.max(1, img.naturalWidth || img.width || 1);
  const srcH = Math.max(1, img.naturalHeight || img.height || 1);

  // Prepare crisp bitmap for AI Vision (capped at 2200px max edge for fast upload & crystal legibility)
  const apiScale = Math.min(1, 2200 / Math.max(srcW, srcH));
  const apiW = Math.max(1, Math.round(srcW * apiScale));
  const apiH = Math.max(1, Math.round(srcH * apiScale));
  const apiCanvas = document.createElement('canvas');
  apiCanvas.width = apiW;
  apiCanvas.height = apiH;
  const apiCtx = apiCanvas.getContext('2d');
  if (!apiCtx) throw new Error('Canvas 2D context is unavailable.');
  apiCtx.fillStyle = '#ffffff';
  apiCtx.fillRect(0, 0, apiW, apiH);
  apiCtx.drawImage(img, 0, 0, apiW, apiH);

  const isBlank = isCanvasUniformBlank(apiCtx, apiW, apiH);
  const apiMime = apiW * apiH > 1_400_000 ? 'image/jpeg' : 'image/png';
  const apiDataUrl = apiCanvas.toDataURL(apiMime, 0.94);
  const apiBase64 = apiDataUrl.split(',')[1] || '';

  if (isBlank) {
    return {
      isBlank: true,
      apiBase64,
      apiMime,
      ocrCanvasUrl: apiDataUrl,
      ocrHighContrastUrl: apiDataUrl,
    };
  }

  // Upscale small images so client-side fallback OCR handles micro-text crisply
  const minDesiredSide = 1200;
  const maxDesiredSide = 2600;
  const maxDim = Math.max(srcW, srcH);
  let ocrScale = 1;
  if (maxDim < minDesiredSide) {
    ocrScale = Math.min(2.8, minDesiredSide / maxDim);
  } else if (maxDim > maxDesiredSide) {
    ocrScale = maxDesiredSide / maxDim;
  }

  const ocrW = Math.max(1, Math.round(srcW * ocrScale));
  const ocrH = Math.max(1, Math.round(srcH * ocrScale));
  const ocrCanvas = document.createElement('canvas');
  ocrCanvas.width = ocrW;
  ocrCanvas.height = ocrH;
  const ocrCtx = ocrCanvas.getContext('2d');
  if (!ocrCtx) {
    return {
      isBlank: false,
      apiBase64,
      apiMime,
      ocrCanvasUrl: apiDataUrl,
      ocrHighContrastUrl: apiDataUrl,
    };
  }

  ocrCtx.imageSmoothingEnabled = true;
  ocrCtx.imageSmoothingQuality = 'high';
  ocrCtx.fillStyle = '#ffffff';
  ocrCtx.fillRect(0, 0, ocrW, ocrH);
  ocrCtx.drawImage(img, 0, 0, ocrW, ocrH);
  const ocrCanvasUrl = ocrCanvas.toDataURL('image/png');

  // Generate grayscale + contrast-stretched variant for screenshots/low-contrast photos
  const imgData = ocrCtx.getImageData(0, 0, ocrW, ocrH);
  const px = imgData.data;
  const hist = new Uint32Array(256);
  const lumArr = new Uint8Array(ocrW * ocrH);

  let darkCount = 0;
  for (let i = 0, p = 0; i < px.length; i += 4, p++) {
    const lum = Math.round(0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]);
    lumArr[p] = lum;
    hist[lum]++;
    if (lum < 128) darkCount++;
  }

  // Auto-invert dark-mode screenshots so dark text sits cleanly on white paper
  const isDarkThemeImage = darkCount > lumArr.length * 0.62;
  let minClip = 0;
  let maxClip = 255;
  const lowTarget = Math.floor(lumArr.length * 0.015);
  const highTarget = Math.floor(lumArr.length * 0.985);
  let acc = 0;
  for (let v = 0; v < 256; v++) {
    acc += hist[v];
    if (acc >= lowTarget && minClip === 0) minClip = v;
    if (acc >= highTarget) {
      maxClip = v;
      break;
    }
  }
  const range = Math.max(24, maxClip - minClip);

  for (let i = 0, p = 0; i < px.length; i += 4, p++) {
    let val = Math.round(((lumArr[p] - minClip) / range) * 255);
    val = Math.max(0, Math.min(255, val));
    if (isDarkThemeImage) val = 255 - val;
    px[i] = val;
    px[i + 1] = val;
    px[i + 2] = val;
    px[i + 3] = 255;
  }
  ocrCtx.putImageData(imgData, 0, 0);
  const ocrHighContrastUrl = ocrCanvas.toDataURL('image/png');

  return {
    isBlank: false,
    apiBase64,
    apiMime,
    ocrCanvasUrl,
    ocrHighContrastUrl,
  };
}

function cleanRecognizedText(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]{2,}/g, ' ').trimEnd())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function evaluateTesseractPass(data: any): {
  hasText: boolean;
  text: string;
  score: number;
} {
  const words = Array.isArray(data?.words) ? data.words : [];
  const cleanText = cleanRecognizedText(String(data?.text || ''));
  if (!cleanText) return { hasText: false, text: '', score: 0 };

  const validWords = words.filter((w: any) => {
    const token = String(w?.text || '').trim();
    const conf = Number(w?.confidence || 0);
    const alnum = token.replace(/[^\p{L}\p{N}]/gu, '');
    if (alnum.length === 0) return false;
    if (alnum.length === 1) return conf >= 72;
    return conf >= 45;
  });

  if (validWords.length === 0) {
    return { hasText: false, text: '', score: 0 };
  }

  const totalAlnumChars = validWords.reduce(
    (sum: number, w: any) => sum + String(w.text || '').replace(/[^\p{L}\p{N}]/gu, '').length,
    0
  );
  const meanConf =
    validWords.reduce((sum: number, w: any) => sum + Number(w.confidence || 0), 0) / validWords.length;

  // Reject random natural scenery / noise artifacts where a couple scattered specks matched low confidence
  if (totalAlnumChars < 2 || (validWords.length <= 2 && meanConf < 60 && totalAlnumChars < 4)) {
    return { hasText: false, text: '', score: 0 };
  }

  const score = meanConf * Math.log2(validWords.length + 2);
  return { hasText: true, text: cleanText, score };
}

async function runLocalPrecisionOcr(
  payloads: Awaited<ReturnType<typeof prepareImagePayloads>>,
  languageHint: string,
  onStage: (status: ScanStatus, message: string, progress: number) => void
): Promise<{ hasText: boolean; text: string; detectedLanguage: string }> {
  if (!Tesseract || typeof Tesseract.recognize !== 'function') {
    throw new Error('Local OCR engine is still loading. Please try again in a moment.');
  }

  const langEntry = LANGUAGE_OPTIONS.find((opt) => opt.value === languageHint) || LANGUAGE_OPTIONS[0];
  const tessLang = langEntry.tessCode;

  onStage('checking', 'Scanning image for readable text...', 28);
  const pass1 = await Tesseract.recognize(payloads.ocrHighContrastUrl, tessLang, {
    logger: (m: any) => {
      if (m.status === 'recognizing text') {
        const pct = Math.min(58, Math.round(28 + (m.progress || 0) * 30));
        onStage('checking', 'Scanning image for readable text...', pct);
      }
    },
  });

  const eval1 = evaluateTesseractPass(pass1?.data);
  if (!eval1.hasText) {
    // Double-check against unthresholded upscaled image before concluding no text
    const passCheck = await Tesseract.recognize(payloads.ocrCanvasUrl, tessLang);
    const evalCheck = evaluateTesseractPass(passCheck?.data);
    if (!evalCheck.hasText) {
      return { hasText: false, text: '', detectedLanguage: 'None' };
    }
    onStage('extracting', 'Text detected — Finalizing clean text...', 88);
    return {
      hasText: true,
      text: evalCheck.text,
      detectedLanguage: languageHint === 'auto' ? 'Auto' : languageHint,
    };
  }

  onStage('extracting', 'Text detected — Refining accuracy & spelling...', 66);
  const pass2 = await Tesseract.recognize(payloads.ocrCanvasUrl, tessLang, {
    logger: (m: any) => {
      if (m.status === 'recognizing text') {
        const pct = Math.min(96, Math.round(66 + (m.progress || 0) * 30));
        onStage('extracting', 'Text detected — Refining accuracy & spelling...', pct);
      }
    },
  });

  const eval2 = evaluateTesseractPass(pass2?.data);
  const bestText = eval2.hasText && eval2.score > eval1.score ? eval2.text : eval1.text;

  return {
    hasText: true,
    text: bestText,
    detectedLanguage: languageHint === 'auto' ? 'Auto' : languageHint,
  };
}

const ImageToText: React.FC = () => {
  const { t } = useLanguage();
  const [items, setItems] = useState<ImageScanItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [languageHint, setLanguageHint] = useState<string>('auto');
  const [previewZoom, setPreviewZoom] = useState<number>(1);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const itemsRef = useRef<ImageScanItem[]>(items);
  itemsRef.current = items;

  useEffect(() => {
    if (items.length > 0) {
      emitDocumentDirty();
    } else {
      emitDocumentCleared();
    }
  }, [items.length]);

  useEffect(() => {
    return () => {
      itemsRef.current.forEach((item) => URL.revokeObjectURL(item.previewUrl));
      emitDocumentCleared();
    };
  }, []);

  const updateItem = useCallback((id: string, patch: Partial<ImageScanItem>) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  }, []);

  const runIntelligentScan = useCallback(
    async (item: ImageScanItem, langOverride?: string, forceLocalOcr = false) => {
      const activeLang = langOverride ?? languageHint;

      const callServerEndpoint = async (
        action: 'analyze' | 'detect' | 'extract',
        imageBase64: string,
        mimeType: string
      ): Promise<
        | { available: true; ok: true; data: any }
        | { available: true; ok: false; error: string }
        | { available: false }
      > => {
        if (forceLocalOcr || (typeof window !== 'undefined' && window.location.protocol === 'file:')) {
          return { available: false };
        }
        try {
          const resp = await fetch('/api/image-to-text', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action,
              imageBase64,
              mimeType,
              languageHint: activeLang,
            }),
          });
          const ctype = (resp.headers.get('content-type') || '').toLowerCase();
          if (!ctype.includes('application/json')) {
            // Static host (e.g., Blogger/Blogspot) returned HTML 404/200 page — backend route absent
            return { available: false };
          }
          const json = await resp.json();
          if (!resp.ok) {
            return {
              available: true,
              ok: false,
              error: json?.error || `Text extraction failed (HTTP ${resp.status}).`,
            };
          }
          return { available: true, ok: true, data: json };
        } catch {
          return { available: false };
        }
      };

      try {
        updateItem(item.id, {
          status: 'checking',
          stageMessage: 'Checking image for readable text...',
          progress: 24,
          errorMessage: undefined,
        });

        const payloads = await prepareImagePayloads(item.previewUrl);

        if (payloads.isBlank) {
          updateItem(item.id, {
            status: 'no-text',
            stageMessage: "This image hasn't any text.",
            progress: 100,
            hasText: false,
            extractedText: '',
            detectedLanguage: 'None',
          });
          return;
        }

        const analyzeResult = await callServerEndpoint('analyze', payloads.apiBase64, payloads.apiMime);

        if (analyzeResult.available) {
          if (analyzeResult.ok === false) {
            updateItem(item.id, {
              status: 'error',
              stageMessage: 'Scan error',
              progress: 100,
              errorMessage: analyzeResult.error,
            });
            return;
          }

          const foundText = typeof analyzeResult.data?.text === 'string' ? analyzeResult.data.text.trim() : '';
          const finalHasText = Boolean(analyzeResult.data?.hasText) && foundText.length > 0;
          if (!finalHasText) {
            updateItem(item.id, {
              status: 'no-text',
              stageMessage: "This image hasn't any text.",
              progress: 100,
              hasText: false,
              extractedText: '',
              detectedLanguage: 'None',
            });
            return;
          }

          updateItem(item.id, {
            status: 'extracting',
            stageMessage: 'Text detected — Finalizing exact spelling...',
            progress: 82,
            hasText: true,
            detectedLanguage: analyzeResult.data?.detectedLanguage || 'Auto',
          });

          await new Promise((r) => setTimeout(r, 260));

          updateItem(item.id, {
            status: 'done',
            stageMessage: 'Exact text extracted cleanly',
            progress: 100,
            hasText: true,
            extractedText: String(analyzeResult.data.text),
            detectedLanguage: analyzeResult.data.detectedLanguage || 'Auto',
          });
          return;
        }

        // Fallback when running on static Blogger/Blogspot hosting or offline file://
        const localRes = await runLocalPrecisionOcr(payloads, activeLang, (status, msg, prog) => {
          updateItem(item.id, { status, stageMessage: msg, progress: prog });
        });

        if (!localRes.hasText) {
          updateItem(item.id, {
            status: 'no-text',
            stageMessage: "This image hasn't any text.",
            progress: 100,
            hasText: false,
            extractedText: '',
            detectedLanguage: 'None',
          });
          return;
        }

        updateItem(item.id, {
          status: 'done',
          stageMessage: 'Exact text extracted cleanly',
          progress: 100,
          hasText: true,
          extractedText: localRes.text,
          detectedLanguage: localRes.detectedLanguage,
        });
      } catch (err: any) {
        updateItem(item.id, {
          status: 'error',
          stageMessage: 'Scan error',
          progress: 100,
          errorMessage: err?.message || 'Failed to read text from this image.',
        });
      }
    },
    [languageHint, updateItem]
  );

  const enqueueImageFiles = useCallback(
    (files: File[]) => {
      const validImages = files.filter(
        (file) => file.type.startsWith('image/') || ACCEPTED_IMAGE_REGEX.test(file.name)
      );
      if (validImages.length === 0) return;

      const created: ImageScanItem[] = validImages.map((file) => ({
        id: createItemId(),
        file,
        previewUrl: URL.createObjectURL(file),
        status: 'queued',
        stageMessage: 'Queued for scanning...',
        progress: 0,
        hasText: null,
        extractedText: '',
      }));

      setItems((prev) => [...prev, ...created]);
      setSelectedId((prev) => prev || created[0].id);
      setPreviewZoom(1);

      created.forEach((item) => {
        void runIntelligentScan(item);
      });
    },
    [runIntelligentScan]
  );

  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const clipboardItems = e.clipboardData?.items;
      if (!clipboardItems) return;
      const pastedFiles: File[] = [];
      for (let i = 0; i < clipboardItems.length; i++) {
        const clip = clipboardItems[i];
        if (clip.kind === 'file' && clip.type.startsWith('image/')) {
          const f = clip.getAsFile();
          if (f) pastedFiles.push(f);
        }
      }
      if (pastedFiles.length > 0) {
        e.preventDefault();
        enqueueImageFiles(pastedFiles);
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [enqueueImageFiles]);

  const removeItem = (id: string) => {
    setItems((prev) => {
      const target = prev.find((it) => it.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      const next = prev.filter((it) => it.id !== id);
      if (selectedId === id) {
        setSelectedId(next[0]?.id || null);
      }
      return next;
    });
  };

  const resetAll = () => {
    items.forEach((it) => URL.revokeObjectURL(it.previewUrl));
    setItems([]);
    setSelectedId(null);
    setPreviewZoom(1);
    setCopiedId(null);
    emitDocumentCleared();
  };

  const activeItem = items.find((it) => it.id === selectedId) || items[0] || null;

  const copyExtractedText = async (item: ImageScanItem) => {
    if (!item.extractedText) return;
    try {
      await navigator.clipboard.writeText(item.extractedText);
      setCopiedId(item.id);
      setTimeout(() => setCopiedId((prev) => (prev === item.id ? null : prev)), 2000);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const downloadTextFile = (item: ImageScanItem) => {
    const baseName = item.file.name.replace(/\.[^/.]+$/, '') || 'extracted-text';
    const blob = new Blob([item.extractedText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${baseName}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const downloadDocFile = (item: ImageScanItem) => {
    const baseName = item.file.name.replace(/\.[^/.]+$/, '') || 'extracted-text';
    const escaped = item.extractedText
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\n/g, '<br/>');
    const htmlDoc = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${baseName}</title></head><body style="font-family:Calibri,Arial,sans-serif;font-size:12pt;line-height:1.5;margin:32px;"><div>${escaped}</div></body></html>`;
    const blob = new Blob([htmlDoc], { type: 'application/msword;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${baseName}.doc`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const wordCount = activeItem?.extractedText
    ? activeItem.extractedText.trim().split(/\s+/).filter(Boolean).length
    : 0;
  const charCount = activeItem?.extractedText ? activeItem.extractedText.length : 0;
  const lineCount = activeItem?.extractedText ? activeItem.extractedText.split('\n').length : 0;

  if (items.length === 0) {
    return (
      <div
        className="min-h-[78vh] flex flex-col items-center justify-center bg-transparent py-16 px-4 font-sans transition-colors"
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragOver(false);
          enqueueImageFiles(Array.from(e.dataTransfer.files));
        }}
      >
        <div className="max-w-2xl w-full text-center" data-tour="img-text-upload">
          <h1 className="text-4xl font-bold text-slate-900 dark:text-white mb-3 tracking-tight">
            {t('tool.image-to-text.title', 'Image To Text')}
          </h1>
          <p className="text-slate-600 dark:text-slate-300 text-base sm:text-lg mb-8 max-w-xl mx-auto">
            {t(
              'tool.image-to-text.desc',
              'Smartly detects whether your image has text first, then extracts every word accurately without spelling errors.'
            )}
          </p>

          <div
            className={`rounded-2xl border-2 border-dashed p-8 sm:p-10 transition-colors bg-white/90 dark:bg-slate-900/90 ${
              isDragOver
                ? 'border-brand-500 bg-brand-50/40 dark:bg-brand-950/30'
                : 'border-slate-300 dark:border-slate-700'
            }`}
          >
            <div className="w-14 h-14 rounded-xl bg-emerald-500/10 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto mb-5">
              <ScanText className="w-7 h-7" aria-hidden="true" />
            </div>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full max-w-sm mx-auto bg-brand-600 hover:bg-brand-700 text-white font-semibold py-4 px-6 rounded-xl shadow-md transition-colors flex items-center justify-center gap-3 text-base sm:text-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
            >
              <FileUp className="w-5 h-5" aria-hidden="true" />
              <span>Upload Image Files</span>
            </button>

            <input
              type="file"
              ref={fileInputRef}
              onChange={(e) => {
                enqueueImageFiles(Array.from(e.target.files || []));
                e.target.value = '';
              }}
              accept="image/*,.png,.jpg,.jpeg,.webp,.bmp,.gif,.tiff,.avif"
              multiple
              className="hidden"
            />

            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-4">
              Drop PNG, JPG, WEBP, or BMP files here — or press <kbd className="px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-mono">Ctrl+V</kbd> to paste a screenshot
            </p>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3 text-xs text-slate-500 dark:text-slate-400">
            <label htmlFor="img-text-lang-upload" className="font-medium text-slate-600 dark:text-slate-300">
              Text Language:
            </label>
            <select
              id="img-text-lang-upload"
              value={languageHint}
              onChange={(e) => setLanguageHint(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              {LANGUAGE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="min-h-[80vh] bg-transparent pt-8 pb-16 px-4 md:px-8 font-sans"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        enqueueImageFiles(Array.from(e.dataTransfer.files));
      }}
    >
      <div className="max-w-6xl mx-auto">
        <input
          type="file"
          ref={fileInputRef}
          onChange={(e) => {
            enqueueImageFiles(Array.from(e.target.files || []));
            e.target.value = '';
          }}
          accept="image/*,.png,.jpg,.jpeg,.webp,.bmp,.gif,.tiff,.avif"
          multiple
          className="hidden"
        />

        {/* Workspace Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
              {t('tool.image-to-text.title', 'Image To Text')}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Two-stage smart text detection and exact verbatim transcription
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <select
              aria-label="Language hint"
              value={languageHint}
              onChange={(e) => setLanguageHint(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              {LANGUAGE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-4 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-brand-400 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Add Image</span>
            </button>

            <button
              type="button"
              onClick={resetAll}
              className="px-4 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-red-600 dark:hover:text-red-400 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Start Over</span>
            </button>
          </div>
        </div>

        {/* Batch Thumbnails Strip (visible when multiple images uploaded) */}
        {items.length > 1 && (
          <div className="mb-5 flex items-center gap-2.5 overflow-x-auto pb-2">
            {items.map((it) => {
              const isSelected = activeItem?.id === it.id;
              return (
                <div
                  key={it.id}
                  className={`flex items-center gap-2.5 px-3 py-2 rounded-xl border text-xs shrink-0 transition-colors ${
                    isSelected
                      ? 'bg-white dark:bg-slate-900 border-brand-500 ring-2 ring-brand-500/20'
                      : 'bg-white/80 dark:bg-slate-900/70 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedId(it.id);
                      setPreviewZoom(1);
                    }}
                    className="flex items-center gap-2 text-left min-w-0"
                  >
                    <img
                      src={it.previewUrl}
                      alt={it.file.name}
                      className="w-8 h-8 rounded object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-800 dark:text-slate-200 max-w-[140px] truncate" data-no-translate="true">
                        {it.file.name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {it.status === 'checking' && 'Detecting text...'}
                        {it.status === 'extracting' && 'Extracting...'}
                        {it.status === 'done' && 'Text ready'}
                        {it.status === 'no-text' && 'No text'}
                        {it.status === 'error' && 'Error'}
                        {it.status === 'queued' && 'Queued'}
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => removeItem(it.id)}
                    aria-label={`Remove ${it.file.name}`}
                    className="p-1 text-slate-400 hover:text-red-500 rounded transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* Two-Column Interactive Workspace */}
        {activeItem && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch" data-tour="img-text-workspace">
            {/* Left Panel: Image Preview & Detection Progress */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <ImageIcon className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" aria-hidden="true" />
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate" data-no-translate="true">
                    {activeItem.file.name}
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setPreviewZoom((z) => Math.max(0.5, Math.round((z - 0.25) * 100) / 100))}
                    aria-label="Zoom out preview"
                    className="p-1.5 rounded-md text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <ZoomOut className="w-4 h-4" />
                  </button>
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300 tabular-nums w-11 text-center">
                    {Math.round(previewZoom * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={() => setPreviewZoom((z) => Math.min(2.5, Math.round((z + 0.25) * 100) / 100))}
                    aria-label="Zoom in preview"
                    className="p-1.5 rounded-md text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <ZoomIn className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="flex-1 min-h-[340px] max-h-[520px] overflow-auto bg-slate-50 dark:bg-slate-950/60 flex items-center justify-center p-4">
                <img
                  src={activeItem.previewUrl}
                  alt={activeItem.file.name}
                  style={{
                    transform: `scale(${previewZoom})`,
                    transformOrigin: 'center center',
                  }}
                  className="max-w-full max-h-[460px] object-contain rounded-lg border border-slate-200/80 dark:border-slate-800 transition-transform duration-150"
                />
              </div>

              {/* Real-time 2-Stage Pipeline Feedback */}
              <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/90">
                <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                  <div className="flex items-center gap-2 min-w-0">
                    {(activeItem.status === 'checking' || activeItem.status === 'extracting' || activeItem.status === 'queued') && (
                      <Loader2 className="w-4 h-4 text-brand-600 dark:text-brand-400 animate-spin shrink-0" />
                    )}
                    {activeItem.status === 'done' && (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    )}
                    {activeItem.status === 'no-text' && (
                      <SearchX className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    )}
                    {activeItem.status === 'error' && (
                      <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                    )}
                    <span className="truncate">{activeItem.stageMessage}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {(activeItem.status === 'checking' || activeItem.status === 'extracting') && (
                      <span className="tabular-nums text-slate-500 dark:text-slate-400">{activeItem.progress}%</span>
                    )}
                    {(activeItem.status === 'done' || activeItem.status === 'no-text' || activeItem.status === 'error') && (
                      <button
                        type="button"
                        onClick={() => void runIntelligentScan(activeItem)}
                        className="text-brand-600 dark:text-brand-400 hover:underline font-semibold whitespace-nowrap"
                      >
                        Re-scan
                      </button>
                    )}
                  </div>
                </div>
                {(activeItem.status === 'checking' || activeItem.status === 'extracting') && (
                  <div className="mt-2 h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-brand-600 dark:bg-brand-500 transition-[width] duration-200"
                      style={{ width: `${activeItem.progress}%` }}
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Right Panel: Detection Result / Extracted Text */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0 text-xs text-slate-600 dark:text-slate-300">
                  <FileText className="w-4 h-4 text-brand-600 dark:text-brand-400 shrink-0" aria-hidden="true" />
                  <span className="font-semibold text-slate-900 dark:text-white">Extracted Text</span>
                  {activeItem.status === 'done' && (
                    <>
                      <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                      <span className="tabular-nums">{wordCount} words</span>
                      <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                      <span className="tabular-nums">{charCount} chars</span>
                      <span aria-hidden="true" className="hidden sm:inline text-slate-300 dark:text-slate-700">·</span>
                      <span className="hidden sm:inline tabular-nums">{lineCount} lines</span>
                    </>
                  )}
                </div>

                {activeItem.status === 'done' && (
                  <button
                    type="button"
                    onClick={() => void copyExtractedText(activeItem)}
                    className="px-2.5 py-1 rounded-md text-xs font-semibold text-brand-600 dark:text-brand-400 hover:bg-brand-50 dark:hover:bg-brand-950/50 flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
                  >
                    {copiedId === activeItem.id ? (
                      <>
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Copy Text</span>
                      </>
                    )}
                  </button>
                )}
              </div>

              <div className="flex-1 p-4 flex flex-col min-h-[340px]">
                {(activeItem.status === 'queued' || activeItem.status === 'checking' || activeItem.status === 'extracting') && (
                  <div className="flex-1 flex flex-col items-center justify-center text-center px-6 py-12">
                    <Loader2 className="w-9 h-9 text-brand-600 dark:text-brand-400 animate-spin mb-4" />
                    <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-1">
                      {activeItem.status === 'checking'
                        ? 'Checking image for text...'
                        : 'Text found — Extracting cleanly...'}
                    </h2>
                    <p className="text-sm text-slate-500 dark:text-slate-400 max-w-sm">
                      {activeItem.status === 'checking'
                        ? 'Verifying whether this image contains any readable words or characters before extraction.'
                        : 'Transcribing exact text while checking characters, spacing, and spelling carefully.'}
                    </p>
                  </div>
                )}

                {activeItem.status === 'no-text' && (
                  <div className="flex-1 flex flex-col items-center justify-center text-center px-6 py-12 rounded-xl border border-amber-200/80 dark:border-amber-900/60 bg-amber-50/50 dark:bg-amber-950/20">
                    <div className="w-12 h-12 rounded-full bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300 flex items-center justify-center mb-4">
                      <SearchX className="w-6 h-6" aria-hidden="true" />
                    </div>
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-2">
                      This image hasn&apos;t any text
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-300 max-w-sm mb-6">
                      No readable printed or handwritten text was detected in this image. Please upload or paste an image that contains text.
                    </p>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-4 py-2 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold transition-colors"
                    >
                      Try Another Image
                    </button>
                  </div>
                )}

                {activeItem.status === 'error' && (
                  <div className="flex-1 flex flex-col items-center justify-center text-center px-6 py-12 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/50 dark:bg-red-950/20">
                    <div className="w-12 h-12 rounded-full bg-red-100 dark:bg-red-900/50 text-red-600 dark:text-red-400 flex items-center justify-center mb-4">
                      <AlertCircle className="w-6 h-6" aria-hidden="true" />
                    </div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-white mb-2">
                      Could not process image
                    </h2>
                    <p className="text-sm text-red-700 dark:text-red-300 max-w-md mb-6">
                      {activeItem.errorMessage || 'An unexpected error occurred while inspecting this image.'}
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => void runIntelligentScan(activeItem)}
                        className="px-4 py-2 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold transition-colors"
                      >
                        Retry Scan
                      </button>
                      <button
                        type="button"
                        onClick={() => void runIntelligentScan(activeItem, undefined, true)}
                        className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-brand-400 text-xs font-semibold transition-colors"
                      >
                        Run Local Browser OCR
                      </button>
                    </div>
                  </div>
                )}

                {activeItem.status === 'done' && (
                  <textarea
                    value={activeItem.extractedText}
                    onChange={(e) => updateItem(activeItem.id, { extractedText: e.target.value })}
                    data-no-translate="true"
                    aria-label="Extracted text output"
                    className="flex-1 w-full min-h-[320px] p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 text-sm leading-relaxed font-mono resize-y focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                )}
              </div>

              {/* Export Footer */}
              <div
                data-tour="img-text-export"
                className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/90 flex flex-wrap items-center justify-between gap-2"
              >
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {activeItem.detectedLanguage && activeItem.detectedLanguage !== 'None'
                    ? `Language: ${activeItem.detectedLanguage}`
                    : 'Ready'}
                </span>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={activeItem.status !== 'done' || !activeItem.extractedText}
                    onClick={() => void copyExtractedText(activeItem)}
                    className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-brand-400 text-xs font-semibold flex items-center gap-1.5 disabled:opacity-45 whitespace-nowrap shrink-0 transition-colors"
                  >
                    {copiedId === activeItem.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedId === activeItem.id ? 'Copied' : 'Copy'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={activeItem.status !== 'done' || !activeItem.extractedText}
                    onClick={() => downloadDocFile(activeItem)}
                    className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-brand-400 text-xs font-semibold flex items-center gap-1.5 disabled:opacity-45 whitespace-nowrap shrink-0 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download .DOC</span>
                  </button>

                  <button
                    type="button"
                    disabled={activeItem.status !== 'done' || !activeItem.extractedText}
                    onClick={() => downloadTextFile(activeItem)}
                    className="px-4 py-2 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-45 whitespace-nowrap shrink-0 shadow-xs transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download .TXT</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default ImageToText;
