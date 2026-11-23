import React, { useState, useRef, useEffect } from 'react';
import {
  FileUp,
  ChevronDown,
  Check,
  Loader2,
  Download,
  RefreshCw,
  Trash2,
  RotateCw,
  Plus,
  GripVertical,
  ArrowRight,
} from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import { PDFDocument, degrees } from 'pdf-lib';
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

interface PageItem {
  id: string;
  originalIndex: number; // -1 for blank pages
  imageSrc: string; // Data URL for preview
  rotation: number; // Current visual rotation (0, 90, 180, 270)
}

const OrganizePdf: React.FC = () => {
  const { t } = useLanguage();
  const [tasks, setTasks] = useState<BatchQueueTask[]>([]);
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [step, setStep] = useState<'upload' | 'editor' | 'success'>('upload');
  const [loading, setLoading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [pages, setPages] = useState<PageItem[]>([]);

  // Drag and Drop State
  const [draggedItemIndex, setDraggedItemIndex] = useState<number | null>(null);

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
    setLoading(true);
    setStep('editor');
    try {
      const arrayBuffer = await targetTask.file.arrayBuffer();
      const loadingTask = pdfjs.getDocument({ data: arrayBuffer });
      const pdf = await loadingTask.promise;
      const numPages = pdf.numPages;
      const newPages: PageItem[] = [];

      const limit = Math.min(numPages, 100);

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
            id: `p-${i}-${Math.random()}`,
            originalIndex: i - 1,
            imageSrc: canvas.toDataURL(),
            rotation: 0,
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

  // --- ACTIONS ---

  const rotatePage = (index: number) => {
    const newPages = [...pages];
    newPages[index].rotation = (newPages[index].rotation + 90) % 360;
    setPages(newPages);
    emitDocumentDirty();
  };

  const deletePage = (index: number) => {
    const newPages = [...pages];
    newPages.splice(index, 1);
    setPages(newPages);
    emitDocumentDirty();
  };

  const insertBlankPage = (index: number) => {
    const canvas = document.createElement('canvas');
    canvas.width = 150;
    canvas.height = 200;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = 'white';
      ctx.fillRect(0, 0, 150, 200);
      ctx.strokeStyle = '#eee';
      ctx.strokeRect(0, 0, 150, 200);

      const newPage: PageItem = {
        id: `blank-${Math.random()}`,
        originalIndex: -1,
        imageSrc: canvas.toDataURL(),
        rotation: 0,
      };

      const newPages = [...pages];
      newPages.splice(index, 0, newPage);
      setPages(newPages);
      emitDocumentDirty();
    }
  };

  // --- DRAG AND DROP ---

  const onDragStart = (e: React.DragEvent, index: number) => {
    setDraggedItemIndex(index);
    e.dataTransfer.effectAllowed = 'move';
  };

  const onDragOver = (e: React.DragEvent, _index: number) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  };

  const onDrop = (e: React.DragEvent, dropIndex: number) => {
    e.preventDefault();
    if (draggedItemIndex === null || draggedItemIndex === dropIndex) return;

    const newPages = [...pages];
    const [draggedItem] = newPages.splice(draggedItemIndex, 1);
    newPages.splice(dropIndex, 0, draggedItem);

    setPages(newPages);
    setDraggedItemIndex(null);
    emitDocumentDirty();
  };

  const handleSave = async () => {
    if (!activeTask || !file || pages.length === 0) return;

    setProcessing(true);
    setTasks((prev) =>
      prev.map((item) =>
        item.id === activeTask.id ? { ...item, status: 'processing', error: undefined } : item
      )
    );

    try {
      const arrayBuffer = await file.arrayBuffer();
      const srcDoc = await PDFDocument.load(arrayBuffer, { password: '' } as any);
      const newDoc = await PDFDocument.create();

      for (const pageItem of pages) {
        let page;
        if (pageItem.originalIndex === -1) {
          page = newDoc.addPage([595, 842]);
        } else {
          const [copiedPage] = await newDoc.copyPages(srcDoc, [pageItem.originalIndex]);
          page = newDoc.addPage(copiedPage);
        }

        const currentRotation = page.getRotation().angle;
        page.setRotation(degrees(currentRotation + pageItem.rotation));
      }

      const pdfBytes = await newDoc.save();
      const blob = new Blob([pdfBytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const filename = `organized_${file.name}`;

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
              detailText: `${pages.length} pages`,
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
          : t('queue.err_save', 'Failed to organize PDF');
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
    setStep('upload');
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
          Organize PDF
        </h1>
        <p className="text-gray-500 dark:text-gray-400 text-lg mb-10 text-center">
          Sort, add and delete PDF pages
        </p>

        <div className="w-full max-w-xl">
          <button
            data-tour="organize-upload"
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
            PDF organized successfully for{' '}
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
                onClick={() => downloadBatchAsZip(tasks, 'organized_pdfs.zip')}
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
            zipFilename="organized_pdfs.zip"
          />
        )}
      </div>
    );
  }

  // Editor View
  return (
    <div className="min-h-screen bg-transparent flex flex-col font-sans transition-colors">
      {/* Top Bar */}
      <div className="bg-white dark:bg-slate-900 border-b border-gray-200 dark:border-slate-800 py-4 px-6 flex items-center justify-between sticky top-[60px] z-30 shadow-sm">
        <div>
          <h2 className="text-xl font-bold text-gray-800 dark:text-white">Organize PDF pages</h2>
          <div className="text-sm text-gray-500 dark:text-gray-400" data-no-translate="true">
            {file?.name}
          </div>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => insertBlankPage(pages.length)}
            className="bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-700 text-gray-700 dark:text-gray-200 px-4 py-2 rounded shadow-sm hover:bg-gray-50 dark:hover:bg-slate-700 flex items-center gap-2"
          >
            <Plus className="w-4 h-4" /> Blank Page
          </button>
          <button
            data-tour="organize-save"
            onClick={handleSave}
            disabled={processing || pages.length === 0}
            className="bg-brand-500 hover:bg-brand-600 disabled:opacity-70 text-white font-bold py-2 px-6 rounded shadow-sm flex items-center justify-center transition-colors"
          >
            {processing ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
            Save
          </button>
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
        zipFilename="organized_pdfs.zip"
      />

      <div className="flex-1 overflow-y-auto p-8">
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
          <div data-tour="organize-grid" className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-6 max-w-7xl mx-auto">
            {pages.map((page, index) => (
              <div
                key={page.id}
                draggable
                onDragStart={(e) => onDragStart(e, index)}
                onDragOver={(e) => onDragOver(e, index)}
                onDrop={(e) => onDrop(e, index)}
                className={`
                  relative group bg-white dark:bg-slate-900 p-2 rounded shadow-sm border-2 cursor-grab active:cursor-grabbing transition-all
                  ${
                    draggedItemIndex === index
                      ? 'opacity-50 border-brand-300'
                      : 'border-transparent hover:border-gray-300 dark:hover:border-slate-700 hover:shadow-md'
                  }
                `}
              >
                <div className="relative aspect-[3/4] bg-gray-50 dark:bg-slate-800 mb-2 overflow-hidden rounded-sm flex items-center justify-center">
                  <img
                    src={page.imageSrc}
                    alt={`Page ${index + 1}`}
                    className="max-w-full max-h-full object-contain pointer-events-none select-none"
                    style={{ transform: `rotate(${page.rotation}deg)` }}
                  />
                  {page.originalIndex === -1 && (
                    <span className="absolute text-gray-300 dark:text-slate-500 text-xs font-bold">
                      BLANK
                    </span>
                  )}

                  <div className="absolute inset-0 bg-black/5 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    <GripVertical className="text-white w-8 h-8 drop-shadow-md" />
                  </div>
                </div>

                <div className="flex items-center justify-between px-1">
                  <span
                    className="text-xs font-medium text-gray-500 dark:text-gray-400"
                    data-no-translate="true"
                  >
                    {index + 1}
                  </span>
                  <div className="flex gap-1">
                    <button
                      onClick={() => rotatePage(index)}
                      className="p-1 text-gray-400 hover:text-brand-600 dark:hover:text-brand-400 hover:bg-gray-100 dark:hover:bg-slate-800 rounded"
                      title="Rotate"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => deletePage(index)}
                      className="p-1 text-gray-400 hover:text-red-500 hover:bg-gray-100 dark:hover:bg-slate-800 rounded"
                      title="Delete"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}

            {/* Add Page Button at End */}
            <button
              onClick={() => insertBlankPage(pages.length)}
              className="aspect-[3/4] border-2 border-dashed border-gray-300 dark:border-slate-700 rounded flex flex-col items-center justify-center text-gray-400 dark:text-gray-500 hover:border-brand-400 hover:text-brand-500 hover:bg-white dark:hover:bg-slate-900 transition-colors"
            >
              <Plus className="w-8 h-8 mb-2" />
              <span className="text-xs font-medium">Add Blank Page</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default OrganizePdf;