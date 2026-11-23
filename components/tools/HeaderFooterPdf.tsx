import React, { useState, useRef, useEffect } from 'react';
import {
  FileUp,
  ChevronDown,
  Check,
  Loader2,
  Download,
  RefreshCw,
  Type,
  AlignLeft,
  AlignCenter,
  AlignRight,
  LayoutTemplate,
  Plus,
} from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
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

interface HeaderFooterConfig {
  topLeft: string;
  topCenter: string;
  topRight: string;
  bottomLeft: string;
  bottomCenter: string;
  bottomRight: string;
  fontSize: number;
  fontFamily: string;
  marginTop: number;
  marginBottom: number;
  color: string;
}

const POSITIONS = [
  { id: 'topLeft', label: 'Left', group: 'Header', align: 'left' },
  { id: 'topCenter', label: 'Center', group: 'Header', align: 'center' },
  { id: 'topRight', label: 'Right', group: 'Header', align: 'right' },
  { id: 'bottomLeft', label: 'Left', group: 'Footer', align: 'left' },
  { id: 'bottomCenter', label: 'Center', group: 'Footer', align: 'center' },
  { id: 'bottomRight', label: 'Right', group: 'Footer', align: 'right' },
] as const;

const HeaderFooterPdf: React.FC = () => {
  const { t } = useLanguage();
  const [tasks, setTasks] = useState<BatchQueueTask[]>([]);
  const [step, setStep] = useState<'upload' | 'editor' | 'success'>('upload');
  const [loading, setLoading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [pageSize, setPageSize] = useState<{ width: number; height: number } | null>(null);

  const [config, setConfig] = useState<HeaderFooterConfig>({
    topLeft: '',
    topCenter: '',
    topRight: '',
    bottomLeft: '',
    bottomCenter: '',
    bottomRight: '',
    fontSize: 10,
    fontFamily: 'Helvetica',
    marginTop: 30,
    marginBottom: 30,
    color: '#000000',
  });

  const fileInputRef = useRef<HTMLInputElement>(null);
  const tasksRef = useRef<BatchQueueTask[]>(tasks);
  tasksRef.current = tasks;
  const skipConfigDirtyRef = useRef(true);

  useEffect(() => {
    if (skipConfigDirtyRef.current) {
      skipConfigDirtyRef.current = false;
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

  const insertMacro = (macro: string, positionId: keyof HeaderFooterConfig) => {
    setConfig((prev) => ({
      ...prev,
      [positionId]: prev[positionId] + ` ${macro}`,
    }));
    emitDocumentDirty();
  };

  const handleApply = async () => {
    const queue = tasks.filter((t) => t.status === 'pending' || t.status === 'failed');
    if (queue.length === 0) return;

    setProcessing(true);
    setProgress(0);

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
        const totalPages = pages.length;

        const helvetica = await pdfDoc.embedFont(StandardFonts.Helvetica);
        const times = await pdfDoc.embedFont(StandardFonts.TimesRoman);
        const courier = await pdfDoc.embedFont(StandardFonts.Courier);

        const fontMap: Record<string, any> = {
          Helvetica: helvetica,
          'Times New Roman': times,
          'Courier New': courier,
        };

        const font = fontMap[config.fontFamily] || helvetica;
        const { marginTop, marginBottom, fontSize } = config;

        const draw = (
          page: any,
          text: string,
          x: number,
          y: number,
          align: 'left' | 'center' | 'right'
        ) => {
          if (!text.trim()) return;
          const textWidth = font.widthOfTextAtSize(text, fontSize);
          let drawX = x;
          if (align === 'center') drawX = x - textWidth / 2;
          if (align === 'right') drawX = x - textWidth;

          const r = parseInt(config.color.slice(1, 3), 16) / 255;
          const g = parseInt(config.color.slice(3, 5), 16) / 255;
          const b = parseInt(config.color.slice(5, 7), 16) / 255;

          page.drawText(text, {
            x: drawX,
            y,
            size: fontSize,
            font,
            color: rgb(r, g, b),
          });
        };

        pages.forEach((page, idx) => {
          const { width, height } = page.getSize();
          const pageNum = idx + 1;
          const dateStr = new Date().toLocaleDateString();

          const replaceMacros = (str: string) =>
            str
              .replace(/\[page\]/g, pageNum.toString())
              .replace(/\[total\]/g, totalPages.toString())
              .replace(/\[date\]/g, dateStr);

          const headerY = height - marginTop - fontSize;
          const footerY = marginBottom;
          const marginX = 30;

          draw(page, replaceMacros(config.topLeft), marginX, headerY, 'left');
          draw(page, replaceMacros(config.topCenter), width / 2, headerY, 'center');
          draw(page, replaceMacros(config.topRight), width - marginX, headerY, 'right');

          draw(page, replaceMacros(config.bottomLeft), marginX, footerY, 'left');
          draw(page, replaceMacros(config.bottomCenter), width / 2, footerY, 'center');
          draw(page, replaceMacros(config.bottomRight), width - marginX, footerY, 'right');
        });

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
                  outputFilename: `processed_${current.file.name}`,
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
                  error: t('queue.err_headerfooter', 'Error applying header & footer'),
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
    skipConfigDirtyRef.current = true;
    setConfig({
      topLeft: '',
      topCenter: '',
      topRight: '',
      bottomLeft: '',
      bottomCenter: '',
      bottomRight: '',
      fontSize: 10,
      fontFamily: 'Helvetica',
      marginTop: 30,
      marginBottom: 30,
      color: '#000000',
    });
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
        <h1 className="text-4xl font-bold text-gray-800 dark:text-slate-100 mb-4 text-center">
          {t('tool.header-footer.title')}
        </h1>
        <p className="text-gray-500 dark:text-slate-400 text-lg mb-10 text-center">
          {t('tool.header-footer.desc')}
        </p>

        <div className="w-full max-w-xl">
          <button
            onClick={() => fileInputRef.current?.click()}
            className="w-full bg-brand-500 hover:bg-brand-600 text-white font-bold py-6 rounded-lg shadow-md transition-all flex items-center justify-center gap-3 text-xl group"
          >
            <FileUp className="w-8 h-8 group-hover:-translate-y-1 transition-transform" />
            {t('ui.upload', 'Upload PDF files')}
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

        <div className="mt-16 max-w-2xl text-center">
          <h3 className="font-bold text-gray-700 dark:text-slate-200 mb-2">
            How to add header and footer to PDF
          </h3>
          <p className="text-sm text-gray-500 dark:text-slate-400">
            Upload your PDF documents. Type text or insert page numbers in the header or footer sections. Click 'Apply changes' to process the queue.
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
              ? 'Header and Footer applied successfully.'
              : `${completedTasks.length} of ${tasks.length} documents processed successfully.`}
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            {completedTasks.length === 1 && completedTasks[0].outputUrl ? (
              <a
                href={completedTasks[0].outputUrl}
                download={completedTasks[0].outputFilename}
                className="bg-brand-500 hover:bg-brand-600 text-white font-bold py-3 px-8 rounded-md shadow-md flex items-center justify-center gap-2 transition-colors"
              >
                <Download className="w-5 h-5" /> Download
              </a>
            ) : completedTasks.length > 1 ? (
              <button
                onClick={() => downloadBatchAsZip(tasks, 'header_footer_pdfs.zip')}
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
          zipFilename="header_footer_pdfs.zip"
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-transparent flex flex-col font-sans transition-colors">
      <div className="bg-white dark:bg-slate-900 border-b border-gray-200 dark:border-slate-800 py-4 px-6 flex items-center justify-between sticky top-[60px] z-30 shadow-sm">
        <div>
          <h2 className="text-xl font-bold text-gray-800 dark:text-slate-100">
            {t('tool.header-footer.title')}
          </h2>
          <div className="text-sm text-gray-500 dark:text-slate-400" data-no-translate="true">
            {tasks.length === 1 ? tasks[0].file.name : `${tasks.length} PDF files queued`}
          </div>
        </div>
        <button
          onClick={handleApply}
          disabled={processing || pendingOrFailedCount === 0}
          className="bg-brand-500 hover:bg-brand-600 disabled:opacity-70 text-white font-bold py-2 px-6 rounded shadow-sm flex items-center justify-center transition-colors"
        >
          {processing ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
          {processing
            ? `Applying (${progress}%)...`
            : tasks.length > 1
            ? `Apply to ${pendingOrFailedCount} PDFs`
            : t('headerfooter.apply', 'Apply changes')}
        </button>
      </div>

      <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
        <div className="w-full md:w-96 bg-white dark:bg-slate-900 border-r border-gray-200 dark:border-slate-800 flex flex-col overflow-y-auto">
          <div className="p-4 border-b border-gray-100 dark:border-slate-800">
            <BatchTaskQueue
              tasks={tasks}
              isProcessing={processing}
              onAddFiles={addFiles}
              onRemoveTask={removeTask}
              onClearAll={reset}
              compact
              maxWidthClass="max-w-full"
              zipFilename="header_footer_pdfs.zip"
            />
          </div>

          <div className="p-6 border-b border-gray-100 dark:border-slate-800">
            <h3 className="text-xs font-bold text-gray-400 dark:text-slate-500 uppercase tracking-wider mb-4 flex items-center gap-2">
              <Type className="w-4 h-4" /> {t('headerfooter.style', 'Style')}
            </h3>

            <div className="grid grid-cols-2 gap-4 mb-4">
              <div>
                <label className="block text-xs font-medium text-gray-600 dark:text-slate-300 mb-1">
                  Font Family
                </label>
                <select
                  value={config.fontFamily}
                  onChange={(e) => setConfig({ ...config, fontFamily: e.target.value })}
                  data-no-translate="true"
                  className="w-full border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-800 dark:text-slate-100 rounded p-2 text-sm focus:outline-none focus:ring-1 focus:ring-brand-500"
                >
                  <option value="Helvetica">Helvetica</option>
                  <option value="Times New Roman">Times New Roman</option>
                  <option value="Courier New">Courier</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 dark:text-slate-300 mb-1">
                  Font Size
                </label>
                <input
                  type="number"
                  value={config.fontSize}
                  onChange={(e) => setConfig({ ...config, fontSize: Number(e.target.value) })}
                  className="w-full border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-800 dark:text-slate-100 rounded p-2 text-sm focus:outline-none focus:ring-1 focus:ring-brand-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 mb-4">
              <div>
                <label className="block text-xs font-medium text-gray-600 dark:text-slate-300 mb-1">Color</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={config.color}
                    onChange={(e) => setConfig({ ...config, color: e.target.value })}
                    className="w-8 h-8 p-0 border-0 rounded cursor-pointer"
                  />
                  <span className="text-xs text-gray-500 dark:text-slate-400">{config.color}</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-gray-600 dark:text-slate-300 mb-1">
                  Top Margin (pts)
                </label>
                <input
                  type="number"
                  value={config.marginTop}
                  onChange={(e) => setConfig({ ...config, marginTop: Number(e.target.value) })}
                  className="w-full border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-800 dark:text-slate-100 rounded p-2 text-sm focus:outline-none focus:ring-1 focus:ring-brand-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 dark:text-slate-300 mb-1">
                  Bottom Margin (pts)
                </label>
                <input
                  type="number"
                  value={config.marginBottom}
                  onChange={(e) => setConfig({ ...config, marginBottom: Number(e.target.value) })}
                  className="w-full border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-800 dark:text-slate-100 rounded p-2 text-sm focus:outline-none focus:ring-1 focus:ring-brand-500"
                />
              </div>
            </div>
          </div>

          <div className="flex-1 p-6">
            <h3 className="text-xs font-bold text-gray-400 dark:text-slate-500 uppercase tracking-wider mb-4 flex items-center gap-2">
              <LayoutTemplate className="w-4 h-4" /> {t('headerfooter.content', 'Content')}
            </h3>

            <div className="space-y-6">
              <div>
                <span className="text-sm font-bold text-gray-700 dark:text-slate-200 block mb-2">
                  {t('headerfooter.header', 'Header')}
                </span>
                <div className="space-y-2">
                  {POSITIONS.filter((p) => p.group === 'Header').map((pos) => (
                    <div key={pos.id} className="relative">
                      <div className="absolute left-2 top-2 text-gray-400 dark:text-slate-500 pointer-events-none">
                        {pos.align === 'left' ? (
                          <AlignLeft className="w-3 h-3" />
                        ) : pos.align === 'center' ? (
                          <AlignCenter className="w-3 h-3" />
                        ) : (
                          <AlignRight className="w-3 h-3" />
                        )}
                      </div>
                      <input
                        type="text"
                        value={(config as any)[pos.id]}
                        onChange={(e) => setConfig({ ...config, [pos.id]: e.target.value })}
                        placeholder={`${pos.label} Text`}
                        className="w-full border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-800 dark:text-slate-100 placeholder-gray-400 dark:placeholder-slate-500 rounded pl-8 pr-2 py-1.5 text-sm focus:ring-1 focus:ring-brand-500 focus:border-brand-500 outline-none"
                      />
                      <div className="flex gap-1 mt-1 justify-end">
                        <button
                          onClick={() => insertMacro('[page]', pos.id as any)}
                          className="text-[10px] bg-gray-100 dark:bg-slate-800 hover:bg-gray-200 dark:hover:bg-slate-700 px-2 rounded text-gray-600 dark:text-slate-300 flex items-center"
                        >
                          <Plus className="w-3 h-3 mr-0.5" /> Page #
                        </button>
                        <button
                          onClick={() => insertMacro('[date]', pos.id as any)}
                          className="text-[10px] bg-gray-100 dark:bg-slate-800 hover:bg-gray-200 dark:hover:bg-slate-700 px-2 rounded text-gray-600 dark:text-slate-300 flex items-center"
                        >
                          <Plus className="w-3 h-3 mr-0.5" /> Date
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <span className="text-sm font-bold text-gray-700 dark:text-slate-200 block mb-2">
                  {t('headerfooter.footer', 'Footer')}
                </span>
                <div className="space-y-2">
                  {POSITIONS.filter((p) => p.group === 'Footer').map((pos) => (
                    <div key={pos.id} className="relative">
                      <div className="absolute left-2 top-2 text-gray-400 dark:text-slate-500 pointer-events-none">
                        {pos.align === 'left' ? (
                          <AlignLeft className="w-3 h-3" />
                        ) : pos.align === 'center' ? (
                          <AlignCenter className="w-3 h-3" />
                        ) : (
                          <AlignRight className="w-3 h-3" />
                        )}
                      </div>
                      <input
                        type="text"
                        value={(config as any)[pos.id]}
                        onChange={(e) => setConfig({ ...config, [pos.id]: e.target.value })}
                        placeholder={`${pos.label} Text`}
                        className="w-full border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-800 dark:text-slate-100 placeholder-gray-400 dark:placeholder-slate-500 rounded pl-8 pr-2 py-1.5 text-sm focus:ring-1 focus:ring-brand-500 focus:border-brand-500 outline-none"
                      />
                      <div className="flex gap-1 mt-1 justify-end">
                        <button
                          onClick={() => insertMacro('[page]', pos.id as any)}
                          className="text-[10px] bg-gray-100 dark:bg-slate-800 hover:bg-gray-200 dark:hover:bg-slate-700 px-2 rounded text-gray-600 dark:text-slate-300 flex items-center"
                        >
                          <Plus className="w-3 h-3 mr-0.5" /> Page #
                        </button>
                        <button
                          onClick={() => insertMacro('[date]', pos.id as any)}
                          className="text-[10px] bg-gray-100 dark:bg-slate-800 hover:bg-gray-200 dark:hover:bg-slate-700 px-2 rounded text-gray-600 dark:text-slate-300 flex items-center"
                        >
                          <Plus className="w-3 h-3 mr-0.5" /> Date
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="flex-1 bg-transparent p-8 flex items-center justify-center overflow-auto relative">
          {loading && <Loader2 className="w-10 h-10 text-brand-500 animate-spin" />}
          {!loading && previewImage && (
            <div data-no-translate="true" dir="ltr" className="relative shadow-lg bg-white">
              <img
                src={previewImage}
                alt="Preview"
                className="max-h-[80vh] w-auto border border-gray-200 dark:border-slate-700"
              />

              <div
                className="absolute top-0 left-0 right-0 px-[5%]"
                style={{ paddingTop: `${(config.marginTop / (pageSize?.height || 792)) * 100}%` }}
              >
                <div
                  className="flex justify-between items-start text-xs leading-none"
                  style={{
                    fontFamily: config.fontFamily,
                    fontSize: `${config.fontSize}px`,
                    color: config.color,
                  }}
                >
                  <div className="w-1/3 text-left whitespace-pre-wrap">
                    {config.topLeft.replace(/\[page\]/g, '1').replace(/\[total\]/g, '5').replace(/\[date\]/g, '12/31/2024')}
                  </div>
                  <div className="w-1/3 text-center whitespace-pre-wrap">
                    {config.topCenter.replace(/\[page\]/g, '1').replace(/\[total\]/g, '5').replace(/\[date\]/g, '12/31/2024')}
                  </div>
                  <div className="w-1/3 text-right whitespace-pre-wrap">
                    {config.topRight.replace(/\[page\]/g, '1').replace(/\[total\]/g, '5').replace(/\[date\]/g, '12/31/2024')}
                  </div>
                </div>
              </div>

              <div
                className="absolute bottom-0 left-0 right-0 px-[5%]"
                style={{ paddingBottom: `${(config.marginBottom / (pageSize?.height || 792)) * 100}%` }}
              >
                <div
                  className="flex justify-between items-end text-xs leading-none"
                  style={{
                    fontFamily: config.fontFamily,
                    fontSize: `${config.fontSize}px`,
                    color: config.color,
                  }}
                >
                  <div className="w-1/3 text-left whitespace-pre-wrap">
                    {config.bottomLeft.replace(/\[page\]/g, '1').replace(/\[total\]/g, '5').replace(/\[date\]/g, '12/31/2024')}
                  </div>
                  <div className="w-1/3 text-center whitespace-pre-wrap">
                    {config.bottomCenter.replace(/\[page\]/g, '1').replace(/\[total\]/g, '5').replace(/\[date\]/g, '12/31/2024')}
                  </div>
                  <div className="w-1/3 text-right whitespace-pre-wrap">
                    {config.bottomRight.replace(/\[page\]/g, '1').replace(/\[total\]/g, '5').replace(/\[date\]/g, '12/31/2024')}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default HeaderFooterPdf;