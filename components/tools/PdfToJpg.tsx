
import React, { useState, useRef, useEffect } from 'react';
import {
  FileUp,
  ChevronDown,
  Check,
  Loader2,
  Download,
  RefreshCw,
  Image as ImageIcon,
  Settings,
  ArrowRight,
  Zap,
  Monitor,
  Printer,
} from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import JSZip from 'jszip';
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

type ImageFormat = 'image/jpeg' | 'image/png';
type QualityPreset = 'standard' | 'high' | 'ultra';

const PdfToJpg: React.FC = () => {
  const { t } = useLanguage();
  const [tasks, setTasks] = useState<BatchQueueTask[]>([]);
  const [step, setStep] = useState<'upload' | 'options' | 'success'>('upload');
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);

  // Options
  const [format, setFormat] = useState<ImageFormat>('image/jpeg');
  const [quality, setQuality] = useState<QualityPreset>('high');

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
  };

  const getScale = () => {
    switch (quality) {
      case 'standard':
        return 1.33;
      case 'high':
        return 2.08;
      case 'ultra':
        return 4.16;
      default:
        return 2.08;
    }
  };

  const convertSinglePdfToImages = async (
    file: File,
    onPageProgress: (frac: number) => void
  ): Promise<{ blob: Blob; filename: string; detailText: string }> => {
    const arrayBuffer = await file.arrayBuffer();
    const loadingTask = pdfjs.getDocument({ data: arrayBuffer });
    const pdf = await loadingTask.promise;
    const numPages = pdf.numPages;
    const scale = getScale();
    const ext = format === 'image/jpeg' ? 'jpg' : 'png';
    const baseName = file.name.replace(/\.pdf$/i, '');

    if (numPages === 1) {
      const page = await pdf.getPage(1);
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Canvas unavailable');

      canvas.width = viewport.width;
      canvas.height = viewport.height;
      await page.render({ canvasContext: context, viewport }).promise;

      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('Encoding failed'))),
          format,
          format === 'image/jpeg' ? 0.92 : undefined
        );
      });
      onPageProgress(1);
      return {
        blob,
        filename: `${baseName}.${ext}`,
        detailText: `1 ${ext.toUpperCase()}`,
      };
    }

    const zip = new JSZip();
    for (let i = 1; i <= numPages; i++) {
      const page = await pdf.getPage(i);
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      const context = canvas.getContext('2d');

      if (context) {
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        await page.render({ canvasContext: context, viewport }).promise;

        const pageBlob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, format, format === 'image/jpeg' ? 0.92 : undefined)
        );
        if (pageBlob) {
          zip.file(`${baseName}_page_${i}.${ext}`, pageBlob);
        }
      }
      onPageProgress(i / numPages);
    }

    const zipBlob = await zip.generateAsync({ type: 'blob' });
    return {
      blob: zipBlob,
      filename: `${baseName}_images.zip`,
      detailText: `${numPages} ${ext.toUpperCase()}s (ZIP)`,
    };
  };

  const convertBatch = async () => {
    const queue = tasks.filter((item) => item.status === 'pending' || item.status === 'failed');
    if (queue.length === 0) return;

    setProcessing(true);
    setProgress(0);

    for (let i = 0; i < queue.length; i++) {
      const current = queue[i];
      setTasks((prev) =>
        prev.map((item) =>
          item.id === current.id ? { ...item, status: 'processing', error: undefined } : item
        )
      );

      try {
        const { blob, filename, detailText } = await convertSinglePdfToImages(
          current.file,
          (pageFrac) => {
            setProgress(Math.round(((i + pageFrac) / queue.length) * 100));
          }
        );
        const outputUrl = URL.createObjectURL(blob);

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
            : t('queue.err_convert', 'Failed to render PDF pages');
        setTasks((prev) =>
          prev.map((item) =>
            item.id === current.id ? { ...item, status: 'failed', error: errorMsg } : item
          )
        );
      }

      setProgress(Math.round(((i + 1) / queue.length) * 100));
    }

    setProcessing(false);
    setStep('success');
  };

  const reset = () => {
    revokeBatchTaskUrls(tasks);
    setTasks([]);
    setStep('upload');
    setProgress(0);
    setQuality('high');
    setFormat('image/jpeg');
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
        <h1 className="text-4xl font-black text-gray-800 dark:text-slate-100 mb-2 text-center tracking-tight">
          PDF to JPG
        </h1>
        <p className="text-gray-500 dark:text-slate-400 text-lg mb-10 text-center font-medium">
          Extract high-quality images from your PDF pages
        </p>

        <div className="w-full max-w-xl">
          <button
            onClick={() => fileInputRef.current?.click()}
            className="w-full bg-brand-500 hover:bg-brand-600 text-white font-black py-7 rounded-[2rem] shadow-2xl shadow-brand-200 dark:shadow-none transition-all flex items-center justify-center gap-4 text-2xl group active:scale-[0.98]"
          >
            <FileUp className="w-8 h-8 group-hover:-translate-y-1 transition-transform" />
            Upload PDF files
            <ChevronDown className="w-5 h-5 ml-2 opacity-50" />
          </button>
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            accept=".pdf"
            multiple
            className="hidden"
          />
          <p className="text-xs text-center text-gray-400 dark:text-slate-500 mt-6 font-semibold uppercase tracking-widest">
            Select one or multiple PDF files • Works in your browser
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
        <h2 className="text-3xl font-black text-gray-800 dark:text-slate-100 mb-6 tracking-tight">
          Conversion Settings
        </h2>

        <div className="w-full max-w-4xl mb-8">
          {processing && (
            <div className="mb-4 bg-white dark:bg-slate-900 p-4 rounded-xl border border-gray-200 dark:border-slate-800">
              <div className="flex justify-between text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1.5">
                <span>Rendering PDF pages...</span>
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
            zipFilename="pdf_images_batch.zip"
            maxWidthClass="max-w-4xl"
            showPreview
          />
        </div>

        <div className="max-w-4xl w-full grid grid-cols-1 md:grid-cols-2 gap-8 mb-12">
          {/* Format Section */}
          <div className="bg-white dark:bg-slate-900 p-8 rounded-[2rem] shadow-sm border border-gray-100 dark:border-slate-800">
            <h3 className="text-sm font-black text-gray-400 dark:text-slate-500 uppercase tracking-widest mb-6 flex items-center gap-2">
              <ImageIcon className="w-4 h-4" /> Image Format
            </h3>
            <div className="grid grid-cols-2 gap-4">
              <button
                onClick={() => setFormat('image/jpeg')}
                className={`p-4 rounded-2xl border-2 transition-all text-center flex flex-col items-center gap-2 ${
                  format === 'image/jpeg'
                    ? 'border-brand-500 bg-brand-50 dark:bg-brand-950 text-brand-700 dark:text-brand-300'
                    : 'border-gray-100 dark:border-slate-800 bg-gray-50 dark:bg-slate-800 text-gray-500 dark:text-slate-400 hover:border-gray-200 dark:hover:border-slate-700'
                }`}
              >
                <span className="text-lg font-black italic">JPG</span>
                <span className="text-[10px] uppercase font-bold opacity-60">Photo Optimized</span>
              </button>
              <button
                onClick={() => setFormat('image/png')}
                className={`p-4 rounded-2xl border-2 transition-all text-center flex flex-col items-center gap-2 ${
                  format === 'image/png'
                    ? 'border-brand-500 bg-brand-50 dark:bg-brand-950 text-brand-700 dark:text-brand-300'
                    : 'border-gray-100 dark:border-slate-800 bg-gray-50 dark:bg-slate-800 text-gray-500 dark:text-slate-400 hover:border-gray-200 dark:hover:border-slate-700'
                }`}
              >
                <span className="text-lg font-black italic">PNG</span>
                <span className="text-[10px] uppercase font-bold opacity-60">Lossless Quality</span>
              </button>
            </div>
          </div>

          {/* Quality Section */}
          <div className="bg-white dark:bg-slate-900 p-8 rounded-[2rem] shadow-sm border border-gray-100 dark:border-slate-800">
            <h3 className="text-sm font-black text-gray-400 dark:text-slate-500 uppercase tracking-widest mb-6 flex items-center gap-2">
              <Settings className="w-4 h-4" /> Resolution (DPI)
            </h3>
            <div className="grid grid-cols-3 gap-3">
              <button
                onClick={() => setQuality('standard')}
                className={`p-3 rounded-2xl border-2 transition-all text-center flex flex-col items-center gap-1 ${
                  quality === 'standard'
                    ? 'border-brand-500 bg-brand-50 dark:bg-brand-950 text-brand-700 dark:text-brand-300'
                    : 'border-gray-100 dark:border-slate-800 bg-gray-50 dark:bg-slate-800 text-gray-500 dark:text-slate-400 hover:border-gray-200 dark:hover:border-slate-700'
                }`}
              >
                <Monitor className="w-5 h-5 mb-1" />
                <span className="text-xs font-black" data-no-translate="true">96</span>
                <span className="text-[8px] uppercase font-bold opacity-50">Web</span>
              </button>
              <button
                onClick={() => setQuality('high')}
                className={`p-3 rounded-2xl border-2 transition-all text-center flex flex-col items-center gap-1 ${
                  quality === 'high'
                    ? 'border-brand-500 bg-brand-50 dark:bg-brand-950 text-brand-700 dark:text-brand-300'
                    : 'border-gray-100 dark:border-slate-800 bg-gray-50 dark:bg-slate-800 text-gray-500 dark:text-slate-400 hover:border-gray-200 dark:hover:border-slate-700'
                }`}
              >
                <Zap className="w-5 h-5 mb-1" />
                <span className="text-xs font-black" data-no-translate="true">150</span>
                <span className="text-[8px] uppercase font-bold opacity-50">High</span>
              </button>
              <button
                onClick={() => setQuality('ultra')}
                className={`p-3 rounded-2xl border-2 transition-all text-center flex flex-col items-center gap-1 ${
                  quality === 'ultra'
                    ? 'border-brand-500 bg-brand-50 dark:bg-brand-950 text-brand-700 dark:text-brand-300'
                    : 'border-gray-100 dark:border-slate-800 bg-gray-50 dark:bg-slate-800 text-gray-500 dark:text-slate-400 hover:border-gray-200 dark:hover:border-slate-700'
                }`}
              >
                <Printer className="w-5 h-5 mb-1" />
                <span className="text-xs font-black" data-no-translate="true">300</span>
                <span className="text-[8px] uppercase font-bold opacity-50">Ultra</span>
              </button>
            </div>
          </div>
        </div>

        <div className="w-full max-w-md">
          <button
            onClick={convertBatch}
            disabled={processing || pendingOrFailedCount === 0}
            className="w-full bg-brand-500 hover:bg-brand-600 text-white font-black py-5 rounded-2xl shadow-xl shadow-brand-100 dark:shadow-none text-xl flex items-center justify-center gap-3 transition-all active:scale-95 disabled:opacity-70"
          >
            {processing ? <Loader2 className="w-6 h-6 animate-spin" /> : null}
            {processing
              ? 'Converting...'
              : tasks.length > 1
              ? `Convert ${pendingOrFailedCount} PDFs to Images`
              : 'Convert to Images'}
            {!processing && <ArrowRight className="w-6 h-6" />}
          </button>
          <button
            onClick={reset}
            disabled={processing}
            className="w-full mt-6 text-gray-400 dark:text-slate-500 hover:text-gray-600 dark:hover:text-slate-300 font-bold text-sm transition-colors uppercase tracking-widest disabled:opacity-50"
          >
            Cancel
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[80vh] bg-transparent flex flex-col items-center pt-12 pb-16 px-4 font-sans transition-colors">
      <h2 className="text-3xl font-black text-gray-800 dark:text-slate-100 mb-8 tracking-tight">
        Images are Ready!
      </h2>
      <div className="bg-white dark:bg-slate-900 p-10 rounded-[2.5rem] shadow-[0_32px_64px_-12px_rgba(0,0,0,0.08)] dark:shadow-none border border-gray-100 dark:border-slate-800 max-w-2xl w-full text-center mb-6">
        <div className="w-20 h-20 bg-green-100 dark:bg-green-950 text-green-600 dark:text-green-400 rounded-full flex items-center justify-center mx-auto mb-6">
          <Check className="w-10 h-10" />
        </div>
        <h3 className="text-2xl font-black text-gray-800 dark:text-slate-100 mb-3">Success!</h3>
        <p className="text-gray-500 dark:text-slate-400 text-base mb-8 font-medium">
          {completedTasks.length === 1
            ? 'Your PDF pages have been converted to high-quality images.'
            : `${completedTasks.length} of ${tasks.length} PDF files converted into image downloads.`}
        </p>
        <div className="flex flex-col sm:flex-row gap-4 justify-center">
          {completedTasks.length === 1 && completedTasks[0].outputUrl ? (
            <a
              href={completedTasks[0].outputUrl}
              download={completedTasks[0].outputFilename}
              className="bg-brand-500 hover:bg-brand-600 text-white font-black py-4 px-10 rounded-2xl shadow-xl shadow-brand-100 dark:shadow-none flex items-center justify-center gap-3 text-lg transition-all transform hover:-translate-y-0.5"
            >
              <Download className="w-5 h-5" /> Download Now
            </a>
          ) : completedTasks.length > 1 ? (
            <button
              onClick={() => downloadBatchAsZip(tasks, 'pdf_images_batch.zip')}
              className="bg-brand-500 hover:bg-brand-600 text-white font-black py-4 px-10 rounded-2xl shadow-xl shadow-brand-100 dark:shadow-none flex items-center justify-center gap-3 text-lg transition-all transform hover:-translate-y-0.5"
            >
              <Download className="w-5 h-5" /> Download All (ZIP)
            </button>
          ) : null}

          <button
            onClick={reset}
            className="bg-white dark:bg-slate-800 border-2 border-gray-100 dark:border-slate-700 text-gray-500 dark:text-slate-300 font-black py-4 px-8 rounded-2xl hover:bg-gray-50 dark:hover:bg-slate-700 transition-all flex items-center justify-center gap-3"
          >
            <RefreshCw className="w-5 h-5" /> Start Over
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
        zipFilename="pdf_images_batch.zip"
      />
    </div>
  );
};

export default PdfToJpg;
