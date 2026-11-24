import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  FileUp,
  EyeOff,
  Search,
  Trash2,
  Download,
  Check,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  AlertCircle,
  X,
  Loader2,
  ShieldAlert,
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

interface RedactionBox {
  id: string;
  pageNumber: number; // 1-indexed
  // normalized 0..1 coordinates relative to visual page width & height
  x: number;
  y: number;
  w: number;
  h: number;
  label?: string;
}

const PATTERN_PRESETS: Array<{ id: string; label: string; regex: RegExp }> = [
  {
    id: 'email',
    label: 'Emails',
    regex: /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,
  },
  {
    id: 'phone',
    label: 'Phone Numbers',
    regex: /(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)|\d{3})[\s.-]?\d{3}[\s.-]?\d{4}/g,
  },
  {
    id: 'ssn',
    label: 'SSN / IDs',
    regex: /\b\d{3}[-\s]?\d{2}[-\s]?\d{4}\b/g,
  },
];

const RedactPdf: React.FC = () => {
  const [file, setFile] = useState<File | null>(null);
  const [pdfJsDoc, setPdfJsDoc] = useState<any>(null);
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [pagePreviewUrl, setPagePreviewUrl] = useState<string | null>(null);
  const [boxes, setBoxes] = useState<RedactionBox[]>([]);
  const [inkColor, setInkColor] = useState('#0f172a');
  const [searchKeyword, setSearchKeyword] = useState('');
  const [autoNotice, setAutoNotice] = useState<string | null>(null);

  const [drawStart, setDrawStart] = useState<{ x: number; y: number } | null>(null);
  const [drawCurrent, setDrawCurrent] = useState<{ x: number; y: number } | null>(null);

  const [loading, setLoading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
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
    setAutoNotice(null);
    setBoxes([]);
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
      setErrorBanner('Failed to read PDF file. Make sure it is valid and unlocked.');
    }
  };

  useEffect(() => {
    if (pdfJsDoc && currentPage >= 1 && currentPage <= numPages) {
      renderPage(pdfJsDoc, currentPage);
    }
  }, [pdfJsDoc, currentPage, numPages, renderPage]);

  const getNormalizedCoords = (e: React.MouseEvent): { x: number; y: number } | null => {
    if (!stageRef.current) return null;
    const rect = stageRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height)),
    };
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    const coords = getNormalizedCoords(e);
    if (!coords) return;
    setDrawStart(coords);
    setDrawCurrent(coords);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!drawStart) return;
    const coords = getNormalizedCoords(e);
    if (coords) setDrawCurrent(coords);
  };

  const handleMouseUp = () => {
    if (drawStart && drawCurrent) {
      const x = Math.min(drawStart.x, drawCurrent.x);
      const y = Math.min(drawStart.y, drawCurrent.y);
      const w = Math.abs(drawCurrent.x - drawStart.x);
      const h = Math.abs(drawCurrent.y - drawStart.y);
      if (w >= 0.01 && h >= 0.008) {
        setBoxes((prev) => [
          ...prev,
          {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            pageNumber: currentPage,
            x,
            y,
            w,
            h,
          },
        ]);
        emitDocumentDirty();
      }
    }
    setDrawStart(null);
    setDrawCurrent(null);
  };

  const autoMarkMatches = async (matcher: RegExp | string, label: string) => {
    if (!pdfJsDoc) return;
    setAutoNotice(null);
    const found: RedactionBox[] = [];

    for (let p = 1; p <= numPages; p++) {
      const page = await pdfJsDoc.getPage(p);
      const vp = page.getViewport({ scale: 1.0 });
      const tc = await page.getTextContent();
      const items = (tc.items || []) as any[];

      for (const item of items) {
        const text = String(item.str || '');
        if (!text.trim()) continue;
        let matched = false;
        if (typeof matcher === 'string') {
          matched = text.toLowerCase().includes(matcher.toLowerCase());
        } else {
          matcher.lastIndex = 0;
          matched = matcher.test(text);
        }
        if (!matched) continue;

        const tx = item.transform;
        const x = tx[4];
        const fontHeight = Math.max(8, Math.abs(tx[3]) || Math.abs(item.height) || 12);
        const itemWidth = Math.max(12, Math.abs(item.width) || text.length * fontHeight * 0.55);
        const topY = vp.height - tx[5] - fontHeight;

        found.push({
          id: `auto-${p}-${found.length}-${Math.random().toString(36).slice(2, 6)}`,
          pageNumber: p,
          x: Math.max(0, (x - 2) / vp.width),
          y: Math.max(0, (topY - 2) / vp.height),
          w: Math.min(1, (itemWidth + 4) / vp.width),
          h: Math.min(1, (fontHeight + 4) / vp.height),
          label,
        });
      }
    }

    if (found.length > 0) {
      setBoxes((prev) => [...prev, ...found]);
      setAutoNotice(`Marked ${found.length} matching "${label}" region(s) across the document.`);
      emitDocumentDirty();
    } else {
      setAutoNotice(`No text matches found for "${label}".`);
    }
  };

  const handleApplyPermanentRedaction = async () => {
    if (!file || !pdfJsDoc || boxes.length === 0) return;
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
        const pageBoxes = boxes.filter((b) => b.pageNumber === p);

        if (pageBoxes.length === 0) {
          const [copied] = await outDoc.copyPages(srcDoc, [p - 1]);
          outDoc.addPage(copied);
        } else {
          // Permanent redaction: render at crisp high-DPI and burn opaque redactions into pixels so zero underlying text remains
          const page = await pdfJsDoc.getPage(p);
          const baseVp = page.getViewport({ scale: 1.0 });
          const hiVp = page.getViewport({ scale: 2.0 });
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.floor(hiVp.width));
          canvas.height = Math.max(1, Math.floor(hiVp.height));
          const ctx = canvas.getContext('2d');

          if (ctx) {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            await page.render({ canvasContext: ctx, viewport: hiVp }).promise;

            ctx.fillStyle = inkColor;
            for (const box of pageBoxes) {
              ctx.fillRect(
                box.x * canvas.width,
                box.y * canvas.height,
                box.w * canvas.width,
                box.h * canvas.height
              );
            }

            const jpgUrl = canvas.toDataURL('image/jpeg', 0.93);
            const jpgBytes = await fetch(jpgUrl).then((r) => r.arrayBuffer());
            const img = await outDoc.embedJpg(jpgBytes);
            const outPage = outDoc.addPage([baseVp.width, baseVp.height]);
            outPage.drawImage(img, {
              x: 0,
              y: 0,
              width: baseVp.width,
              height: baseVp.height,
            });
          }
        }
        setProgress(Math.round((p / numPages) * 95));
      }

      const outBytes = await outDoc.save();
      setProgress(100);
      if (resultUrl) URL.revokeObjectURL(resultUrl);
      const blob = new Blob([outBytes], { type: 'application/pdf' });
      setResultUrl(URL.createObjectURL(blob));
      emitDocumentDirty();
    } catch (err) {
      console.error('Redact error:', err);
      setErrorBanner('Failed to apply redactions cleanly.');
    } finally {
      setProcessing(false);
    }
  };

  const resetAll = () => {
    if (resultUrl) URL.revokeObjectURL(resultUrl);
    setFile(null);
    setPdfJsDoc(null);
    setBoxes([]);
    setResultUrl(null);
    setAutoNotice(null);
    setErrorBanner(null);
    emitDocumentCleared();
  };

  const currentPageBoxes = boxes.filter((b) => b.pageNumber === currentPage);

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
          Redact PDF Permanently
        </h1>
        <p className="text-gray-500 dark:text-gray-400 text-base sm:text-lg mb-9 text-center max-w-2xl">
          Permanently blackout sensitive names, emails, phone numbers, and confidential clauses so hidden text cannot be copied.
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
            data-tour="redact-upload"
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
            True permanent redaction: burned directly into page pixels locally in your browser.
          </p>
        </div>
      </div>
    );
  }

  if (resultUrl) {
    return (
      <div className="min-h-[80vh] flex flex-col items-center pt-12 px-4 font-sans">
        <h2 className="text-3xl font-bold text-gray-800 dark:text-white mb-6 text-center">
          Your redacted PDF is ready
        </h2>
        <div className="bg-white dark:bg-slate-900 p-8 rounded-2xl shadow-sm border border-gray-200 dark:border-slate-800 max-w-xl w-full text-center">
          <div className="w-16 h-16 bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 rounded-full flex items-center justify-center mx-auto mb-5">
            <Check className="w-8 h-8" />
          </div>
          <p className="text-sm text-gray-600 dark:text-gray-300 mb-7 tabular-nums">
            Permanently redacted {boxes.length} {boxes.length === 1 ? 'region' : 'regions'}. Underlying text in redacted areas was stripped.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <a
              href={resultUrl}
              download={`redacted_${file.name}`}
              onClick={() => emitDocumentDownloaded()}
              className="bg-brand-500 hover:bg-brand-600 text-white font-bold py-3 px-7 rounded-xl shadow-md flex items-center justify-center gap-2"
            >
              <Download className="w-5 h-5" />
              Download Redacted PDF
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
              Edit Redactions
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

  const previewDraftBox =
    drawStart && drawCurrent
      ? {
          x: Math.min(drawStart.x, drawCurrent.x),
          y: Math.min(drawStart.y, drawCurrent.y),
          w: Math.abs(drawCurrent.x - drawStart.x),
          h: Math.abs(drawCurrent.y - drawStart.y),
        }
      : null;

  return (
    <div className="min-h-screen bg-transparent flex flex-col font-sans">
      {processing && <ProcessingOverlay status="Applying Permanent Redactions..." progress={progress} />}

      <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 grid lg:grid-cols-12 gap-6 items-start flex-1">
        {/* Sidebar Controls */}
        <aside
          data-tour="redact-controls"
          className="lg:col-span-4 bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800 p-5 shadow-sm space-y-5"
        >
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-gray-100 dark:border-slate-800">
            <div className="min-w-0">
              <h2 className="text-base font-bold text-gray-800 dark:text-white truncate">
                {file.name}
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400 tabular-nums">
                {boxes.length} redaction {boxes.length === 1 ? 'box' : 'boxes'} marked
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

          <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Click and drag on any page to draw redaction boxes, or auto-mark matching text below.
            </span>
          </div>

          {/* Search & Auto-Redact */}
          <div className="space-y-2.5">
            <div className="text-xs font-bold text-gray-700 dark:text-gray-300">
              Auto-Find &amp; Mark Text
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={searchKeyword}
                onChange={(e) => setSearchKeyword(e.target.value)}
                placeholder="Word, name, or phrase..."
                className="flex-1 rounded-xl border border-gray-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-gray-800 dark:text-white"
              />
              <button
                type="button"
                onClick={() => searchKeyword.trim() && autoMarkMatches(searchKeyword.trim(), searchKeyword.trim())}
                className="px-3 py-2 rounded-xl bg-slate-900 dark:bg-brand-600 text-white text-xs font-bold flex items-center gap-1"
              >
                <Search className="w-3.5 h-3.5" />
                <span>Mark</span>
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5 pt-1">
              {PATTERN_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => autoMarkMatches(preset.regex, preset.label)}
                  className="px-2.5 py-1.5 rounded-lg border border-gray-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-brand-400 text-xs font-semibold text-gray-700 dark:text-gray-200"
                >
                  + {preset.label}
                </button>
              ))}
            </div>

            {autoNotice && (
              <p className="text-xs text-brand-600 dark:text-brand-400 font-medium">{autoNotice}</p>
            )}
          </div>

          {/* Redaction Ink Color */}
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-gray-700 dark:text-gray-300">
              Redaction Ink Color
            </span>
            <div className="flex items-center gap-1.5">
              {['#0f172a', '#000000', '#991b1b', '#ffffff'].map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setInkColor(hex)}
                  aria-label={`Set redaction color ${hex}`}
                  className={`w-6 h-6 rounded-full border ${
                    inkColor === hex ? 'ring-2 ring-brand-500 ring-offset-1' : 'border-gray-300'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>

          {boxes.length > 0 && (
            <button
              type="button"
              onClick={() => setBoxes([])}
              className="w-full py-2 rounded-xl border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 text-xs font-semibold hover:bg-red-50 dark:hover:bg-red-950/40"
            >
              Clear All Boxes ({boxes.length})
            </button>
          )}

          <button
            type="button"
            data-tour="redact-export"
            onClick={handleApplyPermanentRedaction}
            disabled={processing || boxes.length === 0}
            className="w-full bg-brand-500 hover:bg-brand-600 disabled:opacity-50 text-white font-bold py-3.5 px-5 rounded-xl shadow-md flex items-center justify-center gap-2 transition-colors"
          >
            <EyeOff className="w-4 h-4" />
            <span>Apply Permanent Redactions ({boxes.length})</span>
          </button>
        </aside>

        {/* Interactive Redaction Canvas */}
        <section
          data-tour="redact-canvas"
          className="lg:col-span-8 bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800 shadow-sm overflow-hidden"
        >
          <div className="px-5 py-3 border-b border-gray-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/90 flex items-center justify-between gap-3">
            <span className="text-sm font-bold text-gray-800 dark:text-white">
              Draw Redaction Boxes · {currentPageBoxes.length} on this page
            </span>
            <div className="flex items-center gap-1 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg p-0.5">
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage <= 1}
                className="p-1.5 rounded-md disabled:opacity-35"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-2 text-xs font-semibold tabular-nums">
                Page {currentPage} / {numPages}
              </span>
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(numPages, p + 1))}
                disabled={currentPage >= numPages}
                className="p-1.5 rounded-md disabled:opacity-35"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="p-5 sm:p-8 bg-slate-100/80 dark:bg-slate-950/70 flex justify-center min-h-[460px]">
            {loading || !pagePreviewUrl ? (
              <div className="flex flex-col items-center justify-center gap-2 text-gray-500">
                <Loader2 className="w-8 h-8 animate-spin text-brand-500" />
                <span className="text-xs font-medium">Loading page...</span>
              </div>
            ) : (
              <div
                ref={stageRef}
                onMouseDown={handleMouseDown}
                onMouseMove={handleMouseMove}
                onMouseUp={handleMouseUp}
                onMouseLeave={handleMouseUp}
                className="relative inline-block max-w-full shadow-lg border border-gray-300 bg-white select-none cursor-crosshair"
              >
                <img
                  src={pagePreviewUrl}
                  alt={`Page ${currentPage}`}
                  className="max-h-[680px] w-auto block pointer-events-none"
                  draggable={false}
                />

                {currentPageBoxes.map((box) => (
                  <div
                    key={box.id}
                    style={{
                      left: `${box.x * 100}%`,
                      top: `${box.y * 100}%`,
                      width: `${box.w * 100}%`,
                      height: `${box.h * 100}%`,
                      backgroundColor: inkColor,
                    }}
                    className="absolute border border-red-500/80 group"
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setBoxes((prev) => prev.filter((item) => item.id !== box.id));
                      }}
                      title="Remove redaction box"
                      className="opacity-0 group-hover:opacity-100 absolute -top-3 -right-3 w-5 h-5 rounded-full bg-red-600 text-white flex items-center justify-center shadow"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}

                {previewDraftBox && (
                  <div
                    style={{
                      left: `${previewDraftBox.x * 100}%`,
                      top: `${previewDraftBox.y * 100}%`,
                      width: `${previewDraftBox.w * 100}%`,
                      height: `${previewDraftBox.h * 100}%`,
                    }}
                    className="absolute border-2 border-dashed border-red-500 bg-slate-900/50 pointer-events-none"
                  />
                )}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};

export default RedactPdf;
