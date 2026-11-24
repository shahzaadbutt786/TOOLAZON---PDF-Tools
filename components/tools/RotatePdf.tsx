import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  FileUp,
  RotateCw,
  RotateCcw,
  RefreshCw,
  Download,
  Check,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  Columns2,
  Square,
  AlertCircle,
  X,
  Loader2,
  ArrowLeft,
} from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import { PDFDocument, degrees } from 'pdf-lib';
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

interface RotatePageItem {
  pageIndex: number;
  pageNumber: number;
  thumbnailSrc: string;
  width: number;
  height: number;
  rotationDelta: number; // 0, 90, 180, 270
}

function normalizeRotation(angle: number): number {
  return ((angle % 360) + 360) % 360;
}

const RotatePdf: React.FC = () => {
  const { t } = useLanguage();
  const [tasks, setTasks] = useState<BatchQueueTask[]>([]);
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [step, setStep] = useState<'upload' | 'editor' | 'success'>('upload');

  const [pages, setPages] = useState<RotatePageItem[]>([]);
  const [activePageIndex, setActivePageIndex] = useState(0);
  const [highResPreviewSrc, setHighResPreviewSrc] = useState<string | null>(null);
  const [isRenderingPreview, setIsRenderingPreview] = useState(false);

  const [applyScope, setApplyScope] = useState<ApplyScope>('all');
  const [previewLayout, setPreviewLayout] = useState<PreviewLayout>('single');
  const [zoom, setZoom] = useState(1.0);
  const [isDragOverPage, setIsDragOverPage] = useState(false);

  const [loading, setLoading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [defaultBatchAngle, setDefaultBatchAngle] = useState(90);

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

      const loaded: RotatePageItem[] = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const baseViewport = page.getViewport({ scale: 1.0 });
        const thumbViewport = page.getViewport({ scale: 0.34 });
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
        loaded.push({
          pageIndex: i - 1,
          pageNumber: i,
          thumbnailSrc,
          width: baseViewport.width,
          height: baseViewport.height,
          rotationDelta: 0,
        });
      }

      setPages(loaded);
      setActivePageIndex(0);
      if (loaded.length > 0) {
        await renderHighResPage(pdf, 1);
      }
    } catch (err: any) {
      const msg =
        err?.name === 'PasswordException'
          ? t('queue.err_encrypted', 'Password protected — unlock first')
          : t('queue.err_load', 'Failed to load PDF file.');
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
    const shouldLoad = !activeTaskId || pages.length === 0;
    setTasks((prev) => [...prev, ...newTasks]);
    emitDocumentDirty();
    if (shouldLoad) {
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
      const next = remaining.find((item) => item.status === 'pending') || remaining[0];
      await loadPdfForTask(next);
    }
  };

  const matchesScope = (page: RotatePageItem, idx: number, scope: ApplyScope) => {
    if (scope === 'all') return true;
    if (scope === 'current') return idx === activePageIndex;
    if (scope === 'odd') return page.pageNumber % 2 === 1;
    return page.pageNumber % 2 === 0;
  };

  const rotateScopeBy = (delta: number) => {
    setPages((prev) =>
      prev.map((p, idx) =>
        matchesScope(p, idx, applyScope)
          ? { ...p, rotationDelta: normalizeRotation(p.rotationDelta + delta) }
          : p
      )
    );
    setDefaultBatchAngle((prev) => normalizeRotation(prev + delta));
    emitDocumentDirty();
  };

  const resetScopeRotation = () => {
    setPages((prev) =>
      prev.map((p, idx) =>
        matchesScope(p, idx, applyScope) ? { ...p, rotationDelta: 0 } : p
      )
    );
    if (applyScope === 'all') setDefaultBatchAngle(0);
    emitDocumentDirty();
  };

  const rotateSinglePage = (idx: number, delta: number) => {
    setPages((prev) =>
      prev.map((p, i) =>
        i === idx ? { ...p, rotationDelta: normalizeRotation(p.rotationDelta + delta) } : p
      )
    );
    emitDocumentDirty();
  };

  const rotatedCount = useMemo(
    () => pages.filter((p) => p.rotationDelta !== 0).length,
    [pages]
  );

  const handleApplyAndDownload = async () => {
    const queue = tasks.filter(
      (item) =>
        item.id === activeTaskId || item.status === 'pending' || item.status === 'failed'
    );
    if (queue.length === 0) return;

    setProcessing(true);
    setProgress(5);
    setErrorBanner(null);

    for (let tIdx = 0; tIdx < queue.length; tIdx++) {
      const current = queue[tIdx];
      setTasks((prev) =>
        prev.map((item) =>
          item.id === current.id ? { ...item, status: 'processing', error: undefined } : item
        )
      );

      try {
        const buf = await current.file.arrayBuffer();
        const pdfDoc = await PDFDocument.load(buf, {
          password: '',
          ignoreEncryption: true,
        } as any);
        const docPages = pdfDoc.getPages();

        for (let i = 0; i < docPages.length; i++) {
          const delta =
            current.id === activeTaskId
              ? pages[i]?.rotationDelta ?? 0
              : defaultBatchAngle;
          if (delta !== 0) {
            const currentRot = docPages[i].getRotation().angle;
            docPages[i].setRotation(degrees(normalizeRotation(currentRot + delta)));
          }
          const frac = (i + 1) / Math.max(1, docPages.length);
          setProgress(Math.round(((tIdx + frac) / queue.length) * 100));
        }

        const bytes = await pdfDoc.save();
        const blob = new Blob([bytes], { type: 'application/pdf' });
        if (current.outputUrl) URL.revokeObjectURL(current.outputUrl);
        const outputUrl = URL.createObjectURL(blob);

        const changed =
          current.id === activeTaskId
            ? `${rotatedCount} of ${pages.length} ${pages.length === 1 ? 'page' : 'pages'} rotated`
            : `Rotated ${defaultBatchAngle}°`;

        setTasks((prev) =>
          prev.map((item) =>
            item.id === current.id
              ? {
                  ...item,
                  status: 'completed',
                  outputBlob: blob,
                  outputUrl,
                  outputFilename: `rotated_${current.file.name}`,
                  detailText: changed,
                }
              : item
          )
        );
      } catch (err: any) {
        const msg =
          err?.message && (err.message.includes('encrypted') || err.message.includes('password'))
            ? t('queue.err_encrypted', 'Password protected — unlock first')
            : 'Failed to rotate PDF.';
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
    setProgress(0);
    setErrorBanner(null);
    setStep('upload');
    emitDocumentCleared();
  };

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
          Rotate PDF Pages
        </h1>
        <p className="text-gray-500 dark:text-gray-400 text-base sm:text-lg mb-9 text-center max-w-2xl">
          Rotate PDF pages 90° left, 90° right, or 180° permanently with live preview and per-page control.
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
            data-tour="rotate-upload"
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
            Select one or multiple PDF files, or drag and drop them here. Lossless vector rotation in your browser.
          </p>
        </div>
      </div>
    );
  }

  if (step === 'success') {
    const completed = tasks.filter((item) => item.status === 'completed');
    const single = completed.length === 1 && tasks.length === 1 ? completed[0] : null;

    return (
      <div className="min-h-[80vh] bg-transparent flex flex-col items-center pt-12 pb-16 px-4 font-sans transition-colors">
        <h2 className="text-3xl font-bold text-gray-800 dark:text-white mb-6 text-center">
          Your rotated PDF is ready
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
              {single.detailText}
            </p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <a
                href={single.outputUrl}
                download={single.outputFilename || 'rotated.pdf'}
                onClick={() => emitDocumentDownloaded()}
                className="bg-brand-500 hover:bg-brand-600 text-white font-bold py-3 px-7 rounded-xl shadow-md flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                <Download className="w-5 h-5" />
                Download Rotated PDF
              </a>
              <button
                type="button"
                onClick={() => setStep('editor')}
                className="bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-700 text-gray-700 dark:text-gray-200 font-semibold py-3 px-5 rounded-xl hover:bg-gray-50 dark:hover:bg-slate-700 flex items-center justify-center gap-2 transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                Back to Preview
              </button>
              <button
                type="button"
                onClick={resetAll}
                className="bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-700 text-gray-700 dark:text-gray-200 font-medium py-3 px-5 rounded-xl hover:bg-gray-50 dark:hover:bg-slate-700 flex items-center justify-center gap-2 transition-colors"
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
              zipFilename="toolazon_rotated_pdfs.zip"
            />
            <div className="flex flex-wrap justify-center gap-3">
              {completed.length > 1 && (
                <button
                  type="button"
                  onClick={() => downloadBatchAsZip(tasks, 'toolazon_rotated_pdfs.zip')}
                  className="bg-brand-500 hover:bg-brand-600 text-white font-bold py-3 px-7 rounded-xl shadow-md flex items-center gap-2 transition-colors"
                >
                  <Download className="w-5 h-5" />
                  Download All as ZIP
                </button>
              )}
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

  const activeDelta = activePage?.rotationDelta ?? 0;

  return (
    <div className="min-h-screen bg-transparent flex flex-col font-sans transition-colors">
      {processing && <ProcessingOverlay status="Rotating PDF Pages..." progress={progress} />}

      {/* Top Sticky Studio Toolbar */}
      <div className="bg-white dark:bg-slate-900 border-b border-gray-200 dark:border-slate-800 py-3 px-4 sm:px-6 sticky top-[60px] z-30 shadow-sm">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-gray-800 dark:text-white truncate">
              {activeTask?.file.name || 'Rotate PDF'}
            </h2>
            <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400 tabular-nums">
              <span>{pages.length} pages</span>
              <span aria-hidden="true">·</span>
              <span>{rotatedCount} rotated</span>
            </div>
          </div>

          <div data-tour="rotate-controls" className="flex flex-wrap items-center gap-2">
            <div
              className="flex items-center gap-0.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
              role="group"
              aria-label="Rotation scope"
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

            <button
              type="button"
              onClick={() => rotateScopeBy(-90)}
              className="px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-700 dark:text-gray-200 hover:border-brand-400 flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              <span>90° Left</span>
            </button>

            <button
              type="button"
              onClick={() => rotateScopeBy(90)}
              className="px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-700 dark:text-gray-200 hover:border-brand-400 flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <RotateCw className="w-4 h-4" />
              <span>90° Right</span>
            </button>

            <button
              type="button"
              onClick={() => rotateScopeBy(180)}
              className="px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-700 dark:text-gray-200 hover:border-brand-400 flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <span>180°</span>
            </button>

            <button
              type="button"
              onClick={resetScopeRotation}
              disabled={rotatedCount === 0}
              className="px-3 py-2 rounded-xl text-xs font-semibold border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-slate-700 disabled:opacity-40 transition-colors whitespace-nowrap"
            >
              Reset
            </button>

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

      {tasks.length > 1 && (
        <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 pt-4">
          <PendingQueueStrip
            tasks={tasks}
            activeTaskId={activeTaskId}
            onSelectTask={(id) => {
              const found = tasks.find((item) => item.id === id);
              if (found) loadPdfForTask(found);
            }}
            onRemoveTask={removeTask}
            onClearAll={resetAll}
          />
        </div>
      )}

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

        {/* Live Preview Stage */}
        <section
          data-tour="rotate-preview"
          className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800 shadow-sm overflow-hidden"
        >
          <div className="px-4 sm:px-5 py-3 border-b border-gray-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/90 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg p-0.5">
                <button
                  type="button"
                  onClick={() => setActivePageIndex((i) => Math.max(0, i - 1))}
                  disabled={activePageIndex <= 0}
                  className="p-1.5 rounded-md text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-slate-700 disabled:opacity-35"
                  aria-label="Previous page"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="px-2 text-xs font-semibold text-gray-700 dark:text-gray-200 tabular-nums whitespace-nowrap">
                  Page {pages.length > 0 ? activePageIndex + 1 : 0} of {pages.length}
                </span>
                <button
                  type="button"
                  onClick={() => setActivePageIndex((i) => Math.min(pages.length - 1, i + 1))}
                  disabled={activePageIndex >= pages.length - 1}
                  className="p-1.5 rounded-md text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-slate-700 disabled:opacity-35"
                  aria-label="Next page"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
              <span className="text-xs font-semibold text-gray-600 dark:text-gray-300 tabular-nums">
                Rotation: +{activeDelta}°
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-200/70 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setPreviewLayout('single')}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                    previewLayout === 'single'
                      ? 'bg-white dark:bg-slate-900 text-gray-900 dark:text-white shadow-xs'
                      : 'text-gray-600 dark:text-gray-300'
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
                      : 'text-gray-600 dark:text-gray-300'
                  }`}
                >
                  <Columns2 className="w-3.5 h-3.5" />
                  <span>Compare Original</span>
                </button>
              </div>

              <div className="flex items-center gap-1 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg px-1.5 py-0.5">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.15).toFixed(2)))}
                  disabled={zoom <= 0.5}
                  className="p-1 text-gray-600 dark:text-gray-300 disabled:opacity-35"
                  aria-label="Zoom out"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoom(1.0)}
                  className="text-xs font-semibold text-gray-700 dark:text-gray-200 px-1.5 tabular-nums"
                >
                  {Math.round(zoom * 100)}%
                </button>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(1.8, +(z + 0.15).toFixed(2)))}
                  disabled={zoom >= 1.8}
                  className="p-1 text-gray-600 dark:text-gray-300 disabled:opacity-35"
                  aria-label="Zoom in"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          <div className="bg-slate-100/80 dark:bg-slate-950/70 p-6 sm:p-10 min-h-[380px] flex items-center justify-center overflow-auto">
            {loading ? (
              <div className="flex flex-col items-center gap-3 py-16 text-gray-500 dark:text-gray-400">
                <Loader2 className="w-8 h-8 animate-spin text-brand-500" />
                <span className="text-sm font-medium">Loading PDF pages...</span>
              </div>
            ) : activePage ? (
              <div
                className={`w-full flex ${
                  previewLayout === 'compare'
                    ? 'flex-col lg:flex-row items-center justify-center gap-8'
                    : 'justify-center'
                }`}
              >
                {previewLayout === 'compare' && (
                  <div className="flex flex-col items-center gap-2">
                    <span className="text-xs font-semibold text-gray-500 dark:text-gray-400">
                      Original · Page {activePage.pageNumber}
                    </span>
                    <div
                      className="bg-white rounded-lg shadow-md border border-gray-200 dark:border-slate-700 overflow-hidden"
                      style={{ width: `${Math.round(330 * zoom)}px`, maxWidth: '100%' }}
                    >
                      <img
                        src={highResPreviewSrc || activePage.thumbnailSrc}
                        alt={`Original page ${activePage.pageNumber}`}
                        className="w-full h-auto block"
                        draggable={false}
                      />
                    </div>
                  </div>
                )}

                <div className="flex flex-col items-center gap-4">
                  {previewLayout === 'compare' && (
                    <span className="text-xs font-semibold text-brand-600 dark:text-brand-400">
                      Rotated Live Preview (+{activeDelta}°)
                    </span>
                  )}
                  <div className="flex items-center justify-center p-6 min-h-[320px]">
                    <div
                      className="bg-white rounded-lg shadow-lg border border-gray-200 dark:border-slate-700 overflow-hidden transition-transform duration-300 ease-out motion-reduce:transition-none"
                      style={{
                        width: `${Math.round((previewLayout === 'compare' ? 330 : 400) * zoom)}px`,
                        maxWidth: '100%',
                        transform: `rotate(${activeDelta}deg)`,
                      }}
                    >
                      {isRenderingPreview && !highResPreviewSrc ? (
                        <div className="aspect-[3/4] flex items-center justify-center">
                          <Loader2 className="w-6 h-6 animate-spin text-brand-500" />
                        </div>
                      ) : (
                        <img
                          src={highResPreviewSrc || activePage.thumbnailSrc}
                          alt={`Rotated page ${activePage.pageNumber}`}
                          className="w-full h-auto block"
                          draggable={false}
                        />
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </section>

        {/* Thumbnail Grid */}
        {pages.length > 0 && (
          <section
            data-tour="rotate-pages"
            className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800 p-4 sm:p-5 shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <h3 className="text-sm font-bold text-gray-800 dark:text-white">Pages Overview</h3>
              <span className="text-xs text-gray-500 dark:text-gray-400">
                Click a page to inspect or use quick rotate buttons on each card
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-3.5">
              {pages.map((p, idx) => (
                <div
                  key={p.pageNumber}
                  className={`rounded-xl border p-2 flex flex-col gap-2 transition-all ${
                    idx === activePageIndex
                      ? 'border-brand-500 bg-brand-50/40 dark:bg-brand-950/30 ring-1 ring-brand-500/40'
                      : 'border-gray-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setActivePageIndex(idx)}
                    className="w-full aspect-square rounded-lg bg-white border border-gray-200 dark:border-slate-700 overflow-hidden flex items-center justify-center p-1"
                  >
                    <img
                      src={p.thumbnailSrc}
                      alt={`Page ${p.pageNumber}`}
                      className="max-w-full max-h-full object-contain transition-transform duration-300"
                      style={{ transform: `rotate(${p.rotationDelta}deg)` }}
                      draggable={false}
                    />
                  </button>
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-semibold text-gray-600 dark:text-gray-300 tabular-nums">
                      p.{p.pageNumber} {p.rotationDelta !== 0 ? `(${p.rotationDelta}°)` : ''}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => rotateSinglePage(idx, -90)}
                        title="Rotate 90° Left"
                        className="p-1 rounded border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-600 dark:text-gray-300 hover:text-brand-600"
                      >
                        <RotateCcw className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => rotateSinglePage(idx, 90)}
                        title="Rotate 90° Right"
                        className="p-1 rounded border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-600 dark:text-gray-300 hover:text-brand-600"
                      >
                        <RotateCw className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Bottom Sticky Export Bar */}
      <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border-t border-gray-200 dark:border-slate-800 p-4 sticky bottom-0 z-30 flex justify-center shadow-[0_-4px_20px_rgba(0,0,0,0.05)]">
        <button
          type="button"
          data-tour="rotate-export"
          onClick={handleApplyAndDownload}
          disabled={processing || loading || pages.length === 0}
          className="bg-brand-500 hover:bg-brand-600 disabled:opacity-50 text-white font-bold py-3.5 px-9 rounded-xl shadow-lg flex items-center gap-2.5 text-base transition-all"
        >
          <RotateCw className="w-5 h-5" />
          <span>Apply Rotation &amp; Download PDF</span>
        </button>
      </div>
    </div>
  );
};

export default RotatePdf;
