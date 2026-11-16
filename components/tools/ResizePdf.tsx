import React, { useState, useRef, useEffect } from 'react';
import { FileUp, ChevronDown, Check, Loader2, Download, RefreshCw, Move, Maximize, LayoutTemplate } from 'lucide-react';
import { PDFDocument } from 'pdf-lib';
import { useLanguage } from '../../contexts/LanguageContext';
import BatchTaskQueue, {
  BatchQueueTask,
  createBatchTasks,
  downloadBatchAsZip,
  revokeBatchTaskUrls,
} from '../BatchTaskQueue';

type PageSizeKey = 'original' | 'a4' | 'letter' | 'legal' | 'a3' | 'a5' | 'custom';

interface PageDimensions {
  width: number;
  height: number;
}

const INCH = 72;

const SIZES: Record<string, PageDimensions> = {
  a4: { width: 595.28, height: 841.89 },
  letter: { width: 612, height: 792 },
  legal: { width: 612, height: 1008 },
  a3: { width: 841.89, height: 1190.55 },
  a5: { width: 419.53, height: 595.28 },
};

const ResizePdf: React.FC = () => {
  const { t } = useLanguage();
  const [tasks, setTasks] = useState<BatchQueueTask[]>([]);
  const [step, setStep] = useState<'upload' | 'options' | 'success'>('upload');
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);

  // Settings
  const [pageSize, setPageSize] = useState<PageSizeKey>('original');
  const [orientation, setOrientation] = useState<'auto' | 'portrait' | 'landscape'>('auto');
  const [margins, setMargins] = useState({ top: 0, bottom: 0, left: 0, right: 0 });
  const [scaleContent, setScaleContent] = useState(true);
  const [customDims, setCustomDims] = useState({ width: 8.5, height: 11 });

  const fileInputRef = useRef<HTMLInputElement>(null);
  const tasksRef = useRef<BatchQueueTask[]>(tasks);
  tasksRef.current = tasks;

  useEffect(() => {
    return () => revokeBatchTaskUrls(tasksRef.current);
  }, []);

  const addFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const newTasks = createBatchTasks(fileList);
    if (newTasks.length === 0) return;
    setTasks((prev) => [...prev, ...newTasks]);
    setStep('options');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    addFiles(e.target.files);
    e.target.value = '';
  };

  const removeTask = (id: string) => {
    setTasks((prev) => {
      const target = prev.find((t) => t.id === id);
      if (target?.outputUrl) URL.revokeObjectURL(target.outputUrl);
      const next = prev.filter((t) => t.id !== id);
      if (next.length === 0) setStep('upload');
      return next;
    });
  };

  const handleResize = async () => {
    const queue = tasks.filter((t) => t.status === 'pending' || t.status === 'failed');
    if (queue.length === 0) return;

    setProcessing(true);
    setProgress(0);

    for (let tIdx = 0; tIdx < queue.length; tIdx++) {
      const current = queue[tIdx];
      setTasks((prev) =>
        prev.map((item) =>
          item.id === current.id
            ? { ...item, status: 'processing', error: undefined }
            : item
        )
      );

      try {
        const arrayBuffer = await current.file.arrayBuffer();
        const srcDoc = await PDFDocument.load(arrayBuffer, { password: '' } as any);
        const newDoc = await PDFDocument.create();

        const pages = srcDoc.getPages();
        const embeddedPages = await newDoc.embedPages(pages);

        for (let i = 0; i < pages.length; i++) {
          const srcPage = pages[i];
          const embeddedPage = embeddedPages[i];
          const srcWidth = srcPage.getSize().width;
          const srcHeight = srcPage.getSize().height;

          let targetW: number;
          let targetH: number;
          if (pageSize === 'original') {
            targetW = srcWidth;
            targetH = srcHeight;
          } else if (pageSize === 'custom') {
            targetW = customDims.width * INCH;
            targetH = customDims.height * INCH;
          } else {
            targetW = SIZES[pageSize].width;
            targetH = SIZES[pageSize].height;
          }

          if (orientation === 'landscape' && targetW < targetH) {
            [targetW, targetH] = [targetH, targetW];
          } else if (orientation === 'portrait' && targetW > targetH) {
            [targetW, targetH] = [targetH, targetW];
          }

          const page = newDoc.addPage([targetW, targetH]);

          const marginT = margins.top * INCH;
          const marginB = margins.bottom * INCH;
          const marginL = margins.left * INCH;
          const marginR = margins.right * INCH;

          const availW = targetW - marginL - marginR;
          const availH = targetH - marginT - marginB;

          let scale = 1;
          if (scaleContent) {
            const scaleW = availW / srcWidth;
            const scaleH = availH / srcHeight;
            scale = Math.min(scaleW, scaleH);
          }

          const scaledW = srcWidth * scale;
          const scaledH = srcHeight * scale;

          const x = marginL + (availW - scaledW) / 2;
          const y = marginB + (availH - scaledH) / 2;

          page.drawPage(embeddedPage, {
            x,
            y,
            width: scaledW,
            height: scaledH,
          });

          const fileFrac = (i + 1) / Math.max(1, pages.length);
          setProgress(Math.round(((tIdx + fileFrac) / queue.length) * 100));
        }

        const pdfBytes = await newDoc.save();
        const blob = new Blob([pdfBytes], { type: 'application/pdf' });
        const outputUrl = URL.createObjectURL(blob);

        setTasks((prev) =>
          prev.map((item) =>
            item.id === current.id
              ? {
                  ...item,
                  status: 'completed',
                  outputBlob: blob,
                  outputUrl,
                  outputFilename: `resized_${current.file.name}`,
                }
              : item
          )
        );
      } catch (e: any) {
        const msg =
          e?.message && (e.message.includes('encrypted') || e.message.includes('password'))
            ? t('queue.err_encrypted', 'Password protected — unlock first')
            : t('queue.err_resize', 'Error resizing PDF');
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

  const reset = () => {
    revokeBatchTaskUrls(tasks);
    setTasks([]);
    setStep('upload');
    setMargins({ top: 0, bottom: 0, left: 0, right: 0 });
    setProgress(0);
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
        <h1 className="text-4xl font-bold text-gray-800 dark:text-slate-100 mb-2 text-center">Resize PDF</h1>
        <p className="text-gray-500 dark:text-slate-400 text-lg mb-10 text-center">
          Add page margins, padding, or change page size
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
          <p className="text-xs text-center text-gray-400 dark:text-slate-500 mt-4">
            Select one or multiple PDF files, or drag and drop them here
          </p>
        </div>
      </div>
    );
  }

  const completedTasks = tasks.filter((item) => item.status === 'completed');
  const pendingOrFailedCount = tasks.filter(
    (item) => item.status === 'pending' || item.status === 'failed'
  ).length;

  if (step === 'options') {
    return (
      <div className="min-h-[80vh] bg-transparent flex flex-col items-center pt-10 pb-12 px-4 font-sans transition-colors">
        <h2 className="text-3xl font-bold text-gray-800 dark:text-slate-100 mb-6">Resize PDF</h2>

        <div className="w-full max-w-5xl mb-6">
          {processing && (
            <div className="mb-4 bg-white dark:bg-slate-900 p-4 rounded-xl border border-gray-200 dark:border-slate-800">
              <div className="flex justify-between text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1.5">
                <span>Resizing PDF queue...</span>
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

          <BatchTaskQueue
            tasks={tasks}
            isProcessing={processing}
            onAddFiles={addFiles}
            onRemoveTask={removeTask}
            onClearAll={reset}
            maxWidthClass="max-w-5xl"
            zipFilename="resized_pdfs.zip"
            showPreview
          />
        </div>

        <div className="flex flex-col md:flex-row gap-8 w-full max-w-5xl">
          {/* Left Controls */}
          <div className="w-full md:w-1/3 space-y-6">
            <div className="bg-white dark:bg-slate-900 p-6 rounded-xl shadow-sm border border-gray-100 dark:border-slate-800">
              <h3 className="text-xs font-bold text-gray-400 dark:text-slate-500 uppercase tracking-widest mb-4 flex items-center gap-2">
                <Maximize className="w-4 h-4" /> Page Size
              </h3>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-slate-300 mb-1">
                    Target Size
                  </label>
                  <select
                    value={pageSize}
                    onChange={(e) => setPageSize(e.target.value as PageSizeKey)}
                    className="w-full border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-800 dark:text-slate-100 rounded p-2 text-sm focus:outline-none focus:ring-1 focus:ring-brand-500"
                  >
                    <option value="original">Keep Original Size</option>
                    <option value="a4">A4</option>
                    <option value="letter">Letter (US)</option>
                    <option value="legal">Legal</option>
                    <option value="a3">A3</option>
                    <option value="a5">A5</option>
                    <option value="custom">Custom Size</option>
                  </select>
                </div>

                {pageSize === 'custom' && (
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs text-gray-500 dark:text-slate-400">Width (inch)</label>
                      <input
                        type="number"
                        value={customDims.width}
                        onChange={(e) => setCustomDims({ ...customDims, width: parseFloat(e.target.value) })}
                        className="w-full border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-800 dark:text-slate-100 rounded p-2 text-sm focus:outline-none focus:ring-1 focus:ring-brand-500"
                        step="0.1"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-gray-500 dark:text-slate-400">Height (inch)</label>
                      <input
                        type="number"
                        value={customDims.height}
                        onChange={(e) => setCustomDims({ ...customDims, height: parseFloat(e.target.value) })}
                        className="w-full border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-800 dark:text-slate-100 rounded p-2 text-sm focus:outline-none focus:ring-1 focus:ring-brand-500"
                        step="0.1"
                      />
                    </div>
                  </div>
                )}

                {pageSize !== 'original' && pageSize !== 'custom' && (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-slate-300 mb-1">
                      Orientation
                    </label>
                    <div className="flex bg-gray-100 dark:bg-slate-800 p-1 rounded-lg">
                      <button
                        onClick={() => setOrientation('auto')}
                        className={`flex-1 py-1.5 text-xs font-medium rounded ${
                          orientation === 'auto'
                            ? 'bg-white dark:bg-slate-700 shadow text-brand-600 dark:text-brand-400'
                            : 'text-gray-500 dark:text-slate-400'
                        }`}
                      >
                        Auto
                      </button>
                      <button
                        onClick={() => setOrientation('portrait')}
                        className={`flex-1 py-1.5 text-xs font-medium rounded ${
                          orientation === 'portrait'
                            ? 'bg-white dark:bg-slate-700 shadow text-brand-600 dark:text-brand-400'
                            : 'text-gray-500 dark:text-slate-400'
                        }`}
                      >
                        Portrait
                      </button>
                      <button
                        onClick={() => setOrientation('landscape')}
                        className={`flex-1 py-1.5 text-xs font-medium rounded ${
                          orientation === 'landscape'
                            ? 'bg-white dark:bg-slate-700 shadow text-brand-600 dark:text-brand-400'
                            : 'text-gray-500 dark:text-slate-400'
                        }`}
                      >
                        Landscape
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-6 rounded-xl shadow-sm border border-gray-100 dark:border-slate-800">
              <h3 className="text-xs font-bold text-gray-400 dark:text-slate-500 uppercase tracking-widest mb-4 flex items-center gap-2">
                <LayoutTemplate className="w-4 h-4" /> Margins (Inches)
              </h3>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-xs text-gray-500 dark:text-slate-400">Top</label>
                  <input
                    type="number"
                    value={margins.top}
                    onChange={(e) => setMargins({ ...margins, top: parseFloat(e.target.value) })}
                    className="w-full border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-800 dark:text-slate-100 rounded p-2 text-sm focus:outline-none focus:ring-1 focus:ring-brand-500"
                    step="0.1"
                    min="0"
                  />
                </div>
                <div>
                  <label className="text-xs text-gray-500 dark:text-slate-400">Bottom</label>
                  <input
                    type="number"
                    value={margins.bottom}
                    onChange={(e) => setMargins({ ...margins, bottom: parseFloat(e.target.value) })}
                    className="w-full border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-800 dark:text-slate-100 rounded p-2 text-sm focus:outline-none focus:ring-1 focus:ring-brand-500"
                    step="0.1"
                    min="0"
                  />
                </div>
                <div>
                  <label className="text-xs text-gray-500 dark:text-slate-400">Left</label>
                  <input
                    type="number"
                    value={margins.left}
                    onChange={(e) => setMargins({ ...margins, left: parseFloat(e.target.value) })}
                    className="w-full border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-800 dark:text-slate-100 rounded p-2 text-sm focus:outline-none focus:ring-1 focus:ring-brand-500"
                    step="0.1"
                    min="0"
                  />
                </div>
                <div>
                  <label className="text-xs text-gray-500 dark:text-slate-400">Right</label>
                  <input
                    type="number"
                    value={margins.right}
                    onChange={(e) => setMargins({ ...margins, right: parseFloat(e.target.value) })}
                    className="w-full border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-800 dark:text-slate-100 rounded p-2 text-sm focus:outline-none focus:ring-1 focus:ring-brand-500"
                    step="0.1"
                    min="0"
                  />
                </div>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-6 rounded-xl shadow-sm border border-gray-100 dark:border-slate-800">
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={scaleContent}
                  onChange={(e) => setScaleContent(e.target.checked)}
                  className="mt-1 rounded text-brand-500 focus:ring-brand-500"
                />
                <div>
                  <span className="block text-sm font-medium text-gray-700 dark:text-slate-200">
                    Scale content to fit
                  </span>
                  <span className="block text-xs text-gray-500 dark:text-slate-400 mt-1">
                    If unchecked, content will remain at original size and be centered.
                  </span>
                </div>
              </label>
            </div>

            <button
              onClick={handleResize}
              disabled={processing || pendingOrFailedCount === 0}
              className="w-full bg-brand-500 hover:bg-brand-600 text-white font-bold py-4 rounded-lg shadow-md flex items-center justify-center gap-2 text-lg transition-colors disabled:opacity-70"
            >
              {processing ? <Loader2 className="w-5 h-5 animate-spin" /> : <Move className="w-5 h-5" />}
              {processing
                ? 'Resizing...'
                : tasks.length > 1
                ? `Resize ${pendingOrFailedCount} PDFs`
                : 'Resize PDF'}
            </button>
          </div>

          {/* Right Preview Visualization */}
          <div className="flex-1 bg-gray-200 dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-xl p-8 flex items-center justify-center min-h-[400px]">
            <div
              className="relative bg-white shadow-xl transition-all duration-300"
              style={{
                width: '300px',
                height: '400px',
                position: 'relative',
              }}
            >
              <div
                className="absolute inset-0 border-dashed border-gray-300"
                style={{
                  top: `${Math.min(45, margins.top * 20)}%`,
                  bottom: `${Math.min(45, margins.bottom * 20)}%`,
                  left: `${Math.min(45, margins.left * 20)}%`,
                  right: `${Math.min(45, margins.right * 20)}%`,
                  backgroundColor: '#f8fafc',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <div className="text-center p-4">
                  <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">
                    Content Area
                  </p>
                  <div className="w-16 h-1 bg-gray-200 mx-auto mb-1"></div>
                  <div className="w-24 h-1 bg-gray-200 mx-auto mb-1"></div>
                  <div className="w-20 h-1 bg-gray-200 mx-auto"></div>
                </div>
              </div>

              <div className="absolute -top-6 left-0 right-0 text-center text-xs font-medium text-gray-500 dark:text-slate-400">
                {pageSize === 'original' ? 'Original Size' : pageSize.toUpperCase()}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[80vh] bg-transparent flex flex-col items-center pt-12 pb-16 px-4 font-sans transition-colors">
      <h2 className="text-3xl font-bold text-gray-800 dark:text-slate-100 mb-6">
        {completedTasks.length === 1 ? 'Your document is ready' : 'Your documents are ready'}
      </h2>
      <div className="bg-white dark:bg-slate-900 p-8 rounded-lg shadow-sm border border-gray-100 dark:border-slate-800 max-w-2xl w-full text-center mb-6">
        <div className="w-16 h-16 bg-green-100 dark:bg-green-950 text-green-600 dark:text-green-400 rounded-full flex items-center justify-center mx-auto mb-6">
          <Check className="w-8 h-8" />
        </div>
        <p className="text-gray-500 dark:text-slate-400 mb-8">
          {completedTasks.length === 1
            ? 'PDF resized successfully.'
            : `${completedTasks.length} of ${tasks.length} PDF files resized successfully.`}
        </p>
        <div className="flex flex-col sm:flex-row gap-4 justify-center">
          {completedTasks.length === 1 && completedTasks[0].outputUrl ? (
            <a
              href={completedTasks[0].outputUrl}
              download={completedTasks[0].outputFilename}
              className="bg-brand-500 hover:bg-brand-600 text-white font-bold py-3 px-8 rounded-md shadow-md flex items-center justify-center gap-2 transition-colors"
            >
              <Download className="w-5 h-5" /> Download PDF
            </a>
          ) : completedTasks.length > 1 ? (
            <button
              onClick={() => downloadBatchAsZip(tasks, 'resized_pdfs.zip')}
              className="bg-brand-500 hover:bg-brand-600 text-white font-bold py-3 px-8 rounded-md shadow-md flex items-center justify-center gap-2 transition-colors"
            >
              <Download className="w-5 h-5" /> Download All (ZIP)
            </button>
          ) : null}
          <button
            onClick={reset}
            className="bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-700 text-gray-700 dark:text-slate-200 font-medium py-3 px-6 rounded-md hover:bg-gray-50 dark:hover:bg-slate-700 flex items-center justify-center gap-2 transition-colors"
          >
            <RefreshCw className="w-4 h-4" /> Start Over
          </button>
        </div>
      </div>

      <BatchTaskQueue
        tasks={tasks}
        isProcessing={false}
        onAddFiles={(files) => {
          addFiles(files);
          setStep('options');
        }}
        zipFilename="resized_pdfs.zip"
      />
    </div>
  );
};

export default ResizePdf;
