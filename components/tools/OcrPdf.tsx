import React, { useState, useRef, useEffect } from 'react';
import { FileUp, ChevronDown, Loader2, Download, RefreshCw, FileSearch, Copy, Check } from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import Tesseract from 'tesseract.js';
import { useLanguage } from '../../contexts/LanguageContext';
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

const OcrPdf: React.FC = () => {
  const { t } = useLanguage();
  const [tasks, setTasks] = useState<BatchQueueTask[]>([]);
  const [extractedTexts, setExtractedTexts] = useState<Record<string, string>>({});
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [step, setStep] = useState<'upload' | 'options' | 'success'>('upload');
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState('');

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
      const target = prev.find((item) => item.id === id);
      if (target?.outputUrl) URL.revokeObjectURL(target.outputUrl);
      const next = prev.filter((item) => item.id !== id);
      if (next.length === 0) setStep('upload');
      return next;
    });
    setExtractedTexts((prev) => {
      const copy = { ...prev };
      delete copy[id];
      return copy;
    });
    if (selectedTaskId === id) setSelectedTaskId(null);
  };

  const processSingleOcr = async (
    file: File,
    onProgress: (frac: number, statusMsg: string) => void
  ): Promise<{ text: string; blob: Blob; filename: string; detailText: string }> => {
    const arrayBuffer = await file.arrayBuffer();
    const loadingTask = pdfjs.getDocument({ data: arrayBuffer });
    const pdf = await loadingTask.promise;
    const numPages = pdf.numPages;
    let fullText = '';

    for (let i = 1; i <= numPages; i++) {
      onProgress((i - 1) / numPages, `Scanning ${file.name} — Page ${i} of ${numPages}...`);

      const page = await pdf.getPage(i);
      const viewport = page.getViewport({ scale: 2.0 });
      const canvas = document.createElement('canvas');
      const context = canvas.getContext('2d');

      if (context) {
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        await page.render({ canvasContext: context, viewport }).promise;

        const {
          data: { text },
        } = await Tesseract.recognize(canvas.toDataURL(), 'eng', {
          logger: (m) => {
            if (m.status === 'recognizing text') {
              const frac = (i - 1 + m.progress) / numPages;
              onProgress(frac, `Scanning ${file.name} — Page ${i} of ${numPages}...`);
            }
          },
        });

        fullText += `--- Page ${i} ---\n\n${text}\n\n`;
      }
    }

    const blob = new Blob([fullText], { type: 'text/plain' });
    const baseName = file.name.replace(/\.pdf$/i, '');
    return {
      text: fullText,
      blob,
      filename: `${baseName}_ocr.txt`,
      detailText: `${numPages} ${numPages === 1 ? 'page' : 'pages'} scanned`,
    };
  };

  const processOcrBatch = async () => {
    const queue = tasks.filter((item) => item.status === 'pending' || item.status === 'failed');
    if (queue.length === 0) return;

    setProcessing(true);
    setProgress(0);
    setStatus('');

    let firstCompletedId: string | null = selectedTaskId;

    for (let i = 0; i < queue.length; i++) {
      const current = queue[i];
      setTasks((prev) =>
        prev.map((item) =>
          item.id === current.id ? { ...item, status: 'processing', error: undefined } : item
        )
      );

      try {
        const { text, blob, filename, detailText } = await processSingleOcr(
          current.file,
          (fileFrac, statusMsg) => {
            setStatus(statusMsg);
            setProgress(Math.round(((i + fileFrac) / queue.length) * 100));
          }
        );
        const outputUrl = URL.createObjectURL(blob);

        if (!firstCompletedId) firstCompletedId = current.id;

        setExtractedTexts((prev) => ({ ...prev, [current.id]: text }));
        setTasks((prev) =>
          prev.map((item) =>
            item.id === current.id
              ? {
                  ...item,
                  status: 'completed',
                  outputBlob: blob,
                  outputUrl,
                  outputFilename: filename,
                  detailText,
                }
              : item
          )
        );
      } catch (e: any) {
        const errorMsg =
          e?.message && (e.message.includes('password') || e.message.includes('encrypted'))
            ? t('queue.err_encrypted', 'Password protected — unlock first')
            : t('queue.err_ocr', 'OCR scan failed');
        setTasks((prev) =>
          prev.map((item) =>
            item.id === current.id ? { ...item, status: 'failed', error: errorMsg } : item
          )
        );
      }

      setProgress(Math.round(((i + 1) / queue.length) * 100));
    }

    if (firstCompletedId) setSelectedTaskId(firstCompletedId);
    setProcessing(false);
    setStep('success');
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const reset = () => {
    revokeBatchTaskUrls(tasks);
    setTasks([]);
    setExtractedTexts({});
    setSelectedTaskId(null);
    setStep('upload');
    setProgress(0);
    setStatus('');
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
          {t('tool.ocr.title')}
        </h1>
        <p className="text-gray-500 dark:text-gray-400 text-lg mb-10 text-center">
          {t('tool.ocr.desc')}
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
      </div>
    );
  }

  const completedTasks = tasks.filter((item) => item.status === 'completed');
  const pendingOrFailedCount = tasks.filter(
    (item) => item.status === 'pending' || item.status === 'failed'
  ).length;

  if (step === 'options') {
    return (
      <div className="min-h-[80vh] bg-transparent flex flex-col items-center pt-10 pb-16 px-4 font-sans transition-colors">
        <h2 className="text-3xl font-bold text-gray-800 dark:text-white mb-6">
          {t('tool.ocr.title')}
        </h2>

        <div className="w-full max-w-2xl mb-6">
          {processing && (
            <div className="mb-4 bg-white dark:bg-slate-900 p-4 rounded-xl border border-gray-200 dark:border-slate-800">
              <div className="flex justify-between text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1.5">
                <span data-no-translate="true">{status || 'Running OCR...'}</span>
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
            zipFilename="ocr_text_files.zip"
            showPreview
          />
        </div>

        <div className="bg-white dark:bg-slate-900 p-8 rounded-lg shadow-sm border border-gray-100 dark:border-slate-800 max-w-lg w-full text-center">
          <div className="mb-8">
            <FileSearch className="w-16 h-16 text-brand-500 mx-auto mb-4" />
            <p className="text-gray-600 dark:text-gray-300">
              Recognize and extract text from scanned documents.
            </p>
          </div>

          <button
            onClick={processOcrBatch}
            disabled={processing || pendingOrFailedCount === 0}
            className="w-full bg-brand-500 hover:bg-brand-600 text-white font-bold py-4 rounded-lg shadow-md flex items-center justify-center gap-2 text-lg transition-colors disabled:opacity-70"
          >
            {processing ? <Loader2 className="w-5 h-5 animate-spin" /> : null}
            {processing
              ? 'Scanning...'
              : tasks.length > 1
              ? `Start OCR on ${pendingOrFailedCount} PDFs`
              : 'Start OCR'}
          </button>
          <button
            onClick={reset}
            disabled={processing}
            className="mt-4 text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 text-sm hover:underline disabled:opacity-50"
          >
            Cancel
          </button>
        </div>
      </div>
    );
  }

  const activeTask =
    completedTasks.find((item) => item.id === selectedTaskId) || completedTasks[0];
  const activeText = activeTask ? extractedTexts[activeTask.id] || '' : '';

  return (
    <div className="min-h-[80vh] bg-transparent flex flex-col items-center pt-12 pb-16 px-4 font-sans transition-colors">
      <h2 className="text-3xl font-bold text-gray-800 dark:text-white mb-6">OCR Completed</h2>

      {completedTasks.length > 0 && (
        <div className="bg-white dark:bg-slate-900 p-8 rounded-lg shadow-sm border border-gray-100 dark:border-slate-800 max-w-4xl w-full mb-6">
          {completedTasks.length > 1 && (
            <div className="flex flex-wrap gap-2 mb-4 pb-4 border-b border-gray-100 dark:border-slate-800">
              {completedTasks.map((task) => (
                <button
                  key={task.id}
                  onClick={() => setSelectedTaskId(task.id)}
                  data-no-translate="true"
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    activeTask?.id === task.id
                      ? 'bg-brand-500 text-white'
                      : 'bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {task.file.name}
                </button>
              ))}
            </div>
          )}

          <div className="flex justify-between items-center mb-4">
            <h3 className="font-bold text-gray-700 dark:text-gray-200">
              Extracted Text{' '}
              {activeTask && (
                <span className="text-xs font-normal text-gray-400" data-no-translate="true">
                  ({activeTask.file.name})
                </span>
              )}
            </h3>
            <button
              onClick={() => copyToClipboard(activeText)}
              className="text-brand-500 hover:text-brand-600 dark:text-brand-400 text-sm font-medium flex items-center gap-1"
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>

          <div
            data-no-translate="true"
            className="bg-gray-50 dark:bg-slate-800 p-4 rounded border border-gray-200 dark:border-slate-700 max-h-[360px] overflow-y-auto mb-6 font-mono text-sm whitespace-pre-wrap text-gray-700 dark:text-gray-200"
          >
            {activeText}
          </div>

          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            {completedTasks.length === 1 && completedTasks[0].outputUrl ? (
              <a
                href={completedTasks[0].outputUrl}
                download={completedTasks[0].outputFilename}
                className="bg-brand-500 hover:bg-brand-600 text-white font-bold py-3 px-8 rounded-md shadow-md flex items-center justify-center gap-2 transition-colors"
              >
                <Download className="w-5 h-5" /> Download Text File
              </a>
            ) : completedTasks.length > 1 ? (
              <button
                onClick={() => downloadBatchAsZip(tasks, 'ocr_text_files.zip')}
                className="bg-brand-500 hover:bg-brand-600 text-white font-bold py-3 px-8 rounded-md shadow-md flex items-center justify-center gap-2 transition-colors"
              >
                <Download className="w-5 h-5" /> Download All (ZIP)
              </button>
            ) : null}

            <button
              onClick={reset}
              className="bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-700 text-gray-700 dark:text-gray-200 font-medium py-3 px-6 rounded-md hover:bg-gray-50 dark:hover:bg-slate-700 flex items-center justify-center gap-2 transition-colors"
            >
              <RefreshCw className="w-4 h-4" /> Start Over
            </button>
          </div>
        </div>
      )}

      <BatchTaskQueue
        tasks={tasks}
        isProcessing={false}
        onAddFiles={(files) => {
          addFiles(files);
          setStep('options');
        }}
        zipFilename="ocr_text_files.zip"
        maxWidthClass="max-w-4xl"
      />
    </div>
  );
};

export default OcrPdf;