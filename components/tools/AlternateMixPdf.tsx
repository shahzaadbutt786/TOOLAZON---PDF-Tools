import React, { useState, useRef, useMemo, useEffect } from 'react';
import {
  FileUp,
  Check,
  FileText,
  Trash2,
  ArrowLeft,
  ArrowRight,
  ArrowLeftRight,
  ArrowRightLeft,
  Download,
  RefreshCw,
  Plus,
  GripVertical,
  AlertCircle,
  X,
  RotateCcw,
  Minus,
  Layers,
  Sparkles,
} from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import { PDFDocument } from 'pdf-lib';
import { useLanguage } from '../../contexts/LanguageContext';
import { emitDocumentCleared, emitDocumentDirty } from '../../contexts/UnsavedChangesContext';
import ProcessingOverlay from '../ProcessingOverlay';

const pdfjs = (pdfjsLib as any).default || pdfjsLib;

if (pdfjs && pdfjs.GlobalWorkerOptions) {
  pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@3.11.174/build/pdf.worker.min.js`;
}

export type PagePickOrder = 'normal' | 'reverse';

export interface MixSourceFile {
  id: string;
  file: File;
  pageCount: number;
  thumbnailSrc: string | null;
  pickOrder: PagePickOrder;
  switchAfter: number;
}

export interface MixedPageStep {
  outputPageNumber: number;
  fileId: string;
  fileIndex: number;
  fileName: string;
  sourcePageIndex: number;
  sourcePageNumber: number;
}

const DOC_BADGE_STYLES = [
  'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/70 dark:text-indigo-300 dark:border-indigo-800',
  'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800',
  'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800',
  'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/70 dark:text-sky-300 dark:border-sky-800',
  'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/70 dark:text-rose-300 dark:border-rose-800',
  'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/70 dark:text-violet-300 dark:border-violet-800',
];

const DOC_DOT_CLASSES = [
  'bg-indigo-500',
  'bg-emerald-500',
  'bg-amber-500',
  'bg-sky-500',
  'bg-rose-500',
  'bg-violet-500',
];

export function computeMixedPageSequence(files: MixSourceFile[]): MixedPageStep[] {
  if (files.length === 0) return [];

  const queues = files.map((item) => {
    const indices: number[] = [];
    if (item.pickOrder === 'reverse') {
      for (let p = item.pageCount - 1; p >= 0; p--) indices.push(p);
    } else {
      for (let p = 0; p < item.pageCount; p++) indices.push(p);
    }
    return {
      item,
      indices,
      cursor: 0,
      step: Math.max(1, Math.floor(item.switchAfter || 1)),
    };
  });

  const result: MixedPageStep[] = [];
  let hasMore = queues.some((q) => q.cursor < q.indices.length);

  while (hasMore) {
    hasMore = false;
    for (let fileIdx = 0; fileIdx < queues.length; fileIdx++) {
      const q = queues[fileIdx];
      let picked = 0;
      while (q.cursor < q.indices.length && picked < q.step) {
        const sourcePageIndex = q.indices[q.cursor++];
        result.push({
          outputPageNumber: result.length + 1,
          fileId: q.item.id,
          fileIndex: fileIdx,
          fileName: q.item.file.name,
          sourcePageIndex,
          sourcePageNumber: sourcePageIndex + 1,
        });
        picked++;
      }
      if (q.cursor < q.indices.length) {
        hasMore = true;
      }
    }
  }

  return result;
}

const formatFileSize = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const AlternateMixPdf: React.FC = () => {
  const { t } = useLanguage();
  const [files, setFiles] = useState<MixSourceFile[]>([]);
  const [isLoadingFiles, setIsLoadingFiles] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [mixedTotalPages, setMixedTotalPages] = useState(0);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [isDragOverPage, setIsDragOverPage] = useState(false);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const addMoreInputRef = useRef<HTMLInputElement>(null);
  const resultUrlRef = useRef<string | null>(null);
  resultUrlRef.current = resultUrl;

  useEffect(() => {
    return () => {
      if (resultUrlRef.current) {
        URL.revokeObjectURL(resultUrlRef.current);
      }
    };
  }, []);

  const inspectPdfFile = async (file: File): Promise<MixSourceFile> => {
    const arrayBuffer = await file.arrayBuffer();
    const pdfDoc = await PDFDocument.load(arrayBuffer, { password: '', ignoreEncryption: true } as any);
    const pageCount = pdfDoc.getPageCount();
    let thumbnailSrc: string | null = null;

    try {
      const loadingTask = pdfjs.getDocument({ data: arrayBuffer.slice(0) });
      const pdfJsDoc = await loadingTask.promise;
      if (pdfJsDoc.numPages >= 1) {
        const firstPage = await pdfJsDoc.getPage(1);
        const viewport = firstPage.getViewport({ scale: 0.28 });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          await firstPage.render({ canvasContext: ctx, viewport }).promise;
          thumbnailSrc = canvas.toDataURL('image/png');
        }
      }
      await pdfJsDoc.destroy?.();
    } catch {
      // Fallback cleanly to file icon if thumbnail preview fails
    }

    return {
      id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      file,
      pageCount,
      thumbnailSrc,
      pickOrder: 'normal',
      switchAfter: 1,
    };
  };

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const pdfCandidates = Array.from(fileList).filter(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );

    if (pdfCandidates.length === 0) {
      setErrorBanner('Please select valid PDF (.pdf) files.');
      return;
    }

    setErrorBanner(null);
    setIsLoadingFiles(true);
    try {
      const inspected: MixSourceFile[] = [];
      const failedNames: string[] = [];

      for (const candidate of pdfCandidates) {
        try {
          const item = await inspectPdfFile(candidate);
          if (item.pageCount > 0) {
            inspected.push(item);
          } else {
            failedNames.push(candidate.name);
          }
        } catch {
          failedNames.push(candidate.name);
        }
      }

      if (inspected.length > 0) {
        if (resultUrl) {
          URL.revokeObjectURL(resultUrl);
          setResultUrl(null);
        }
        setFiles((prev) => [...prev, ...inspected]);
        emitDocumentDirty();
      }

      if (failedNames.length > 0) {
        setErrorBanner(
          `Could not read ${failedNames.join(', ')}. Make sure it is a valid, unlocked PDF file.`
        );
      }
    } finally {
      setIsLoadingFiles(false);
    }
  };

  const updateFileConfig = (id: string, updates: Partial<Pick<MixSourceFile, 'pickOrder' | 'switchAfter'>>) => {
    setFiles((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...updates } : item))
    );
    emitDocumentDirty();
  };

  const moveFile = (index: number, direction: 'left' | 'right') => {
    const targetIndex = direction === 'left' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= files.length) return;
    setFiles((prev) => {
      const next = [...prev];
      [next[index], next[targetIndex]] = [next[targetIndex], next[index]];
      return next;
    });
    emitDocumentDirty();
  };

  const swapFirstTwoFiles = () => {
    if (files.length < 2) return;
    setFiles((prev) => {
      const next = [...prev];
      [next[0], next[1]] = [next[1], next[0]];
      return next;
    });
    emitDocumentDirty();
  };

  const applyReversedEvenPreset = () => {
    if (files.length < 2) return;
    setFiles((prev) =>
      prev.map((item, idx) => ({
        ...item,
        pickOrder: idx === 1 ? 'reverse' : 'normal',
        switchAfter: 1,
      }))
    );
    emitDocumentDirty();
  };

  const removeFile = (id: string) => {
    setFiles((prev) => {
      const next = prev.filter((item) => item.id !== id);
      if (next.length === 0) emitDocumentCleared();
      else emitDocumentDirty();
      return next;
    });
  };

  const onCardDragStart = (e: React.DragEvent, index: number) => {
    setDraggedIndex(index);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(index));
  };

  const onCardDragOver = (e: React.DragEvent) => {
    if (draggedIndex === null) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  };

  const onCardDrop = (e: React.DragEvent, dropIndex: number) => {
    if (draggedIndex === null) return;
    e.preventDefault();
    e.stopPropagation();
    if (draggedIndex !== dropIndex) {
      setFiles((prev) => {
        const next = [...prev];
        const [moved] = next.splice(draggedIndex, 1);
        next.splice(dropIndex, 0, moved);
        return next;
      });
      emitDocumentDirty();
    }
    setDraggedIndex(null);
  };

  const handleExternalDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOverPage(false);
    if (draggedIndex !== null) {
      setDraggedIndex(null);
      return;
    }
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFiles(e.dataTransfer.files);
    }
  };

  const mixedSequence = useMemo(() => computeMixedPageSequence(files), [files]);

  const handleAlternateAndMix = async () => {
    if (files.length === 0 || mixedSequence.length === 0) return;
    setIsProcessing(true);
    setProgress(5);
    setErrorBanner(null);

    try {
      const sourceDocs = new Map<string, PDFDocument>();
      for (let i = 0; i < files.length; i++) {
        const item = files[i];
        const buf = await item.file.arrayBuffer();
        const doc = await PDFDocument.load(buf, { password: '', ignoreEncryption: true } as any);
        sourceDocs.set(item.id, doc);
        setProgress(Math.round(((i + 1) / files.length) * 35));
      }

      const outPdf = await PDFDocument.create();
      const totalSteps = mixedSequence.length;

      for (let i = 0; i < totalSteps; i++) {
        const step = mixedSequence[i];
        const srcDoc = sourceDocs.get(step.fileId);
        if (!srcDoc) continue;
        const [copiedPage] = await outPdf.copyPages(srcDoc, [step.sourcePageIndex]);
        outPdf.addPage(copiedPage);

        if (i % 4 === 0 || i === totalSteps - 1) {
          setProgress(35 + Math.round(((i + 1) / totalSteps) * 55));
        }
      }

      const pdfBytes = await outPdf.save();
      setProgress(100);

      if (resultUrl) URL.revokeObjectURL(resultUrl);
      const blob = new Blob([pdfBytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      setMixedTotalPages(totalSteps);
      setResultUrl(url);
      emitDocumentDirty();
    } catch (error) {
      console.error('Alternate & Mix error:', error);
      setErrorBanner(
        'Failed to alternate and mix PDF pages. One of the files may be password protected with a user password.'
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const reset = () => {
    if (resultUrl) URL.revokeObjectURL(resultUrl);
    setFiles([]);
    setResultUrl(null);
    setMixedTotalPages(0);
    setProgress(0);
    setErrorBanner(null);
    emitDocumentCleared();
  };

  const totalInputPages = useMemo(
    () => files.reduce((sum, item) => sum + item.pageCount, 0),
    [files]
  );

  // 1. Initial Upload View
  if (files.length === 0) {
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
        onDrop={handleExternalDrop}
      >
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 text-xs font-bold uppercase tracking-wider mb-4">
          <ArrowRightLeft className="w-3.5 h-3.5" />
          <span>{t('tool.alternate.title', 'Alternate & Mix')}</span>
        </div>

        <h1 className="text-3xl sm:text-4xl font-bold text-gray-800 dark:text-white mb-3 text-center">
          Alternate &amp; Mix Odd and Even PDF Pages
        </h1>
        <p className="text-gray-500 dark:text-gray-400 text-base sm:text-lg mb-9 text-center max-w-2xl">
          {t('tool.alternate.desc', 'Mixes pages from 2 or more documents, alternating between them')}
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
              : 'border-gray-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/70'
          }`}
        >
          <button
            type="button"
            data-tour="alternate-upload"
            disabled={isLoadingFiles}
            onClick={() => fileInputRef.current?.click()}
            className="w-full bg-brand-500 hover:bg-brand-600 disabled:opacity-60 text-white font-bold py-5 px-6 rounded-xl shadow-md transition-all flex items-center justify-center gap-3 text-xl group"
          >
            <FileUp className="w-7 h-7 group-hover:-translate-y-1 transition-transform" />
            <span>{isLoadingFiles ? 'Reading PDF files...' : 'Upload PDF files'}</span>
          </button>
          <input
            type="file"
            ref={fileInputRef}
            onChange={(e) => {
              handleFiles(e.target.files);
              e.target.value = '';
            }}
            accept=".pdf,application/pdf"
            multiple
            className="hidden"
          />
          <p className="text-xs text-center text-gray-500 dark:text-gray-400 mt-4">
            Click <strong>Upload PDF files</strong> to select 2 or more PDFs from your device, or drag and drop files right here. All processing runs privately in your browser.
          </p>
        </div>

        {/* How-To Guide matching user's exact specification */}
        <div className="mt-14 max-w-3xl w-full bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 shadow-sm">
          <h2 className="text-lg font-bold text-gray-800 dark:text-white mb-2">
            How To Combine Even and Odd PDF Pages Online
          </h2>
          <p className="text-sm text-gray-500 dark:text-gray-400 mb-6">
            Combine an odd-pages scan and an even-pages scan into one properly collated PDF document in seconds.
          </p>

          <div className="grid sm:grid-cols-2 gap-5 text-left">
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 p-4">
              <div className="text-xs font-bold uppercase tracking-wider text-brand-600 dark:text-brand-400 mb-1">
                Step 1 · Upload your files
              </div>
              <p className="text-sm text-gray-600 dark:text-gray-300 leading-relaxed">
                Select your odd-pages and even-pages PDF files from your computer or drag and drop them onto the page.
              </p>
            </div>

            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 p-4">
              <div className="text-xs font-bold uppercase tracking-wider text-brand-600 dark:text-brand-400 mb-1">
                Step 2 · Ordering pages
              </div>
              <p className="text-sm text-gray-600 dark:text-gray-300 leading-relaxed">
                Place the odd pages PDF on the left and the even pages PDF on the right (drag and drop cards to switch them), then click <strong>Alternate &amp; Mix</strong>.
              </p>
            </div>

            <div className="rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/70 dark:border-indigo-900 p-4">
              <div className="text-xs font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300 mb-1">
                Tip · Collate reversed even pages
              </div>
              <p className="text-sm text-gray-600 dark:text-gray-300 leading-relaxed">
                If your even pages were scanned in reverse order (10, 8, 6, 4, 2), choose <strong>Pick pages in: Reverse Order</strong> on the even file so pages collate as 1, 2, 3, 4.
              </p>
            </div>

            <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900 p-4">
              <div className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 mb-1">
                Tip · Alternating using different step
              </div>
              <p className="text-sm text-gray-600 dark:text-gray-300 leading-relaxed">
                Need to insert pages from the left file between every 3 pages from the right file? Set <strong>Switch document after reading</strong> to <strong>3</strong> on the right file.
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 3. Result View
  if (resultUrl) {
    return (
      <div className="min-h-[80vh] bg-transparent flex flex-col items-center pt-12 px-4 font-sans transition-colors">
        <h2 className="text-3xl font-bold text-gray-800 dark:text-white mb-6">
          Your mixed document is ready
        </h2>

        <div className="bg-white dark:bg-slate-900 p-8 rounded-2xl shadow-sm border border-gray-200 dark:border-slate-800 max-w-2xl w-full text-center">
          <div className="w-16 h-16 bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 rounded-full flex items-center justify-center mx-auto mb-6">
            <Check className="w-8 h-8" />
          </div>

          <p className="text-gray-600 dark:text-gray-300 mb-2 font-medium">
            Combined {files.length} PDF {files.length === 1 ? 'file' : 'files'} into {mixedTotalPages} interleaved {mixedTotalPages === 1 ? 'page' : 'pages'}.
          </p>
          <p className="text-xs text-gray-400 dark:text-gray-500 mb-8">
            Ready to download in the exact alternated order you configured.
          </p>

          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <a
              href={resultUrl}
              download="toolazon_mixed.pdf"
              className="bg-brand-500 hover:bg-brand-600 text-white font-bold py-3 px-8 rounded-xl shadow-md flex items-center justify-center gap-2 transition-colors"
            >
              <Download className="w-5 h-5" />
              Download Mixed PDF
            </a>
            <button
              type="button"
              onClick={() => {
                if (resultUrl) URL.revokeObjectURL(resultUrl);
                setResultUrl(null);
              }}
              className="bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-700 text-gray-700 dark:text-gray-200 font-semibold py-3 px-6 rounded-xl hover:bg-gray-50 dark:hover:bg-slate-700 flex items-center justify-center gap-2 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              Adjust Options
            </button>
            <button
              type="button"
              onClick={reset}
              className="bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-700 text-gray-700 dark:text-gray-200 font-medium py-3 px-6 rounded-xl hover:bg-gray-50 dark:hover:bg-slate-700 flex items-center justify-center gap-2 transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              Start Over
            </button>
          </div>
        </div>
      </div>
    );
  }

  const previewLimit = 60;
  const visibleSequence = mixedSequence.slice(0, previewLimit);
  const hiddenCount = Math.max(0, mixedSequence.length - previewLimit);

  // 2. Workspace View
  return (
    <div
      className="min-h-screen bg-transparent flex flex-col font-sans transition-colors"
      onDragOver={(e) => {
        if (draggedIndex === null) {
          e.preventDefault();
          setIsDragOverPage(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDragOverPage(false);
      }}
      onDrop={handleExternalDrop}
    >
      {isProcessing && (
        <ProcessingOverlay status="Alternating & Mixing PDF Pages..." progress={progress} />
      )}

      {/* Top Sticky Bar */}
      <div className="bg-white dark:bg-slate-900 border-b border-gray-200 dark:border-slate-800 py-3.5 px-4 sm:px-6 flex flex-wrap justify-between items-center gap-3 shadow-sm sticky top-[60px] z-30">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-indigo-50 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
            <ArrowRightLeft className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-gray-800 dark:text-white leading-tight">
              Alternate &amp; Mix PDF Pages
            </h2>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              {files.length} {files.length === 1 ? 'document' : 'documents'} · {totalInputPages} total pages
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {files.length >= 2 && (
            <>
              <button
                type="button"
                onClick={swapFirstTwoFiles}
                className="bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                title="Swap Left & Right files"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span>Swap Left / Right</span>
              </button>
              <button
                type="button"
                data-tour="alternate-reverse-preset"
                onClick={applyReversedEvenPreset}
                className="bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/70 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                title="Keep Left (Odd) normal and pick Right (Even) in Reverse Order"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Collate Reversed Even</span>
              </button>
            </>
          )}

          <button
            type="button"
            data-tour="alternate-add-more"
            disabled={isLoadingFiles}
            onClick={() => addMoreInputRef.current?.click()}
            className="bg-gray-100 dark:bg-slate-800 hover:bg-gray-200 dark:hover:bg-slate-700 text-gray-700 dark:text-gray-200 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>{isLoadingFiles ? 'Loading...' : 'Add PDF files'}</span>
          </button>
          <input
            type="file"
            ref={addMoreInputRef}
            onChange={(e) => {
              handleFiles(e.target.files);
              e.target.value = '';
            }}
            accept=".pdf,application/pdf"
            multiple
            className="hidden"
          />

          <button
            type="button"
            onClick={reset}
            className="text-red-500 hover:text-red-600 dark:text-red-400 text-xs sm:text-sm font-semibold px-2.5 py-2 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
          >
            Clear all
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 md:p-8 max-w-6xl w-full mx-auto space-y-6">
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

        {files.length === 1 && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 px-4 py-3 rounded-xl text-sm">
            <span>
              Upload your second PDF (e.g. Even pages) to alternate and mix pages between documents.
            </span>
            <button
              type="button"
              onClick={() => addMoreInputRef.current?.click()}
              className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold whitespace-nowrap shrink-0 self-start sm:self-auto"
            >
              + Add 2nd PDF
            </button>
          </div>
        )}

        {/* Source File Cards (Left to Right Ordering) */}
        <div
          data-tour="alternate-grid"
          className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 rounded-2xl transition-colors ${
            isDragOverPage ? 'ring-2 ring-brand-500 ring-offset-4 dark:ring-offset-slate-950' : ''
          }`}
        >
          {files.map((item, index) => {
            const badgeStyle = DOC_BADGE_STYLES[index % DOC_BADGE_STYLES.length];
            const dotClass = DOC_DOT_CLASSES[index % DOC_DOT_CLASSES.length];
            const positionLabel =
              files.length === 2
                ? index === 0
                  ? 'File 1 · Left (Odd)'
                  : 'File 2 · Right (Even)'
                : `File ${index + 1}`;

            return (
              <div
                key={item.id}
                draggable
                onDragStart={(e) => onCardDragStart(e, index)}
                onDragOver={onCardDragOver}
                onDrop={(e) => onCardDrop(e, index)}
                onDragEnd={() => setDraggedIndex(null)}
                className={`bg-white dark:bg-slate-900 rounded-2xl border shadow-sm transition-all flex flex-col overflow-hidden ${
                  draggedIndex === index
                    ? 'border-brand-500 shadow-lg opacity-50 scale-[0.98]'
                    : 'border-gray-200 dark:border-slate-800 hover:border-brand-300 dark:hover:border-brand-700'
                }`}
              >
                {/* Card Header */}
                <div className="px-4 py-3 border-b border-gray-100 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-900/80">
                  <div className="flex items-center gap-2 min-w-0">
                    <GripVertical className="w-4 h-4 text-gray-400 cursor-grab shrink-0" />
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border whitespace-nowrap ${badgeStyle}`}
                    >
                      <span className={`w-2 h-2 rounded-full ${dotClass}`} />
                      {positionLabel}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => moveFile(index, 'left')}
                      disabled={index === 0}
                      className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-200/70 dark:hover:bg-slate-800 disabled:opacity-30 transition-colors"
                      title="Move Left"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveFile(index, 'right')}
                      disabled={index === files.length - 1}
                      className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-200/70 dark:hover:bg-slate-800 disabled:opacity-30 transition-colors"
                      title="Move Right"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeFile(item.id)}
                      className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-950/60 transition-colors"
                      title="Remove file"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Thumbnail + File Details */}
                <div className="p-4 flex items-center gap-4 border-b border-gray-100 dark:border-slate-800">
                  <div className="w-16 h-20 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 overflow-hidden flex items-center justify-center shrink-0">
                    {item.thumbnailSrc ? (
                      <img
                        src={item.thumbnailSrc}
                        alt={item.file.name}
                        className="w-full h-full object-contain bg-white"
                      />
                    ) : (
                      <FileText className="w-7 h-7 text-gray-400" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div
                      className="font-bold text-sm text-gray-800 dark:text-white truncate"
                      title={item.file.name}
                    >
                      {item.file.name}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
                      <span className="font-semibold text-gray-700 dark:text-gray-300">
                        {item.pageCount} {item.pageCount === 1 ? 'page' : 'pages'}
                      </span>
                      <span>·</span>
                      <span>{formatFileSize(item.file.size)}</span>
                    </div>
                  </div>
                </div>

                {/* Mixing Options */}
                <div className="p-4 space-y-4 bg-white dark:bg-slate-900 flex-1">
                  {/* Pick pages in: Normal vs Reverse Order */}
                  <div>
                    <div className="text-xs font-bold text-gray-600 dark:text-gray-300 mb-2">
                      Pick pages in:
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => updateFileConfig(item.id, { pickOrder: 'normal' })}
                        className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-all flex items-center justify-center gap-1.5 ${
                          item.pickOrder === 'normal'
                            ? 'bg-brand-50 text-brand-700 border-brand-300 dark:bg-brand-950/70 dark:text-brand-200 dark:border-brand-700 shadow-xs'
                            : 'bg-slate-50 text-gray-600 border-gray-200 hover:bg-gray-100 dark:bg-slate-800 dark:text-gray-300 dark:border-slate-700'
                        }`}
                      >
                        <span>Normal Order</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => updateFileConfig(item.id, { pickOrder: 'reverse' })}
                        className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-all flex items-center justify-center gap-1.5 ${
                          item.pickOrder === 'reverse'
                            ? 'bg-indigo-50 text-indigo-700 border-indigo-300 dark:bg-indigo-950/70 dark:text-indigo-200 dark:border-indigo-700 shadow-xs'
                            : 'bg-slate-50 text-gray-600 border-gray-200 hover:bg-gray-100 dark:bg-slate-800 dark:text-gray-300 dark:border-slate-700'
                        }`}
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Reverse Order</span>
                      </button>
                    </div>
                  </div>

                  {/* Switch document after reading: N pages */}
                  <div>
                    <label
                      htmlFor={`switch-after-${item.id}`}
                      className="block text-xs font-bold text-gray-600 dark:text-gray-300 mb-2"
                    >
                      Switch document after reading:
                    </label>
                    <div className="flex items-center gap-2">
                      <div className="flex items-center border border-gray-200 dark:border-slate-700 rounded-xl bg-slate-50 dark:bg-slate-800 overflow-hidden">
                        <button
                          type="button"
                          onClick={() =>
                            updateFileConfig(item.id, {
                              switchAfter: Math.max(1, item.switchAfter - 1),
                            })
                          }
                          disabled={item.switchAfter <= 1}
                          className="p-2 text-gray-600 dark:text-gray-300 hover:bg-gray-200/70 dark:hover:bg-slate-700 disabled:opacity-35 transition-colors"
                          aria-label="Decrease step"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <input
                          id={`switch-after-${item.id}`}
                          type="number"
                          min={1}
                          max={Math.max(99, item.pageCount)}
                          value={item.switchAfter}
                          onChange={(e) => {
                            const val = parseInt(e.target.value, 10);
                            updateFileConfig(item.id, {
                              switchAfter: Number.isFinite(val) && val >= 1 ? Math.min(999, val) : 1,
                            });
                          }}
                          className="w-12 text-center text-sm font-bold bg-transparent border-none focus:outline-none text-gray-800 dark:text-white tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            updateFileConfig(item.id, {
                              switchAfter: Math.min(999, item.switchAfter + 1),
                            })
                          }
                          className="p-2 text-gray-600 dark:text-gray-300 hover:bg-gray-200/70 dark:hover:bg-slate-700 transition-colors"
                          aria-label="Increase step"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <span className="text-xs text-gray-500 dark:text-gray-400">
                        {item.switchAfter === 1 ? 'page at a time' : 'pages at a time'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}

          {/* Add another PDF dashed card */}
          <button
            type="button"
            onClick={() => addMoreInputRef.current?.click()}
            className="min-h-[240px] rounded-2xl border-2 border-dashed border-gray-300 dark:border-slate-700 bg-white/50 dark:bg-slate-900/40 hover:border-brand-400 dark:hover:border-brand-600 hover:bg-brand-50/30 dark:hover:bg-brand-950/20 flex flex-col items-center justify-center gap-2.5 p-6 text-gray-500 dark:text-gray-400 hover:text-brand-600 dark:hover:text-brand-400 transition-all"
          >
            <div className="w-11 h-11 rounded-full bg-gray-100 dark:bg-slate-800 flex items-center justify-center">
              <Plus className="w-5 h-5" />
            </div>
            <span className="font-bold text-sm">Add Another PDF</span>
            <span className="text-xs text-gray-400 dark:text-gray-500 text-center">
              Mix 2 or more PDF files
            </span>
          </button>
        </div>

        {/* Live Output Page Sequence Preview */}
        {mixedSequence.length > 0 && (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800 p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-brand-500" />
                <h3 className="text-sm font-bold text-gray-800 dark:text-white">
                  Resulting Page Sequence Preview
                </h3>
              </div>
              <span className="text-xs font-semibold text-gray-500 dark:text-gray-400 tabular-nums">
                {mixedSequence.length} output {mixedSequence.length === 1 ? 'page' : 'pages'}
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              {visibleSequence.map((step) => {
                const badgeStyle = DOC_BADGE_STYLES[step.fileIndex % DOC_BADGE_STYLES.length];
                const dotClass = DOC_DOT_CLASSES[step.fileIndex % DOC_DOT_CLASSES.length];
                return (
                  <div
                    key={`${step.outputPageNumber}-${step.fileId}-${step.sourcePageIndex}`}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium ${badgeStyle}`}
                    title={`Output page ${step.outputPageNumber}: ${step.fileName} (page ${step.sourcePageNumber})`}
                  >
                    <span className="font-bold tabular-nums opacity-75">#{step.outputPageNumber}</span>
                    <span className={`w-1.5 h-1.5 rounded-full ${dotClass}`} />
                    <span className="max-w-[110px] truncate">{step.fileName}</span>
                    <span className="font-bold tabular-nums">p.{step.sourcePageNumber}</span>
                  </div>
                );
              })}
              {hiddenCount > 0 && (
                <span className="inline-flex items-center px-3 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-semibold">
                  +{hiddenCount} more pages
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Sticky Action Bar */}
      <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border-t border-gray-200 dark:border-slate-800 p-4 sticky bottom-0 z-30 flex justify-center shadow-[0_-4px_20px_rgba(0,0,0,0.05)]">
        <button
          type="button"
          data-tour="alternate-submit"
          onClick={handleAlternateAndMix}
          disabled={isProcessing || isLoadingFiles || mixedSequence.length === 0}
          className="bg-brand-500 hover:bg-brand-600 disabled:opacity-50 text-white font-bold py-3.5 px-10 rounded-xl shadow-lg flex items-center justify-center gap-2.5 text-base sm:text-lg transition-all"
        >
          <ArrowRightLeft className="w-5 h-5" />
          <span>Alternate &amp; Mix ({mixedSequence.length} {mixedSequence.length === 1 ? 'page' : 'pages'})</span>
        </button>
      </div>
    </div>
  );
};

export default AlternateMixPdf;
