import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  FileUp,
  LayoutGrid,
  Download,
  Check,
  RefreshCw,
  AlertCircle,
  X,
  Loader2,
  BookOpen,
  ArrowLeft,
} from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import { PDFDocument, rgb } from 'pdf-lib';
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

type NUpLayout = '2up' | '4up' | '6up' | '9up' | 'booklet';
type PaperFormat = 'a4' | 'letter' | 'legal' | 'a3';
type OrientationMode = 'auto' | 'portrait' | 'landscape';

const PAPER_SIZES: Record<PaperFormat, { w: number; h: number; label: string }> = {
  a4: { w: 595.28, h: 841.89, label: 'A4' },
  letter: { w: 612, h: 792, label: 'Letter' },
  legal: { w: 612, h: 1008, label: 'Legal' },
  a3: { w: 841.89, h: 1190.55, label: 'A3' },
};

function getGridForLayout(layout: NUpLayout): { cols: number; rows: number } {
  switch (layout) {
    case '2up':
    case 'booklet':
      return { cols: 2, rows: 1 };
    case '4up':
      return { cols: 2, rows: 2 };
    case '6up':
      return { cols: 3, rows: 2 };
    case '9up':
      return { cols: 3, rows: 3 };
  }
}

export function buildBookletOrder(totalPages: number): Array<[number | null, number | null]> {
  const padded = Math.ceil(Math.max(1, totalPages) / 4) * 4;
  const pairs: Array<[number | null, number | null]> = [];
  for (let s = 0; s < padded / 4; s++) {
    const frontLeft = padded - 2 * s;
    const frontRight = 1 + 2 * s;
    const backLeft = 2 + 2 * s;
    const backRight = padded - 1 - 2 * s;
    pairs.push([
      frontLeft <= totalPages ? frontLeft - 1 : null,
      frontRight <= totalPages ? frontRight - 1 : null,
    ]);
    pairs.push([
      backLeft <= totalPages ? backLeft - 1 : null,
      backRight <= totalPages ? backRight - 1 : null,
    ]);
  }
  return pairs;
}

const NUpPdf: React.FC = () => {
  const [file, setFile] = useState<File | null>(null);
  const [pageThumbs, setPageThumbs] = useState<string[]>([]);
  const [totalPages, setTotalPages] = useState(0);
  const [layout, setLayout] = useState<NUpLayout>('2up');
  const [paperFormat, setPaperFormat] = useState<PaperFormat>('a4');
  const [orientation, setOrientation] = useState<OrientationMode>('auto');
  const [marginPt, setMarginPt] = useState(20);
  const [gutterPt, setGutterPt] = useState(14);
  const [drawBorders, setDrawBorders] = useState(true);
  const [previewSheetIndex, setPreviewSheetIndex] = useState(0);

  const [loading, setLoading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [outputSheetCount, setOutputSheetCount] = useState(0);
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

  const handleFile = async (selected: File | null) => {
    if (!selected) return;
    if (selected.type !== 'application/pdf' && !selected.name.toLowerCase().endsWith('.pdf')) {
      setErrorBanner('Please select a valid PDF (.pdf) file.');
      return;
    }
    setErrorBanner(null);
    setLoading(true);
    setFile(selected);
    setPreviewSheetIndex(0);
    if (resultUrl) {
      URL.revokeObjectURL(resultUrl);
      setResultUrl(null);
    }

    try {
      const buf = await selected.arrayBuffer();
      const pdfDoc = await pdfjs.getDocument({ data: buf }).promise;
      setTotalPages(pdfDoc.numPages);

      const thumbs: string[] = [];
      const previewCap = Math.min(pdfDoc.numPages, 80);
      for (let i = 1; i <= previewCap; i++) {
        const page = await pdfDoc.getPage(i);
        const vp = page.getViewport({ scale: 0.42 });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.floor(vp.width));
        canvas.height = Math.max(1, Math.floor(vp.height));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport: vp }).promise;
          thumbs.push(canvas.toDataURL('image/png'));
        }
      }
      setPageThumbs(thumbs);
      emitDocumentDirty();
    } catch {
      setErrorBanner('Failed to read PDF file. Make sure it is unlocked and valid.');
      setFile(null);
    } finally {
      setLoading(false);
    }
  };

  const sheetPlans = useMemo(() => {
    if (totalPages <= 0) return [];
    if (layout === 'booklet') {
      return buildBookletOrder(totalPages);
    }
    const { cols, rows } = getGridForLayout(layout);
    const perSheet = cols * rows;
    const sheets: Array<Array<number | null>> = [];
    for (let i = 0; i < totalPages; i += perSheet) {
      const slots: Array<number | null> = [];
      for (let j = 0; j < perSheet; j++) {
        slots.push(i + j < totalPages ? i + j : null);
      }
      sheets.push(slots);
    }
    return sheets;
  }, [totalPages, layout]);

  useEffect(() => {
    if (previewSheetIndex >= sheetPlans.length && sheetPlans.length > 0) {
      setPreviewSheetIndex(0);
    }
  }, [sheetPlans.length, previewSheetIndex]);

  const resolvedDimensions = useMemo(() => {
    const base = PAPER_SIZES[paperFormat];
    let w = base.w;
    let h = base.h;
    const isLandscapeAuto = layout === '2up' || layout === '6up' || layout === 'booklet';
    const wantLandscape =
      orientation === 'landscape' || (orientation === 'auto' && isLandscapeAuto);
    if (wantLandscape && w < h) [w, h] = [h, w];
    if (!wantLandscape && w > h) [w, h] = [h, w];
    return { width: w, height: h };
  }, [paperFormat, orientation, layout]);

  const handleGenerateNUp = async () => {
    if (!file || sheetPlans.length === 0) return;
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
      const srcPages = srcDoc.getPages();
      const { cols, rows } = getGridForLayout(layout);
      const sheetW = resolvedDimensions.width;
      const sheetH = resolvedDimensions.height;

      const availW = Math.max(40, sheetW - marginPt * 2 - gutterPt * (cols - 1));
      const availH = Math.max(40, sheetH - marginPt * 2 - gutterPt * (rows - 1));
      const cellW = availW / cols;
      const cellH = availH / rows;

      for (let sIdx = 0; sIdx < sheetPlans.length; sIdx++) {
        const sheet = sheetPlans[sIdx];
        const outPage = outDoc.addPage([sheetW, sheetH]);

        for (let slotIdx = 0; slotIdx < sheet.length; slotIdx++) {
          const srcIdx = sheet[slotIdx];
          const col = slotIdx % cols;
          const rowFromTop = Math.floor(slotIdx / cols);
          const cellX = marginPt + col * (cellW + gutterPt);
          const cellY = sheetH - marginPt - (rowFromTop + 1) * cellH - rowFromTop * gutterPt;

          if (drawBorders) {
            outPage.drawRectangle({
              x: cellX,
              y: cellY,
              width: cellW,
              height: cellH,
              borderWidth: 0.75,
              borderColor: rgb(0.75, 0.78, 0.84),
            });
          }

          if (srcIdx !== null && srcIdx < srcPages.length) {
            try {
              const [embedded] = await outDoc.embedPages([srcPages[srcIdx]]);
              const scale = Math.min(cellW / embedded.width, cellH / embedded.height);
              const drawW = embedded.width * scale;
              const drawH = embedded.height * scale;
              const drawX = cellX + (cellW - drawW) / 2;
              const drawY = cellY + (cellH - drawH) / 2;
              outPage.drawPage(embedded, {
                x: drawX,
                y: drawY,
                width: drawW,
                height: drawH,
              });
            } catch {
              // Skip empty page content stream gracefully
            }
          }
        }
        setProgress(Math.round(((sIdx + 1) / sheetPlans.length) * 95));
      }

      const pdfBytes = await outDoc.save();
      setProgress(100);
      if (resultUrl) URL.revokeObjectURL(resultUrl);
      const blob = new Blob([pdfBytes], { type: 'application/pdf' });
      setResultUrl(URL.createObjectURL(blob));
      setOutputSheetCount(sheetPlans.length);
      emitDocumentDirty();
    } catch (err) {
      console.error('N-Up error:', err);
      setErrorBanner('Could not build N-Up PDF. Make sure the input PDF is unlocked.');
    } finally {
      setProcessing(false);
    }
  };

  const resetAll = () => {
    if (resultUrl) URL.revokeObjectURL(resultUrl);
    setFile(null);
    setPageThumbs([]);
    setTotalPages(0);
    setResultUrl(null);
    setOutputSheetCount(0);
    setErrorBanner(null);
    emitDocumentCleared();
  };

  const { cols, rows } = getGridForLayout(layout);
  const currentPreviewSheet = sheetPlans[previewSheetIndex] || [];

  if (!file) {
    return (
      <div
        className="min-h-[80vh] flex flex-col items-center justify-center bg-transparent py-16 px-4 font-sans transition-colors"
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
          N-Up &amp; Booklet PDF Layout
        </h1>
        <p className="text-gray-500 dark:text-gray-400 text-base sm:text-lg mb-9 text-center max-w-2xl">
          Combine 2, 4, 6, or 9 PDF pages onto one sheet, or impose pages for double-sided booklet printing with live preview.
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
            data-tour="nup-upload"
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
            Drop a PDF here to preview multi-page sheets or booklet imposition locally in your browser.
          </p>
        </div>
      </div>
    );
  }

  if (resultUrl) {
    return (
      <div className="min-h-[80vh] flex flex-col items-center pt-12 px-4 font-sans">
        <h2 className="text-3xl font-bold text-gray-800 dark:text-white mb-6 text-center">
          Your N-Up PDF is ready
        </h2>
        <div className="bg-white dark:bg-slate-900 p-8 rounded-2xl shadow-sm border border-gray-200 dark:border-slate-800 max-w-xl w-full text-center">
          <div className="w-16 h-16 bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 rounded-full flex items-center justify-center mx-auto mb-5">
            <Check className="w-8 h-8" />
          </div>
          <p className="text-sm text-gray-600 dark:text-gray-300 mb-7 tabular-nums">
            Imposed {totalPages} input pages onto {outputSheetCount} output{' '}
            {outputSheetCount === 1 ? 'sheet' : 'sheets'} ({PAPER_SIZES[paperFormat].label}).
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <a
              href={resultUrl}
              download={`nup_${layout}_${file.name}`}
              onClick={() => emitDocumentDownloaded()}
              className="bg-brand-500 hover:bg-brand-600 text-white font-bold py-3 px-7 rounded-xl shadow-md flex items-center justify-center gap-2 transition-colors"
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
              Adjust Layout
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

  return (
    <div className="min-h-screen bg-transparent flex flex-col font-sans">
      {processing && <ProcessingOverlay status="Arranging N-Up Sheets..." progress={progress} />}

      <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 flex-1 grid lg:grid-cols-12 gap-6 items-start">
        {/* Controls Sidebar */}
        <aside
          data-tour="nup-controls"
          className="lg:col-span-4 bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800 p-5 shadow-sm space-y-5"
        >
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-gray-100 dark:border-slate-800">
            <div className="min-w-0">
              <h2 className="text-base font-bold text-gray-800 dark:text-white truncate">
                {file.name}
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400 tabular-nums">
                {totalPages} pages · {sheetPlans.length} output sheets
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

          {/* Pages per sheet */}
          <div>
            <div className="text-xs font-bold text-gray-700 dark:text-gray-300 mb-2">
              Pages per Sheet
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: '2up', label: '2-Up (2×1)' },
                  { id: '4up', label: '4-Up (2×2)' },
                  { id: '6up', label: '6-Up (3×2)' },
                  { id: '9up', label: '9-Up (3×3)' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setLayout(opt.id)}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-all ${
                    layout === opt.id
                      ? 'bg-brand-50 text-brand-700 border-brand-300 dark:bg-brand-950/70 dark:text-brand-300 dark:border-brand-700'
                      : 'bg-slate-50 dark:bg-slate-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-slate-700'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setLayout('booklet')}
                className={`col-span-2 px-3 py-2 rounded-xl text-xs font-semibold border flex items-center justify-center gap-2 transition-all ${
                  layout === 'booklet'
                    ? 'bg-indigo-50 text-indigo-700 border-indigo-300 dark:bg-indigo-950/70 dark:text-indigo-300 dark:border-indigo-700'
                    : 'bg-slate-50 dark:bg-slate-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-slate-700'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Booklet Imposition (Saddle Stitch)</span>
              </button>
            </div>
          </div>

          {/* Paper Size & Orientation */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1.5">
                Paper Size
              </label>
              <select
                value={paperFormat}
                onChange={(e) => setPaperFormat(e.target.value as PaperFormat)}
                className="w-full rounded-xl border border-gray-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-gray-800 dark:text-white"
              >
                {Object.entries(PAPER_SIZES).map(([key, val]) => (
                  <option key={key} value={key}>
                    {val.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1.5">
                Orientation
              </label>
              <select
                value={orientation}
                onChange={(e) => setOrientation(e.target.value as OrientationMode)}
                className="w-full rounded-xl border border-gray-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-gray-800 dark:text-white"
              >
                <option value="auto">Auto</option>
                <option value="portrait">Portrait</option>
                <option value="landscape">Landscape</option>
              </select>
            </div>
          </div>

          {/* Margins & Gutter */}
          <div className="space-y-3">
            <div>
              <div className="flex justify-between text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1 tabular-nums">
                <span>Outer Margin</span>
                <span>{marginPt} pt</span>
              </div>
              <input
                type="range"
                min={0}
                max={60}
                step={2}
                value={marginPt}
                onChange={(e) => setMarginPt(Number(e.target.value))}
                className="w-full accent-brand-500"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1 tabular-nums">
                <span>Spacing Between Pages</span>
                <span>{gutterPt} pt</span>
              </div>
              <input
                type="range"
                min={0}
                max={48}
                step={2}
                value={gutterPt}
                onChange={(e) => setGutterPt(Number(e.target.value))}
                className="w-full accent-brand-500"
              />
            </div>

            <label className="flex items-center gap-2.5 text-xs font-semibold text-gray-700 dark:text-gray-300 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={drawBorders}
                onChange={(e) => setDrawBorders(e.target.checked)}
                className="rounded accent-brand-500 w-4 h-4"
              />
              <span>Draw subtle cell cut-borders</span>
            </label>
          </div>

          <button
            type="button"
            data-tour="nup-export"
            onClick={handleGenerateNUp}
            disabled={processing || loading || sheetPlans.length === 0}
            className="w-full bg-brand-500 hover:bg-brand-600 disabled:opacity-50 text-white font-bold py-3.5 px-5 rounded-xl shadow-md flex items-center justify-center gap-2 transition-colors"
          >
            <LayoutGrid className="w-4 h-4" />
            <span>Create N-Up PDF ({sheetPlans.length} sheets)</span>
          </button>
        </aside>

        {/* Live Sheet Preview */}
        <section
          data-tour="nup-preview"
          className="lg:col-span-8 bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800 shadow-sm overflow-hidden"
        >
          <div className="px-5 py-3 border-b border-gray-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-900/90">
            <span className="text-sm font-bold text-gray-800 dark:text-white">
              Live Sheet Preview
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPreviewSheetIndex((i) => Math.max(0, i - 1))}
                disabled={previewSheetIndex <= 0}
                className="px-2.5 py-1 rounded-lg border border-gray-200 dark:border-slate-700 text-xs font-semibold disabled:opacity-40"
              >
                Prev Sheet
              </button>
              <span className="text-xs font-semibold text-gray-600 dark:text-gray-300 tabular-nums">
                Sheet {sheetPlans.length > 0 ? previewSheetIndex + 1 : 0} of {sheetPlans.length}
              </span>
              <button
                type="button"
                onClick={() =>
                  setPreviewSheetIndex((i) => Math.min(sheetPlans.length - 1, i + 1))
                }
                disabled={previewSheetIndex >= sheetPlans.length - 1}
                className="px-2.5 py-1 rounded-lg border border-gray-200 dark:border-slate-700 text-xs font-semibold disabled:opacity-40"
              >
                Next Sheet
              </button>
            </div>
          </div>

          <div className="p-6 sm:p-10 bg-slate-100/80 dark:bg-slate-950/70 flex items-center justify-center min-h-[460px]">
            {loading ? (
              <div className="flex flex-col items-center gap-2 text-gray-500">
                <Loader2 className="w-7 h-7 animate-spin text-brand-500" />
                <span className="text-xs font-medium">Rendering page thumbnails...</span>
              </div>
            ) : (
              <div
                className="bg-white shadow-xl border border-gray-300 dark:border-slate-700 w-full max-w-[540px] transition-all"
                style={{
                  aspectRatio: `${resolvedDimensions.width} / ${resolvedDimensions.height}`,
                  padding: `${Math.round((marginPt / resolvedDimensions.width) * 100)}%`,
                  display: 'grid',
                  gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
                  gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
                  gap: `${Math.max(2, Math.round((gutterPt / resolvedDimensions.width) * 500))}px`,
                }}
              >
                {currentPreviewSheet.map((pageIdx, slotIdx) => {
                  const thumb = pageIdx !== null ? pageThumbs[pageIdx] : null;
                  return (
                    <div
                      key={slotIdx}
                      className={`relative flex items-center justify-center overflow-hidden bg-slate-50/40 ${
                        drawBorders ? 'border border-slate-300' : ''
                      }`}
                    >
                      {pageIdx === null ? (
                        <span className="text-[11px] text-slate-300 font-medium">Blank</span>
                      ) : thumb ? (
                        <img
                          src={thumb}
                          alt={`Page ${pageIdx + 1}`}
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <span className="text-xs font-bold text-slate-500">p.{pageIdx + 1}</span>
                      )}
                      {pageIdx !== null && (
                        <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-slate-900/75 text-white text-[10px] font-bold tabular-nums">
                          {pageIdx + 1}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};

export default NUpPdf;
