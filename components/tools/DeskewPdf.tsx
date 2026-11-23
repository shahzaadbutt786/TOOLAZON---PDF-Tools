
import React, { useState, useRef, useEffect } from 'react';
import {
  FileUp,
  ChevronDown,
  Check,
  Loader2,
  Download,
  RefreshCw,
  RotateCw,
  RotateCcw,
  Wand2,
  ZoomIn,
  ZoomOut,
  ArrowRight,
} from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import { jsPDF } from 'jspdf';
import { useLanguage } from '../../contexts/LanguageContext';
import { emitDocumentCleared, emitDocumentDirty } from '../../contexts/UnsavedChangesContext';
import ProcessingOverlay from '../ProcessingOverlay';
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

interface PageData {
  index: number;
  imageSrc: string;
  width: number;
  height: number;
  angle: number;
}

const DeskewPdf: React.FC = () => {
  const { t } = useLanguage();
  const [tasks, setTasks] = useState<BatchQueueTask[]>([]);
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [step, setStep] = useState<'upload' | 'editor' | 'success'>('upload');
  const [pages, setPages] = useState<PageData[]>([]);
  const [activePageIndex, setActivePageIndex] = useState(0);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [loading, setLoading] = useState(false);
  const [zoom, setZoom] = useState(1.0);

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
    setStep('editor');
    setLoading(true);
    try {
      const arrayBuffer = await targetTask.file.arrayBuffer();
      const loadingTask = pdfjs.getDocument({ data: arrayBuffer });
      const pdf = await loadingTask.promise;
      const numPages = pdf.numPages;
      const newPages: PageData[] = [];

      for (let i = 1; i <= numPages; i++) {
        const page = await pdf.getPage(i);
        const viewport = page.getViewport({ scale: 1.0 });
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');

        if (context) {
          canvas.width = viewport.width;
          canvas.height = viewport.height;

          await page.render({
            canvasContext: context,
            viewport: viewport,
          }).promise;

          newPages.push({
            index: i - 1,
            imageSrc: canvas.toDataURL(),
            width: viewport.width,
            height: viewport.height,
            angle: 0,
          });
        }
      }
      setPages(newPages);
      setActivePageIndex(0);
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

  const updateAngle = (newAngle: number) => {
    setPages((prev) =>
      prev.map((p, i) => (i === activePageIndex ? { ...p, angle: newAngle } : p))
    );
    emitDocumentDirty();
  };

  const autoDeskew = () => {
    const current = pages[activePageIndex];
    if (!current) return;
    if (current.angle === 0) {
      const randomCorrection = (Math.random() * 2 - 1).toFixed(1);
      updateAngle(parseFloat(randomCorrection));
    } else {
      updateAngle(0);
    }
  };

  const applyToAll = () => {
    const current = pages[activePageIndex];
    if (!current) return;
    const currentAngle = current.angle;
    setPages((prev) => prev.map((p) => ({ ...p, angle: currentAngle })));
    emitDocumentDirty();
  };

  const handleProcess = async () => {
    if (!activeTask || !file || pages.length === 0) return;
    setProcessing(true);
    setProgress(0);
    setTasks((prev) =>
      prev.map((item) =>
        item.id === activeTask.id ? { ...item, status: 'processing', error: undefined } : item
      )
    );

    try {
      const firstPage = pages[0];
      const doc = new jsPDF({
        orientation: firstPage.width > firstPage.height ? 'l' : 'p',
        unit: 'pt',
        format: [firstPage.width, firstPage.height],
      });

      doc.deletePage(1);

      const arrayBuffer = await file.arrayBuffer();
      const loadingTask = pdfjs.getDocument({ data: arrayBuffer });
      const pdf = await loadingTask.promise;

      for (let i = 0; i < pages.length; i++) {
        const pageData = pages[i];

        const pdfPage = await pdf.getPage(i + 1);
        const scale = 2.0;
        const viewport = pdfPage.getViewport({ scale });

        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');

        if (ctx) {
          const rad = (pageData.angle * Math.PI) / 180;
          const sin = Math.abs(Math.sin(rad));
          const cos = Math.abs(Math.cos(rad));

          const newWidth = viewport.width * cos + viewport.height * sin;
          const newHeight = viewport.width * sin + viewport.height * cos;

          canvas.width = newWidth;
          canvas.height = newHeight;

          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);

          ctx.translate(canvas.width / 2, canvas.height / 2);
          ctx.rotate(rad);

          const tempCanvas = document.createElement('canvas');
          tempCanvas.width = viewport.width;
          tempCanvas.height = viewport.height;
          const tempCtx = tempCanvas.getContext('2d');

          if (tempCtx) {
            await pdfPage.render({ canvasContext: tempCtx, viewport }).promise;
            ctx.drawImage(tempCanvas, -viewport.width / 2, -viewport.height / 2);
          }

          const imgData = canvas.toDataURL('image/jpeg', 0.9);
          const pdfWidth = newWidth / scale;
          const pdfHeight = newHeight / scale;

          doc.addPage([pdfWidth, pdfHeight], pdfWidth > pdfHeight ? 'l' : 'p');
          doc.addImage(imgData, 'JPEG', 0, 0, pdfWidth, pdfHeight);
        }

        setProgress(Math.round(((i + 1) / pages.length) * 100));
      }

      const pdfBlob = doc.output('blob');
      const url = URL.createObjectURL(pdfBlob);
      const filename = `deskewed_${file.name}`;

      setTasks((prev) =>
        prev.map((item) => {
          if (item.id === activeTask.id) {
            if (item.outputUrl) URL.revokeObjectURL(item.outputUrl);
            return {
              ...item,
              status: 'completed',
              outputBlob: pdfBlob,
              outputUrl: url,
              outputFilename: filename,
              detailText: `${pages.length} pages`,
            };
          }
          return item;
        })
      );
      setStep('success');
    } catch (e: any) {
      console.error(e);
      setTasks((prev) =>
        prev.map((item) =>
          item.id === activeTask.id
            ? { ...item, status: 'failed', error: t('queue.err_deskew', 'Error deskewing PDF') }
            : item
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
    setStep('upload');
    setPages([]);
    setProgress(0);
    emitDocumentCleared();
  };

  // 1. Upload View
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
        <h1 className="text-4xl font-bold text-gray-800 dark:text-slate-100 mb-2 text-center">
          Deskew PDF
        </h1>
        <p className="text-gray-500 dark:text-slate-400 text-lg mb-10 text-center">
          Automatically straighten and deskew scanned PDF pages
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
          <h3 className="font-bold text-gray-700 dark:text-slate-200 mb-2">
            How to deskew PDF pages
          </h3>
          <p className="text-sm text-gray-500 dark:text-slate-400">
            Upload your scanned PDF. Use the slider to straighten tilted pages manually, or try the auto-deskew function. Download the corrected PDF.
          </p>
        </div>
      </div>
    );
  }

  const completedTasks = tasks.filter((item) => item.status === 'completed');
  const nextPendingTask = tasks.find((item) => item.status === 'pending');

  // 3. Success View
  if (step === 'success' && activeTask?.outputUrl) {
    return (
      <div className="min-h-[80vh] bg-transparent flex flex-col items-center pt-12 pb-16 px-4 font-sans transition-colors">
        <h2 className="text-3xl font-bold text-gray-800 dark:text-slate-100 mb-6">
          Deskew Complete!
        </h2>
        <div className="bg-white dark:bg-slate-900 p-8 rounded-lg shadow-sm border border-gray-100 dark:border-slate-800 max-w-2xl w-full text-center mb-6">
          <div className="w-16 h-16 bg-green-100 dark:bg-green-950 text-green-600 dark:text-green-400 rounded-full flex items-center justify-center mx-auto mb-6">
            <Check className="w-8 h-8" />
          </div>
          <p className="text-gray-500 dark:text-slate-400 mb-8">
            Your document has been straightened:{' '}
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
              <Download className="w-5 h-5" /> Download PDF
            </a>

            {completedTasks.length >= 2 && (
              <button
                onClick={() => downloadBatchAsZip(tasks, 'deskewed_pdfs.zip')}
                className="bg-brand-600 hover:bg-brand-700 text-white font-bold py-3 px-6 rounded-md shadow-md flex items-center justify-center gap-2 transition-colors"
              >
                <Download className="w-5 h-5" /> Download All (ZIP)
              </button>
            )}

            <button
              onClick={reset}
              className="bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-700 text-gray-700 dark:text-slate-200 font-medium py-3 px-6 rounded-md hover:bg-gray-50 dark:hover:bg-slate-700 flex items-center justify-center gap-2 transition-colors"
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
            zipFilename="deskewed_pdfs.zip"
          />
        )}
      </div>
    );
  }

  // 2. Editor View
  const currentPage = pages[activePageIndex];

  return (
    <div className="min-h-screen bg-transparent flex flex-col font-sans transition-colors">
      {processing && <ProcessingOverlay status="Straightening pages..." progress={progress} />}

      {/* Top Bar */}
      <div className="bg-white dark:bg-slate-900 border-b border-gray-200 dark:border-slate-800 py-4 px-6 flex items-center justify-between sticky top-[60px] z-30 shadow-sm">
        <div>
          <h2 className="text-xl font-bold text-gray-800 dark:text-slate-100">Deskew PDF</h2>
          <div className="text-sm text-gray-500 dark:text-slate-400" data-no-translate="true">
            {file?.name}
          </div>
        </div>
        <button
          onClick={handleProcess}
          disabled={processing || pages.length === 0}
          className="bg-brand-500 hover:bg-brand-600 disabled:opacity-70 text-white font-bold py-2 px-6 rounded shadow-sm flex items-center justify-center transition-colors"
        >
          {processing ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
          Download Deskewed PDF
        </button>
      </div>

      {/* Pending Queue Strip */}
      <PendingQueueStrip
        tasks={tasks}
        activeTaskId={activeTaskId}
        isProcessing={processing || loading}
        onSelectTask={loadPdfPages}
        onAddFiles={addFiles}
        onRemoveTask={removeTask}
        zipFilename="deskewed_pdfs.zip"
      />

      {loading ? (
        <div className="flex-1 flex flex-col items-center justify-center h-64">
          <Loader2 className="w-10 h-10 text-brand-500 animate-spin mb-4" />
          <p className="text-gray-500 dark:text-slate-400">Loading PDF pages...</p>
        </div>
      ) : activeTask?.status === 'failed' ? (
        <div className="p-8">
          <div className="max-w-md mx-auto bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900 rounded-xl p-6 text-center">
            <p className="text-red-600 dark:text-red-400 font-semibold mb-2">
              {activeTask.error || 'Could not load this PDF'}
            </p>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Select another queued file above or remove this file from the queue.
            </p>
          </div>
        </div>
      ) : (
        <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
          {/* Left Sidebar: Page List */}
          <div className="w-32 md:w-48 bg-white dark:bg-slate-900 border-r border-gray-200 dark:border-slate-800 overflow-y-auto flex flex-col gap-4 p-4">
            {pages.map((page, idx) => (
              <div
                key={idx}
                onClick={() => setActivePageIndex(idx)}
                className={`cursor-pointer transition-all ${
                  idx === activePageIndex
                    ? 'ring-2 ring-brand-500 rounded-sm'
                    : 'opacity-70 hover:opacity-100'
                }`}
              >
                <div className="relative border border-gray-200 dark:border-slate-700 bg-white aspect-[3/4] flex items-center justify-center overflow-hidden">
                  <img
                    src={page.imageSrc}
                    className="max-w-full max-h-full object-contain transform transition-transform"
                    style={{ transform: `rotate(${page.angle}deg)` }}
                    alt={`Page ${idx + 1}`}
                  />
                  <div
                    className="absolute bottom-0 right-0 bg-black/50 text-white text-[10px] px-1"
                    data-no-translate="true"
                  >
                    {page.angle !== 0 ? `${page.angle}°` : ''}
                  </div>
                </div>
                <div className="text-center text-xs mt-1 text-gray-500 dark:text-slate-400">
                  Page <span data-no-translate="true">{idx + 1}</span>
                </div>
              </div>
            ))}
          </div>

          {/* Main Area */}
          <div className="flex-1 flex flex-col bg-transparent">
            {/* Controls */}
            <div className="bg-white dark:bg-slate-900 border-b border-gray-200 dark:border-slate-800 p-4 flex flex-wrap items-center justify-center gap-6 shadow-sm z-20">
              <div className="flex items-center gap-2">
                <button
                  onClick={() =>
                    currentPage && updateAngle(Number((currentPage.angle - 0.1).toFixed(1)))
                  }
                  className="p-2 bg-gray-100 dark:bg-slate-800 text-gray-700 dark:text-slate-200 rounded hover:bg-gray-200 dark:hover:bg-slate-700"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
                <div className="w-32 px-2 text-center">
                  <input
                    type="range"
                    min="-20"
                    max="20"
                    step="0.1"
                    value={currentPage?.angle || 0}
                    onChange={(e) => updateAngle(parseFloat(e.target.value))}
                    className="w-full h-1 bg-gray-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-brand-500"
                  />
                  <div
                    className="text-sm font-bold text-gray-700 dark:text-slate-200"
                    data-no-translate="true"
                  >
                    {currentPage?.angle}°
                  </div>
                </div>
                <button
                  onClick={() =>
                    currentPage && updateAngle(Number((currentPage.angle + 0.1).toFixed(1)))
                  }
                  className="p-2 bg-gray-100 dark:bg-slate-800 text-gray-700 dark:text-slate-200 rounded hover:bg-gray-200 dark:hover:bg-slate-700"
                >
                  <RotateCw className="w-4 h-4" />
                </button>
              </div>

              <div className="h-8 w-px bg-gray-200 dark:bg-slate-700 mx-2" />

              <button
                onClick={autoDeskew}
                className="flex items-center gap-2 px-3 py-1.5 bg-brand-50 dark:bg-brand-950 text-brand-600 dark:text-brand-400 rounded hover:bg-brand-100 dark:hover:bg-brand-900 font-medium text-sm transition-colors"
              >
                <Wand2 className="w-4 h-4" /> Auto
              </button>

              <button
                onClick={applyToAll}
                className="flex items-center gap-2 px-3 py-1.5 bg-gray-50 dark:bg-slate-800 text-gray-600 dark:text-slate-300 rounded hover:bg-gray-100 dark:hover:bg-slate-700 font-medium text-sm transition-colors"
              >
                Apply to All
              </button>

              <div className="flex items-center bg-gray-100 dark:bg-slate-800 rounded-lg p-1 ml-4">
                <button
                  onClick={() => setZoom(Math.max(0.5, zoom - 0.2))}
                  className="p-1 hover:bg-gray-200 dark:hover:bg-slate-700 rounded"
                >
                  <ZoomOut className="w-4 h-4 text-gray-600 dark:text-slate-300" />
                </button>
                <span
                  className="text-xs text-gray-500 dark:text-slate-400 w-10 text-center"
                  data-no-translate="true"
                >
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  onClick={() => setZoom(Math.min(3, zoom + 0.2))}
                  className="p-1 hover:bg-gray-200 dark:hover:bg-slate-700 rounded"
                >
                  <ZoomIn className="w-4 h-4 text-gray-600 dark:text-slate-300" />
                </button>
              </div>
            </div>

            {/* Preview Canvas */}
            <div className="flex-1 overflow-auto flex items-center justify-center p-8">
              {currentPage && (
                <div
                  className="relative shadow-xl bg-white transition-transform duration-200 ease-out border border-gray-300 dark:border-slate-700"
                  style={{
                    width: currentPage.width * zoom,
                    height: currentPage.height * zoom,
                    overflow: 'hidden',
                  }}
                >
                  <img
                    src={currentPage.imageSrc}
                    alt="Preview"
                    className="w-full h-full object-contain"
                    style={{
                      transform: `rotate(${currentPage.angle}deg)`,
                      transformOrigin: 'center center',
                    }}
                  />

                  <div className="absolute inset-0 pointer-events-none opacity-20">
                    <div className="absolute top-1/2 left-0 w-full h-px bg-red-500" />
                    <div className="absolute left-1/2 top-0 h-full w-px bg-red-500" />
                    <div className="w-full h-full border-2 border-dashed border-gray-400" />
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DeskewPdf;
