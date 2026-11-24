import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  FileUp,
  Columns2,
  Layers,
  AlertCircle,
  X,
  ChevronLeft,
  ChevronRight,
  Loader2,
  RefreshCw,
  Download,
  GitCompare,
} from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import { jsPDF } from 'jspdf';
import {
  emitDocumentCleared,
  emitDocumentDirty,
  emitDocumentDownloaded,
} from '../../contexts/UnsavedChangesContext';

const pdfjs = (pdfjsLib as any).default || pdfjsLib;

if (pdfjs && pdfjs.GlobalWorkerOptions) {
  pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@3.11.174/build/pdf.worker.min.js`;
}

type CompareMode = 'diff' | 'side-by-side' | 'overlay';

interface PageCompareData {
  pageNumber: number;
  leftUrl: string | null;
  rightUrl: string | null;
  diffUrl: string | null;
  diffPercent: number;
}

const ComparePdf: React.FC = () => {
  const [leftFile, setLeftFile] = useState<File | null>(null);
  const [rightFile, setRightFile] = useState<File | null>(null);
  const [leftPdf, setLeftPdf] = useState<any>(null);
  const [rightPdf, setRightPdf] = useState<any>(null);
  const [maxPages, setMaxPages] = useState(0);

  const [currentPage, setCurrentPage] = useState(1);
  const [compareMode, setCompareMode] = useState<CompareMode>('diff');
  const [sensitivity, setSensitivity] = useState(28);
  const [overlayOpacity, setOverlayOpacity] = useState(50);
  const [loadingPage, setLoadingPage] = useState(false);
  const [pageData, setPageData] = useState<PageCompareData | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [exportingReport, setExportingReport] = useState(false);

  const leftInputRef = useRef<HTMLInputElement>(null);
  const rightInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      emitDocumentCleared();
    };
  }, []);

  const loadSideFile = async (file: File | null, side: 'left' | 'right') => {
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setErrorBanner('Please choose valid PDF (.pdf) files.');
      return;
    }
    setErrorBanner(null);
    try {
      const buf = await file.arrayBuffer();
      const doc = await pdfjs.getDocument({ data: buf }).promise;
      if (side === 'left') {
        setLeftFile(file);
        setLeftPdf(doc);
        setMaxPages((prev) => Math.max(doc.numPages, rightPdf?.numPages || prev));
      } else {
        setRightFile(file);
        setRightPdf(doc);
        setMaxPages((prev) => Math.max(leftPdf?.numPages || prev, doc.numPages));
      }
      setCurrentPage(1);
      emitDocumentDirty();
    } catch {
      setErrorBanner(`Could not open ${file.name}. Ensure it is a valid, unlocked PDF.`);
    }
  };

  const renderPageToCanvas = async (pdfDoc: any, pageNum: number, scale = 1.4) => {
    if (!pdfDoc || pageNum > pdfDoc.numPages) return null;
    const page = await pdfDoc.getPage(pageNum);
    const vp = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(vp.width));
    canvas.height = Math.max(1, Math.floor(vp.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    return canvas;
  };

  const buildDiffForPage = useCallback(
    async (pageNum: number) => {
      if (!leftPdf || !rightPdf) return;
      setLoadingPage(true);
      try {
        const [cLeft, cRight] = await Promise.all([
          renderPageToCanvas(leftPdf, pageNum),
          renderPageToCanvas(rightPdf, pageNum),
        ]);

        const w = Math.max(cLeft?.width || 1, cRight?.width || 1);
        const h = Math.max(cLeft?.height || 1, cRight?.height || 1);

        const normLeft = document.createElement('canvas');
        normLeft.width = w;
        normLeft.height = h;
        const lCtx = normLeft.getContext('2d');
        if (lCtx) {
          lCtx.fillStyle = '#ffffff';
          lCtx.fillRect(0, 0, w, h);
          if (cLeft) lCtx.drawImage(cLeft, 0, 0);
        }

        const normRight = document.createElement('canvas');
        normRight.width = w;
        normRight.height = h;
        const rCtx = normRight.getContext('2d');
        if (rCtx) {
          rCtx.fillStyle = '#ffffff';
          rCtx.fillRect(0, 0, w, h);
          if (cRight) rCtx.drawImage(cRight, 0, 0);
        }

        const diffCanvas = document.createElement('canvas');
        diffCanvas.width = w;
        diffCanvas.height = h;
        const dCtx = diffCanvas.getContext('2d');

        let diffPixels = 0;
        const totalPixels = w * h;

        if (lCtx && rCtx && dCtx) {
          const lData = lCtx.getImageData(0, 0, w, h).data;
          const rData = rCtx.getImageData(0, 0, w, h).data;
          const outImg = dCtx.createImageData(w, h);
          const oData = outImg.data;

          for (let i = 0; i < lData.length; i += 4) {
            const dr = Math.abs(lData[i] - rData[i]);
            const dg = Math.abs(lData[i + 1] - rData[i + 1]);
            const db = Math.abs(lData[i + 2] - rData[i + 2]);

            if (dr > sensitivity || dg > sensitivity || db > sensitivity) {
              diffPixels++;
              oData[i] = 239;
              oData[i + 1] = 68;
              oData[i + 2] = 68;
              oData[i + 3] = 235;
            } else {
              // Faded grayscale context so diffs stand out clearly
              const lum = Math.round(rData[i] * 0.299 + rData[i + 1] * 0.587 + rData[i + 2] * 0.114);
              const muted = Math.min(255, Math.round(lum + (255 - lum) * 0.65));
              oData[i] = muted;
              oData[i + 1] = muted;
              oData[i + 2] = muted;
              oData[i + 3] = 255;
            }
          }
          dCtx.putImageData(outImg, 0, 0);
        }

        setPageData({
          pageNumber: pageNum,
          leftUrl: cLeft ? cLeft.toDataURL('image/png') : null,
          rightUrl: cRight ? cRight.toDataURL('image/png') : null,
          diffUrl: diffCanvas.toDataURL('image/png'),
          diffPercent: totalPixels > 0 ? (diffPixels / totalPixels) * 100 : 0,
        });
      } finally {
        setLoadingPage(false);
      }
    },
    [leftPdf, rightPdf, sensitivity]
  );

  useEffect(() => {
    if (leftPdf && rightPdf && currentPage >= 1 && currentPage <= maxPages) {
      buildDiffForPage(currentPage);
    }
  }, [leftPdf, rightPdf, currentPage, maxPages, buildDiffForPage]);

  const handleExportDiffPdf = async () => {
    if (!pageData?.diffUrl || !leftPdf || !rightPdf) return;
    setExportingReport(true);
    try {
      const doc = new jsPDF({ orientation: 'p', unit: 'pt', format: 'a4' });
      const pw = doc.internal.pageSize.getWidth();
      const ph = doc.internal.pageSize.getHeight();
      const total = Math.min(maxPages, 25);

      for (let p = 1; p <= total; p++) {
        const [cLeft, cRight] = await Promise.all([
          renderPageToCanvas(leftPdf, p, 1.2),
          renderPageToCanvas(rightPdf, p, 1.2),
        ]);
        const w = Math.max(cLeft?.width || 1, cRight?.width || 1);
        const h = Math.max(cLeft?.height || 1, cRight?.height || 1);
        const diffCanvas = document.createElement('canvas');
        diffCanvas.width = w;
        diffCanvas.height = h;
        const dCtx = diffCanvas.getContext('2d');
        const lCanvas = document.createElement('canvas');
        lCanvas.width = w;
        lCanvas.height = h;
        const lCtx = lCanvas.getContext('2d');
        const rCanvas = document.createElement('canvas');
        rCanvas.width = w;
        rCanvas.height = h;
        const rCtx = rCanvas.getContext('2d');
        if (lCtx && rCtx && dCtx) {
          lCtx.fillStyle = '#fff';
          lCtx.fillRect(0, 0, w, h);
          if (cLeft) lCtx.drawImage(cLeft, 0, 0);
          rCtx.fillStyle = '#fff';
          rCtx.fillRect(0, 0, w, h);
          if (cRight) rCtx.drawImage(cRight, 0, 0);

          const ld = lCtx.getImageData(0, 0, w, h).data;
          const rd = rCtx.getImageData(0, 0, w, h).data;
          const out = dCtx.createImageData(w, h);
          for (let i = 0; i < ld.length; i += 4) {
            const changed =
              Math.abs(ld[i] - rd[i]) > sensitivity ||
              Math.abs(ld[i + 1] - rd[i + 1]) > sensitivity ||
              Math.abs(ld[i + 2] - rd[i + 2]) > sensitivity;
            if (changed) {
              out.data[i] = 239;
              out.data[i + 1] = 68;
              out.data[i + 2] = 68;
              out.data[i + 3] = 235;
            } else {
              const lum = Math.round(rd[i] * 0.3 + rd[i + 1] * 0.59 + rd[i + 2] * 0.11);
              const muted = Math.min(255, Math.round(lum + (255 - lum) * 0.65));
              out.data[i] = muted;
              out.data[i + 1] = muted;
              out.data[i + 2] = muted;
              out.data[i + 3] = 255;
            }
          }
          dCtx.putImageData(out, 0, 0);
        }

        if (p > 1) doc.addPage();
        doc.setFontSize(11);
        doc.text(`Visual Diff Comparison — Page ${p}`, 32, 30);
        const maxImgW = pw - 64;
        const maxImgH = ph - 72;
        const ratio = Math.min(maxImgW / w, maxImgH / h);
        doc.addImage(diffCanvas.toDataURL('image/jpeg', 0.88), 'JPEG', 32, 44, w * ratio, h * ratio);
      }

      doc.save('toolazon_pdf_comparison.pdf');
      emitDocumentDownloaded();
    } finally {
      setExportingReport(false);
    }
  };

  const resetAll = () => {
    setLeftFile(null);
    setRightFile(null);
    setLeftPdf(null);
    setRightPdf(null);
    setMaxPages(0);
    setPageData(null);
    setErrorBanner(null);
    emitDocumentCleared();
  };

  if (!leftPdf || !rightPdf) {
    return (
      <div className="min-h-[80vh] flex flex-col items-center justify-center bg-transparent py-16 px-4 font-sans">
        <h1 className="text-3xl sm:text-4xl font-bold text-gray-800 dark:text-white mb-2 text-center">
          Compare PDFs Visually
        </h1>
        <p className="text-gray-500 dark:text-gray-400 text-base sm:text-lg mb-9 text-center max-w-2xl">
          Spot text edits, layout shifts, and graphic differences between two PDF versions using pixel-diff highlighting.
        </p>

        {errorBanner && (
          <div className="w-full max-w-2xl mb-5 flex items-center justify-between gap-3 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 px-4 py-3 rounded-xl text-sm">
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
          data-tour="compare-upload"
          className="w-full max-w-3xl grid sm:grid-cols-2 gap-5"
        >
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              loadSideFile(e.dataTransfer.files?.[0] || null, 'left');
            }}
            className="rounded-2xl border-2 border-dashed border-gray-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/80 p-6 flex flex-col items-center justify-center text-center gap-4"
          >
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Document 1 · Original
            </span>
            <button
              type="button"
              onClick={() => leftInputRef.current?.click()}
              className="w-full bg-brand-500 hover:bg-brand-600 text-white font-bold py-4 px-5 rounded-xl shadow-sm flex items-center justify-center gap-2"
            >
              <FileUp className="w-5 h-5" />
              <span className="truncate">
                {leftFile ? leftFile.name : 'Upload Original PDF'}
              </span>
            </button>
            <input
              type="file"
              ref={leftInputRef}
              onChange={(e) => {
                loadSideFile(e.target.files?.[0] || null, 'left');
                e.target.value = '';
              }}
              accept=".pdf,application/pdf"
              className="hidden"
            />
            {leftPdf && (
              <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                Loaded · {leftPdf.numPages} pages
              </span>
            )}
          </div>

          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              loadSideFile(e.dataTransfer.files?.[0] || null, 'right');
            }}
            className="rounded-2xl border-2 border-dashed border-gray-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/80 p-6 flex flex-col items-center justify-center text-center gap-4"
          >
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Document 2 · Revised
            </span>
            <button
              type="button"
              onClick={() => rightInputRef.current?.click()}
              className="w-full bg-sky-600 hover:bg-sky-700 text-white font-bold py-4 px-5 rounded-xl shadow-sm flex items-center justify-center gap-2"
            >
              <FileUp className="w-5 h-5" />
              <span className="truncate">
                {rightFile ? rightFile.name : 'Upload Revised PDF'}
              </span>
            </button>
            <input
              type="file"
              ref={rightInputRef}
              onChange={(e) => {
                loadSideFile(e.target.files?.[0] || null, 'right');
                e.target.value = '';
              }}
              accept=".pdf,application/pdf"
              className="hidden"
            />
            {rightPdf && (
              <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                Loaded · {rightPdf.numPages} pages
              </span>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-transparent flex flex-col font-sans">
      <div className="bg-white dark:bg-slate-900 border-b border-gray-200 dark:border-slate-800 py-3 px-4 sm:px-6 sticky top-[60px] z-30 shadow-sm">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold text-gray-800 dark:text-white truncate">
              {leftFile?.name} vs {rightFile?.name}
            </h2>
            <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400 tabular-nums">
              <span>
                Page {currentPage} of {maxPages}
              </span>
              {pageData && (
                <>
                  <span aria-hidden="true">·</span>
                  <span
                    className={
                      pageData.diffPercent > 0.05
                        ? 'text-red-600 dark:text-red-400 font-semibold'
                        : 'text-emerald-600 dark:text-emerald-400 font-semibold'
                    }
                  >
                    {pageData.diffPercent.toFixed(2)}% visual difference
                  </span>
                </>
              )}
            </div>
          </div>

          <div data-tour="compare-controls" className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-0.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setCompareMode('diff')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 ${
                  compareMode === 'diff'
                    ? 'bg-white dark:bg-slate-900 text-gray-900 dark:text-white shadow-xs'
                    : 'text-gray-600 dark:text-gray-300'
                }`}
              >
                <GitCompare className="w-3.5 h-3.5" />
                <span>Diff Mask</span>
              </button>
              <button
                type="button"
                onClick={() => setCompareMode('side-by-side')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 ${
                  compareMode === 'side-by-side'
                    ? 'bg-white dark:bg-slate-900 text-gray-900 dark:text-white shadow-xs'
                    : 'text-gray-600 dark:text-gray-300'
                }`}
              >
                <Columns2 className="w-3.5 h-3.5" />
                <span>Side by Side</span>
              </button>
              <button
                type="button"
                onClick={() => setCompareMode('overlay')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 ${
                  compareMode === 'overlay'
                    ? 'bg-white dark:bg-slate-900 text-gray-900 dark:text-white shadow-xs'
                    : 'text-gray-600 dark:text-gray-300'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Overlay</span>
              </button>
            </div>

            {compareMode === 'diff' && (
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs">
                <span className="font-semibold text-gray-600 dark:text-gray-300">Threshold</span>
                <input
                  type="range"
                  min={5}
                  max={80}
                  value={sensitivity}
                  onChange={(e) => setSensitivity(Number(e.target.value))}
                  className="w-20 accent-brand-500"
                />
              </div>
            )}

            {compareMode === 'overlay' && (
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs">
                <span className="font-semibold text-gray-600 dark:text-gray-300">Blend</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={overlayOpacity}
                  onChange={(e) => setOverlayOpacity(Number(e.target.value))}
                  className="w-20 accent-brand-500"
                />
              </div>
            )}

            <div className="flex items-center gap-1 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl p-0.5">
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage <= 1}
                className="p-1.5 rounded-lg disabled:opacity-35"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-2 text-xs font-semibold tabular-nums">
                {currentPage}/{maxPages}
              </span>
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(maxPages, p + 1))}
                disabled={currentPage >= maxPages}
                className="p-1.5 rounded-lg disabled:opacity-35"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              data-tour="compare-export"
              onClick={handleExportDiffPdf}
              disabled={exportingReport || loadingPage}
              className="bg-brand-500 hover:bg-brand-600 text-white px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5"
            >
              {exportingReport ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span>Export Diff Report</span>
            </button>

            <button
              type="button"
              onClick={resetAll}
              className="px-3 py-2 rounded-xl text-xs font-semibold text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center gap-1"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          </div>
        </div>
      </div>

      <div
        data-tour="compare-preview"
        className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6"
      >
        <div className="bg-slate-100/80 dark:bg-slate-950/70 rounded-2xl border border-gray-200 dark:border-slate-800 p-5 sm:p-8 min-h-[460px] flex items-center justify-center">
          {loadingPage || !pageData ? (
            <div className="flex flex-col items-center gap-2 text-gray-500">
              <Loader2 className="w-8 h-8 animate-spin text-brand-500" />
              <span className="text-sm font-medium">Comparing page {currentPage}...</span>
            </div>
          ) : compareMode === 'side-by-side' ? (
            <div className="grid md:grid-cols-2 gap-6 w-full max-w-5xl">
              <div className="flex flex-col items-center gap-2">
                <span className="text-xs font-semibold text-gray-500">
                  Original ({leftFile?.name})
                </span>
                {pageData.leftUrl ? (
                  <img
                    src={pageData.leftUrl}
                    alt="Original page"
                    className="w-full rounded-lg border border-gray-300 shadow-md bg-white"
                  />
                ) : (
                  <div className="w-full aspect-[3/4] rounded-lg border border-dashed border-gray-300 flex items-center justify-center text-xs text-gray-400">
                    No page {currentPage} in Original PDF
                  </div>
                )}
              </div>
              <div className="flex flex-col items-center gap-2">
                <span className="text-xs font-semibold text-brand-600">
                  Revised ({rightFile?.name})
                </span>
                {pageData.rightUrl ? (
                  <img
                    src={pageData.rightUrl}
                    alt="Revised page"
                    className="w-full rounded-lg border border-gray-300 shadow-md bg-white"
                  />
                ) : (
                  <div className="w-full aspect-[3/4] rounded-lg border border-dashed border-gray-300 flex items-center justify-center text-xs text-gray-400">
                    No page {currentPage} in Revised PDF
                  </div>
                )}
              </div>
            </div>
          ) : compareMode === 'overlay' ? (
            <div className="relative w-full max-w-xl bg-white rounded-lg border border-gray-300 shadow-lg overflow-hidden">
              {pageData.leftUrl && (
                <img src={pageData.leftUrl} alt="Original base" className="w-full h-auto block" />
              )}
              {pageData.rightUrl && (
                <img
                  src={pageData.rightUrl}
                  alt="Revised overlay"
                  className="absolute inset-0 w-full h-full object-contain"
                  style={{ opacity: overlayOpacity / 100 }}
                />
              )}
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3 w-full max-w-2xl">
              <div className="text-xs font-medium text-gray-500 dark:text-gray-400">
                Changed regions are highlighted in red ({pageData.diffPercent.toFixed(2)}% pixels changed)
              </div>
              {pageData.diffUrl && (
                <img
                  src={pageData.diffUrl}
                  alt={`Diff page ${currentPage}`}
                  className="w-full rounded-lg border border-gray-300 shadow-lg bg-white"
                />
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ComparePdf;
