import React, { useState, useRef, useEffect } from 'react';
import { FileUp, ChevronDown, Check, Loader2, Download, RefreshCw, FileSpreadsheet, AlertTriangle } from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import * as XLSX from 'xlsx';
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

const PdfToExcel: React.FC = () => {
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
      const target = prev.find((item) => item.id === id);
      if (target?.outputUrl) URL.revokeObjectURL(target.outputUrl);
      const next = prev.filter((item) => item.id !== id);
      if (next.length === 0) setStep('upload');
      return next;
    });
  };

  const convertSinglePdf = async (
    file: File,
    onPageProgress: (frac: number) => void
  ): Promise<{ blob: Blob; filename: string; detailText: string }> => {
    const arrayBuffer = await file.arrayBuffer();
    const loadingTask = pdfjs.getDocument({ data: arrayBuffer });
    const pdf = await loadingTask.promise;
    const lib = (XLSX as any).default || XLSX;
    const workbook = lib.utils.book_new();

    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const textContent = await page.getTextContent();

      const items = textContent.items
        .map((item: any) => ({
          text: item.str,
          x: item.transform[4],
          y: item.transform[5],
          width: item.width,
        }))
        .filter((item: any) => item.text.trim() !== '');

      items.sort((a: any, b: any) => {
        if (Math.abs(a.y - b.y) > 5) return b.y - a.y;
        return a.x - b.x;
      });

      const rows: any[][] = [];
      if (items.length > 0) {
        let currentRow: any[] = [];
        let currentY = items[0].y;

        for (const item of items) {
          if (Math.abs(item.y - currentY) > 5) {
            rows.push(currentRow);
            currentRow = [];
            currentY = item.y;
          }
          currentRow.push(item.text);
        }
        if (currentRow.length > 0) rows.push(currentRow);
      }

      const worksheet = lib.utils.aoa_to_sheet(rows);
      lib.utils.book_append_sheet(workbook, worksheet, `Page ${i}`);
      onPageProgress(i / pdf.numPages);
    }

    const wbout = lib.write(workbook, { bookType: 'xlsx', type: 'array' });
    const blob = new Blob([wbout], { type: 'application/octet-stream' });
    const baseName = file.name.replace(/\.pdf$/i, '');
    return {
      blob,
      filename: `${baseName}.xlsx`,
      detailText: `${pdf.numPages} ${pdf.numPages === 1 ? 'sheet' : 'sheets'}`,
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
        const { blob, filename, detailText } = await convertSinglePdf(current.file, (pageFrac) => {
          setProgress(Math.round(((i + pageFrac) / queue.length) * 100));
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
        <h1 className="text-4xl font-bold text-gray-800 dark:text-white mb-2 text-center">
          {t('tool.pdf-excel.title')}
        </h1>
        <p className="text-gray-500 dark:text-gray-400 text-lg mb-10 text-center">
          {t('tool.pdf-excel.desc')}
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
          {t('tool.pdf-excel.title')}
        </h2>

        <div className="w-full max-w-2xl mb-6">
          {processing && (
            <div className="mb-4 bg-white dark:bg-slate-900 p-4 rounded-xl border border-gray-200 dark:border-slate-800">
              <div className="flex justify-between text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1.5">
                <span>Extracting data to Excel...</span>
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
            zipFilename="excel_spreadsheets.zip"
            showPreview
          />
        </div>

        <div className="bg-white dark:bg-slate-900 p-8 rounded-lg shadow-sm border border-gray-100 dark:border-slate-800 max-w-lg w-full text-center">
          <div className="mb-8">
            <FileSpreadsheet className="w-16 h-16 text-brand-500 mx-auto mb-4" />
            <p className="text-gray-600 dark:text-gray-300">
              Extract data and tables to Excel format.
            </p>
            <div className="mt-4 p-3 bg-yellow-50 dark:bg-amber-950/50 text-yellow-800 dark:text-amber-300 border border-yellow-200/70 dark:border-amber-900 text-sm rounded flex items-start gap-2 text-left rtl:text-right">
              <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span>Complex table layouts may require manual adjustment after conversion.</span>
            </div>
          </div>

          <button
            onClick={convertBatch}
            disabled={processing || pendingOrFailedCount === 0}
            className="w-full bg-brand-500 hover:bg-brand-600 text-white font-bold py-4 rounded-lg shadow-md flex items-center justify-center gap-2 text-lg transition-colors disabled:opacity-70"
          >
            {processing ? <Loader2 className="w-5 h-5 animate-spin" /> : null}
            {processing
              ? 'Converting...'
              : tasks.length > 1
              ? `Convert ${pendingOrFailedCount} PDFs to Excel`
              : 'Convert to Excel'}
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

  return (
    <div className="min-h-[80vh] bg-transparent flex flex-col items-center pt-12 pb-16 px-4 font-sans transition-colors">
      <h2 className="text-3xl font-bold text-gray-800 dark:text-white mb-6">
        {completedTasks.length === 1 ? 'Your spreadsheet is ready' : 'Spreadsheets are ready'}
      </h2>
      <div className="bg-white dark:bg-slate-900 p-8 rounded-lg shadow-sm border border-gray-100 dark:border-slate-800 max-w-2xl w-full text-center mb-6">
        <div className="w-16 h-16 bg-green-100 dark:bg-green-950 text-green-600 dark:text-green-400 rounded-full flex items-center justify-center mx-auto mb-6">
          <Check className="w-8 h-8" />
        </div>
        <p className="text-gray-500 dark:text-gray-400 mb-8">
          {completedTasks.length === 1
            ? 'PDF data extracted successfully.'
            : `${completedTasks.length} of ${tasks.length} PDF files converted to Excel successfully.`}
        </p>
        <div className="flex flex-col sm:flex-row gap-4 justify-center">
          {completedTasks.length === 1 && completedTasks[0].outputUrl ? (
            <a
              href={completedTasks[0].outputUrl}
              download={completedTasks[0].outputFilename}
              className="bg-brand-500 hover:bg-brand-600 text-white font-bold py-3 px-8 rounded-md shadow-md flex items-center justify-center gap-2 transition-colors"
            >
              <Download className="w-5 h-5" /> Download Excel
            </a>
          ) : completedTasks.length > 1 ? (
            <button
              onClick={() => downloadBatchAsZip(tasks, 'excel_spreadsheets.zip')}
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
        zipFilename="excel_spreadsheets.zip"
      />
    </div>
  );
};

export default PdfToExcel;