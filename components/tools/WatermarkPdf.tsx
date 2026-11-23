import React, { useState, useRef, useEffect } from 'react';
import {
  Download,
  Check,
  Loader2,
  Stamp,
  RefreshCw,
  Type,
  ImageIcon,
  Plus,
  ArrowLeft,
} from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import { PDFDocument, rgb, degrees, StandardFonts } from 'pdf-lib';
import { useLanguage } from '../../contexts/LanguageContext';
import { emitDocumentCleared, emitDocumentDirty } from '../../contexts/UnsavedChangesContext';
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

interface WatermarkConfig {
  type: 'text' | 'image';
  text: string;
  imageSrc: string | null;
  opacity: number;
  rotation: number;
  fontSize: number;
  color: string;
  fontFamily: string;
}

const WatermarkPdf: React.FC = () => {
  const { t } = useLanguage();

  const [tasks, setTasks] = useState<BatchQueueTask[]>([]);
  const [step, setStep] = useState<'upload' | 'editor' | 'success'>('upload');
  const [loading, setLoading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);

  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [pageSize, setPageSize] = useState<{ width: number; height: number } | null>(null);
  const [config, setConfig] = useState<WatermarkConfig>({
    type: 'text',
    text: 'CONFIDENTIAL',
    imageSrc: null,
    opacity: 0.3,
    rotation: -45,
    fontSize: 60,
    color: '#ff0000',
    fontFamily: 'Helvetica',
  });

  const fileInputRef = useRef<HTMLInputElement>(null);
  const watermarkImageInputRef = useRef<HTMLInputElement>(null);
  const tasksRef = useRef<BatchQueueTask[]>(tasks);
  tasksRef.current = tasks;
  const configInitializedRef = useRef(false);

  useEffect(() => {
    if (!configInitializedRef.current) {
      configInitializedRef.current = true;
      return;
    }
    if (tasks.length > 0 && step === 'editor') {
      emitDocumentDirty();
    }
  }, [config]);

  useEffect(() => {
    return () => revokeBatchTaskUrls(tasksRef.current);
  }, []);

  const loadPreview = async (file: File) => {
    setLoading(true);
    try {
      const arrayBuffer = await file.arrayBuffer();
      const loadingTask = pdfjs.getDocument({ data: arrayBuffer });
      const pdf = await loadingTask.promise;
      const page = await pdf.getPage(1);

      const viewport = page.getViewport({ scale: 1.0 });
      setPageSize({ width: viewport.width, height: viewport.height });

      const canvas = document.createElement('canvas');
      const context = canvas.getContext('2d');
      if (context) {
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        await page.render({ canvasContext: context, viewport }).promise;
        setPreviewImage(canvas.toDataURL());
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const addFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const newTasks = createBatchTasks(fileList);
    if (newTasks.length === 0) return;
    const hadNoFiles = tasks.length === 0;
    setTasks((prev) => [...prev, ...newTasks]);
    setStep('editor');
    if (hadNoFiles) {
      await loadPreview(newTasks[0].file);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    await addFiles(e.target.files);
    e.target.value = '';
  };

  const removeTask = (id: string) => {
    const removingFirst = tasks[0]?.id === id;
    setTasks((prev) => {
      const target = prev.find((t) => t.id === id);
      if (target?.outputUrl) URL.revokeObjectURL(target.outputUrl);
      const next = prev.filter((t) => t.id !== id);
      if (next.length === 0) {
        setStep('upload');
        setPreviewImage(null);
      } else if (removingFirst) {
        loadPreview(next[0].file);
      }
      return next;
    });
  };

  const handleWatermarkImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const reader = new FileReader();
      reader.onload = (event) => {
        if (event.target?.result) {
          setConfig({ ...config, type: 'image', imageSrc: event.target.result as string });
        }
      };
      reader.readAsDataURL(e.target.files[0]);
    }
  };

  const hexToRgb = (hex: string) => {
    const r = parseInt(hex.slice(1, 3), 16) / 255;
    const g = parseInt(hex.slice(3, 5), 16) / 255;
    const b = parseInt(hex.slice(5, 7), 16) / 255;
    return { r, g, b };
  };

  const handleApply = async () => {
    const queue = tasks.filter((t) => t.status === 'pending' || t.status === 'failed');
    if (queue.length === 0) return;

    setProcessing(true);
    setProgress(0);

    let imgBytes: ArrayBuffer | null = null;
    const isPng = Boolean(config.imageSrc?.includes('png'));
    if (config.type === 'image' && config.imageSrc) {
      imgBytes = await fetch(config.imageSrc).then((res) => res.arrayBuffer());
    }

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
        const pages = pdfDoc.getPages();

        const helvetica = await pdfDoc.embedFont(StandardFonts.Helvetica);
        const times = await pdfDoc.embedFont(StandardFonts.TimesRoman);
        const courier = await pdfDoc.embedFont(StandardFonts.Courier);
        const fontMap: any = { Helvetica: helvetica, 'Times New Roman': times, 'Courier New': courier };
        const font = fontMap[config.fontFamily] || helvetica;

        let watermarkImage: any = null;
        if (imgBytes) {
          watermarkImage = isPng ? await pdfDoc.embedPng(imgBytes) : await pdfDoc.embedJpg(imgBytes);
        }

        for (const page of pages) {
          const { width, height } = page.getSize();
          if (config.type === 'text') {
            const textWidth = font.widthOfTextAtSize(config.text, config.fontSize);
            const { r, g, b } = hexToRgb(config.color);
            page.drawText(config.text, {
              x: (width - textWidth) / 2,
              y: height / 2,
              size: config.fontSize,
              font,
              color: rgb(r, g, b),
              opacity: config.opacity,
              rotate: degrees(config.rotation),
            });
          } else if (watermarkImage) {
            const dims = watermarkImage.scale(0.5);
            page.drawImage(watermarkImage, {
              x: (width - dims.width) / 2,
              y: (height - dims.height) / 2,
              width: dims.width,
              height: dims.height,
              opacity: config.opacity,
              rotate: degrees(config.rotation),
            });
          }
        }

        const pdfBytes = await pdfDoc.save();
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
                  outputFilename: `watermarked_${current.file.name}`,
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
                  error: e?.message || t('queue.err_watermark', 'Error applying watermark'),
                }
              : item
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
    setPreviewImage(null);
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
        <h1 className="text-4xl font-bold text-gray-800 dark:text-slate-100 mb-2 text-center">Watermark PDF</h1>
        <p className="text-gray-500 dark:text-slate-400 text-lg mb-10 text-center">
          Add text or image watermark to your PDF documents
        </p>

        <div className="w-full max-w-xl">
          <button
            onClick={() => fileInputRef.current?.click()}
            className="w-full bg-brand-500 hover:bg-brand-600 text-white font-bold py-6 rounded-lg shadow-md transition-all flex items-center justify-center gap-3 text-xl group"
          >
            <Stamp className="w-8 h-8 group-hover:-translate-y-1 transition-transform" />
            Upload PDF files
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

  if (step === 'success') {
    return (
      <div className="min-h-[80vh] bg-transparent flex flex-col items-center pt-16 pb-16 px-4 font-sans transition-colors">
        <h2 className="text-3xl font-bold text-gray-800 dark:text-slate-100 mb-6">Watermark applied!</h2>
        <div className="bg-white dark:bg-slate-900 p-8 rounded-lg shadow-sm border border-gray-100 dark:border-slate-800 max-w-2xl w-full text-center mb-6">
          <div className="w-16 h-16 bg-green-100 dark:bg-green-950 text-green-600 dark:text-green-400 rounded-full flex items-center justify-center mx-auto mb-6">
            <Check className="w-8 h-8" />
          </div>
          <p className="text-gray-500 dark:text-slate-400 mb-8">
            {completedTasks.length === 1
              ? 'Your document is ready for download.'
              : `${completedTasks.length} of ${tasks.length} documents watermarked successfully.`}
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
                onClick={() => downloadBatchAsZip(tasks, 'watermarked_pdfs.zip')}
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
            setStep('editor');
          }}
          zipFilename="watermarked_pdfs.zip"
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-transparent flex flex-col font-sans transition-colors">
      <div className="bg-white dark:bg-slate-900 border-b border-gray-200 dark:border-slate-800 py-4 px-6 flex items-center justify-between sticky top-[60px] z-30 shadow-sm">
        <div className="flex items-center gap-4">
          <button
            onClick={reset}
            disabled={processing}
            className="text-gray-400 dark:text-slate-400 hover:text-gray-600 dark:hover:text-slate-200 disabled:opacity-50"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h2 className="text-xl font-bold text-gray-800 dark:text-slate-100">Watermark PDF</h2>
            <div className="text-sm text-gray-500 dark:text-slate-400" data-no-translate="true">
              {tasks.length === 1 ? tasks[0].file.name : `${tasks.length} PDF files queued`}
            </div>
          </div>
        </div>
        <button
          onClick={handleApply}
          disabled={processing || pendingOrFailedCount === 0}
          className="bg-brand-500 hover:bg-brand-600 disabled:opacity-70 text-white font-bold py-2 px-6 rounded shadow-sm flex items-center justify-center transition-colors"
        >
          {processing ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
          {processing
            ? `Processing (${progress}%)...`
            : tasks.length > 1
            ? `Apply to ${pendingOrFailedCount} PDFs`
            : 'Apply Watermark'}
        </button>
      </div>

      <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
        {/* Sidebar Controls */}
        <div className="w-full md:w-96 bg-white dark:bg-slate-900 border-r border-gray-200 dark:border-slate-800 p-6 overflow-y-auto space-y-6">
          <div>
            <BatchTaskQueue
              tasks={tasks}
              isProcessing={processing}
              onAddFiles={addFiles}
              onRemoveTask={removeTask}
              onClearAll={reset}
              compact
              maxWidthClass="max-w-full"
              zipFilename="watermarked_pdfs.zip"
            />
          </div>

          <div>
            <h3 className="text-xs font-bold text-gray-400 dark:text-slate-500 uppercase tracking-wider mb-4">
              Watermark Settings
            </h3>

            <div className="flex bg-gray-100 dark:bg-slate-800 p-1 rounded-lg mb-6">
              <button
                onClick={() => setConfig({ ...config, type: 'text' })}
                className={`flex-1 flex items-center justify-center gap-2 py-2 text-sm font-medium rounded-md transition-all ${
                  config.type === 'text'
                    ? 'bg-white dark:bg-slate-700 text-brand-600 dark:text-brand-400 shadow-sm'
                    : 'text-gray-500 dark:text-slate-400 hover:text-gray-700 dark:hover:text-slate-200'
                }`}
              >
                <Type className="w-4 h-4" /> Text
              </button>
              <button
                onClick={() => setConfig({ ...config, type: 'image' })}
                className={`flex-1 flex items-center justify-center gap-2 py-2 text-sm font-medium rounded-md transition-all ${
                  config.type === 'image'
                    ? 'bg-white dark:bg-slate-700 text-brand-600 dark:text-brand-400 shadow-sm'
                    : 'text-gray-500 dark:text-slate-400 hover:text-gray-700 dark:hover:text-slate-200'
                }`}
              >
                <ImageIcon className="w-4 h-4" /> Image
              </button>
            </div>

            {config.type === 'text' ? (
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-gray-500 dark:text-slate-400 uppercase mb-1">
                    Text Content
                  </label>
                  <input
                    type="text"
                    value={config.text}
                    onChange={(e) => setConfig({ ...config, text: e.target.value })}
                    className="w-full border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-800 dark:text-slate-100 rounded p-2 text-sm focus:ring-1 focus:ring-brand-500 outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-gray-500 dark:text-slate-400 uppercase mb-1">
                      Color
                    </label>
                    <div className="flex items-center gap-2 border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 rounded p-1">
                      <input
                        type="color"
                        value={config.color}
                        onChange={(e) => setConfig({ ...config, color: e.target.value })}
                        className="w-6 h-6 border-0 p-0 rounded-full cursor-pointer"
                      />
                      <span className="text-[10px] text-gray-400 dark:text-slate-400 font-mono uppercase">
                        {config.color}
                      </span>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-500 dark:text-slate-400 uppercase mb-1">
                      Size
                    </label>
                    <input
                      type="number"
                      value={config.fontSize}
                      onChange={(e) => setConfig({ ...config, fontSize: Number(e.target.value) })}
                      className="w-full border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-800 dark:text-slate-100 rounded p-2 text-sm focus:outline-none focus:ring-1 focus:ring-brand-500"
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <button
                  onClick={() => watermarkImageInputRef.current?.click()}
                  className="w-full py-4 border-2 border-dashed border-gray-200 dark:border-slate-700 rounded-lg flex flex-col items-center justify-center gap-2 hover:bg-gray-50 dark:hover:bg-slate-800 transition-colors"
                >
                  {config.imageSrc ? (
                    <img src={config.imageSrc} alt="Preview" className="w-20 h-20 object-contain" />
                  ) : (
                    <>
                      <Plus className="w-6 h-6 text-gray-400 dark:text-slate-500" />
                      <span className="text-xs text-gray-500 dark:text-slate-400">Upload Logo</span>
                    </>
                  )}
                </button>
                <input
                  type="file"
                  ref={watermarkImageInputRef}
                  onChange={handleWatermarkImageUpload}
                  accept="image/*"
                  className="hidden"
                />
              </div>
            )}

            <div className="mt-8 space-y-6">
              <div>
                <div className="flex justify-between mb-2">
                  <label className="text-xs font-bold text-gray-500 dark:text-slate-400 uppercase">Opacity</label>
                  <span className="text-xs text-brand-600 dark:text-brand-400 font-bold">
                    {Math.round(config.opacity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={config.opacity}
                  onChange={(e) => setConfig({ ...config, opacity: parseFloat(e.target.value) })}
                  className="w-full h-1 bg-gray-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-brand-500"
                />
              </div>
              <div>
                <div className="flex justify-between mb-2">
                  <label className="text-xs font-bold text-gray-500 dark:text-slate-400 uppercase">Rotation</label>
                  <span className="text-xs text-brand-600 dark:text-brand-400 font-bold">{config.rotation}°</span>
                </div>
                <input
                  type="range"
                  min="-180"
                  max="180"
                  step="1"
                  value={config.rotation}
                  onChange={(e) => setConfig({ ...config, rotation: parseInt(e.target.value) })}
                  className="w-full h-1 bg-gray-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-brand-500"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Preview Area */}
        <div className="flex-1 bg-gray-200 dark:bg-slate-950 p-8 flex items-center justify-center overflow-auto">
          {loading ? (
            <Loader2 className="w-12 h-12 text-brand-500 animate-spin" />
          ) : (
            <div
              data-no-translate="true"
              dir="ltr"
              className="relative shadow-2xl bg-white"
              style={{ width: pageSize?.width || 595, height: pageSize?.height || 842 }}
            >
              {previewImage && <img src={previewImage} alt="PDF Preview" className="w-full h-full pointer-events-none" />}

              <div className="absolute inset-0 flex items-center justify-center pointer-events-none overflow-hidden">
                <div
                  style={{
                    opacity: config.opacity,
                    transform: `rotate(${config.rotation}deg)`,
                    color: config.color,
                    fontSize: `${config.fontSize}px`,
                    fontFamily: config.fontFamily === 'Helvetica' ? 'sans-serif' : 'serif',
                  }}
                  className="whitespace-nowrap font-bold"
                >
                  {config.type === 'text' ? (
                    config.text
                  ) : (
                    config.imageSrc && <img src={config.imageSrc} alt="Watermark" style={{ width: '200px' }} />
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default WatermarkPdf;