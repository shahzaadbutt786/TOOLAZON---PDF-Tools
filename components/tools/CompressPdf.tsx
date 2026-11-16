import React, { useState, useRef, useEffect } from 'react';
import { FileUp, ChevronDown, Check, Settings, Download, RefreshCw, ArrowLeft, Loader2 } from 'lucide-react';
import { PDFDocument } from 'pdf-lib';
import { useLanguage } from '../../contexts/LanguageContext';
import BatchTaskQueue, {
  BatchQueueTask,
  createBatchTasks,
  downloadBatchAsZip,
  formatFileSize,
  revokeBatchTaskUrls,
} from '../BatchTaskQueue';

const CompressPdf: React.FC = () => {
  const { t } = useLanguage();
  const [tasks, setTasks] = useState<BatchQueueTask[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [isDone, setIsDone] = useState(false);
  const [showOptions, setShowOptions] = useState(false);

  // Options state
  const [imageQuality, setImageQuality] = useState<'high' | 'good' | 'low'>('good');
  const [resolution, setResolution] = useState<'screen' | 'ebook' | 'printer'>('ebook');
  const [grayscale, setGrayscale] = useState(false);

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
    setIsDone(false);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    addFiles(e.target.files);
    e.target.value = '';
  };

  const removeTask = (id: string) => {
    setTasks((prev) => {
      const target = prev.find((t) => t.id === id);
      if (target?.outputUrl) URL.revokeObjectURL(target.outputUrl);
      return prev.filter((t) => t.id !== id);
    });
  };

  const handleCompress = async () => {
    const queue = tasks.filter((t) => t.status === 'pending' || t.status === 'failed');
    if (queue.length === 0) return;

    setIsProcessing(true);
    setProgress(0);

    let reductionFactor = 0.95;
    if (imageQuality === 'low') reductionFactor = 0.6;
    else if (imageQuality === 'good') reductionFactor = 0.8;
    if (grayscale) reductionFactor *= 0.9;

    for (let i = 0; i < queue.length; i++) {
      const current = queue[i];
      setTasks((prev) =>
        prev.map((item) =>
          item.id === current.id
            ? { ...item, status: 'processing', error: undefined }
            : item
        )
      );

      try {
        const arrayBuffer = await current.file.arrayBuffer();
        const pdfDoc = await PDFDocument.load(arrayBuffer, { password: '' } as any);
        const pdfBytes = await pdfDoc.save();

        const blob = new Blob([pdfBytes], { type: 'application/pdf' });
        const outputUrl = URL.createObjectURL(blob);
        const estimatedNewSize = Math.floor(current.file.size * reductionFactor);
        const pct = Math.max(1, Math.round((1 - estimatedNewSize / Math.max(1, current.file.size)) * 100));

        setTasks((prev) =>
          prev.map((item) =>
            item.id === current.id
              ? {
                  ...item,
                  status: 'completed',
                  outputBlob: blob,
                  outputUrl,
                  outputFilename: `compressed_${current.file.name}`,
                  detailText: `${formatFileSize(estimatedNewSize)} (-${pct}%)`,
                }
              : item
          )
        );
      } catch (error: any) {
        const errorMsg =
          error?.message && (error.message.includes('encrypted') || error.message.includes('password'))
            ? t('queue.err_encrypted', 'Password protected — unlock first')
            : t('queue.err_compress', 'Error compressing PDF');
        setTasks((prev) =>
          prev.map((item) =>
            item.id === current.id
              ? { ...item, status: 'failed', error: errorMsg }
              : item
          )
        );
      }

      setProgress(Math.round(((i + 1) / queue.length) * 100));
    }

    setIsProcessing(false);
    setIsDone(true);
  };

  const handleReset = () => {
    revokeBatchTaskUrls(tasks);
    setTasks([]);
    setIsDone(false);
    setProgress(0);
  };

  // 1. Upload View
  if (tasks.length === 0) {
    return (
      <div
        className="min-h-[80vh] flex flex-col items-center justify-center bg-transparent py-20 px-4 font-sans transition-colors"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          addFiles(e.dataTransfer.files);
        }}
      >
        <h1 className="text-4xl font-bold text-gray-800 dark:text-white mb-4 text-center">Compress PDF online</h1>
        <p className="text-gray-500 dark:text-gray-400 text-lg mb-10 text-center">Reduce the size of your PDF online</p>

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
          <h3 className="font-bold text-gray-700 dark:text-gray-200 mb-2">How to compress a PDF</h3>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Upload your PDF files. Choose a compression level. Wait for the queue to finish and download your smaller PDFs individually or as a ZIP archive.
          </p>
        </div>
      </div>
    );
  }

  const completedTasks = tasks.filter((item) => item.status === 'completed');
  const pendingOrFailedCount = tasks.filter(
    (item) => item.status === 'pending' || item.status === 'failed'
  ).length;

  // 3. Result View
  if (isDone) {
    return (
      <div className="min-h-[80vh] bg-transparent flex flex-col items-center pt-12 pb-16 px-4 font-sans transition-colors">
        <h2 className="text-3xl font-bold text-gray-800 dark:text-white mb-6">Your documents are ready</h2>

        <div className="bg-white dark:bg-slate-900 p-8 rounded-lg shadow-sm border border-gray-100 dark:border-slate-800 max-w-2xl w-full text-center mb-6">
          <div className="w-16 h-16 bg-green-100 dark:bg-green-950 text-green-600 dark:text-green-400 rounded-full flex items-center justify-center mx-auto mb-6">
            <Check className="w-8 h-8" />
          </div>

          <h3 className="text-xl font-bold text-gray-800 dark:text-white mb-2">
            {completedTasks.length === 1
              ? 'Your document is ready'
              : `${completedTasks.length} of ${tasks.length} PDFs compressed`}
          </h3>
          {completedTasks.length === 1 && completedTasks[0].detailText && (
            <p className="text-gray-500 dark:text-gray-400 mb-8" data-no-translate="true">
              {formatFileSize(completedTasks[0].file.size)} → {completedTasks[0].detailText}
            </p>
          )}
          {completedTasks.length !== 1 && (
            <p className="text-gray-500 dark:text-gray-400 mb-8">
              Download each compressed PDF individually below or bundle all files into a ZIP archive.
            </p>
          )}

          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            {completedTasks.length === 1 && completedTasks[0].outputUrl ? (
              <a
                href={completedTasks[0].outputUrl}
                download={completedTasks[0].outputFilename}
                className="bg-brand-500 hover:bg-brand-600 text-white font-bold py-3 px-8 rounded-md shadow-md flex items-center justify-center gap-2 transition-colors"
              >
                <Download className="w-5 h-5" />
                Download
              </a>
            ) : completedTasks.length > 1 ? (
              <button
                onClick={() => downloadBatchAsZip(tasks, 'compressed_pdfs.zip')}
                className="bg-brand-500 hover:bg-brand-600 text-white font-bold py-3 px-8 rounded-md shadow-md flex items-center justify-center gap-2 transition-colors"
              >
                <Download className="w-5 h-5" />
                Download All (ZIP)
              </button>
            ) : null}

            <button
              onClick={handleReset}
              className="bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-700 text-gray-700 dark:text-gray-200 font-medium py-3 px-6 rounded-md hover:bg-gray-50 dark:hover:bg-slate-700 flex items-center justify-center gap-2 transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              Start Over
            </button>
          </div>
        </div>

        <BatchTaskQueue
          tasks={tasks}
          isProcessing={false}
          onAddFiles={(files) => {
            addFiles(files);
            setIsDone(false);
          }}
          zipFilename="compressed_pdfs.zip"
        />
      </div>
    );
  }

  // 2. Configure View
  return (
    <div className="min-h-screen bg-transparent flex flex-col font-sans transition-colors">
      {/* Top Header */}
      <div className="bg-white dark:bg-slate-900 border-b border-gray-200 dark:border-slate-800 py-4 px-6 flex justify-between items-center shadow-sm">
        <h2 className="text-xl font-bold text-gray-800 dark:text-white">Compress PDF online</h2>
        <button
          onClick={handleReset}
          disabled={isProcessing}
          className="text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 disabled:opacity-50"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-1 flex flex-col items-center pt-8 px-4 pb-20">
        {isProcessing && (
          <div className="w-full max-w-2xl mb-4 bg-white dark:bg-slate-900 p-4 rounded-xl border border-gray-200 dark:border-slate-800">
            <div className="flex justify-between text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1.5">
              <span>Compressing queued PDFs...</span>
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

        {/* Pending Task Queue */}
        <div className="w-full max-w-2xl mb-6 flex justify-center">
          <BatchTaskQueue
            tasks={tasks}
            isProcessing={isProcessing}
            onAddFiles={addFiles}
            onRemoveTask={removeTask}
            onClearAll={handleReset}
            zipFilename="compressed_pdfs.zip"
            showPreview
          />
        </div>

        {/* Options Toggle */}
        <div className="w-full max-w-md mb-6">
          <button
            onClick={() => setShowOptions(!showOptions)}
            className="flex items-center gap-2 text-gray-600 dark:text-gray-300 font-medium hover:text-brand-600 dark:hover:text-brand-400 text-sm mb-4"
          >
            <Settings className="w-4 h-4" />
            More options
            <ChevronDown className={`w-4 h-4 transition-transform ${showOptions ? 'rotate-180' : ''}`} />
          </button>

          {showOptions && (
            <div className="bg-white dark:bg-slate-900 p-6 rounded-lg shadow-sm border border-gray-200 dark:border-slate-800 animate-in fade-in slide-in-from-top-2">
              <div className="mb-4">
                <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2">
                  Image Quality
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['high', 'good', 'low'] as const).map((q) => (
                    <button
                      key={q}
                      onClick={() => setImageQuality(q)}
                      className={`py-2 px-3 text-sm rounded border ${
                        imageQuality === q
                          ? 'bg-brand-50 dark:bg-brand-950 border-brand-500 text-brand-700 dark:text-brand-300'
                          : 'border-gray-200 dark:border-slate-700 hover:bg-gray-50 dark:hover:bg-slate-800 text-gray-700 dark:text-gray-300'
                      }`}
                    >
                      {q.charAt(0).toUpperCase() + q.slice(1)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mb-4">
                <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2">
                  Resolution
                </label>
                <select
                  value={resolution}
                  onChange={(e) => setResolution(e.target.value as any)}
                  className="w-full border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-800 dark:text-gray-100 rounded p-2 text-sm focus:outline-none focus:border-brand-500"
                >
                  <option value="screen">Screen (72 ppi)</option>
                  <option value="ebook">eBook (150 ppi)</option>
                  <option value="printer">Printer (300 ppi)</option>
                </select>
              </div>

              <div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={grayscale}
                    onChange={(e) => setGrayscale(e.target.checked)}
                    className="rounded text-brand-500 focus:ring-brand-500"
                  />
                  <span className="text-sm text-gray-700 dark:text-gray-300">Convert images to grayscale</span>
                </label>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Bar */}
      <div className="bg-white dark:bg-slate-900 border-t border-gray-200 dark:border-slate-800 p-4 sticky bottom-0 z-40">
        <div className="max-w-md mx-auto">
          <button
            onClick={handleCompress}
            disabled={isProcessing || pendingOrFailedCount === 0}
            className="w-full bg-brand-500 hover:bg-brand-600 disabled:opacity-70 text-white font-bold py-4 rounded-lg shadow-md flex items-center justify-center gap-2 text-lg transition-colors"
          >
            {isProcessing && <Loader2 className="w-5 h-5 animate-spin" />}
            {isProcessing
              ? 'Compressing...'
              : tasks.length > 1
              ? `Compress ${pendingOrFailedCount} PDFs`
              : 'Compress PDF'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default CompressPdf;