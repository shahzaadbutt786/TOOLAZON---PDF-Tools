import React, { useState, useRef, useEffect } from 'react';
import {
  FileUp,
  ChevronDown,
  Check,
  Loader2,
  Download,
  RefreshCw,
  Scissors,
  ZoomIn,
  ZoomOut,
  Search,
  ScanLine,
  ArrowRight,
} from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import { PDFDocument } from 'pdf-lib';
import JSZip from 'jszip';
import Tesseract from 'tesseract.js';
import { useLanguage } from '../../contexts/LanguageContext';
import { emitDocumentCleared, emitDocumentDirty } from '../../contexts/UnsavedChangesContext';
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
}

const SplitPdf: React.FC = () => {
  const { t } = useLanguage();
  const [tasks, setTasks] = useState<BatchQueueTask[]>([]);
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [step, setStep] = useState<'upload' | 'options' | 'success'>('upload');
  const [loading, setLoading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [pages, setPages] = useState<PageThumbnail[]>([]);
  const [splitPoints, setSplitPoints] = useState<Set<number>>(new Set());
  const [scale, setScale] = useState(1);

  // OCR / Text Search State
  const [showSearch, setShowSearch] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [searchNotice, setSearchNotice] = useState('');
  const [ocrProcessing, setOcrProcessing] = useState(false);
  const [ocrProgress, setOcrProgress] = useState(0);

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
    setSplitPoints(new Set());
    setSearchNotice('');
    setStep('options');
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
        const viewport = page.getViewport({ scale: 0.25 });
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
      setStep('upload');
    } else if (id === activeTaskId) {
      const nextPending = remaining.find((item) => item.status === 'pending') || remaining[0];
      await loadPdfPages(nextPending);
    }
  };

  const toggleSplit = (index: number) => {
    if (index === pages.length - 1) return;

    setSplitPoints((prev) => {
      const next = new Set(prev);
      if (next.has(index)) {
        next.delete(index);
      } else {
        next.add(index);
      }
      return next;
    });
    emitDocumentDirty();
  };

  const handleAutoSplit = async () => {
    if (!file || !searchText.trim()) return;
    setOcrProcessing(true);
    setOcrProgress(0);
    setSearchNotice('');

    try {
      const arrayBuffer = await file.arrayBuffer();
      const loadingTask = pdfjs.getDocument({ data: arrayBuffer });
      const pdf = await loadingTask.promise;
      const newSplitPoints = new Set<number>();

      for (let i = 1; i <= pdf.numPages; i++) {
        setOcrProgress(Math.round((i / pdf.numPages) * 100));
        const page = await pdf.getPage(i);

        const textContent = await page.getTextContent();
        let text = textContent.items.map((item: any) => ('str' in item ? item.str : '')).join(' ');

        if (text.length < 20) {
          const viewport = page.getViewport({ scale: 1.5 });
          const canvas = document.createElement('canvas');
          const ctx = canvas.getContext('2d');
          if (ctx) {
            canvas.width = viewport.width;
            canvas.height = viewport.height;
            await page.render({ canvasContext: ctx, viewport }).promise;

            const ocrResult = await Tesseract.recognize(canvas.toDataURL(), 'eng', {
              logger: () => {},
            });
            text = ocrResult.data.text;
          }
        }

        if (text.toLowerCase().includes(searchText.toLowerCase())) {
          if (i > 1) {
            newSplitPoints.add(i - 2);
          }
        }
      }

      setSplitPoints(newSplitPoints);
      if (newSplitPoints.size > 0) emitDocumentDirty();
      if (newSplitPoints.size === 0) {
        setSearchNotice(`No matches found for "${searchText}".`);
      } else {
        setSearchNotice(`Found ${newSplitPoints.size} split points.`);
      }
    } catch (e) {
      console.error(e);
      setSearchNotice('Error analyzing PDF text.');
    } finally {
      setOcrProcessing(false);
    }
  };

  const handleSplit = async () => {
    if (!activeTask || !file || splitPoints.size === 0) return;

    setProcessing(true);
    setProgress(0);
    setTasks((prev) =>
      prev.map((item) =>
        item.id === activeTask.id ? { ...item, status: 'processing', error: undefined } : item
      )
    );

    try {
      const arrayBuffer = await file.arrayBuffer();
      const srcDoc = await PDFDocument.load(arrayBuffer, { password: '' } as any);
      const totalPages = srcDoc.getPageCount();

      const zip = new JSZip();
      const sortedSplits: number[] = (Array.from(splitPoints) as number[]).sort(
        (a: number, b: number) => a - b
      );

      let startIndex = 0;

      for (let i = 0; i <= sortedSplits.length; i++) {
        const endIndex: number = i < sortedSplits.length ? sortedSplits[i] : totalPages - 1;

        const newPdf = await PDFDocument.create();
        const rangeIndices = [];
        for (let j = startIndex; j <= endIndex; j++) rangeIndices.push(j);

        const copiedPages = await newPdf.copyPages(srcDoc, rangeIndices);
        copiedPages.forEach((p) => newPdf.addPage(p));

        const pdfBytes = await newPdf.save();
        const partNum = i + 1;
        zip.file(`${file.name.replace(/\.pdf$/i, '')}_part_${partNum}.pdf`, pdfBytes);

        startIndex = endIndex + 1;
        setProgress(Math.round(((i + 1) / (sortedSplits.length + 1)) * 100));
      }

      const zipContent = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(zipContent);
      const filename = `split_${file.name.replace(/\.pdf$/i, '')}.zip`;

      setTasks((prev) =>
        prev.map((item) => {
          if (item.id === activeTask.id) {
            if (item.outputUrl) URL.revokeObjectURL(item.outputUrl);
            return {
              ...item,
              status: 'completed',
              outputBlob: zipContent,
              outputUrl: url,
              outputFilename: filename,
              detailText: `${sortedSplits.length + 1} parts`,
            };
          }
          return item;
        })
      );
      setStep('success');
    } catch (e: any) {
      console.error(e);
      const msg =
        e?.message && (e.message.includes('encrypted') || e.message.includes('password'))
          ? t('queue.err_encrypted', 'Password protected — unlock first')
          : t('queue.err_split', 'Failed to split PDF');
      setTasks((prev) =>
        prev.map((item) =>
          item.id === activeTask.id ? { ...item, status: 'failed', error: msg } : item
        )
      );
    } finally {
      setProcessing(false);
    }
  };

  const reset = () => {
    revokeBatchTaskUrls(tasks);
    setTasks([]);
    setActiveTaskId(null);
    setPages([]);
    setSplitPoints(new Set());
    setStep('upload');
    setSearchText('');
    setSearchNotice('');
    setProgress(0);
    emitDocumentCleared();
  };

  if (step === 'upload') {
    return (
      <div
        className="min-h-[80vh] flex flex-col items-center justify-center bg-transparent py-20 px-4 font-sans transition-colors"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          addFiles(e.dataTransfer.files);
        }}
      >
        <h1 className="text-4xl font-bold text-gray-800 dark:text-white mb-2 text-center">
          Split PDF
        </h1>
        <p className="text-gray-500 dark:text-gray-400 text-lg mb-10 text-center">
          Split specific page ranges or extract every page into a separate document
        </p>

        <div className="w-full max-w-xl">
          <button
            data-tour="split-upload"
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
            How to split a PDF file
          </h3>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Upload your file. Click on the scissors icon between pages to mark where you want to split the document. Click &apos;Split PDF&apos; to download a ZIP file with all parts.
          </p>
        </div>
      </div>
    );
  }

  const completedTasks = tasks.filter((item) => item.status === 'completed');
  const nextPendingTask = tasks.find((item) => item.status === 'pending');

  if (step === 'success' && activeTask?.outputUrl) {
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
            PDF split successfully for{' '}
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
              <Download className="w-5 h-5" /> Download Zip
            </a>

            {completedTasks.length >= 2 && (
              <button
                onClick={() => downloadBatchAsZip(tasks, 'split_pdfs_bundle.zip')}
                className="bg-brand-600 hover:bg-brand-700 text-white font-bold py-3 px-6 rounded-md shadow-md flex items-center justify-center gap-2 transition-colors"
              >
                <Download className="w-5 h-5" /> Download All (ZIP)
              </button>
            )}

            <button
              onClick={reset}
              className="bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-700 text-gray-700 dark:text-gray-200 font-medium py-3 px-6 rounded-md hover:bg-gray-50 dark:hover:bg-slate-700 flex items-center justify-center gap-2 transition-colors"
            >
              <RefreshCw className="w-4 h-4" /> Start Over
            </button>
          </div>
        </div>

        {tasks.length > 1 && (
          <BatchTaskQueue
            tasks={tasks}
            isProcessing={false}
            onAddFiles={addFiles}
            onRemoveTask={removeTask}
            onClearAll={reset}
            zipFilename="split_pdfs_bundle.zip"
          />
        )}
      </div>
    );
  }

  // Options/Editor View
  return (
    <div className="min-h-screen bg-transparent flex flex-col font-sans transition-colors">
      {/* Top Bar */}
      <div className="bg-white dark:bg-slate-900 border-b border-gray-200 dark:border-slate-800 py-4 px-6 flex flex-col md:flex-row items-center justify-between sticky top-[60px] z-30 shadow-sm gap-4 md:gap-0">
        <div className="text-center md:text-left rtl:md:text-right">
          <h2 className="text-xl font-bold text-gray-800 dark:text-white">Split PDF by pages</h2>
          <div className="text-sm text-gray-500 dark:text-gray-400">
            Selected: <span data-no-translate="true">{file?.name}</span>
          </div>
        </div>
        <div className="flex flex-col sm:flex-row items-center gap-4">
          <div className="flex gap-2">
            <button
              data-tour="split-by-text"
              onClick={() => setShowSearch(!showSearch)}
              className={`flex items-center gap-1 text-sm font-medium px-3 py-1.5 rounded transition-colors ${
                showSearch
                  ? 'bg-brand-50 dark:bg-brand-950 text-brand-600 dark:text-brand-400'
                  : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-slate-800'
              }`}
            >
              <ScanLine className="w-4 h-4" /> Split by Text
            </button>
            <button
              onClick={() => setSplitPoints(new Set())}
              className="text-brand-500 dark:text-brand-400 text-sm hover:underline"
            >
              Reset
            </button>
          </div>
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
        zipFilename="split_pdfs_bundle.zip"
      />

      {/* Text Split UI */}
      {showSearch && (
        <div className="bg-gray-50 dark:bg-slate-900 border-b border-gray-200 dark:border-slate-800 p-4 animate-in slide-in-from-top-2">
          <div className="max-w-2xl mx-auto flex flex-col sm:flex-row items-center gap-3">
            <span className="text-sm font-medium text-gray-700 dark:text-gray-200 whitespace-nowrap">
              Split BEFORE pages containing:
            </span>
            <div className="relative flex-1 w-full">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Enter text keyword (e.g., 'Chapter', 'Invoice #')"
                className="w-full pl-9 pr-4 py-2 border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-white rounded-md text-sm focus:ring-1 focus:ring-brand-500 focus:border-brand-500 outline-none"
              />
            </div>
            <button
              onClick={handleAutoSplit}
              disabled={ocrProcessing || !searchText.trim()}
              className="bg-brand-500 text-white px-4 py-2 rounded-md text-sm font-medium hover:bg-brand-600 disabled:opacity-50 flex items-center gap-2 w-full sm:w-auto justify-center"
            >
              {ocrProcessing ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              {ocrProcessing ? `Scanning... ${ocrProgress}%` : 'Find Splits'}
            </button>
          </div>
          <div className="max-w-2xl mx-auto mt-2 text-xs text-gray-500 dark:text-gray-400 flex items-center justify-between gap-2">
            <span className="flex items-center gap-1">
              <ScanLine className="w-3 h-3" /> Includes OCR for scanned documents
            </span>
            {searchNotice && (
              <span className="text-brand-600 dark:text-brand-400 font-semibold">{searchNotice}</span>
            )}
          </div>
        </div>
      )}

      {/* Workspace */}
      <div className="flex-1 overflow-y-auto p-8 bg-transparent">
        {loading ? (
          <div className="flex flex-col items-center justify-center h-64">
            <Loader2 className="w-10 h-10 text-brand-500 animate-spin mb-4" />
            <p className="text-gray-500 dark:text-gray-400">Loading pages...</p>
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
          <div data-tour="split-workspace" className="flex flex-wrap justify-center gap-y-8 gap-x-2">
            {pages.map((page) => {
              const isSplit = splitPoints.has(page.index);
              return (
                <div key={page.index} className="flex items-center">
                  <div className="flex flex-col items-center" style={{ width: `${140 * scale}px` }}>
                    <div className="bg-white p-2 shadow-sm border border-gray-200 dark:border-slate-700">
                      <img
                        src={page.imageSrc}
                        alt={`Page ${page.index + 1}`}
                        className="w-full h-auto pointer-events-none select-none"
                      />
                    </div>
                    <div className="mt-2 text-xs font-medium text-gray-500 dark:text-gray-400">
                      Page <span data-no-translate="true">{page.index + 1}</span>
                    </div>
                  </div>

                  {page.index < pages.length - 1 && (
                    <div className="relative mx-1 flex flex-col items-center justify-center h-full group">
                      <button
                        onClick={() => toggleSplit(page.index)}
                        className={`
                          w-8 h-8 rounded-full flex items-center justify-center transition-all z-10
                          ${
                            isSplit
                              ? 'bg-brand-500 text-white shadow-md scale-110'
                              : 'bg-white dark:bg-slate-800 text-gray-400 border border-gray-200 dark:border-slate-700 hover:text-brand-500 hover:border-brand-500'
                          }
                        `}
                        title="Click to split here"
                      >
                        <Scissors className="w-4 h-4" />
                      </button>

                      <div
                        className={`absolute top-0 bottom-0 w-0.5 border-l-2 border-dashed h-[120%] -z-0 transition-colors ${
                          isSplit
                            ? 'border-brand-500 opacity-100'
                            : 'border-gray-300 dark:border-slate-700 opacity-0 group-hover:opacity-50'
                        }`}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom Bar */}
      <div className="bg-[#fff9e6] dark:bg-slate-900 border-t border-orange-100 dark:border-slate-800 p-4 sticky bottom-0 z-40">
        <div className="max-w-md mx-auto">
          {processing && (
            <div className="mb-3">
              <div className="flex justify-between text-xs text-gray-500 dark:text-gray-400 mb-1">
                <span>Processing...</span>
                <span data-no-translate="true">{progress}%</span>
              </div>
              <div className="w-full bg-gray-200 dark:bg-slate-700 rounded-full h-2">
                <div
                  className="bg-brand-500 h-2 rounded-full transition-all duration-300"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}
          <button
            data-tour="split-submit"
            onClick={handleSplit}
            disabled={processing || splitPoints.size === 0}
            className="w-full bg-brand-500 hover:bg-brand-600 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold py-4 rounded-lg shadow-md flex items-center justify-center text-lg transition-colors"
          >
            {processing ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin mr-2" />
                Processing...
              </>
            ) : (
              `Split PDF (${splitPoints.size + 1} parts)`
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

export default SplitPdf;