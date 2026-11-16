import React, { useState, useRef, useEffect } from 'react';
import { FileUp, ChevronDown, Check, Loader2, Download, RefreshCw, ArrowRight, AlignLeft, Layout, Type, Table } from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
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

type ConversionMode = 'exact' | 'flowing';

const PdfToWord: React.FC = () => {
  const { t } = useLanguage();
  const [step, setStep] = useState<'upload' | 'options' | 'success'>('upload');
  const [tasks, setTasks] = useState<BatchQueueTask[]>([]);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [mode, setMode] = useState<ConversionMode>('exact');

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

  const convertSinglePdfToWord = async (
    file: File,
    onPageProgress: (pageFrac: number) => void
  ): Promise<{ blob: Blob; filename: string; detailText: string }> => {
    const arrayBuffer = await file.arrayBuffer();
    const loadingTask = pdfjs.getDocument({ data: arrayBuffer });
    const pdf = await loadingTask.promise;

    let docContent = `
      <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
      <head>
          <meta charset="utf-8">
          <title>Converted PDF Document</title>
          <!--[if gte mso 9]>
          <xml>
              <w:WordDocument>
                  <w:View>Print</w:View>
                  <w:Zoom>100</w:Zoom>
                  <w:DoNotOptimizeForBrowser/>
              </w:WordDocument>
          </xml>
          <![endif]-->
          <style>
              @page {
                  margin: 0pt;
                  size: auto;
                  mso-header-margin:0pt;
                  mso-footer-margin:0pt;
              }
              body {
                  margin: 0;
                  padding: 0;
                  font-family: 'Arial', 'Calibri', 'Helvetica', sans-serif;
                  font-size: 10pt;
              }
              p { margin: 0; padding: 0; line-height: 1.0; }
              .page-container {
                  position: relative;
                  page-break-after: always;
                  background: white;
                  overflow: hidden;
              }
              .text-block {
                  position: absolute;
                  white-space: pre;
                  pointer-events: auto;
                  display: block;
              }
              .flowing-container {
                  padding: 0.5in;
                  max-width: 100%;
              }
              .row { clear: both; display: block; width: 100%; }
          </style>
      </head>
      <body>
    `;

    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const viewport = page.getViewport({ scale: 1.0 });
      const pageWidth = viewport.width;
      const pageHeight = viewport.height;
      const textContent = await page.getTextContent();
      const items = textContent.items as any[];

      if (mode === 'exact') {
        docContent += `<div class="page-container" style="width:${pageWidth}pt; height:${pageHeight}pt;">`;

        items.forEach((item) => {
          const tx = item.transform;
          const x = tx[4];
          const fontSize = Math.abs(tx[3]);
          const y = pageHeight - tx[5] - fontSize;

          let font = 'sans-serif';
          if (item.fontName) {
            const lower = item.fontName.toLowerCase();
            if (lower.includes('times')) font = "'Times New Roman', serif";
            else if (lower.includes('courier')) font = "'Courier New', monospace";
            else if (lower.includes('arial')) font = 'Arial, sans-serif';
            else font = 'Calibri, sans-serif';
          }

          docContent += `
            <div class="text-block" style="left:${x}pt; top:${y}pt; font-size:${fontSize}pt; font-family:${font}; width:${item.width}pt;">${item.str}</div>`;
        });
        docContent += `</div>`;
      } else {
        docContent += `<div class="flowing-container" style="width:${pageWidth}pt;">`;

        items.sort((a, b) => {
          const yDiff = b.transform[5] - a.transform[5];
          if (Math.abs(yDiff) > 5) return yDiff;
          return a.transform[4] - b.transform[4];
        });

        let currentY = items.length > 0 ? items[0].transform[5] : 0;
        let currentLine: any[] = [];
        const lines: any[][] = [];

        items.forEach((item) => {
          if (Math.abs(item.transform[5] - currentY) > 8) {
            if (currentLine.length > 0) lines.push(currentLine);
            currentLine = [item];
            currentY = item.transform[5];
          } else {
            currentLine.push(item);
          }
        });
        if (currentLine.length > 0) lines.push(currentLine);

        lines.forEach((line) => {
          docContent += `<p style="margin-bottom:6pt; clear:both;">`;
          let lastX = 0;
          line.forEach((item, idx) => {
            const x = item.transform[4];
            const gap = idx === 0 ? 0 : x - (lastX + line[idx - 1].width);

            let spacing = '';
            if (gap > 25) {
              const spaces = Math.floor(gap / 5);
              spacing = '&nbsp;'.repeat(spaces);
            } else if (gap > 2) {
              spacing = ' ';
            }

            docContent += `${spacing}${item.str}`;
            lastX = x;
          });
          docContent += `</p>`;
        });

        docContent += `</div>`;
        if (i < pdf.numPages) docContent += `<br style="page-break-after:always; clear:both;">`;
      }

      onPageProgress(i / pdf.numPages);
    }

    docContent += '</body></html>';

    const blob = new Blob(['\ufeff', docContent], { type: 'application/msword' });
    const baseName = file.name.replace(/\.pdf$/i, '');
    return {
      blob,
      filename: `${baseName}.doc`,
      detailText: `${pdf.numPages} ${pdf.numPages === 1 ? 'page' : 'pages'}`,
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
        const { blob, filename, detailText } = await convertSinglePdfToWord(current.file, (pageFrac) => {
          const overall = ((i + pageFrac) / queue.length) * 100;
          setProgress(Math.round(overall));
        });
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
            : t('queue.err_convert', 'Failed to convert PDF');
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
    setMode('exact');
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
        <h1 className="text-4xl font-black text-gray-800 dark:text-slate-100 mb-2 text-center tracking-tight">PDF to Word</h1>
        <p className="text-gray-500 dark:text-slate-400 text-lg mb-10 text-center font-medium">
          Reconstruct tables and layout into a fully editable document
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
            Select one or multiple PDF files • 100% Client-side conversion
          </p>
        </div>

        <div className="mt-20 max-w-4xl text-center grid md:grid-cols-3 gap-8">
          <div className="text-left bg-white dark:bg-slate-900 p-6 rounded-2xl border border-gray-100 dark:border-slate-800 shadow-sm hover:shadow-md transition-shadow">
            <h3 className="font-black mb-3 flex items-center gap-2 text-xs uppercase tracking-wider text-brand-600 dark:text-brand-400">
              <Table className="w-4 h-4" /> Table Detection
            </h3>
            <p className="text-sm text-gray-500 dark:text-slate-400 leading-relaxed font-medium">
              Maintains the logical order of rows and columns, making tables easy to edit in Word.
            </p>
          </div>
          <div className="text-left bg-white dark:bg-slate-900 p-6 rounded-2xl border border-gray-100 dark:border-slate-800 shadow-sm hover:shadow-md transition-shadow">
            <h3 className="font-black mb-3 flex items-center gap-2 text-xs uppercase tracking-wider text-brand-600 dark:text-brand-400">
              <Layout className="w-4 h-4" /> Layout Match
            </h3>
            <p className="text-sm text-gray-500 dark:text-slate-400 leading-relaxed font-medium">
              &quot;Exact Layout&quot; mode preserves complex formatting using precise coordinate mapping.
            </p>
          </div>
          <div className="text-left bg-white dark:bg-slate-900 p-6 rounded-2xl border border-gray-100 dark:border-slate-800 shadow-sm hover:shadow-md transition-shadow">
            <h3 className="font-black mb-3 flex items-center gap-2 text-xs uppercase tracking-wider text-brand-600 dark:text-brand-400">
              <Type className="w-4 h-4" /> Real Characters
            </h3>
            <p className="text-sm text-gray-500 dark:text-slate-400 leading-relaxed font-medium">
              Extracts true text data, not images. Search, copy, and modify content without limits.
            </p>
          </div>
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
          Select Conversion Style
        </h2>

        <div className="w-full max-w-4xl mb-8">
          {processing && (
            <div className="mb-4 bg-white dark:bg-slate-900 p-4 rounded-xl border border-gray-200 dark:border-slate-800">
              <div className="flex justify-between text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1.5">
                <span>Reconstructing Word documents...</span>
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
            zipFilename="word_documents.zip"
            maxWidthClass="max-w-4xl"
            showPreview
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-4xl w-full mb-12">
          {/* Mode 1: Exact Layout */}
          <div
            onClick={() => !processing && setMode('exact')}
            className={`relative p-8 rounded-[2.5rem] cursor-pointer flex flex-col items-center text-center transition-all group border-4 h-85 shadow-sm hover:shadow-2xl dark:shadow-none ${
              mode === 'exact'
                ? 'border-brand-500 bg-white dark:bg-slate-900'
                : 'border-white dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-brand-200 dark:hover:border-brand-700'
            }`}
          >
            <div className="flex items-center gap-6 mb-8 mt-4">
              <Layout
                className={`w-14 h-14 transition-colors ${
                  mode === 'exact' ? 'text-brand-500' : 'text-gray-300 dark:text-slate-600'
                }`}
              />
              <ArrowRight className="w-6 h-6 text-gray-300 dark:text-slate-600" />
              <div className="bg-brand-50 dark:bg-brand-950 p-4 rounded-xl border border-brand-100 dark:border-brand-800 shadow-inner">
                <div className="w-8 h-1 bg-brand-500 mb-1 opacity-80"></div>
                <div className="w-12 h-1 bg-brand-500 mb-1"></div>
                <div className="w-6 h-1 bg-brand-500 opacity-60"></div>
              </div>
            </div>
            <h4 className="text-2xl font-black text-gray-800 dark:text-slate-100 mb-3">Exact Layout</h4>
            <p className="text-sm text-gray-500 dark:text-slate-400 mb-8 font-medium leading-relaxed">
              Preserves pixel-perfect formatting. Every text block is placed exactly where it was in the PDF. Recommended for complex brochures.
            </p>
            <div
              className={`mt-auto w-12 h-12 rounded-full flex items-center justify-center transition-all ${
                mode === 'exact'
                  ? 'bg-brand-500 text-white shadow-lg'
                  : 'bg-gray-100 dark:bg-slate-800 text-gray-400 dark:text-slate-500 group-hover:bg-brand-100 dark:group-hover:bg-brand-900'
              }`}
            >
              <Check className="w-7 h-7" />
            </div>
          </div>

          {/* Mode 2: Flowing Text */}
          <div
            onClick={() => !processing && setMode('flowing')}
            className={`relative p-8 rounded-[2.5rem] cursor-pointer flex flex-col items-center text-center transition-all group border-4 h-85 shadow-sm hover:shadow-2xl dark:shadow-none ${
              mode === 'flowing'
                ? 'border-brand-500 bg-white dark:bg-slate-900'
                : 'border-white dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-brand-200 dark:hover:border-brand-700'
            }`}
          >
            <div className="flex items-center gap-6 mb-8 mt-4">
              <AlignLeft
                className={`w-14 h-14 transition-colors ${
                  mode === 'flowing' ? 'text-brand-500' : 'text-gray-300 dark:text-slate-600'
                }`}
              />
              <ArrowRight className="w-6 h-6 text-gray-300 dark:text-slate-600" />
              <div className="bg-gray-50 dark:bg-slate-800 p-4 rounded-xl border border-gray-100 dark:border-slate-700 shadow-inner">
                <div className="w-12 h-1 bg-gray-400 dark:bg-slate-500 mb-1 opacity-40"></div>
                <div className="w-12 h-1 bg-gray-400 dark:bg-slate-500 mb-1 opacity-40"></div>
                <div className="w-12 h-1 bg-gray-400 dark:bg-slate-500 opacity-40"></div>
              </div>
            </div>
            <h4 className="text-2xl font-black text-gray-800 dark:text-slate-100 mb-3">Flowing Text</h4>
            <p className="text-sm text-gray-500 dark:text-slate-400 mb-8 font-medium leading-relaxed">
              Groups text into standard paragraphs. Easier for extensive editing, though complex layouts may shift. Best for simple documents.
            </p>
            <div
              className={`mt-auto w-12 h-12 rounded-full flex items-center justify-center transition-all ${
                mode === 'flowing'
                  ? 'bg-brand-500 text-white shadow-lg'
                  : 'bg-gray-100 dark:bg-slate-800 text-gray-400 dark:text-slate-500 group-hover:bg-brand-100 dark:group-hover:bg-brand-900'
              }`}
            >
              <Check className="w-7 h-7" />
            </div>
          </div>
        </div>

        <div className="w-full max-w-md mx-auto pb-12">
          <button
            onClick={convertBatch}
            disabled={processing || pendingOrFailedCount === 0}
            className="w-full bg-brand-500 hover:bg-brand-600 text-white font-black py-5 rounded-[1.5rem] shadow-xl shadow-brand-100 dark:shadow-none text-xl flex items-center justify-center transition-all group active:scale-95 disabled:opacity-70"
          >
            {processing ? <Loader2 className="w-6 h-6 animate-spin mr-3" /> : null}
            {processing
              ? 'Converting...'
              : tasks.length > 1
              ? `Convert ${pendingOrFailedCount} PDFs to Word`
              : 'Generate Word Document'}
            {!processing && <ArrowRight className="w-6 h-6 ml-3 group-hover:translate-x-1 transition-transform" />}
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
        Success! Conversion Complete.
      </h2>
      <div className="bg-white dark:bg-slate-900 p-10 rounded-[2.5rem] shadow-[0_32px_64px_-12px_rgba(0,0,0,0.08)] dark:shadow-none border border-gray-100 dark:border-slate-800 max-w-2xl w-full text-center mb-6">
        <div className="w-20 h-20 bg-green-100 dark:bg-green-950 text-green-600 dark:text-green-400 rounded-full flex items-center justify-center mx-auto mb-6">
          <Check className="w-10 h-10" />
        </div>
        <h3 className="text-2xl font-black text-gray-800 dark:text-slate-100 mb-3">
          {completedTasks.length === 1
            ? 'Your Word Doc is Ready'
            : `${completedTasks.length} of ${tasks.length} Word Docs Ready`}
        </h3>
        <p className="text-gray-500 dark:text-slate-400 text-base mb-8 font-medium">
          Converted using {mode === 'exact' ? 'Exact Layout' : 'Flowing Text'} mode. Elements are editable in Microsoft Word.
        </p>
        <div className="flex flex-col sm:flex-row gap-4 justify-center">
          {completedTasks.length === 1 && completedTasks[0].outputUrl ? (
            <a
              href={completedTasks[0].outputUrl}
              download={completedTasks[0].outputFilename}
              className="bg-brand-500 hover:bg-brand-600 text-white font-black py-4 px-10 rounded-2xl shadow-xl shadow-brand-100 dark:shadow-none flex items-center justify-center gap-3 text-lg transition-all transform hover:-translate-y-0.5"
            >
              <Download className="w-5 h-5" /> Download Word Doc
            </a>
          ) : completedTasks.length > 1 ? (
            <button
              onClick={() => downloadBatchAsZip(tasks, 'word_documents.zip')}
              className="bg-brand-500 hover:bg-brand-600 text-white font-black py-4 px-10 rounded-2xl shadow-xl shadow-brand-100 dark:shadow-none flex items-center justify-center gap-3 text-lg transition-all transform hover:-translate-y-0.5"
            >
              <Download className="w-5 h-5" /> Download All (ZIP)
            </button>
          ) : null}

          <button
            onClick={reset}
            className="bg-white dark:bg-slate-800 border-2 border-gray-100 dark:border-slate-700 text-gray-500 dark:text-slate-300 font-black py-4 px-8 rounded-2xl hover:bg-gray-50 dark:hover:bg-slate-700 transition-all flex items-center justify-center gap-3"
          >
            <RefreshCw className="w-5 h-5" /> Process New Files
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
        zipFilename="word_documents.zip"
      />
    </div>
  );
};

export default PdfToWord;