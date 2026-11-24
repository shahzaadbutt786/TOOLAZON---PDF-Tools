import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  FileUp,
  Moon,
  Download,
  Check,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  AlertCircle,
  X,
  Loader2,
  Columns2,
  Square,
  ArrowLeft,
} from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import { PDFDocument } from 'pdf-lib';
import {
  emitDocumentCleared,
  emitDocumentDirty,
  emitDocumentDownloaded,
} from '../../contexts/UnsavedChangesContext';
import ProcessingOverlay from '../ProcessingOverlay';

const pdfjs = (pdfjsLib as any).default || pdfjsLib;

if (pdfjs && pdfjs.GlobalWorkerOptions) {
  pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@3.11.174/build/pdf.worker.min.js`;
}

type ThemePreset = 'dark' | 'oled' | 'sepia' | 'amber';
type ScopeOption = 'all' | 'odd' | 'even';

const PRESET_CSS: Record<
  ThemePreset,
  { label: string; filter: string; bgHex: string; description: string }
> = {
  dark: {
    label: 'Classic Dark',
    filter: 'invert(92%) hue-rotate(180deg)',
    bgHex: '#141414',
    description: 'Soft dark slate canvas with legible white text',
  },
  oled: {
    label: 'OLED Pure Black',
    filter: 'invert(100%) hue-rotate(180deg) contrast(112%)',
    bgHex: '#000000',
    description: 'Deep pitch-black background with high contrast',
  },
  sepia: {
    label: 'Night Sepia',
    filter: 'invert(90%) sepia(35%) hue-rotate(180deg) brightness(95%)',
    bgHex: '#1e1b18',
    description: 'Warm low-blue-light reading theme',
  },
  amber: {
    label: 'Pure Negative',
    filter: 'invert(100%)',
    bgHex: '#000000',
    description: 'Exact RGB pixel inversion',
  },
};

const InvertPdf: React.FC = () => {
  const [file, setFile] = useState<File | null>(null);
  const [pdfJsDoc, setPdfJsDoc] = useState<any>(null);
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [pagePreviewUrl, setPagePreviewUrl] = useState<string | null>(null);

  const [preset, setPreset] = useState<ThemePreset>('dark');
  const [scope, setScope] = useState<ScopeOption>('all');
  const [contrast, setContrast] = useState(105);
  const [compareMode, setCompareMode] = useState(false);

  const [loading, setLoading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const resultUrlRef = useRef<string | null>(null);
  resultUrlRef.current = resultUrl;

  useEffect(() => {
    return () => {
      if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current);
    };
  }, []);

  const renderPage = useCallback(async (doc: any, pageNum: number) => {
    if (!doc) return;
    setLoading(true);
    try {
      const page = await doc.getPage(pageNum);
      const vp = page.getViewport({ scale: 1.5 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(vp.width));
      canvas.height = Math.max(1, Math.floor(vp.height));
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport: vp }).promise;
        setPagePreviewUrl(canvas.toDataURL('image/png'));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const handleFile = async (selected: File | null) => {
    if (!selected) return;
    if (selected.type !== 'application/pdf' && !selected.name.toLowerCase().endsWith('.pdf')) {
      setErrorBanner('Please select a valid PDF (.pdf) file.');
      return;
    }
    setErrorBanner(null);
    if (resultUrl) {
      URL.revokeObjectURL(resultUrl);
      setResultUrl(null);
    }

    try {
      const buf = await selected.arrayBuffer();
      const doc = await pdfjs.getDocument({ data: buf }).promise;
      setFile(selected);
      setPdfJsDoc(doc);
      setNumPages(doc.numPages);
      setCurrentPage(1);
      await renderPage(doc, 1);
      emitDocumentDirty();
    } catch {
      setErrorBanner('Failed to read PDF file. Make sure it is unlocked and valid.');
    }
  };

  useEffect(() => {
    if (pdfJsDoc && currentPage >= 1 && currentPage <= numPages) {
      renderPage(pdfJsDoc, currentPage);
    }
  }, [pdfJsDoc, currentPage, numPages, renderPage]);

  const activeFilterString = `${PRESET_CSS[preset].filter} contrast(${contrast}%)`;

  const shouldInvertPage = (pageNum: number): boolean => {
    if (scope === 'all') return true;
    if (scope === 'odd') return pageNum % 2 === 1;
    return pageNum % 2 === 0;
  };

  const handleInvertPdf = async () => {
    if (!file || !pdfJsDoc) return;
    setProcessing(true);
    setProgress(5);
    setErrorBanner(null);

    try {
      const buf = await file.arrayBuffer();
      const srcDoc = await PDFDocument.load(buf, {
        password: '',
        ignoreEncryption: true,
      } as any);
      const outDoc = await PDFDocument.create();

      for (let p = 1; p <= numPages; p++) {
        if (!shouldInvertPage(p)) {
          const [copied] = await outDoc.copyPages(srcDoc, [p - 1]);
          outDoc.addPage(copied);
        } else {
          const page = await pdfJsDoc.getPage(p);
          const baseVp = page.getViewport({ scale: 1.0 });
          const hiVp = page.getViewport({ scale: 2.0 });

          const srcCanvas = document.createElement('canvas');
          srcCanvas.width = Math.max(1, Math.floor(hiVp.width));
          srcCanvas.height = Math.max(1, Math.floor(hiVp.height));
          const srcCtx = srcCanvas.getContext('2d');
          if (srcCtx) {
            srcCtx.fillStyle = '#ffffff';
            srcCtx.fillRect(0, 0, srcCanvas.width, srcCanvas.height);
            await page.render({ canvasContext: srcCtx, viewport: hiVp }).promise;
          }

          const outCanvas = document.createElement('canvas');
          outCanvas.width = srcCanvas.width;
          outCanvas.height = srcCanvas.height;
          const outCtx = outCanvas.getContext('2d');
          if (outCtx) {
            outCtx.fillStyle = PRESET_CSS[preset].bgHex;
            outCtx.fillRect(0, 0, outCanvas.width, outCanvas.height);
            outCtx.filter = activeFilterString;
            outCtx.drawImage(srcCanvas, 0, 0);
            outCtx.filter = 'none';
          }

          const jpgBytes = await fetch(outCanvas.toDataURL('image/jpeg', 0.9)).then((r) =>
            r.arrayBuffer()
          );
          const img = await outDoc.embedJpg(jpgBytes);
          const outPage = outDoc.addPage([baseVp.width, baseVp.height]);
          outPage.drawImage(img, {
            x: 0,
            y: 0,
            width: baseVp.width,
            height: baseVp.height,
          });
        }
        setProgress(Math.round((p / numPages) * 95));
      }

      const bytes = await outDoc.save();
      setProgress(100);
      if (resultUrl) URL.revokeObjectURL(resultUrl);
      const blob = new Blob([bytes], { type: 'application/pdf' });
      setResultUrl(URL.createObjectURL(blob));
      emitDocumentDirty();
    } catch (err) {
      console.error('Invert PDF error:', err);
      setErrorBanner('Failed to invert PDF colors.');
    } finally {
      setProcessing(false);
    }
  };

  const resetAll = () => {
    if (resultUrl) URL.revokeObjectURL(resultUrl);
    setFile(null);
    setPdfJsDoc(null);
    setResultUrl(null);
    setErrorBanner(null);
    emitDocumentCleared();
  };

  if (!file) {
    return (
      <div
        className="min-h-[80vh] flex flex-col items-center justify-center bg-transparent py-16 px-4 font-sans"
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragOver(true);
        }}
        onDragLeave={(e) => {
          if (e.currentTarget === e.target) setIsDragOver(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragOver(false);
          handleFile(e.dataTransfer.files?.[0] || null);
        }}
      >
        <h1 className="text-3xl sm:text-4xl font-bold text-gray-800 dark:text-white mb-2 text-center">
          Invert PDF Colors (Dark Mode PDF)
        </h1>
        <p className="text-gray-500 dark:text-gray-400 text-base sm:text-lg mb-9 text-center max-w-2xl">
          Convert bright white PDFs into comfortable eye-friendly dark mode, sepia night mode, or negative printouts with live preview.
        </p>

        {errorBanner && (
          <div className="w-full max-w-xl mb-5 flex items-center justify-between gap-3 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 px-4 py-3 rounded-xl text-sm">
            <span className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {errorBanner}
            </span>
            <button type="button" onClick={() => setErrorBanner(null)} aria-label="Dismiss error">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <div
          className={`w-full max-w-xl rounded-2xl border-2 border-dashed p-6 transition-all ${
            isDragOver
              ? 'border-brand-500 bg-brand-50/70 dark:bg-brand-950/40 scale-[1.01]'
              : 'border-gray-200 dark:border-slate-800 bg-white/85 dark:bg-slate-900/75'
          }`}
        >
          <button
            type="button"
            data-tour="invert-upload"
            onClick={() => fileInputRef.current?.click()}
            className="w-full bg-brand-500 hover:bg-brand-600 text-white font-bold py-5 px-6 rounded-xl shadow-md transition-all flex items-center justify-center gap-3 text-xl group"
          >
            <FileUp className="w-7 h-7 group-hover:-translate-y-1 transition-transform" />
            <span>Upload PDF file</span>
          </button>
          <input
            type="file"
            ref={fileInputRef}
            onChange={(e) => {
              handleFile(e.target.files?.[0] || null);
              e.target.value = '';
            }}
            accept=".pdf,application/pdf"
            className="hidden"
          />
          <p className="text-xs text-center text-gray-500 dark:text-gray-400 mt-4">
            Drop a PDF here to invert colors privately in your browser.
          </p>
        </div>
      </div>
    );
  }

  if (resultUrl) {
    return (
      <div className="min-h-[80vh] flex flex-col items-center pt-12 px-4 font-sans">
        <h2 className="text-3xl font-bold text-gray-800 dark:text-white mb-6 text-center">
          Your dark-mode PDF is ready
        </h2>
        <div className="bg-white dark:bg-slate-900 p-8 rounded-2xl shadow-sm border border-gray-200 dark:border-slate-800 max-w-xl w-full text-center">
          <div className="w-16 h-16 bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 rounded-full flex items-center justify-center mx-auto mb-5">
            <Check className="w-8 h-8" />
          </div>
          <p className="text-sm text-gray-600 dark:text-gray-300 mb-7">
            Applied <strong>{PRESET_CSS[preset].label}</strong> theme cleanly across your document.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <a
              href={resultUrl}
              download={`inverted_${file.name}`}
              onClick={() => emitDocumentDownloaded()}
              className="bg-brand-500 hover:bg-brand-600 text-white font-bold py-3 px-7 rounded-xl shadow-md flex items-center justify-center gap-2"
            >
              <Download className="w-5 h-5" />
              Download PDF
            </a>
            <button
              type="button"
              onClick={() => {
                if (resultUrl) URL.revokeObjectURL(resultUrl);
                setResultUrl(null);
              }}
              className="bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-700 text-gray-700 dark:text-gray-200 font-semibold py-3 px-5 rounded-xl flex items-center justify-center gap-2"
            >
              <ArrowLeft className="w-4 h-4" />
              Adjust Theme
            </button>
            <button
              type="button"
              onClick={resetAll}
              className="bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-700 text-gray-700 dark:text-gray-200 font-medium py-3 px-5 rounded-xl flex items-center justify-center gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              Start Over
            </button>
          </div>
        </div>
      </div>
    );
  }

  const pageInverted = shouldInvertPage(currentPage);

  return (
    <div className="min-h-screen bg-transparent flex flex-col font-sans">
      {processing && <ProcessingOverlay status="Inverting PDF Colors..." progress={progress} />}

      <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 grid lg:grid-cols-12 gap-6 items-start flex-1">
        <aside
          data-tour="invert-controls"
          className="lg:col-span-4 bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800 p-5 shadow-sm space-y-5"
        >
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-gray-100 dark:border-slate-800">
            <div className="min-w-0">
              <h2 className="text-base font-bold text-gray-800 dark:text-white truncate">
                {file.name}
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400 tabular-nums">
                {numPages} {numPages === 1 ? 'page' : 'pages'}
              </p>
            </div>
            <button
              type="button"
              onClick={resetAll}
              className="text-xs font-semibold text-red-500 hover:text-red-600"
            >
              Change
            </button>
          </div>

          <div>
            <div className="text-xs font-bold text-gray-700 dark:text-gray-300 mb-2">
              Color Inversion Theme
            </div>
            <div className="space-y-2">
              {(Object.keys(PRESET_CSS) as ThemePreset[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setPreset(key)}
                  className={`w-full text-left px-3.5 py-2.5 rounded-xl border transition-all ${
                    preset === key
                      ? 'bg-brand-50 border-brand-300 text-brand-800 dark:bg-brand-950/60 dark:border-brand-700 dark:text-brand-200'
                      : 'bg-slate-50 dark:bg-slate-800 border-gray-200 dark:border-slate-700 text-gray-700 dark:text-gray-200'
                  }`}
                >
                  <div className="text-xs font-bold">{PRESET_CSS[key].label}</div>
                  <div className="text-[11px] opacity-75">{PRESET_CSS[key].description}</div>
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex justify-between text-xs font-bold text-gray-700 dark:text-gray-300 mb-1 tabular-nums">
              <span>Contrast</span>
              <span>{contrast}%</span>
            </div>
            <input
              type="range"
              min={80}
              max={140}
              step={5}
              value={contrast}
              onChange={(e) => setContrast(Number(e.target.value))}
              className="w-full accent-brand-500"
            />
          </div>

          <div>
            <div className="text-xs font-bold text-gray-700 dark:text-gray-300 mb-2">
              Apply To
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'all', label: 'All Pages' },
                  { id: 'odd', label: 'Odd' },
                  { id: 'even', label: 'Even' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setScope(opt.id)}
                  className={`px-2.5 py-2 rounded-xl text-xs font-semibold border ${
                    scope === opt.id
                      ? 'bg-brand-500 text-white border-brand-600'
                      : 'bg-slate-50 dark:bg-slate-800 text-gray-700 dark:text-gray-200 border-gray-200 dark:border-slate-700'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            data-tour="invert-export"
            onClick={handleInvertPdf}
            disabled={processing}
            className="w-full bg-brand-500 hover:bg-brand-600 disabled:opacity-50 text-white font-bold py-3.5 px-5 rounded-xl shadow-md flex items-center justify-center gap-2"
          >
            <Moon className="w-4 h-4" />
            <span>Invert &amp; Download PDF</span>
          </button>
        </aside>

        <section
          data-tour="invert-preview"
          className="lg:col-span-8 bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800 shadow-sm overflow-hidden"
        >
          <div className="px-5 py-3 border-b border-gray-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/90 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage <= 1}
                className="p-1.5 rounded-lg border border-gray-200 dark:border-slate-700 disabled:opacity-35"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-xs font-semibold tabular-nums">
                Page {currentPage} of {numPages}
              </span>
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(numPages, p + 1))}
                disabled={currentPage >= numPages}
                className="p-1.5 rounded-lg border border-gray-200 dark:border-slate-700 disabled:opacity-35"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-200/70 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setCompareMode(false)}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 ${
                  !compareMode ? 'bg-white dark:bg-slate-900 shadow-xs' : 'text-gray-600 dark:text-gray-300'
                }`}
              >
                <Square className="w-3.5 h-3.5" />
                <span>Live Preview</span>
              </button>
              <button
                type="button"
                onClick={() => setCompareMode(true)}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 ${
                  compareMode ? 'bg-white dark:bg-slate-900 shadow-xs' : 'text-gray-600 dark:text-gray-300'
                }`}
              >
                <Columns2 className="w-3.5 h-3.5" />
                <span>Compare</span>
              </button>
            </div>
          </div>

          <div className="p-6 sm:p-8 bg-slate-100/80 dark:bg-slate-950/70 flex justify-center min-h-[460px]">
            {loading || !pagePreviewUrl ? (
              <div className="flex flex-col items-center justify-center gap-2 text-gray-500">
                <Loader2 className="w-8 h-8 animate-spin text-brand-500" />
                <span className="text-xs">Rendering page preview...</span>
              </div>
            ) : (
              <div
                className={`w-full flex justify-center gap-6 ${
                  compareMode ? 'flex-col md:flex-row items-center' : ''
                }`}
              >
                {compareMode && (
                  <div className="flex flex-col items-center gap-2 max-w-sm">
                    <span className="text-xs font-semibold text-gray-500">Original</span>
                    <img
                      src={pagePreviewUrl}
                      alt="Original page"
                      className="w-full rounded-lg border border-gray-300 shadow-md bg-white"
                    />
                  </div>
                )}

                <div className="flex flex-col items-center gap-2 max-w-md">
                  {compareMode && (
                    <span className="text-xs font-semibold text-brand-600">
                      {pageInverted ? PRESET_CSS[preset].label : 'Skipped (Original)'}
                    </span>
                  )}
                  <img
                    src={pagePreviewUrl}
                    alt="Inverted preview"
                    className="w-full rounded-lg border border-gray-300 dark:border-slate-700 shadow-lg"
                    style={{
                      filter: pageInverted ? activeFilterString : 'none',
                    }}
                  />
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};

export default InvertPdf;
