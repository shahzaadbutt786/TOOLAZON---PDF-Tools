import React, { useState, useRef, useEffect } from 'react';
import {
  FileUp,
  ChevronDown,
  Check,
  Loader2,
  ZoomIn,
  ZoomOut,
  Trash2,
  HelpCircle,
  Download,
  RefreshCw,
  ArrowRight,
} from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';
import { emitDocumentCleared, emitDocumentDirty } from '../../contexts/UnsavedChangesContext';
import * as pdfjsLib from 'pdfjs-dist';
import { PDFDocument } from 'pdf-lib';
import PendingQueueStrip from '../PendingQueueStrip';
import BatchTaskQueue, {
  BatchQueueTask,
  createBatchTasks,
  downloadBatchAsZip,
  revokeBatchTaskUrls,
} from '../BatchTaskQueue';

// Safely handle pdfjs-dist import
const pdfjs = (pdfjsLib as any).default || pdfjsLib;

if (pdfjs && pdfjs.GlobalWorkerOptions) {
  pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@3.11.174/build/pdf.worker.min.js`;
}

interface PageThumbnail {
  index: number;
  imageSrc: string;
  deleted: boolean;
}

const DeletePages: React.FC = () => {
  const { t } = useLanguage();
  const [tasks, setTasks] = useState<BatchQueueTask[]>([]);
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [pages, setPages] = useState<PageThumbnail[]>([]);
  const [loading, setLoading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [scale, setScale] = useState(1);
  const [deleteRange, setDeleteRange] = useState('');
  const [showSuccess, setShowSuccess] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const tasksRef = useRef<BatchQueueTask[]>(tasks);
  tasksRef.current = tasks;

  useEffect(() => {
    return () => revokeBatchTaskUrls(tasksRef.current);
  }, []);

  const activeTask = tasks.find((item) => item.id === activeTaskId) || null;
  const file = activeTask?.file || null;

  const loadPdfPages = async (targetTask: BatchQueueTask) => {
    setActiveTaskId(targetTask.id);
    setShowSuccess(false);
    setDeleteRange('');
    setLoading(true);
    try {
      const arrayBuffer = await targetTask.file.arrayBuffer();
      const loadingTask = pdfjs.getDocument({ data: arrayBuffer });
      const pdf = await loadingTask.promise;
      const numPages = pdf.numPages;
      const newPages: PageThumbnail[] = [];

      const limit = Math.min(numPages, 50);

      for (let i = 1; i <= limit; i++) {
        const page = await pdf.getPage(i);
        const viewport = page.getViewport({ scale: 0.3 });
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');

        if (context) {
          canvas.height = viewport.height;
          canvas.width = viewport.width;

          await page.render({
            canvasContext: context,
            viewport: viewport,
          }).promise;

          newPages.push({
            index: i - 1,
            imageSrc: canvas.toDataURL(),
            deleted: false,
          });
        }
      }
      setPages(newPages);
    } catch (error: any) {
      console.error('Error loading PDF', error);
      const msg =
        error?.name === 'PasswordException'
          ? t('queue.err_encrypted', 'Password protected — unlock first')
          : t('queue.err_load', 'Failed to load PDF');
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

  const addFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const newTasks = createBatchTasks(fileList);
    if (newTasks.length === 0) return;
    const shouldLoadFirst = !activeTaskId;
    setTasks((prev) => [...prev, ...newTasks]);
    if (shouldLoadFirst) {
      await loadPdfPages(newTasks[0]);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    await addFiles(e.target.files);
    e.target.value = '';
  };

  const removeTask = async (id: string) => {
    const target = tasks.find((item) => item.id === id);
    if (target?.outputUrl) URL.revokeObjectURL(target.outputUrl);
    const remaining = tasks.filter((item) => item.id !== id);
    setTasks(remaining);

    if (remaining.length === 0) {
      setActiveTaskId(null);
      setPages([]);
      setShowSuccess(false);
    } else if (id === activeTaskId) {
      const nextPending = remaining.find((item) => item.status === 'pending') || remaining[0];
      await loadPdfPages(nextPending);
    }
  };

  const togglePageDeletion = (index: number) => {
    setPages((prev) =>
      prev.map((p) => (p.index === index ? { ...p, deleted: !p.deleted } : p))
    );
    emitDocumentDirty();
  };

  const resetSelection = () => {
    setPages((prev) => prev.map((p) => ({ ...p, deleted: false })));
    setDeleteRange('');
    emitDocumentDirty();
  };

  const handleRangeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setDeleteRange(val);

    if (!val.trim()) {
      return;
    }

    const parts = val.split(',');
    const newDeletionSet = new Set<number>();

    parts.forEach((part) => {
      const range = part.trim().split('-').map(Number);
      if (range.length === 1 && !isNaN(range[0]) && range[0] > 0) {
        newDeletionSet.add(range[0] - 1);
      } else if (range.length === 2 && !isNaN(range[0]) && !isNaN(range[1])) {
        const start = Math.min(range[0], range[1]);
        const end = Math.max(range[0], range[1]);
        for (let i = start; i <= end; i++) {
          if (i > 0) newDeletionSet.add(i - 1);
        }
      }
    });

    setPages((prev) =>
      prev.map((p) => ({
        ...p,
        deleted: newDeletionSet.has(p.index),
      }))
    );
    emitDocumentDirty();
  };

  const handleApply = async () => {
    if (!activeTask || !file) return;
    const keepIndices = pages.filter((p) => !p.deleted).map((p) => p.index);

    if (keepIndices.length === 0 || keepIndices.length === pages.length) {
      return;
    }

    setProcessing(true);
    setProgress(0);
    setTasks((prev) =>
      prev.map((item) =>
        item.id === activeTask.id ? { ...item, status: 'processing', error: undefined } : item
      )
    );

    const progressInterval = setInterval(() => {
      setProgress((prev) => Math.min(90, prev + 10));
    }, 300);

    try {
      const arrayBuffer = await file.arrayBuffer();
      const pdfDoc = await PDFDocument.load(arrayBuffer, { password: '' } as any);
      const newPdf = await PDFDocument.create();

      const copiedPages = await newPdf.copyPages(pdfDoc, keepIndices);
      copiedPages.forEach((page) => newPdf.addPage(page));

      const pdfBytes = await newPdf.save();

      clearInterval(progressInterval);
      setProgress(100);

      const blob = new Blob([pdfBytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const filename = `deleted_pages_${file.name}`;

      setTasks((prev) =>
        prev.map((item) => {
          if (item.id === activeTask.id) {
            if (item.outputUrl) URL.revokeObjectURL(item.outputUrl);
            return {
              ...item,
              status: 'completed',
              outputBlob: blob,
              outputUrl: url,
              outputFilename: filename,
              detailText: `${keepIndices.length} pages kept`,
            };
          }
          return item;
        })
      );
      setShowSuccess(true);
    } catch (error: any) {
      clearInterval(progressInterval);
      console.error('Error processing PDF', error);
      const msg =
        error?.message &&
        (error.message.includes('encrypted') || error.message.includes('password'))
          ? t('queue.err_encrypted', 'Password protected — unlock first')
          : t('queue.err_delete', 'Failed to delete pages');
      setTasks((prev) =>
        prev.map((item) =>
          item.id === activeTask.id ? { ...item, status: 'failed', error: msg } : item
        )
      );
    } finally {
      setProcessing(false);
    }
  };

  const handleStartOver = () => {
    revokeBatchTaskUrls(tasks);
    setTasks([]);
    setActiveTaskId(null);
    setPages([]);
    setDeleteRange('');
    setProgress(0);
    setShowSuccess(false);
    emitDocumentCleared();
  };

  // 1. Upload Screen
  if (!file) {
    return (
      <div
        className="min-h-[80vh] flex flex-col items-center justify-center bg-transparent py-20 px-4 font-sans transition-colors"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          addFiles(e.dataTransfer.files);
        }}
      >
        <h1 className="text-4xl font-bold text-gray-800 dark:text-white mb-4 text-center">
          Delete PDF Pages
        </h1>
        <p className="text-gray-500 dark:text-gray-400 text-lg mb-10 text-center">
          Remove pages from a PDF document
        </p>

        <div className="w-full max-w-xl">
          <button
            onClick={() => fileInputRef.current?.click()}
            className="w-full bg-brand-500 hover:bg-brand-600 text-white font-bold py-6 rounded-lg shadow-md transition-all flex items-center justify-center gap-3 text-xl group"
          >
            <FileUp className="w-8 h-8 group-hover:-translate-y-1 transition-transform" />
            Upload PDF files
            <ChevronDown className="w-5 h-5 ml-2" />
          </button>
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            accept=".pdf"
            multiple
            className="hidden"
          />
          <p className="text-xs text-center text-gray-400 dark:text-gray-500 mt-4">
            Select one or multiple PDF files, or drag and drop them here
          </p>
        </div>

        <div className="mt-16 max-w-2xl text-center">
          <h3 className="font-bold text-gray-700 dark:text-gray-200 mb-2">
            How to delete pages from PDF
          </h3>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Click on the pages you want to remove. Click &apos;Apply changes&apos; to download your new PDF.
          </p>
        </div>
      </div>
    );
  }

  const completedTasks = tasks.filter((item) => item.status === 'completed');
  const nextPendingTask = tasks.find((item) => item.status === 'pending');

  // 3. Success/Download Screen
  if (showSuccess && activeTask?.outputUrl) {
    return (
      <div className="min-h-[80vh] bg-transparent flex flex-col items-center pt-12 pb-16 px-4 font-sans transition-colors">
        <h2 className="text-3xl font-bold text-gray-800 dark:text-white mb-6">
          Your document is ready
        </h2>

        <div className="bg-white dark:bg-slate-900 p-8 rounded-lg shadow-sm border border-gray-100 dark:border-slate-800 max-w-2xl w-full text-center mb-6">
          <div className="w-16 h-16 bg-green-100 dark:bg-green-950 text-green-600 dark:text-green-400 rounded-full flex items-center justify-center mx-auto mb-6">
            <Check className="w-8 h-8" />
          </div>

          <p className="text-gray-500 dark:text-gray-400 mb-8">
            Pages deleted successfully from{' '}
            <span data-no-translate="true" className="font-semibold">
              {activeTask.file.name}
            </span>
            .
          </p>

          <div className="flex flex-wrap gap-3 justify-center">
            {nextPendingTask && (
              <button
                onClick={() => loadPdfPages(nextPendingTask)}
                className="bg-brand-500 hover:bg-brand-600 text-white font-bold py-3 px-6 rounded-md shadow-md flex items-center justify-center gap-2 transition-colors"
              >
                <span>Process Next Pending PDF</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}

            <a
              href={activeTask.outputUrl}
              download={activeTask.outputFilename}
              className="bg-brand-500 hover:bg-brand-600 text-white font-bold py-3 px-6 rounded-md shadow-md flex items-center justify-center gap-2 transition-colors"
            >
              <Download className="w-5 h-5" />
              Download
            </a>

            {completedTasks.length >= 2 && (
              <button
                onClick={() => downloadBatchAsZip(tasks, 'deleted_pages_pdfs.zip')}
                className="bg-brand-600 hover:bg-brand-700 text-white font-bold py-3 px-6 rounded-md shadow-md flex items-center justify-center gap-2 transition-colors"
              >
                <Download className="w-5 h-5" />
                Download All (ZIP)
              </button>
            )}

            <button
              onClick={handleStartOver}
              className="bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-700 text-gray-700 dark:text-gray-200 font-medium py-3 px-6 rounded-md hover:bg-gray-50 dark:hover:bg-slate-700 flex items-center justify-center gap-2 transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              Start Over
            </button>
          </div>
        </div>

        {tasks.length > 1 && (
          <BatchTaskQueue
            tasks={tasks}
            isProcessing={false}
            onAddFiles={addFiles}
            onRemoveTask={removeTask}
            onClearAll={handleStartOver}
            zipFilename="deleted_pages_pdfs.zip"
          />
        )}
      </div>
    );
  }

  const deletedCount = pages.filter((p) => p.deleted).length;

  // 2. Editor Screen
  return (
    <div className="min-h-screen bg-transparent flex flex-col font-sans transition-colors">
      {/* Top Bar */}
      <div className="bg-white dark:bg-slate-900 border-b border-gray-200 dark:border-slate-800 py-4 px-6 flex flex-col md:flex-row items-center justify-between sticky top-[60px] z-30 shadow-sm gap-4 md:gap-0">
        <div className="text-center md:text-left rtl:md:text-right mb-2 md:mb-0">
          <h2 className="text-xl font-bold text-gray-800 dark:text-white">Delete PDF Pages</h2>
          <div className="flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400 justify-center md:justify-start">
            <span>Selected:</span>
            <span data-no-translate="true" className="font-medium text-gray-700 dark:text-gray-200">
              {file.name}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <button
            onClick={resetSelection}
            className="text-brand-500 dark:text-brand-400 text-sm hover:underline"
          >
            Reset
          </button>
          <div className="flex items-center bg-gray-100 dark:bg-slate-800 rounded-lg p-1">
            <button
              onClick={() => setScale(Math.max(0.5, scale - 0.1))}
              className="p-1 hover:bg-gray-200 dark:hover:bg-slate-700 rounded"
            >
              <ZoomOut className="w-4 h-4 text-gray-600 dark:text-gray-300" />
            </button>
            <span className="text-xs text-gray-500 dark:text-gray-300 w-10 text-center" data-no-translate="true">
              {Math.round(scale * 100)}%
            </span>
            <button
              onClick={() => setScale(Math.min(2, scale + 0.1))}
              className="p-1 hover:bg-gray-200 dark:hover:bg-slate-700 rounded"
            >
              <ZoomIn className="w-4 h-4 text-gray-600 dark:text-gray-300" />
            </button>
          </div>
        </div>
      </div>

      {/* Pending Queue Strip */}
      <PendingQueueStrip
        tasks={tasks}
        activeTaskId={activeTaskId}
        isProcessing={processing || loading}
        onSelectTask={loadPdfPages}
        onAddFiles={addFiles}
        onRemoveTask={removeTask}
        zipFilename="deleted_pages_pdfs.zip"
      />

      {/* Main Grid */}
      <div className="flex-1 overflow-y-auto p-8 bg-transparent">
        {loading ? (
          <div className="flex flex-col items-center justify-center h-64">
            <Loader2 className="w-10 h-10 text-brand-500 animate-spin mb-4" />
            <p className="text-gray-500 dark:text-gray-400">Processing PDF pages...</p>
          </div>
        ) : activeTask?.status === 'failed' ? (
          <div className="max-w-md mx-auto bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900 rounded-xl p-6 text-center">
            <p className="text-red-600 dark:text-red-400 font-semibold mb-2">
              {activeTask.error || 'Could not load this PDF'}
            </p>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Select another queued file above or remove this file from the queue.
            </p>
          </div>
        ) : (
          <div className="flex flex-wrap justify-center gap-6">
            {pages.map((page) => (
              <div
                key={page.index}
                onClick={() => togglePageDeletion(page.index)}
                className="relative cursor-pointer transition-all duration-200 group flex flex-col items-center"
                style={{ width: `${150 * scale}px` }}
              >
                <div className="relative w-full shadow-sm bg-white">
                  <img
                    src={page.imageSrc}
                    alt={`Page ${page.index + 1}`}
                    className={`w-full h-auto pointer-events-none select-none ${
                      page.deleted ? 'opacity-50' : ''
                    }`}
                  />

                  {!page.deleted && (
                    <div className="absolute inset-0 bg-white/80 dark:bg-slate-900/80 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center border-2 border-transparent group-hover:border-red-200 dark:group-hover:border-red-800">
                      <Trash2 className="w-8 h-8 text-red-500 mb-1" />
                      <span className="text-red-500 font-medium text-sm">Delete</span>
                    </div>
                  )}

                  {page.deleted && (
                    <div className="absolute inset-0 bg-white/90 dark:bg-slate-900/90 flex flex-col items-center justify-center border border-gray-200 dark:border-slate-700">
                      <Trash2 className="w-8 h-8 text-gray-300 dark:text-slate-500 mb-1" />
                      <span className="text-gray-400 dark:text-slate-400 font-medium text-sm">
                        Deleted
                      </span>
                    </div>
                  )}
                </div>

                <div
                  className="text-center mt-2 text-xs font-medium text-gray-500 dark:text-gray-400"
                  data-no-translate="true"
                >
                  {page.index + 1}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Bottom Action Bar */}
      <div className="bg-[#fff9e6] dark:bg-slate-900 border-t border-orange-100 dark:border-slate-800 p-4 sticky bottom-0 z-40">
        <div className="max-w-[900px] mx-auto flex flex-col items-center text-center gap-3">
          <span className="font-bold text-gray-800 dark:text-gray-200 text-sm">
            Deleting many pages? Type an interval here:
          </span>

          <div className="flex items-center gap-2 w-full max-w-xl">
            <div className="relative flex-1">
              <input
                type="text"
                placeholder="Examples: 1-10,13,14,100-"
                className="w-full border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-white rounded px-3 py-3 text-sm focus:outline-none focus:border-brand-500 focus:ring-1 focus:ring-brand-500"
                value={deleteRange}
                onChange={handleRangeChange}
              />
              <HelpCircle className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            </div>
          </div>

          {processing && (
            <div className="w-full max-w-[200px] mt-2">
              <div className="flex justify-between text-xs text-gray-500 dark:text-gray-400 mb-1">
                <span>Processing...</span>
                <span data-no-translate="true">{progress}%</span>
              </div>
              <div className="w-full bg-gray-200 dark:bg-slate-700 rounded-full h-1.5">
                <div
                  className="bg-brand-500 h-1.5 rounded-full transition-all duration-300"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}

          <button
            onClick={handleApply}
            disabled={processing || deletedCount === 0 || deletedCount >= pages.length}
            className="bg-brand-500 hover:bg-brand-600 disabled:opacity-50 text-white font-bold py-3 px-8 rounded-md shadow-sm transition-colors flex items-center justify-center min-w-[160px] mt-2"
          >
            {processing ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
            Apply changes
          </button>
        </div>
      </div>
    </div>
  );
};

export default DeletePages;