import React, { useState, useRef, useEffect } from 'react';
import {
  FileUp,
  FileText,
  Download,
  Check,
  RefreshCw,
  AlertCircle,
  X,
  Loader2,
  ArrowLeft,
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';
import { parseDocxToHtml } from '../../utils/ooxmlParser';
import {
  emitDocumentCleared,
  emitDocumentDirty,
  emitDocumentDownloaded,
} from '../../contexts/UnsavedChangesContext';
import ProcessingOverlay from '../ProcessingOverlay';

type PaperSize = 'a4' | 'letter';
type MarginPreset = 'compact' | 'normal' | 'wide';
type FontStylePreset = 'sans' | 'serif' | 'mono';

function rtfToPlainHtml(rtfText: string): string {
  const cleaned = rtfText
    .replace(/\\par[d]?/g, '\n')
    .replace(/\{\*?\\[^{}]+\}/g, '')
    .replace(/\\[a-zA-Z]+-?\d*\s?/g, '')
    .replace(/[{}]/g, '')
    .trim();
  return cleaned
    .split(/\r?\n/)
    .map((line) =>
      line.trim()
        ? `<p>${line
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')}</p>`
        : '<p style="min-height:0.8em;"></p>'
    )
    .join('\n');
}

function plainTextToHtml(text: string): string {
  return text
    .split(/\r?\n/)
    .map((line) =>
      line.trim()
        ? `<p>${line
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')}</p>`
        : '<p style="min-height:0.8em;"></p>'
    )
    .join('\n');
}

const WordToPdf: React.FC = () => {
  const [file, setFile] = useState<File | null>(null);
  const [step, setStep] = useState<'upload' | 'editor' | 'success'>('upload');

  const [docHtml, setDocHtml] = useState<string>('');
  const [docTitle, setDocTitle] = useState<string>('Document');
  const [wordCount, setWordCount] = useState<number>(0);

  const [paperSize, setPaperSize] = useState<PaperSize>('a4');
  const [margins, setMargins] = useState<MarginPreset>('normal');
  const [fontPreset, setFontPreset] = useState<FontStylePreset>('sans');

  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [isDragOverPage, setIsDragOverPage] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const paperSheetRef = useRef<HTMLDivElement>(null);
  const pdfUrlRef = useRef<string | null>(pdfUrl);
  pdfUrlRef.current = pdfUrl;

  useEffect(() => {
    return () => {
      if (pdfUrlRef.current) URL.revokeObjectURL(pdfUrlRef.current);
    };
  }, []);

  const handleFileUpload = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const picked = fileList[0];
    const lower = picked.name.toLowerCase();

    if (
      !lower.endsWith('.docx') &&
      !lower.endsWith('.txt') &&
      !lower.endsWith('.rtf') &&
      !lower.endsWith('.md')
    ) {
      setErrorBanner(
        lower.endsWith('.doc')
          ? 'Legacy binary .doc files are not supported in browser. Save as .docx or .rtf and upload again.'
          : 'Please upload a .docx, .rtf, or .txt document.'
      );
      return;
    }

    setErrorBanner(null);
    if (pdfUrl) {
      URL.revokeObjectURL(pdfUrl);
      setPdfUrl(null);
    }

    setFile(picked);
    setStep('editor');
    setLoading(true);
    emitDocumentDirty();

    try {
      if (lower.endsWith('.docx')) {
        const buf = await picked.arrayBuffer();
        const parsed = await parseDocxToHtml(buf);
        setDocHtml(parsed.html);
        setDocTitle(parsed.title || picked.name.replace(/\.docx$/i, ''));
        setWordCount(parsed.wordCount);
      } else if (lower.endsWith('.rtf')) {
        const text = await picked.text();
        const html = rtfToPlainHtml(text);
        setDocHtml(html);
        setDocTitle(picked.name.replace(/\.rtf$/i, ''));
        setWordCount(text.trim() ? text.trim().split(/\s+/).length : 0);
      } else {
        const text = await picked.text();
        setDocHtml(plainTextToHtml(text));
        setDocTitle(picked.name.replace(/\.(txt|md)$/i, ''));
        setWordCount(text.trim() ? text.trim().split(/\s+/).length : 0);
      }
    } catch (err: any) {
      setErrorBanner(err?.message || 'Failed to parse Word document.');
      setStep('upload');
      setFile(null);
    } finally {
      setLoading(false);
    }
  };

  const handleConvertToPdf = async () => {
    if (!paperSheetRef.current || !file) return;
    setProcessing(true);
    setProgress(15);
    setErrorBanner(null);

    try {
      const sheet = paperSheetRef.current;
      const canvas = await html2canvas(sheet, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff',
        logging: false,
      });
      setProgress(65);

      const isLetter = paperSize === 'letter';
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'pt',
        format: isLetter ? 'letter' : 'a4',
      });

      const pageW = pdf.internal.pageSize.getWidth();
      const pageH = pdf.internal.pageSize.getHeight();
      const imgData = canvas.toDataURL('image/jpeg', 0.94);

      const imgHeightPt = (canvas.height * pageW) / canvas.width;
      let heightLeft = imgHeightPt;
      let position = 0;

      pdf.addImage(imgData, 'JPEG', 0, position, pageW, imgHeightPt);
      heightLeft -= pageH;

      while (heightLeft > 2) {
        position -= pageH;
        pdf.addPage();
        pdf.addImage(imgData, 'JPEG', 0, position, pageW, imgHeightPt);
        heightLeft -= pageH;
      }

      const blob = pdf.output('blob');
      if (pdfUrl) URL.revokeObjectURL(pdfUrl);
      const url = URL.createObjectURL(blob);
      setPdfUrl(url);
      setProgress(100);
      setStep('success');
    } catch {
      setErrorBanner('Failed to render document into PDF.');
    } finally {
      setProcessing(false);
    }
  };

  const resetAll = () => {
    if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    setPdfUrl(null);
    setFile(null);
    setDocHtml('');
    setWordCount(0);
    setErrorBanner(null);
    setStep('upload');
    emitDocumentCleared();
  };

  if (step === 'upload') {
    return (
      <div
        className="min-h-[80vh] flex flex-col items-center justify-center bg-transparent py-16 px-4 font-sans transition-colors"
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragOverPage(true);
        }}
        onDragLeave={(e) => {
          if (e.currentTarget === e.target) setIsDragOverPage(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragOverPage(false);
          handleFileUpload(e.dataTransfer.files);
        }}
      >
        <h1 className="text-3xl sm:text-4xl font-bold text-gray-800 dark:text-white mb-2 text-center">
          Word (.docx) To PDF
        </h1>
        <p className="text-gray-500 dark:text-gray-400 text-base sm:text-lg mb-9 text-center max-w-2xl">
          Convert Microsoft Word (.docx), RTF, or plain text files into formatted, print-ready PDFs in your browser.
        </p>

        {errorBanner && (
          <div className="w-full max-w-xl mb-5 flex items-center justify-between gap-3 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 px-4 py-3 rounded-xl text-sm">
            <span className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {errorBanner}
            </span>
            <button type="button" onClick={() => setErrorBanner(null)} aria-label="Dismiss error">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <div
          className={`w-full max-w-xl rounded-2xl border-2 border-dashed p-6 transition-all ${
            isDragOverPage
              ? 'border-brand-500 bg-brand-50/70 dark:bg-brand-950/40 scale-[1.01]'
              : 'border-gray-200 dark:border-slate-800 bg-white/85 dark:bg-slate-900/75'
          }`}
        >
          <button
            type="button"
            data-tour="word-pdf-upload"
            onClick={() => fileInputRef.current?.click()}
            className="w-full bg-brand-500 hover:bg-brand-600 text-white font-bold py-5 px-6 rounded-xl shadow-md transition-all flex items-center justify-center gap-3 text-xl group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
          >
            <FileUp className="w-7 h-7 group-hover:-translate-y-1 transition-transform" />
            <span>Upload Word (.docx) File</span>
          </button>
          <input
            type="file"
            ref={fileInputRef}
            onChange={(e) => {
              handleFileUpload(e.target.files);
              e.target.value = '';
            }}
            accept=".docx,.rtf,.txt,.md,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            className="hidden"
          />
          <p className="text-xs text-center text-gray-500 dark:text-gray-400 mt-4">
            Preserves headings, bold/italic formatting, bullet lists, tables, and embedded images cleanly.
          </p>
        </div>
      </div>
    );
  }

  if (step === 'success' && pdfUrl) {
    const outName = `${(file?.name || 'document').replace(/\.[^.]+$/, '')}.pdf`;
    return (
      <div className="min-h-[80vh] bg-transparent flex flex-col items-center pt-12 pb-16 px-4 font-sans transition-colors">
        <h2 className="text-3xl font-bold text-gray-800 dark:text-white mb-6 text-center">
          Your Word document is now a PDF
        </h2>
        <div className="bg-white dark:bg-slate-900 p-8 rounded-2xl shadow-sm border border-gray-200 dark:border-slate-800 max-w-xl w-full text-center">
          <div className="w-16 h-16 bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 rounded-full flex items-center justify-center mx-auto mb-5">
            <Check className="w-8 h-8" />
          </div>
          <div className="font-bold text-gray-800 dark:text-white mb-1 truncate">{outName}</div>
          <p className="text-sm text-gray-500 dark:text-gray-400 mb-7 tabular-nums">
            {docTitle} · {wordCount} words · {paperSize.toUpperCase()}
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <a
              href={pdfUrl}
              download={outName}
              onClick={() => emitDocumentDownloaded()}
              className="bg-brand-500 hover:bg-brand-600 text-white font-bold py-3 px-7 rounded-xl shadow-md flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              <Download className="w-5 h-5" />
              Download PDF
            </a>
            <button
              type="button"
              onClick={() => setStep('editor')}
              className="bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-700 text-gray-700 dark:text-gray-200 font-semibold py-3 px-5 rounded-xl hover:bg-gray-50 dark:hover:bg-slate-700 flex items-center justify-center gap-2"
            >
              <ArrowLeft className="w-4 h-4" />
              Adjust Layout
            </button>
            <button
              type="button"
              onClick={resetAll}
              className="bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-700 text-gray-700 dark:text-gray-200 font-medium py-3 px-5 rounded-xl hover:bg-gray-50 dark:hover:bg-slate-700 flex items-center justify-center gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              New File
            </button>
          </div>
        </div>
      </div>
    );
  }

  const paddingClass =
    margins === 'compact' ? 'p-8' : margins === 'wide' ? 'p-16' : 'p-12';
  const fontClass =
    fontPreset === 'serif'
      ? 'font-serif'
      : fontPreset === 'mono'
      ? 'font-mono'
      : 'font-sans';

  return (
    <div className="min-h-screen bg-transparent flex flex-col font-sans transition-colors">
      {processing && <ProcessingOverlay status="Converting Word Document to PDF..." progress={progress} />}

      <div className="bg-white dark:bg-slate-900 border-b border-gray-200 dark:border-slate-800 py-3 px-4 sm:px-6 sticky top-[60px] z-30 shadow-sm">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-gray-800 dark:text-white truncate">
              {file?.name || 'Word To PDF'}
            </h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 tabular-nums">
              {wordCount} words · Paper: {paperSize.toUpperCase()}
            </p>
          </div>

          <div data-tour="word-pdf-controls" className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-0.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              {(['a4', 'letter'] as const).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setPaperSize(sz)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold uppercase transition-colors ${
                    paperSize === sz
                      ? 'bg-white dark:bg-slate-900 text-brand-600 dark:text-brand-400 shadow-xs'
                      : 'text-gray-600 dark:text-gray-300'
                  }`}
                >
                  {sz}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-0.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              {(['compact', 'normal', 'wide'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMargins(m)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors ${
                    margins === m
                      ? 'bg-white dark:bg-slate-900 text-gray-900 dark:text-white shadow-xs'
                      : 'text-gray-600 dark:text-gray-300'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-0.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              {(['sans', 'serif', 'mono'] as const).map((fp) => (
                <button
                  key={fp}
                  type="button"
                  onClick={() => setFontPreset(fp)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors ${
                    fontPreset === fp
                      ? 'bg-white dark:bg-slate-900 text-gray-900 dark:text-white shadow-xs'
                      : 'text-gray-600 dark:text-gray-300'
                  }`}
                >
                  {fp}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={resetAll}
              className="px-3 py-2 rounded-xl text-xs font-semibold border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-slate-700 flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Change File</span>
            </button>
          </div>
        </div>
      </div>

      <div className="flex-1 bg-slate-100/80 dark:bg-slate-950/70 py-8 px-4 overflow-auto">
        {errorBanner && (
          <div className="max-w-3xl mx-auto mb-5 flex items-center justify-between gap-3 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 px-4 py-3 rounded-xl text-sm">
            <span className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {errorBanner}
            </span>
            <button type="button" onClick={() => setErrorBanner(null)} aria-label="Dismiss error">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {loading ? (
          <div className="max-w-3xl mx-auto bg-white dark:bg-slate-900 rounded-2xl p-16 flex flex-col items-center gap-3 shadow-sm">
            <Loader2 className="w-8 h-8 animate-spin text-brand-500" />
            <span className="text-sm font-medium text-gray-500 dark:text-gray-400">
              Parsing Word document layout...
            </span>
          </div>
        ) : (
          <div
            data-tour="word-pdf-preview"
            className="mx-auto shadow-xl rounded-sm bg-white text-slate-900 border border-gray-200"
            style={{ width: paperSize === 'letter' ? '816px' : '794px', maxWidth: '100%' }}
          >
            <div
              ref={paperSheetRef}
              className={`${paddingClass} ${fontClass} bg-white text-slate-900 leading-relaxed space-y-3 [&>h1]:text-2xl [&>h1]:font-bold [&>h1]:text-slate-950 [&>h1]:mb-3 [&>h2]:text-xl [&>h2]:font-bold [&>h2]:text-slate-900 [&>h2]:mt-4 [&>h2]:mb-2 [&>h3]:text-lg [&>h3]:font-semibold [&>h3]:mt-3 [&>p]:text-[14.5px] [&>p]:text-slate-800 [&>ul]:text-[14.5px] [&>ul>li]:mb-1`}
              dangerouslySetInnerHTML={{ __html: docHtml }}
            />
          </div>
        )}
      </div>

      <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border-t border-gray-200 dark:border-slate-800 p-4 sticky bottom-0 z-30 flex justify-center shadow-[0_-4px_20px_rgba(0,0,0,0.05)]">
        <button
          type="button"
          data-tour="word-pdf-export"
          onClick={handleConvertToPdf}
          disabled={processing || loading || !docHtml}
          className="bg-brand-500 hover:bg-brand-600 disabled:opacity-50 text-white font-bold py-3.5 px-9 rounded-xl shadow-lg flex items-center gap-2.5 text-base transition-all"
        >
          <FileText className="w-5 h-5" />
          <span>Convert &amp; Download PDF</span>
        </button>
      </div>
    </div>
  );
};

export default WordToPdf;
