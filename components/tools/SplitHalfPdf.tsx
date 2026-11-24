import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  FileUp,
  Columns2,
  Rows2,
  Download,
  Check,
  RefreshCw,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  X,
  Loader2,
  Scissors,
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

type SplitDirection = 'vertical' | 'horizontal';
type ReadingDirection = 'ltr' | 'rtl';

interface HalfPageMeta {
  pageNumber: number;
  thumbnailSrc: string;
  visualWidth: number;
  visualHeight: number;
}

function visualRectToPdfBox(
  mbox: { x: number; y: number; width: number; height: number },
  rotDeg: number,
  vx0: number,
  vy0: number,
  vx1: number,
  vy1: number
): { x: number; y: number; width: number; height: number } {
  const rot = ((rotDeg % 360) + 360) % 360;
  const rw = mbox.width;
  const rh = mbox.height;

  if (rot === 90) {
    return {
      x: mbox.x + vy0,
      y: mbox.y + vx0,
      width: Math.max(1, vy1 - vy0),
      height: Math.max(1, vx1 - vx0),
    };
  }
  if (rot === 180) {
    return {
      x: mbox.x + (rw - vx1),
      y: mbox.y + vy0,
      width: Math.max(1, vx1 - vx0),
      height: Math.max(1, vy1 - vy0),
    };
  }
  if (rot === 270) {
    return {
      x: mbox.x + (rw - vy1),
      y: mbox.y + (rh - vx1),
      width: Math.max(1, vy1 - vy0),
      height: Math.max(1, vx1 - vx0),
    };
  }
  return {
    x: mbox.x + vx0,
    y: mbox.y + (rh - vy1),
    width: Math.max(1, vx1 - vx0),
    height: Math.max(1, vy1 - vy0),
  };
}

const SplitHalfPdf: React.FC = () => {
  const { t } = useLanguage();
  const [tasks, setTasks] = useState<BatchQueueTask[]>([]);
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [step, setStep] = useState<'upload' | 'editor' | 'success'>('upload');

  const [pages, setPages] = useState<HalfPageMeta[]>([]);
  const [activePageIndex, setActivePageIndex] = useState(0);
  const [highResPreviewSrc, setHighResPreviewSrc] = useState<string | null>(null);

  const [direction, setDirection] = useState<SplitDirection>('vertical');
  const [splitPercent, setSplitPercent] = useState<number>(50);
  const [readingOrder, setReadingOrder] = useState<ReadingDirection>('ltr');
  const [excludeFirstPage, setExcludeFirstPage] = useState(false);
  const [excludeLastPage, setExcludeLastPage] = useState(false);

  const [loading, setLoading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [isDragOverPage, setIsDragOverPage] = useState(false);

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
    try {
      const page = await pdfDoc.getPage(pageNumber);
      const viewport = page.getViewport({ scale: 1.6 });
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

      const buf = await targetTask.file.arrayBuffer();
      const pdf = await pdfjs.getDocument({ data: buf }).promise;
      activePdfDocRef.current = pdf;

      const loaded: HalfPageMeta[] = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const vp1 = page.getViewport({ scale: 1.0 });
        const thumbVp = page.getViewport({ scale: 0.3 });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.floor(thumbVp.width));
        canvas.height = Math.max(1, Math.floor(thumbVp.height));
        const ctx = canvas.getContext('2d');
        let thumbnailSrc = '';
        if (ctx) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport: thumbVp }).promise;
          thumbnailSrc = canvas.toDataURL('image/png');
        }
        loaded.push({
          pageNumber: i,
          thumbnailSrc,
          visualWidth: vp1.width,
          visualHeight: vp1.height,
        });
      }

      setPages(loaded);
      setActivePageIndex(0);
      if (loaded.length > 0) {
        // Default horizontal if mostly portrait, vertical if landscape spread
        if (loaded[0].visualHeight > loaded[0].visualWidth * 1.15) {
          setDirection('horizontal');
        } else {
          setDirection('vertical');
        }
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

  const handleSplitAndDownload = async () => {
    const queue = tasks.filter(
      (item) =>
        item.id === activeTaskId || item.status === 'pending' || item.status === 'failed'
    );
    if (queue.length === 0) return;

    setProcessing(true);
    setProgress(5);
    setErrorBanner(null);
    const ratio = Math.min(0.85, Math.max(0.15, splitPercent / 100));

    for (let tIdx = 0; tIdx < queue.length; tIdx++) {
      const current = queue[tIdx];
      setTasks((prev) =>
        prev.map((item) =>
          item.id === current.id ? { ...item, status: 'processing', error: undefined } : item
        )
      );

      try {
        const buf = await current.file.arrayBuffer();
        const srcDoc = await PDFDocument.load(buf, {
          password: '',
          ignoreEncryption: true,
        } as any);
        const outDoc = await PDFDocument.create();
        const pageCount = srcDoc.getPageCount();
        let outputPagesCount = 0;

        for (let i = 0; i < pageCount; i++) {
          const skipThis =
            (excludeFirstPage && i === 0) ||
            (excludeLastPage && i === pageCount - 1 && pageCount > 1);

          if (skipThis) {
            const [copied] = await outDoc.copyPages(srcDoc, [i]);
            outDoc.addPage(copied);
            outputPagesCount += 1;
          } else {
            const [firstHalf, secondHalf] = await outDoc.copyPages(srcDoc, [i, i]);
            const rawBox = firstHalf.getCropBox() || firstHalf.getMediaBox();
            const rotDeg = ((firstHalf.getRotation().angle % 360) + 360) % 360;
            const visualW = rotDeg === 90 || rotDeg === 270 ? rawBox.height : rawBox.width;
            const visualH = rotDeg === 90 || rotDeg === 270 ? rawBox.width : rawBox.height;

            let rectA: { x: number; y: number; width: number; height: number };
            let rectB: { x: number; y: number; width: number; height: number };

            if (direction === 'vertical') {
              const splitX = visualW * ratio;
              const leftBox = visualRectToPdfBox(rawBox, rotDeg, 0, 0, splitX, visualH);
              const rightBox = visualRectToPdfBox(rawBox, rotDeg, splitX, 0, visualW, visualH);
              rectA = readingOrder === 'ltr' ? leftBox : rightBox;
              rectB = readingOrder === 'ltr' ? rightBox : leftBox;
            } else {
              const splitY = visualH * ratio;
              const topBox = visualRectToPdfBox(rawBox, rotDeg, 0, 0, visualW, splitY);
              const bottomBox = visualRectToPdfBox(rawBox, rotDeg, 0, splitY, visualW, visualH);
              rectA = topBox;
              rectB = bottomBox;
            }

            firstHalf.setMediaBox(rectA.x, rectA.y, rectA.width, rectA.height);
            firstHalf.setCropBox(rectA.x, rectA.y, rectA.width, rectA.height);
            secondHalf.setMediaBox(rectB.x, rectB.y, rectB.width, rectB.height);
            secondHalf.setCropBox(rectB.x, rectB.y, rectB.width, rectB.height);

            outDoc.addPage(firstHalf);
            outDoc.addPage(secondHalf);
            outputPagesCount += 2;
          }

          const frac = (i + 1) / Math.max(1, pageCount);
          setProgress(Math.round(((tIdx + frac) / queue.length) * 100));
        }

        const outBytes = await outDoc.save();
        const blob = new Blob([outBytes], { type: 'application/pdf' });
        if (current.outputUrl) URL.revokeObjectURL(current.outputUrl);
        const outputUrl = URL.createObjectURL(blob);

        setTasks((prev) =>
          prev.map((item) =>
            item.id === current.id
              ? {
                  ...item,
                  status: 'completed',
                  outputBlob: blob,
                  outputUrl,
                  outputFilename: `split_half_${current.file.name}`,
                  detailText: `${pageCount} spreads → ${outputPagesCount} single pages`,
                }
              : item
          )
        );
      } catch (err: any) {
        const msg =
          err?.message && (err.message.includes('encrypted') || err.message.includes('password'))
            ? t('queue.err_encrypted', 'Password protected — unlock first')
            : 'Failed to split PDF pages in half.';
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
          Split PDF Pages In Half
        </h1>
        <p className="text-gray-500 dark:text-gray-400 text-base sm:text-lg mb-9 text-center max-w-2xl">
          Split two-page spreads, scanned books, or double layouts vertically or horizontally into crisp single pages.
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
            data-tour="split-half-upload"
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
            Convert A3 spreads into double A4 or A4 into double A5 losslessly in your browser.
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
          Your split pages PDF is ready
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
                download={single.outputFilename || 'split_half.pdf'}
                onClick={() => emitDocumentDownloaded()}
                className="bg-brand-500 hover:bg-brand-600 text-white font-bold py-3 px-7 rounded-xl shadow-md flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                <Download className="w-5 h-5" />
                Download PDF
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
              zipFilename="toolazon_split_half_pdfs.zip"
            />
            <div className="flex flex-wrap justify-center gap-3">
              {completed.length > 1 && (
                <button
                  type="button"
                  onClick={() => downloadBatchAsZip(tasks, 'toolazon_split_half_pdfs.zip')}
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

  const isCurrentExcluded =
    (excludeFirstPage && activePageIndex === 0) ||
    (excludeLastPage && activePageIndex === pages.length - 1 && pages.length > 1);

  const labelFirst =
    direction === 'vertical' ? (readingOrder === 'ltr' ? 'Page 1 (Left)' : 'Page 2 (Left)') : 'Page 1 (Top)';
  const labelSecond =
    direction === 'vertical' ? (readingOrder === 'ltr' ? 'Page 2 (Right)' : 'Page 1 (Right)') : 'Page 2 (Bottom)';

  return (
    <div className="min-h-screen bg-transparent flex flex-col font-sans transition-colors">
      {processing && <ProcessingOverlay status="Splitting Pages In Half..." progress={progress} />}

      <div className="bg-white dark:bg-slate-900 border-b border-gray-200 dark:border-slate-800 py-3 px-4 sm:px-6 sticky top-[60px] z-30 shadow-sm">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-gray-800 dark:text-white truncate">
              {activeTask?.file.name || 'Split In Half'}
            </h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 tabular-nums">
              {pages.length} spread {pages.length === 1 ? 'page' : 'pages'} · Cut at {splitPercent}%
            </p>
          </div>

          <div data-tour="split-half-controls" className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-0.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setDirection('vertical')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                  direction === 'vertical'
                    ? 'bg-white dark:bg-slate-900 text-brand-600 dark:text-brand-400 shadow-xs'
                    : 'text-gray-600 dark:text-gray-300'
                }`}
              >
                <Columns2 className="w-3.5 h-3.5" />
                <span>Vertical</span>
              </button>
              <button
                type="button"
                onClick={() => setDirection('horizontal')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                  direction === 'horizontal'
                    ? 'bg-white dark:bg-slate-900 text-brand-600 dark:text-brand-400 shadow-xs'
                    : 'text-gray-600 dark:text-gray-300'
                }`}
              >
                <Rows2 className="w-3.5 h-3.5" />
                <span>Horizontal</span>
              </button>
            </div>

            {direction === 'vertical' && (
              <div className="flex items-center gap-0.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setReadingOrder('ltr')}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    readingOrder === 'ltr'
                      ? 'bg-white dark:bg-slate-900 text-gray-900 dark:text-white shadow-xs'
                      : 'text-gray-600 dark:text-gray-300'
                  }`}
                >
                  Left → Right
                </button>
                <button
                  type="button"
                  onClick={() => setReadingOrder('rtl')}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    readingOrder === 'rtl'
                      ? 'bg-white dark:bg-slate-900 text-gray-900 dark:text-white shadow-xs'
                      : 'text-gray-600 dark:text-gray-300'
                  }`}
                >
                  Right → Left
                </button>
              </div>
            )}

            <div className="flex items-center gap-2 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1.5">
              <span className="text-xs font-semibold text-gray-600 dark:text-gray-300">Split Line</span>
              <input
                type="range"
                min={25}
                max={75}
                value={splitPercent}
                onChange={(e) => setSplitPercent(Number(e.target.value))}
                className="w-24 accent-brand-500"
                aria-label="Split position percentage"
              />
              <span className="text-xs font-bold text-gray-800 dark:text-white tabular-nums w-9 text-right">
                {splitPercent}%
              </span>
              {splitPercent !== 50 && (
                <button
                  type="button"
                  onClick={() => setSplitPercent(50)}
                  className="text-[11px] font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                >
                  50%
                </button>
              )}
            </div>

            <label className="flex items-center gap-1.5 text-xs font-medium text-gray-700 dark:text-gray-300 cursor-pointer select-none px-2">
              <input
                type="checkbox"
                checked={excludeFirstPage}
                onChange={(e) => setExcludeFirstPage(e.target.checked)}
                className="rounded border-gray-300 text-brand-500 focus:ring-brand-500"
              />
              <span>Keep Cover Full</span>
            </label>

            <label className="flex items-center gap-1.5 text-xs font-medium text-gray-700 dark:text-gray-300 cursor-pointer select-none px-2">
              <input
                type="checkbox"
                checked={excludeLastPage}
                onChange={(e) => setExcludeLastPage(e.target.checked)}
                className="rounded border-gray-300 text-brand-500 focus:ring-brand-500"
              />
              <span>Keep Back Full</span>
            </label>

            <button
              type="button"
              onClick={() => addMoreInputRef.current?.click()}
              className="px-3 py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors"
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

      <div className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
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

        <section
          data-tour="split-half-preview"
          className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800 shadow-sm overflow-hidden"
        >
          <div className="px-5 py-3 border-b border-gray-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/90 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActivePageIndex((i) => Math.max(0, i - 1))}
                disabled={activePageIndex <= 0}
                className="p-1.5 rounded-lg border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-600 dark:text-gray-300 disabled:opacity-35"
                aria-label="Previous spread"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-xs font-semibold text-gray-700 dark:text-gray-200 tabular-nums">
                Spread {pages.length > 0 ? activePageIndex + 1 : 0} of {pages.length}
              </span>
              <button
                type="button"
                onClick={() => setActivePageIndex((i) => Math.min(pages.length - 1, i + 1))}
                disabled={activePageIndex >= pages.length - 1}
                className="p-1.5 rounded-lg border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-600 dark:text-gray-300 disabled:opacity-35"
                aria-label="Next spread"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
              {isCurrentExcluded
                ? 'Excluded — kept as single full page'
                : `${direction === 'vertical' ? 'Vertical' : 'Horizontal'} cut at ${splitPercent}%`}
            </span>
          </div>

          <div className="bg-slate-100/80 dark:bg-slate-950/70 p-6 sm:p-10 flex items-center justify-center min-h-[380px]">
            {loading ? (
              <div className="flex flex-col items-center gap-3 py-14 text-gray-500 dark:text-gray-400">
                <Loader2 className="w-8 h-8 animate-spin text-brand-500" />
                <span className="text-sm font-medium">Loading PDF spreads...</span>
              </div>
            ) : activePage ? (
              <div className="relative inline-block max-w-full shadow-xl rounded-lg overflow-hidden border border-gray-200 dark:border-slate-700 bg-white">
                <img
                  src={highResPreviewSrc || activePage.thumbnailSrc}
                  alt={`Spread ${activePage.pageNumber}`}
                  className="max-h-[460px] w-auto block select-none"
                  draggable={false}
                />

                {!isCurrentExcluded && direction === 'vertical' && (
                  <>
                    <div
                      className="absolute inset-y-0 border-l-2 border-dashed border-rose-500 pointer-events-none"
                      style={{ left: `${splitPercent}%` }}
                    >
                      <span className="absolute top-3 -translate-x-1/2 bg-rose-600 text-white text-[10px] font-bold px-2 py-0.5 rounded-md shadow-md flex items-center gap-1 whitespace-nowrap">
                        <Scissors className="w-3 h-3" />
                        {splitPercent}%
                      </span>
                    </div>
                    <span
                      className="absolute bottom-3 left-3 bg-slate-900/80 text-white text-[11px] font-semibold px-2.5 py-1 rounded-md pointer-events-none"
                    >
                      {labelFirst}
                    </span>
                    <span
                      className="absolute bottom-3 right-3 bg-slate-900/80 text-white text-[11px] font-semibold px-2.5 py-1 rounded-md pointer-events-none"
                    >
                      {labelSecond}
                    </span>
                  </>
                )}

                {!isCurrentExcluded && direction === 'horizontal' && (
                  <>
                    <div
                      className="absolute inset-x-0 border-t-2 border-dashed border-rose-500 pointer-events-none"
                      style={{ top: `${splitPercent}%` }}
                    >
                      <span className="absolute left-3 -translate-y-1/2 bg-rose-600 text-white text-[10px] font-bold px-2 py-0.5 rounded-md shadow-md flex items-center gap-1 whitespace-nowrap">
                        <Scissors className="w-3 h-3" />
                        {splitPercent}%
                      </span>
                    </div>
                    <span className="absolute top-3 right-3 bg-slate-900/80 text-white text-[11px] font-semibold px-2.5 py-1 rounded-md pointer-events-none">
                      {labelFirst}
                    </span>
                    <span className="absolute bottom-3 right-3 bg-slate-900/80 text-white text-[11px] font-semibold px-2.5 py-1 rounded-md pointer-events-none">
                      {labelSecond}
                    </span>
                  </>
                )}
              </div>
            ) : null}
          </div>
        </section>

        {pages.length > 1 && (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800 p-4 shadow-sm">
            <div className="flex gap-3 overflow-x-auto pb-1">
              {pages.map((p, idx) => (
                <button
                  key={p.pageNumber}
                  type="button"
                  onClick={() => setActivePageIndex(idx)}
                  className={`shrink-0 w-24 rounded-xl border p-1.5 flex flex-col items-center gap-1 transition-all ${
                    idx === activePageIndex
                      ? 'border-brand-500 bg-brand-50/40 dark:bg-brand-950/30 ring-1 ring-brand-500/40'
                      : 'border-gray-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40'
                  }`}
                >
                  <img
                    src={p.thumbnailSrc}
                    alt={`Page ${p.pageNumber}`}
                    className="h-20 w-full object-contain bg-white rounded border border-gray-100 dark:border-slate-700"
                  />
                  <span className="text-[11px] font-semibold text-gray-600 dark:text-gray-300 tabular-nums">
                    p.{p.pageNumber}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border-t border-gray-200 dark:border-slate-800 p-4 sticky bottom-0 z-30 flex justify-center shadow-[0_-4px_20px_rgba(0,0,0,0.05)]">
        <button
          type="button"
          data-tour="split-half-export"
          onClick={handleSplitAndDownload}
          disabled={processing || loading || pages.length === 0}
          className="bg-brand-500 hover:bg-brand-600 disabled:opacity-50 text-white font-bold py-3.5 px-9 rounded-xl shadow-lg flex items-center gap-2.5 text-base transition-all"
        >
          <Scissors className="w-5 h-5" />
          <span>Split In Half &amp; Download PDF</span>
        </button>
      </div>
    </div>
  );
};

export default SplitHalfPdf;
