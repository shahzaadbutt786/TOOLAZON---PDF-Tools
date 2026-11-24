import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  FileUp,
  FlipHorizontal2,
  FlipVertical2,
  RotateCcw,
  Download,
  Check,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  Columns2,
  Square,
  RefreshCw,
  AlertCircle,
  X,
  Grid,
  Loader2,
  ArrowLeft,
} from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import { PDFDocument } from 'pdf-lib';
import { useLanguage } from '../../contexts/LanguageContext';
import {
  emitDocumentCleared,
  emitDocumentDirty,
  emitDocumentDownloaded,
} from '../../contexts/UnsavedChangesContext';
import ProcessingOverlay from '../ProcessingOverlay';
import PendingQueueStrip from '../PendingQueueStrip';
import BatchTaskQueue, {
  BatchQueueTask,
  createBatchTasks,
  downloadBatchAsZip,
  revokeBatchTaskUrls,
} from '../BatchTaskQueue';

const pdfjs = (pdfjsLib as any).default || pdfjsLib;

if (pdfjs && pdfjs.GlobalWorkerOptions) {
  pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@3.11.174/build/pdf.worker.min.js`;
}

type ApplyScope = 'all' | 'current' | 'odd' | 'even';
type PreviewLayout = 'single' | 'compare';

interface FlipPageItem {
  pageIndex: number;
  pageNumber: number;
  thumbnailSrc: string;
  width: number;
  height: number;
  flipHorizontal: boolean;
  flipVertical: boolean;
}

function getFlipLabel(flipH: boolean, flipV: boolean): string {
  if (flipH && flipV) return 'Horizontal + Vertical';
  if (flipH) return 'Horizontal';
  if (flipV) return 'Vertical';
  return 'Original';
}

const FlipPdf: React.FC = () => {
  const { t } = useLanguage();
  const [tasks, setTasks] = useState<BatchQueueTask[]>([]);
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [step, setStep] = useState<'upload' | 'editor' | 'success'>('upload');

  const [pages, setPages] = useState<FlipPageItem[]>([]);
  const [activePageIndex, setActivePageIndex] = useState(0);
  const [highResPreviewSrc, setHighResPreviewSrc] = useState<string | null>(null);
  const [isRenderingPreview, setIsRenderingPreview] = useState(false);

  const [applyScope, setApplyScope] = useState<ApplyScope>('all');
  const [previewLayout, setPreviewLayout] = useState<PreviewLayout>('single');
  const [showMirrorGuides, setShowMirrorGuides] = useState(true);
  const [zoom, setZoom] = useState(1.0);
  const [isDragOverPage, setIsDragOverPage] = useState(false);

  const [loading, setLoading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [defaultBatchFlip, setDefaultBatchFlip] = useState<{
    flipHorizontal: boolean;
    flipVertical: boolean;
  }>({
    flipHorizontal: true,
    flipVertical: false,
  });

  const fileInputRef = useRef<HTMLInputElement>(null);
  const addMoreInputRef = useRef<HTMLInputElement>(null);
  const activePdfDocRef = useRef<any>(null);
  const tasksRef = useRef<BatchQueueTask[]>(tasks);
  tasksRef.current = tasks;

  useEffect(() => {
    return () => {
      revokeBatchTaskUrls(tasksRef.current);
      if (activePdfDocRef.current?.destroy) {
        try {
          activePdfDocRef.current.destroy();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const activeTask = tasks.find((item) => item.id === activeTaskId) || null;
  const activePage = pages[activePageIndex] || null;

  const renderHighResPage = useCallback(async (pdfDoc: any, pageNumber: number) => {
    if (!pdfDoc) return;
    setIsRenderingPreview(true);
    try {
      const page = await pdfDoc.getPage(pageNumber);
      const viewport = page.getViewport({ scale: 1.75 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport }).promise;
        setHighResPreviewSrc(canvas.toDataURL('image/png'));
      }
    } catch {
      // Fallback to thumbnail if high-res preview fails
      setHighResPreviewSrc(null);
    } finally {
      setIsRenderingPreview(false);
    }
  }, []);

  const loadPdfForTask = async (targetTask: BatchQueueTask) => {
    setActiveTaskId(targetTask.id);
    setStep('editor');
    setLoading(true);
    setErrorBanner(null);
    setHighResPreviewSrc(null);

    try {
      if (activePdfDocRef.current?.destroy) {
        try {
          await activePdfDocRef.current.destroy();
        } catch {
          // ignore
        }
      }

      const arrayBuffer = await targetTask.file.arrayBuffer();
      const loadingTask = pdfjs.getDocument({ data: arrayBuffer });
      const pdf = await loadingTask.promise;
      activePdfDocRef.current = pdf;

      const numPages = pdf.numPages;
      const loadedPages: FlipPageItem[] = [];

      for (let i = 1; i <= numPages; i++) {
        const page = await pdf.getPage(i);
        const baseViewport = page.getViewport({ scale: 1.0 });
        const thumbViewport = page.getViewport({ scale: 0.35 });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.floor(thumbViewport.width));
        canvas.height = Math.max(1, Math.floor(thumbViewport.height));
        const ctx = canvas.getContext('2d');

        let thumbnailSrc = '';
        if (ctx) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport: thumbViewport }).promise;
          thumbnailSrc = canvas.toDataURL('image/png');
        }

        loadedPages.push({
          pageIndex: i - 1,
          pageNumber: i,
          thumbnailSrc,
          width: baseViewport.width,
          height: baseViewport.height,
          flipHorizontal: false,
          flipVertical: false,
        });
      }

      setPages(loadedPages);
      setActivePageIndex(0);
      if (loadedPages.length > 0) {
        await renderHighResPage(pdf, 1);
      }
    } catch (error: any) {
      console.error('Flip PDF load error:', error);
      const msg =
        error?.name === 'PasswordException'
          ? t('queue.err_encrypted', 'Password protected — unlock first')
          : t('queue.err_load', 'Failed to load PDF file. Please ensure it is valid and unlocked.');
      setErrorBanner(msg);
      setTasks((prev) =>
        prev.map((item) =>
          item.id === targetTask.id ? { ...item, status: 'failed', error: msg } : item
        )
      );
      setPages([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (step !== 'editor' || !activePdfDocRef.current || pages.length === 0) return;
    const pageNum = activePageIndex + 1;
    if (pageNum >= 1 && pageNum <= pages.length) {
      renderHighResPage(activePdfDocRef.current, pageNum);
    }
  }, [activePageIndex, step, pages.length, renderHighResPage]);

  const addFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const newTasks = createBatchTasks(fileList);
    if (newTasks.length === 0) {
      setErrorBanner('Please upload valid PDF (.pdf) files.');
      return;
    }
    setErrorBanner(null);
    const shouldLoadFirst = !activeTaskId || pages.length === 0;
    setTasks((prev) => [...prev, ...newTasks]);
    emitDocumentDirty();
    if (shouldLoadFirst) {
      await loadPdfForTask(newTasks[0]);
    }
  };

  const removeTask = async (id: string) => {
    const target = tasks.find((item) => item.id === id);
    if (target?.outputUrl) URL.revokeObjectURL(target.outputUrl);
    const remaining = tasks.filter((item) => item.id !== id);
    setTasks(remaining);

    if (remaining.length === 0) {
      setActiveTaskId(null);
      setPages([]);
      setHighResPreviewSrc(null);
      setStep('upload');
      emitDocumentCleared();
    } else if (id === activeTaskId) {
      const nextTask = remaining.find((item) => item.status === 'pending') || remaining[0];
      await loadPdfForTask(nextTask);
    }
  };

  const pageMatchesScope = (page: FlipPageItem, idx: number, scope: ApplyScope): boolean => {
    if (scope === 'all') return true;
    if (scope === 'current') return idx === activePageIndex;
    if (scope === 'odd') return page.pageNumber % 2 === 1;
    return page.pageNumber % 2 === 0;
  };

  const scopedPages = useMemo(
    () => pages.filter((p, idx) => pageMatchesScope(p, idx, applyScope)),
    [pages, applyScope, activePageIndex]
  );

  const scopeAllFlippedH =
    scopedPages.length > 0 && scopedPages.every((p) => p.flipHorizontal);
  const scopeAllFlippedV =
    scopedPages.length > 0 && scopedPages.every((p) => p.flipVertical);
  const scopeAnyFlipped = scopedPages.some((p) => p.flipHorizontal || p.flipVertical);

  const toggleScopeHorizontal = () => {
    if (scopedPages.length === 0) return;
    const targetValue = !scopeAllFlippedH;
    setPages((prev) =>
      prev.map((p, idx) =>
        pageMatchesScope(p, idx, applyScope) ? { ...p, flipHorizontal: targetValue } : p
      )
    );
    setDefaultBatchFlip((prev) => ({ ...prev, flipHorizontal: targetValue }));
    emitDocumentDirty();
  };

  const toggleScopeVertical = () => {
    if (scopedPages.length === 0) return;
    const targetValue = !scopeAllFlippedV;
    setPages((prev) =>
      prev.map((p, idx) =>
        pageMatchesScope(p, idx, applyScope) ? { ...p, flipVertical: targetValue } : p
      )
    );
    setDefaultBatchFlip((prev) => ({ ...prev, flipVertical: targetValue }));
    emitDocumentDirty();
  };

  const toggleScopeBoth = () => {
    if (scopedPages.length === 0) return;
    const bothActive = scopeAllFlippedH && scopeAllFlippedV;
    const nextValue = !bothActive;
    setPages((prev) =>
      prev.map((p, idx) =>
        pageMatchesScope(p, idx, applyScope)
          ? { ...p, flipHorizontal: nextValue, flipVertical: nextValue }
          : p
      )
    );
    setDefaultBatchFlip({ flipHorizontal: nextValue, flipVertical: nextValue });
    emitDocumentDirty();
  };

  const resetScopeFlips = () => {
    setPages((prev) =>
      prev.map((p, idx) =>
        pageMatchesScope(p, idx, applyScope)
          ? { ...p, flipHorizontal: false, flipVertical: false }
          : p
      )
    );
    if (applyScope === 'all') {
      setDefaultBatchFlip({ flipHorizontal: false, flipVertical: false });
    }
    emitDocumentDirty();
  };

  const toggleSinglePageAxis = (index: number, axis: 'H' | 'V') => {
    setPages((prev) =>
      prev.map((p, idx) => {
        if (idx !== index) return p;
        return axis === 'H'
          ? { ...p, flipHorizontal: !p.flipHorizontal }
          : { ...p, flipVertical: !p.flipVertical };
      })
    );
    emitDocumentDirty();
  };

  const resetSinglePage = (index: number) => {
    setPages((prev) =>
      prev.map((p, idx) =>
        idx === index ? { ...p, flipHorizontal: false, flipVertical: false } : p
      )
    );
    emitDocumentDirty();
  };

  const renderFlippedCanvasPage = async (
    pdfJsDoc: any,
    pageNumber: number,
    flipH: boolean,
    flipV: boolean,
    outDoc: PDFDocument
  ) => {
    const pdfJsPage = await pdfJsDoc.getPage(pageNumber);
    const baseViewport = pdfJsPage.getViewport({ scale: 1.0 });
    const renderScale = 2.0;
    const viewport = pdfJsPage.getViewport({ scale: renderScale });

    const srcCanvas = document.createElement('canvas');
    srcCanvas.width = Math.max(1, Math.floor(viewport.width));
    srcCanvas.height = Math.max(1, Math.floor(viewport.height));
    const srcCtx = srcCanvas.getContext('2d');

    if (srcCtx) {
      srcCtx.fillStyle = '#ffffff';
      srcCtx.fillRect(0, 0, srcCanvas.width, srcCanvas.height);
      await pdfJsPage.render({ canvasContext: srcCtx, viewport }).promise;
    }

    const outCanvas = document.createElement('canvas');
    outCanvas.width = srcCanvas.width;
    outCanvas.height = srcCanvas.height;
    const outCtx = outCanvas.getContext('2d');

    if (outCtx) {
      outCtx.fillStyle = '#ffffff';
      outCtx.fillRect(0, 0, outCanvas.width, outCanvas.height);
      outCtx.save();
      outCtx.translate(
        flipH ? outCanvas.width : 0,
        flipV ? outCanvas.height : 0
      );
      outCtx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
      outCtx.drawImage(srcCanvas, 0, 0);
      outCtx.restore();
    }

    const dataUrl = outCanvas.toDataURL('image/jpeg', 0.92);
    const jpgBytes = await fetch(dataUrl).then((res) => res.arrayBuffer());
    const embeddedImage = await outDoc.embedJpg(jpgBytes);
    const outPage = outDoc.addPage([baseViewport.width, baseViewport.height]);
    outPage.drawImage(embeddedImage, {
      x: 0,
      y: 0,
      width: baseViewport.width,
      height: baseViewport.height,
    });
  };

  const exportFlippedDocument = async (
    file: File,
    pageFlipConfig: Array<{ flipHorizontal: boolean; flipVertical: boolean }>,
    onFileProgress: (fraction: number) => void
  ): Promise<Blob> => {
    const arrayBuffer = await file.arrayBuffer();
    const srcDoc = await PDFDocument.load(arrayBuffer, {
      password: '',
      ignoreEncryption: true,
    } as any);
    const outDoc = await PDFDocument.create();
    const srcPages = srcDoc.getPages();
    let pdfJsDoc: any = null;

    try {
      for (let i = 0; i < srcPages.length; i++) {
        const srcPage = srcPages[i];
        const cfg = pageFlipConfig[i] || {
          flipHorizontal: defaultBatchFlip.flipHorizontal,
          flipVertical: defaultBatchFlip.flipVertical,
        };
        const flipH = cfg.flipHorizontal;
        const flipV = cfg.flipVertical;

        if (!flipH && !flipV) {
          const [copied] = await outDoc.copyPages(srcDoc, [i]);
          outDoc.addPage(copied);
        } else {
          const rotationAngle = ((srcPage.getRotation().angle % 360) + 360) % 360;
          const mediaBox = srcPage.getMediaBox();
          const cropBox = srcPage.getCropBox();
          const annots = srcPage.node.Annots();
          const hasAnnots = Boolean(annots && annots.size() > 0);
          const alignedBox =
            Math.abs(mediaBox.x) < 0.5 &&
            Math.abs(mediaBox.y) < 0.5 &&
            Math.abs(cropBox.x - mediaBox.x) < 0.5 &&
            Math.abs(cropBox.y - mediaBox.y) < 0.5 &&
            Math.abs(cropBox.width - mediaBox.width) < 0.5 &&
            Math.abs(cropBox.height - mediaBox.height) < 0.5;

          let vectorSucceeded = false;
          if (rotationAngle === 0 && alignedBox && !hasAnnots) {
            try {
              const [embedded] = await outDoc.embedPages([srcPage]);
              const w = embedded.width;
              const h = embedded.height;
              const newPage = outDoc.addPage([w, h]);
              newPage.drawPage(embedded, {
                x: flipH ? w : 0,
                y: flipV ? h : 0,
                xScale: flipH ? -1 : 1,
                yScale: flipV ? -1 : 1,
              });
              vectorSucceeded = true;
            } catch {
              vectorSucceeded = false;
            }
          }

          if (!vectorSucceeded) {
            if (!pdfJsDoc) {
              const loadingTask = pdfjs.getDocument({ data: arrayBuffer.slice(0) });
              pdfJsDoc = await loadingTask.promise;
            }
            await renderFlippedCanvasPage(pdfJsDoc, i + 1, flipH, flipV, outDoc);
          }
        }

        onFileProgress((i + 1) / Math.max(1, srcPages.length));
      }
    } finally {
      if (pdfJsDoc?.destroy) {
        try {
          await pdfJsDoc.destroy();
        } catch {
          // ignore
        }
      }
    }

    const pdfBytes = await outDoc.save();
    return new Blob([pdfBytes], { type: 'application/pdf' });
  };

  const handleApplyAndDownload = async () => {
    const queue = tasks.filter(
      (item) =>
        item.id === activeTaskId || item.status === 'pending' || item.status === 'failed'
    );
    if (queue.length === 0) return;

    setProcessing(true);
    setProgress(2);
    setErrorBanner(null);

    for (let tIdx = 0; tIdx < queue.length; tIdx++) {
      const current = queue[tIdx];
      setTasks((prev) =>
        prev.map((item) =>
          item.id === current.id ? { ...item, status: 'processing', error: undefined } : item
        )
      );

      try {
        const configForTask =
          current.id === activeTaskId
            ? pages.map((p) => ({
                flipHorizontal: p.flipHorizontal,
                flipVertical: p.flipVertical,
              }))
            : [];

        const blob = await exportFlippedDocument(current.file, configForTask, (fileFrac) => {
          setProgress(Math.round(((tIdx + fileFrac) / queue.length) * 100));
        });

        if (current.outputUrl) {
          URL.revokeObjectURL(current.outputUrl);
        }
        const outputUrl = URL.createObjectURL(blob);

        const flippedCount =
          current.id === activeTaskId
            ? pages.filter((p) => p.flipHorizontal || p.flipVertical).length
            : undefined;

        setTasks((prev) =>
          prev.map((item) =>
            item.id === current.id
              ? {
                  ...item,
                  status: 'completed',
                  outputBlob: blob,
                  outputUrl,
                  outputFilename: `flipped_${current.file.name}`,
                  detailText:
                    flippedCount !== undefined
                      ? `${flippedCount} of ${pages.length} ${pages.length === 1 ? 'page' : 'pages'} flipped`
                      : getFlipLabel(defaultBatchFlip.flipHorizontal, defaultBatchFlip.flipVertical),
                }
              : item
          )
        );
      } catch (err: any) {
        console.error('Flip PDF export error:', err);
        const msg =
          err?.message && (err.message.includes('encrypted') || err.message.includes('password'))
            ? t('queue.err_encrypted', 'Password protected — unlock first')
            : 'Failed to flip PDF pages. Make sure the file is valid and unlocked.';
        setTasks((prev) =>
          prev.map((item) =>
            item.id === current.id ? { ...item, status: 'failed', error: msg } : item
          )
        );
      }
    }

    setProgress(100);
    setProcessing(false);
    setStep('success');
  };

  const resetAll = () => {
    revokeBatchTaskUrls(tasks);
    setTasks([]);
    setActiveTaskId(null);
    setPages([]);
    setHighResPreviewSrc(null);
    setActivePageIndex(0);
    setErrorBanner(null);
    setProgress(0);
    setZoom(1.0);
    setStep('upload');
    emitDocumentCleared();
  };

  const flippedPageCount = useMemo(
    () => pages.filter((p) => p.flipHorizontal || p.flipVertical).length,
    [pages]
  );

  // 1. Initial Upload Screen
  if (step === 'upload') {
    return (
      <div
        className="min-h-[80vh] flex flex-col items-center justify-center bg-transparent py-16 px-4 font-sans transition-colors"
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragOverPage(true);
        }}
        onDragLeave={(e) => {
          if (e.currentTarget === e.target) setIsDragOverPage(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragOverPage(false);
          addFiles(e.dataTransfer.files);
        }}
      >
        <h1 className="text-3xl sm:text-4xl font-bold text-gray-800 dark:text-white mb-2 text-center">
          Flip PDF Horizontally &amp; Vertically
        </h1>
        <p className="text-gray-500 dark:text-gray-400 text-base sm:text-lg mb-9 text-center max-w-2xl">
          Mirror PDF pages horizontally, vertically, or both with an instant live preview before downloading.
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
            isDragOverPage
              ? 'border-brand-500 bg-brand-50/70 dark:bg-brand-950/40 scale-[1.01]'
              : 'border-gray-200 dark:border-slate-800 bg-white/85 dark:bg-slate-900/75'
          }`}
        >
          <button
            type="button"
            data-tour="flip-upload"
            onClick={() => fileInputRef.current?.click()}
            className="w-full bg-brand-500 hover:bg-brand-600 text-white font-bold py-5 px-6 rounded-xl shadow-md transition-all flex items-center justify-center gap-3 text-xl group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
          >
            <FileUp className="w-7 h-7 group-hover:-translate-y-1 transition-transform" />
            <span>Upload PDF file</span>
          </button>
          <input
            type="file"
            ref={fileInputRef}
            onChange={(e) => {
              addFiles(e.target.files);
              e.target.value = '';
            }}
            accept=".pdf,application/pdf"
            multiple
            className="hidden"
          />
          <p className="text-xs text-center text-gray-500 dark:text-gray-400 mt-4">
            Select one or more PDF files from your device, or drag and drop them here. Processing runs 100% locally in your browser.
          </p>
        </div>

        {/* Quick 3-Step Visual Guide */}
        <div className="mt-12 max-w-3xl w-full bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 shadow-sm">
          <h2 className="text-lg font-bold text-gray-800 dark:text-white mb-2">
            How to Flip PDF Pages Online
          </h2>
          <p className="text-sm text-gray-500 dark:text-gray-400 mb-6">
            Fix mirrored scans, reverse transparency prints, or invert document layouts in seconds.
          </p>

          <div className="grid sm:grid-cols-3 gap-4 text-left">
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 p-4">
              <div className="text-xs font-semibold text-brand-600 dark:text-brand-400 mb-1">
                01. Upload PDF
              </div>
              <p className="text-sm text-gray-600 dark:text-gray-300 leading-relaxed">
                Drop any PDF file to render crisp thumbnails and open the live flip studio.
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 p-4">
              <div className="text-xs font-semibold text-brand-600 dark:text-brand-400 mb-1">
                02. Flip &amp; Preview Live
              </div>
              <p className="text-sm text-gray-600 dark:text-gray-300 leading-relaxed">
                Toggle Horizontal, Vertical, or Both on all pages or individual pages and inspect with Side-by-Side Compare.
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 p-4">
              <div className="text-xs font-semibold text-brand-600 dark:text-brand-400 mb-1">
                03. Export Flipped PDF
              </div>
              <p className="text-sm text-gray-600 dark:text-gray-300 leading-relaxed">
                Click Apply Flip &amp; Download to save your mirrored document immediately.
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 3. Success Screen
  if (step === 'success') {
    const completed = tasks.filter((tItem) => tItem.status === 'completed');
    const single = completed.length === 1 && tasks.length === 1 ? completed[0] : null;

    return (
      <div className="min-h-[80vh] bg-transparent flex flex-col items-center pt-12 pb-16 px-4 font-sans transition-colors">
        <h2 className="text-3xl font-bold text-gray-800 dark:text-white mb-6 text-center">
          Your flipped PDF is ready
        </h2>

        {single && single.outputUrl ? (
          <div className="bg-white dark:bg-slate-900 p-8 rounded-2xl shadow-sm border border-gray-200 dark:border-slate-800 max-w-xl w-full text-center">
            <div className="w-16 h-16 bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 rounded-full flex items-center justify-center mx-auto mb-5">
              <Check className="w-8 h-8" />
            </div>

            <div className="font-bold text-gray-800 dark:text-white mb-1 truncate">
              {single.outputFilename || single.file.name}
            </div>
            <p className="text-sm text-gray-500 dark:text-gray-400 mb-7 tabular-nums">
              {single.detailText || 'Ready to download'}
            </p>

            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <a
                href={single.outputUrl}
                download={single.outputFilename || 'flipped.pdf'}
                onClick={() => emitDocumentDownloaded()}
                className="bg-brand-500 hover:bg-brand-600 text-white font-bold py-3 px-7 rounded-xl shadow-md flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                <Download className="w-5 h-5" />
                Download Flipped PDF
              </a>
              <button
                type="button"
                onClick={() => setStep('editor')}
                className="bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-700 text-gray-700 dark:text-gray-200 font-semibold py-3 px-5 rounded-xl hover:bg-gray-50 dark:hover:bg-slate-700 flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                <ArrowLeft className="w-4 h-4" />
                Back to Preview
              </button>
              <button
                type="button"
                onClick={resetAll}
                className="bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-700 text-gray-700 dark:text-gray-200 font-medium py-3 px-5 rounded-xl hover:bg-gray-50 dark:hover:bg-slate-700 flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                <RefreshCw className="w-4 h-4" />
                Start Over
              </button>
            </div>
          </div>
        ) : (
          <div className="w-full max-w-3xl space-y-6">
            <BatchTaskQueue
              tasks={tasks}
              isProcessing={processing}
              onRemoveTask={removeTask}
              onClearAll={resetAll}
              zipFilename="toolazon_flipped_pdfs.zip"
            />
            <div className="flex flex-wrap justify-center gap-3">
              {completed.length > 1 && (
                <button
                  type="button"
                  onClick={() => downloadBatchAsZip(tasks, 'toolazon_flipped_pdfs.zip')}
                  className="bg-brand-500 hover:bg-brand-600 text-white font-bold py-3 px-7 rounded-xl shadow-md flex items-center gap-2 transition-colors"
                >
                  <Download className="w-5 h-5" />
                  Download All as ZIP
                </button>
              )}
              <button
                type="button"
                onClick={() => setStep('editor')}
                className="bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-700 text-gray-700 dark:text-gray-200 font-semibold py-3 px-5 rounded-xl hover:bg-gray-50 dark:hover:bg-slate-700 flex items-center gap-2 transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                Back to Preview
              </button>
              <button
                type="button"
                onClick={resetAll}
                className="bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-700 text-gray-700 dark:text-gray-200 font-medium py-3 px-5 rounded-xl hover:bg-gray-50 dark:hover:bg-slate-700 flex items-center gap-2 transition-colors"
              >
                <RefreshCw className="w-4 h-4" />
                Start Over
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  const activeFlipH = activePage?.flipHorizontal ?? false;
  const activeFlipV = activePage?.flipVertical ?? false;
  const activeTransform = `scaleX(${activeFlipH ? -1 : 1}) scaleY(${activeFlipV ? -1 : 1})`;

  // 2. Flip Studio with Live Preview
  return (
    <div
      className="min-h-screen bg-transparent flex flex-col font-sans transition-colors"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOverPage(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDragOverPage(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragOverPage(false);
        addFiles(e.dataTransfer.files);
      }}
    >
      {processing && <ProcessingOverlay status="Flipping PDF Pages..." progress={progress} />}

      {/* Top Sticky Studio Toolbar */}
      <div className="bg-white dark:bg-slate-900 border-b border-gray-200 dark:border-slate-800 py-3 px-4 sm:px-6 sticky top-[60px] z-30 shadow-sm">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          {/* Document Summary */}
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-gray-800 dark:text-white truncate">
              {activeTask?.file.name || 'Flip PDF'}
            </h2>
            <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400 tabular-nums">
              <span>
                {pages.length} {pages.length === 1 ? 'page' : 'pages'}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {flippedPageCount} {flippedPageCount === 1 ? 'page' : 'pages'} flipped
              </span>
            </div>
          </div>

          {/* Primary Flip Controls + Scope */}
          <div
            data-tour="flip-controls"
            className="flex flex-wrap items-center gap-2"
          >
            {/* Scope Segmented Tabs */}
            <div
              className="flex items-center gap-0.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              role="group"
              aria-label="Target pages scope"
            >
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'current', label: 'Current' },
                  { id: 'odd', label: 'Odd' },
                  { id: 'even', label: 'Even' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setApplyScope(item.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    applyScope === item.id
                      ? 'bg-white dark:bg-slate-900 text-gray-900 dark:text-white shadow-xs'
                      : 'text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {/* Flip Horizontal */}
            <button
              type="button"
              onClick={toggleScopeHorizontal}
              aria-pressed={scopeAllFlippedH}
              className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold border flex items-center gap-1.5 transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
                scopeAllFlippedH
                  ? 'bg-brand-500 text-white border-brand-600 shadow-xs'
                  : 'bg-white dark:bg-slate-800 text-gray-700 dark:text-gray-200 border-gray-200 dark:border-slate-700 hover:border-brand-300 dark:hover:border-brand-700'
              }`}
              title="Flip horizontally (mirror left-to-right)"
            >
              <FlipHorizontal2 className="w-4 h-4 shrink-0" />
              <span>Flip Horizontal</span>
            </button>

            {/* Flip Vertical */}
            <button
              type="button"
              onClick={toggleScopeVertical}
              aria-pressed={scopeAllFlippedV}
              className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold border flex items-center gap-1.5 transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
                scopeAllFlippedV
                  ? 'bg-sky-600 text-white border-sky-700 shadow-xs'
                  : 'bg-white dark:bg-slate-800 text-gray-700 dark:text-gray-200 border-gray-200 dark:border-slate-700 hover:border-sky-400 dark:hover:border-sky-600'
              }`}
              title="Flip vertically (mirror top-to-bottom)"
            >
              <FlipVertical2 className="w-4 h-4 shrink-0" />
              <span>Flip Vertical</span>
            </button>

            {/* Flip Both */}
            <button
              type="button"
              onClick={toggleScopeBoth}
              aria-pressed={scopeAllFlippedH && scopeAllFlippedV}
              className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold border flex items-center gap-1.5 transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
                scopeAllFlippedH && scopeAllFlippedV
                  ? 'bg-indigo-600 text-white border-indigo-700 shadow-xs'
                  : 'bg-white dark:bg-slate-800 text-gray-700 dark:text-gray-200 border-gray-200 dark:border-slate-700 hover:border-indigo-400 dark:hover:border-indigo-600'
              }`}
              title="Flip both horizontally and vertically"
            >
              <Grid className="w-4 h-4 shrink-0" />
              <span>Both (H + V)</span>
            </button>

            {/* Reset Scope */}
            <button
              type="button"
              onClick={resetScopeFlips}
              disabled={!scopeAnyFlipped}
              className="px-3 py-2 rounded-xl text-xs font-semibold border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-slate-700 disabled:opacity-40 flex items-center gap-1.5 transition-colors whitespace-nowrap"
              title="Reset flip orientation"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>

            {/* Add More PDFs / Clear */}
            <button
              type="button"
              onClick={() => addMoreInputRef.current?.click()}
              className="px-3 py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
            >
              + Add PDF
            </button>
            <input
              type="file"
              ref={addMoreInputRef}
              onChange={(e) => {
                addFiles(e.target.files);
                e.target.value = '';
              }}
              accept=".pdf,application/pdf"
              multiple
              className="hidden"
            />
          </div>
        </div>
      </div>

      {/* Multi-file strip if >1 PDF queued */}
      {tasks.length > 1 && (
        <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 pt-4">
          <PendingQueueStrip
            tasks={tasks}
            activeTaskId={activeTaskId}
            onSelectTask={(id) => {
              const target = tasks.find((item) => item.id === id);
              if (target) loadPdfForTask(target);
            }}
            onRemoveTask={removeTask}
            onClearAll={resetAll}
          />
        </div>
      )}

      {/* Workspace Body */}
      <div className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {errorBanner && (
          <div className="flex items-center justify-between gap-3 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 px-4 py-3 rounded-xl text-sm">
            <span className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {errorBanner}
            </span>
            <button type="button" onClick={() => setErrorBanner(null)} aria-label="Dismiss error">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Main Live Preview Card */}
        <section
          data-tour="flip-preview"
          className={`bg-white dark:bg-slate-900 rounded-2xl border shadow-sm overflow-hidden transition-colors ${
            isDragOverPage
              ? 'border-brand-500 ring-2 ring-brand-500/30'
              : 'border-gray-200 dark:border-slate-800'
          }`}
        >
          {/* Preview Bar */}
          <div className="px-4 sm:px-5 py-3 border-b border-gray-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/90 flex flex-wrap items-center justify-between gap-3">
            {/* Page Nav + Active Page Status */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg p-0.5">
                <button
                  type="button"
                  onClick={() => setActivePageIndex((i) => Math.max(0, i - 1))}
                  disabled={activePageIndex <= 0}
                  className="p-1.5 rounded-md text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-slate-700 disabled:opacity-35 transition-colors"
                  aria-label="Previous page"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="px-2 text-xs font-semibold text-gray-700 dark:text-gray-200 tabular-nums whitespace-nowrap">
                  Page {pages.length > 0 ? activePageIndex + 1 : 0} of {pages.length}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setActivePageIndex((i) => Math.min(pages.length - 1, i + 1))
                  }
                  disabled={activePageIndex >= pages.length - 1}
                  className="p-1.5 rounded-md text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-slate-700 disabled:opacity-35 transition-colors"
                  aria-label="Next page"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              {activePage && (
                <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400 tabular-nums">
                  <span>Live Preview</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-gray-700 dark:text-gray-200">
                    {getFlipLabel(activeFlipH, activeFlipV)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {Math.round(activePage.width)} × {Math.round(activePage.height)} pt
                  </span>
                </div>
              )}
            </div>

            {/* Preview Display Controls: Single vs Split Compare, Guides, Zoom */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-200/70 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setPreviewLayout('single')}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                    previewLayout === 'single'
                      ? 'bg-white dark:bg-slate-900 text-gray-900 dark:text-white shadow-xs'
                      : 'text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white'
                  }`}
                >
                  <Square className="w-3.5 h-3.5" />
                  <span>Live View</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewLayout('compare')}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                    previewLayout === 'compare'
                      ? 'bg-white dark:bg-slate-900 text-gray-900 dark:text-white shadow-xs'
                      : 'text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white'
                  }`}
                >
                  <Columns2 className="w-3.5 h-3.5" />
                  <span>Compare Original</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setShowMirrorGuides((prev) => !prev)}
                aria-pressed={showMirrorGuides}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                  showMirrorGuides
                    ? 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/70 dark:text-indigo-300 dark:border-indigo-800'
                    : 'bg-white dark:bg-slate-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-slate-700'
                }`}
              >
                Axis Guides
              </button>

              <div className="flex items-center gap-1 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg px-1.5 py-0.5">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.15).toFixed(2)))}
                  disabled={zoom <= 0.5}
                  className="p-1 text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white disabled:opacity-35"
                  aria-label="Zoom out"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoom(1.0)}
                  className="text-xs font-semibold text-gray-700 dark:text-gray-200 px-1.5 tabular-nums"
                  title="Reset zoom to 100%"
                >
                  {Math.round(zoom * 100)}%
                </button>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(1.8, +(z + 0.15).toFixed(2)))}
                  disabled={zoom >= 1.8}
                  className="p-1 text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white disabled:opacity-35"
                  aria-label="Zoom in"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Live Preview Stage */}
          <div className="bg-slate-100/80 dark:bg-slate-950/70 p-4 sm:p-8 min-h-[380px] flex items-center justify-center overflow-auto">
            {loading ? (
              <div className="flex flex-col items-center gap-3 py-16 text-gray-500 dark:text-gray-400">
                <Loader2 className="w-8 h-8 animate-spin text-brand-500" />
                <span className="text-sm font-medium">Loading PDF pages...</span>
              </div>
            ) : !activePage ? (
              <div className="text-sm text-gray-500 dark:text-gray-400 py-16">
                No page available to preview.
              </div>
            ) : (
              <div
                className={`w-full flex ${
                  previewLayout === 'compare'
                    ? 'flex-col lg:flex-row items-center lg:items-start justify-center gap-6'
                    : 'justify-center'
                }`}
              >
                {/* Original Page Pane (in Compare Mode) */}
                {previewLayout === 'compare' && (
                  <div className="flex flex-col items-center gap-2.5 max-w-full">
                    <span className="text-xs font-semibold text-gray-500 dark:text-gray-400">
                      Original · Page {activePage.pageNumber}
                    </span>
                    <div
                      className="relative bg-white rounded-lg shadow-md border border-gray-200 dark:border-slate-700 overflow-hidden transition-all"
                      style={{
                        width: `${Math.round(360 * zoom)}px`,
                        maxWidth: '100%',
                      }}
                    >
                      <img
                        src={highResPreviewSrc || activePage.thumbnailSrc}
                        alt={`Original page ${activePage.pageNumber}`}
                        className="w-full h-auto block select-none"
                        draggable={false}
                      />
                    </div>
                  </div>
                )}

                {/* Live Flipped Preview Pane */}
                <div className="flex flex-col items-center gap-2.5 max-w-full">
                  {previewLayout === 'compare' && (
                    <span className="text-xs font-semibold text-brand-600 dark:text-brand-400">
                      Flipped Live Preview · {getFlipLabel(activeFlipH, activeFlipV)}
                    </span>
                  )}

                  <div
                    className="relative bg-white rounded-lg shadow-lg border border-gray-200 dark:border-slate-700 overflow-hidden"
                    style={{
                      width: `${Math.round((previewLayout === 'compare' ? 360 : 440) * zoom)}px`,
                      maxWidth: '100%',
                    }}
                  >
                    {isRenderingPreview && !highResPreviewSrc && (
                      <div className="absolute inset-0 flex items-center justify-center bg-white/60 dark:bg-slate-900/60 z-10">
                        <Loader2 className="w-6 h-6 animate-spin text-brand-500" />
                      </div>
                    )}

                    <img
                      src={highResPreviewSrc || activePage.thumbnailSrc}
                      alt={`Flipped preview page ${activePage.pageNumber}`}
                      className="w-full h-auto block select-none transition-transform duration-300 ease-out motion-reduce:transition-none"
                      style={{ transform: activeTransform }}
                      draggable={false}
                    />

                    {/* Optional Axis Mirror Guides */}
                    {showMirrorGuides && activeFlipH && (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 border-l-2 border-dashed border-brand-500/65"
                      />
                    )}
                    {showMirrorGuides && activeFlipV && (
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 border-t-2 border-dashed border-sky-500/70"
                      />
                    )}
                  </div>

                  {/* Quick Per-Active-Page Flip Buttons directly beneath preview */}
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => toggleSinglePageAxis(activePageIndex, 'H')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border flex items-center gap-1.5 transition-colors ${
                        activeFlipH
                          ? 'bg-brand-50 text-brand-700 border-brand-300 dark:bg-brand-950/70 dark:text-brand-300 dark:border-brand-700'
                          : 'bg-white dark:bg-slate-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-slate-700 hover:bg-gray-50 dark:hover:bg-slate-700'
                      }`}
                    >
                      <FlipHorizontal2 className="w-3.5 h-3.5" />
                      <span>Page {activePage.pageNumber}: H</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleSinglePageAxis(activePageIndex, 'V')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border flex items-center gap-1.5 transition-colors ${
                        activeFlipV
                          ? 'bg-sky-50 text-sky-700 border-sky-300 dark:bg-sky-950/70 dark:text-sky-300 dark:border-sky-700'
                          : 'bg-white dark:bg-slate-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-slate-700 hover:bg-gray-50 dark:hover:bg-slate-700'
                      }`}
                    >
                      <FlipVertical2 className="w-3.5 h-3.5" />
                      <span>Page {activePage.pageNumber}: V</span>
                    </button>
                    {(activeFlipH || activeFlipV) && (
                      <button
                        type="button"
                        onClick={() => resetSinglePage(activePageIndex)}
                        className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200 hover:bg-gray-200/60 dark:hover:bg-slate-800 transition-colors"
                      >
                        Reset Page
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* All Pages Thumbnail Grid with Per-Page Quick Toggles */}
        {pages.length > 0 && (
          <section
            data-tour="flip-pages"
            className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800 p-4 sm:p-5 shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <h3 className="text-sm font-bold text-gray-800 dark:text-white">
                Pages Overview
              </h3>
              <span className="text-xs text-gray-500 dark:text-gray-400">
                Click any page to inspect in Live Preview, or toggle H / V per page
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-3.5">
              {pages.map((p, idx) => {
                const isSelected = idx === activePageIndex;
                const thumbTransform = `scaleX(${p.flipHorizontal ? -1 : 1}) scaleY(${p.flipVertical ? -1 : 1})`;

                return (
                  <div
                    key={p.pageNumber}
                    className={`rounded-xl border p-2 flex flex-col gap-2 transition-all ${
                      isSelected
                        ? 'border-brand-500 bg-brand-50/40 dark:bg-brand-950/30 ring-1 ring-brand-500/40'
                        : 'border-gray-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 hover:border-gray-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActivePageIndex(idx)}
                      className="w-full aspect-[3/4] rounded-lg bg-white border border-gray-200 dark:border-slate-700 overflow-hidden flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                    >
                      {p.thumbnailSrc ? (
                        <img
                          src={p.thumbnailSrc}
                          alt={`Page ${p.pageNumber}`}
                          className="w-full h-full object-contain transition-transform duration-300 ease-out motion-reduce:transition-none"
                          style={{ transform: thumbTransform }}
                          draggable={false}
                        />
                      ) : (
                        <span className="text-xs text-gray-400">p.{p.pageNumber}</span>
                      )}
                    </button>

                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-semibold text-gray-600 dark:text-gray-300 tabular-nums">
                        p.{p.pageNumber}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => toggleSinglePageAxis(idx, 'H')}
                          title={`Flip Page ${p.pageNumber} Horizontally`}
                          className={`px-1.5 py-0.5 rounded text-[11px] font-bold border transition-colors ${
                            p.flipHorizontal
                              ? 'bg-brand-500 text-white border-brand-600'
                              : 'bg-white dark:bg-slate-800 text-gray-500 dark:text-gray-400 border-gray-200 dark:border-slate-700 hover:text-gray-800 dark:hover:text-white'
                          }`}
                        >
                          H
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleSinglePageAxis(idx, 'V')}
                          title={`Flip Page ${p.pageNumber} Vertically`}
                          className={`px-1.5 py-0.5 rounded text-[11px] font-bold border transition-colors ${
                            p.flipVertical
                              ? 'bg-sky-600 text-white border-sky-700'
                              : 'bg-white dark:bg-slate-800 text-gray-500 dark:text-gray-400 border-gray-200 dark:border-slate-700 hover:text-gray-800 dark:hover:text-white'
                          }`}
                        >
                          V
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>

      {/* Bottom Sticky Export Bar */}
      <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border-t border-gray-200 dark:border-slate-800 p-4 sticky bottom-0 z-30 flex flex-wrap items-center justify-center gap-3 shadow-[0_-4px_20px_rgba(0,0,0,0.05)]">
        <button
          type="button"
          data-tour="flip-export"
          onClick={handleApplyAndDownload}
          disabled={processing || loading || pages.length === 0}
          className="bg-brand-500 hover:bg-brand-600 disabled:opacity-50 text-white font-bold py-3.5 px-9 rounded-xl shadow-lg flex items-center justify-center gap-2.5 text-base transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
        >
          <FlipHorizontal2 className="w-5 h-5" />
          <span>
            Apply Flip &amp; Download PDF
          </span>
        </button>
      </div>
    </div>
  );
};

export default FlipPdf;
