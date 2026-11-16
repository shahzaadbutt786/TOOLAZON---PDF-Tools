import React, { useState, useRef, useEffect } from 'react';
import { Wand2, Download, Check, Loader2, RefreshCw, ChevronDown, Image as ImageIcon } from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import { jsPDF } from 'jspdf';
import { useLanguage } from '../../contexts/LanguageContext';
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

const GrayscalePdf: React.FC = () => {
  const { t } = useLanguage();
  const [tasks, setTasks] = useState<BatchQueueTask[]>([]);
  const [step, setStep] = useState<'upload' | 'options' | 'success'>('upload');
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);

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

  const convertToGrayscaleBatch = async () => {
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
        const loadingTask = pdfjs.getDocument({ data: arrayBuffer });
        const pdf = await loadingTask.promise;
        const numPages = pdf.numPages;

        const doc = new jsPDF('p', 'pt', 'a4');

        for (let i = 1; i <= numPages; i++) {
          const page = await pdf.getPage(i);
          const viewport = page.getViewport({ scale: 2.0 });
          const canvas = document.createElement('canvas');
          const context = canvas.getContext('2d');

          if (context) {
            canvas.width = viewport.width;
            canvas.height = viewport.height;
            await page.render({ canvasContext: context, viewport }).promise;

            const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
            const data = imageData.data;
            for (let j = 0; j < data.length; j += 4) {
              const avg = data[j] * 0.299 + data[j + 1] * 0.587 + data[j + 2] * 0.114;
              data[j] = avg;
              data[j + 1] = avg;
              data[j + 2] = avg;
            }
            context.putImageData(imageData, 0, 0);

            const imgData = canvas.toDataURL('image/jpeg', 0.85);
            const pageWidth = doc.internal.pageSize.getWidth();
            const pageHeight = doc.internal.pageSize.getHeight();

            if (i > 1) doc.addPage();
            doc.addImage(imgData, 'JPEG', 0, 0, pageWidth, pageHeight);
          }

          const fileFraction = i / numPages;
          setProgress(Math.round(((tIdx + fileFraction) / queue.length) * 100));
        }

        const pdfBlob = doc.output('blob');
        const outputUrl = URL.createObjectURL(pdfBlob);

        setTasks((prev) =>
          prev.map((item) =>
            item.id === current.id
              ? {
                  ...item,
                  status: 'completed',
                  outputBlob: pdfBlob,
                  outputUrl,
                  outputFilename: `grayscale_${current.file.name}`,
                }
              : item
          )
        );
      } catch (e: any) {
        setTasks((prev) =>
          prev.map((item) =>
            item.id === current.id
              ? {
                  ...item,
                  status: 'failed',
                  error: t('queue.err_grayscale', 'Error converting PDF to grayscale'),
                }
              : item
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
        <h1 className="text-4xl font-bold text-gray-800 dark:text-white mb-2 text-center">Grayscale PDF</h1>
        <p className="text-gray-500 dark:text-gray-400 text-lg mb-10 text-center">
          Make a PDF text and images grayscale. Black and white PDF.
        </p>

        <div className="w-full max-w-xl">
          <button
            onClick={() => fileInputRef.current?.click()}
            className="w-full bg-brand-500 hover:bg-brand-600 text-white font-bold py-6 rounded-lg shadow-md transition-all flex items-center justify-center gap-3 text-xl group"
          >
            <Wand2 className="w-8 h-8 group-hover:-translate-y-1 transition-transform" />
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
        <h2 className="text-3xl font-bold text-gray-800 dark:text-white mb-6">Grayscale PDF</h2>

        <div className="w-full max-w-2xl mb-6">
          {processing && (
            <div className="mb-4 bg-white dark:bg-slate-900 p-4 rounded-xl border border-gray-200 dark:border-slate-800">
              <div className="flex justify-between text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1.5">
                <span>Converting to Grayscale...</span>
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
            zipFilename="grayscale_pdfs.zip"
            showPreview
          />
        </div>

        <div className="bg-white dark:bg-slate-900 p-8 rounded-lg shadow-sm border border-gray-100 dark:border-slate-800 max-w-lg w-full text-center">
          <div className="mb-8">
            <div className="flex justify-center mb-6">
              <div className="relative">
                <div className="w-32 h-40 bg-gradient-to-br from-blue-500 to-purple-600 rounded shadow-lg transform -rotate-6"></div>
                <div className="absolute top-0 left-0 w-32 h-40 bg-gray-400 dark:bg-slate-600 rounded shadow-lg transform translate-x-4 translate-y-4 flex items-center justify-center">
                  <ImageIcon className="w-12 h-12 text-white/50" />
                </div>
              </div>
            </div>
            <p className="text-gray-600 dark:text-gray-300 text-sm">
              Every page will be converted to grayscale, reducing color ink consumption when printing.
            </p>
          </div>

          <button
            onClick={convertToGrayscaleBatch}
            disabled={processing || pendingOrFailedCount === 0}
            className="w-full bg-brand-500 hover:bg-brand-600 text-white font-bold py-4 rounded-lg shadow-md flex items-center justify-center gap-2 text-lg transition-colors disabled:opacity-70"
          >
            {processing ? <Loader2 className="w-5 h-5 animate-spin" /> : <Wand2 className="w-5 h-5" />}
            {processing
              ? 'Converting...'
              : tasks.length > 1
              ? `Convert ${pendingOrFailedCount} PDFs`
              : 'Start Grayscale'}
          </button>
          <button
            onClick={reset}
            disabled={processing}
            className="mt-4 text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 text-sm hover:underline disabled:opacity-50"
          >
            Choose different files
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[80vh] bg-transparent flex flex-col items-center pt-12 pb-16 px-4 font-sans transition-colors">
      <h2 className="text-3xl font-bold text-gray-800 dark:text-white mb-6">Your documents are ready</h2>

      <div className="bg-white dark:bg-slate-900 p-8 rounded-lg shadow-sm border border-gray-100 dark:border-slate-800 max-w-2xl w-full text-center mb-6">
        <div className="w-16 h-16 bg-green-100 dark:bg-green-950 text-green-600 dark:text-green-400 rounded-full flex items-center justify-center mx-auto mb-6">
          <Check className="w-8 h-8" />
        </div>
        <p className="text-gray-500 dark:text-gray-400 mb-8">
          {completedTasks.length === 1
            ? 'PDF converted to grayscale successfully.'
            : `${completedTasks.length} of ${tasks.length} PDFs converted to grayscale successfully.`}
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
              onClick={() => downloadBatchAsZip(tasks, 'grayscale_pdfs.zip')}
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

      <BatchTaskQueue
        tasks={tasks}
        isProcessing={false}
        onAddFiles={(files) => {
          addFiles(files);
          setStep('options');
        }}
        zipFilename="grayscale_pdfs.zip"
      />
    </div>
  );
};

export default GrayscalePdf;