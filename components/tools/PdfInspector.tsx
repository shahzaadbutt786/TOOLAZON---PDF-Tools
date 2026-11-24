import React, { useState, useRef } from 'react';
import {
  FileUp,
  ScanSearch,
  Download,
  Copy,
  Check,
  RefreshCw,
  AlertCircle,
  X,
  Loader2,
} from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import { emitDocumentCleared, emitDocumentDirty, emitDocumentDownloaded } from '../../contexts/UnsavedChangesContext';

const pdfjs = (pdfjsLib as any).default || pdfjsLib;

if (pdfjs && pdfjs.GlobalWorkerOptions) {
  pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@3.11.174/build/pdf.worker.min.js`;
}

interface PageBreakdownRow {
  pageNumber: number;
  widthPt: number;
  heightPt: number;
  paperGuess: string;
  rotation: number;
  words: number;
  chars: number;
}

interface PdfInspectionReport {
  filename: string;
  fileSizeBytes: number;
  pageCount: number;
  totalWords: number;
  totalChars: number;
  totalCharsNoSpaces: number;
  readingMinutes: number;
  fonts: string[];
  metadata: {
    title: string;
    author: string;
    subject: string;
    creator: string;
    producer: string;
    pdfFormatVersion: string;
  };
  pages: PageBreakdownRow[];
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function detectPaperLabel(wPt: number, hPt: number): string {
  const short = Math.min(wPt, hPt);
  const long = Math.max(wPt, hPt);
  const orient = wPt > hPt ? 'Landscape' : 'Portrait';
  if (Math.abs(short - 595) <= 6 && Math.abs(long - 842) <= 6) return `A4 (${orient})`;
  if (Math.abs(short - 612) <= 6 && Math.abs(long - 792) <= 6) return `Letter (${orient})`;
  if (Math.abs(short - 612) <= 6 && Math.abs(long - 1008) <= 6) return `Legal (${orient})`;
  if (Math.abs(short - 842) <= 6 && Math.abs(long - 1191) <= 6) return `A3 (${orient})`;
  if (Math.abs(short - 420) <= 6 && Math.abs(long - 595) <= 6) return `A5 (${orient})`;
  return `${Math.round(wPt)}×${Math.round(hPt)} pt`;
}

const PdfInspector: React.FC = () => {
  const [report, setReport] = useState<PdfInspectionReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [isDragOverPage, setIsDragOverPage] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const inspectFile = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const picked = Array.from(fileList).find(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );
    if (!picked) {
      setErrorBanner('Please upload a valid PDF (.pdf) file.');
      return;
    }

    setErrorBanner(null);
    setLoading(true);
    emitDocumentDirty();

    try {
      const buf = await picked.arrayBuffer();
      const pdf = await pdfjs.getDocument({ data: buf }).promise;
      const metaObj = await pdf.getMetadata().catch(() => ({ info: {} }));
      const info = (metaObj?.info || {}) as Record<string, any>;

      const rows: PageBreakdownRow[] = [];
      const fontSet = new Set<string>();
      let totalWords = 0;
      let totalChars = 0;
      let totalCharsNoSpaces = 0;

      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const vp = page.getViewport({ scale: 1.0 });
        const content = await page.getTextContent();
        const pageText = (content.items || [])
          .map((it: any) => it.str || '')
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim();

        const styles = (content.styles || {}) as Record<string, { fontFamily?: string }>;
        Object.values(styles).forEach((st) => {
          if (st?.fontFamily) fontSet.add(st.fontFamily);
        });

        const words = pageText ? pageText.split(/\s+/).length : 0;
        const chars = pageText.length;
        const charsNoSpace = pageText.replace(/\s/g, '').length;

        totalWords += words;
        totalChars += chars;
        totalCharsNoSpaces += charsNoSpace;

        rows.push({
          pageNumber: i,
          widthPt: Math.round(vp.width),
          heightPt: Math.round(vp.height),
          paperGuess: detectPaperLabel(vp.width, vp.height),
          rotation: page.rotate || 0,
          words,
          chars,
        });
      }

      try {
        await pdf.destroy();
      } catch {
        // ignore
      }

      setReport({
        filename: picked.name,
        fileSizeBytes: picked.size,
        pageCount: pdf.numPages,
        totalWords,
        totalChars,
        totalCharsNoSpaces,
        readingMinutes: Math.max(1, Math.ceil(totalWords / 225)),
        fonts: Array.from(fontSet),
        metadata: {
          title: String(info.Title || '—'),
          author: String(info.Author || '—'),
          subject: String(info.Subject || '—'),
          creator: String(info.Creator || '—'),
          producer: String(info.Producer || '—'),
          pdfFormatVersion: String(info.PDFFormatVersion || '—'),
        },
        pages: rows,
      });
    } catch (err: any) {
      setErrorBanner(
        err?.name === 'PasswordException'
          ? 'Password protected — unlock first.'
          : 'Failed to inspect PDF document.'
      );
      setReport(null);
    } finally {
      setLoading(false);
    }
  };

  const copySummary = async () => {
    if (!report) return;
    const text = [
      `File: ${report.filename}`,
      `Size: ${formatBytes(report.fileSizeBytes)}`,
      `Pages: ${report.pageCount}`,
      `Words: ${report.totalWords}`,
      `Characters: ${report.totalChars} (${report.totalCharsNoSpaces} without spaces)`,
      `Est. Reading Time: ${report.readingMinutes} min`,
      `Title: ${report.metadata.title}`,
      `Author: ${report.metadata.author}`,
      `PDF Version: ${report.metadata.pdfFormatVersion}`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const downloadJson = () => {
    if (!report) return;
    const blob = new Blob([JSON.stringify(report, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${report.filename.replace(/\.pdf$/i, '')}_inspection.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    emitDocumentDownloaded();
  };

  const downloadCsv = () => {
    if (!report) return;
    const header = 'Page,Width(pt),Height(pt),PaperSize,Rotation(deg),Words,Characters';
    const lines = report.pages.map(
      (r) =>
        `${r.pageNumber},${r.widthPt},${r.heightPt},"${r.paperGuess}",${r.rotation},${r.words},${r.chars}`
    );
    const blob = new Blob([[header, ...lines].join('\n')], {
      type: 'text/csv;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${report.filename.replace(/\.pdf$/i, '')}_pages.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    emitDocumentDownloaded();
  };

  const resetAll = () => {
    setReport(null);
    setErrorBanner(null);
    emitDocumentCleared();
  };

  if (!report && !loading) {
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
          inspectFile(e.dataTransfer.files);
        }}
      >
        <h1 className="text-3xl sm:text-4xl font-bold text-gray-800 dark:text-white mb-2 text-center">
          PDF Word Counter &amp; Inspector
        </h1>
        <p className="text-gray-500 dark:text-gray-400 text-base sm:text-lg mb-9 text-center max-w-2xl">
          Audit exact word &amp; character counts, reading time, paper sizes, fonts, and metadata per page locally.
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
            data-tour="inspector-upload"
            onClick={() => fileInputRef.current?.click()}
            className="w-full bg-brand-500 hover:bg-brand-600 text-white font-bold py-5 px-6 rounded-xl shadow-md transition-all flex items-center justify-center gap-3 text-xl group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
          >
            <FileUp className="w-7 h-7 group-hover:-translate-y-1 transition-transform" />
            <span>Upload PDF to Inspect</span>
          </button>
          <input
            type="file"
            ref={fileInputRef}
            onChange={(e) => {
              inspectFile(e.target.files);
              e.target.value = '';
            }}
            accept=".pdf,application/pdf"
            className="hidden"
          />
          <p className="text-xs text-center text-gray-500 dark:text-gray-400 mt-4">
            Instant client-side structural &amp; word audit with JSON and CSV exports.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[85vh] bg-transparent py-8 px-4 sm:px-6 font-sans transition-colors">
      <div className="max-w-6xl mx-auto space-y-6">
        {loading ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800 p-16 flex flex-col items-center gap-3 shadow-sm">
            <Loader2 className="w-8 h-8 animate-spin text-brand-500" />
            <span className="text-sm font-medium text-gray-500 dark:text-gray-400">
              Counting words, dimensions, and metadata across pages...
            </span>
          </div>
        ) : report ? (
          <>
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800 p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <ScanSearch className="w-6 h-6 text-brand-500 shrink-0" />
                <div className="min-w-0">
                  <h2 className="text-lg font-bold text-gray-800 dark:text-white truncate">
                    {report.filename}
                  </h2>
                  <p className="text-xs text-gray-500 dark:text-gray-400 tabular-nums">
                    {formatBytes(report.fileSizeBytes)} · PDF v{report.metadata.pdfFormatVersion}
                  </p>
                </div>
              </div>

              <div data-tour="inspector-export" className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={copySummary}
                  className="px-3.5 py-2 rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:border-brand-400 flex items-center gap-1.5"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Copied' : 'Copy Summary'}</span>
                </button>
                <button
                  type="button"
                  onClick={downloadCsv}
                  className="px-3.5 py-2 rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:border-brand-400 flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>CSV</span>
                </button>
                <button
                  type="button"
                  onClick={downloadJson}
                  className="px-3.5 py-2 rounded-xl bg-brand-500 hover:bg-brand-600 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>JSON Report</span>
                </button>
                <button
                  type="button"
                  onClick={resetAll}
                  className="px-3.5 py-2 rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-slate-700 flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Inspect Another</span>
                </button>
              </div>
            </div>

            {/* Key KPI Grid */}
            <section
              data-tour="inspector-summary"
              className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4"
            >
              {[
                { label: 'Total Words', value: report.totalWords.toLocaleString() },
                { label: 'Characters', value: report.totalChars.toLocaleString() },
                { label: 'Chars (No Spaces)', value: report.totalCharsNoSpaces.toLocaleString() },
                { label: 'Pages', value: String(report.pageCount) },
                { label: 'Est. Reading Time', value: `${report.readingMinutes} min` },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800 p-4 shadow-sm"
                >
                  <div className="text-xs font-medium text-gray-500 dark:text-gray-400">
                    {stat.label}
                  </div>
                  <div className="text-2xl font-bold text-gray-900 dark:text-white mt-1 tabular-nums">
                    {stat.value}
                  </div>
                </div>
              ))}
            </section>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Metadata & Fonts */}
              <div className="lg:col-span-4 bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800 p-5 shadow-sm space-y-4">
                <h3 className="text-sm font-bold text-gray-800 dark:text-white">
                  Document Metadata
                </h3>
                <dl className="space-y-2.5 text-xs">
                  {(
                    [
                      ['Title', report.metadata.title],
                      ['Author', report.metadata.author],
                      ['Subject', report.metadata.subject],
                      ['Creator', report.metadata.creator],
                      ['Producer', report.metadata.producer],
                    ] as const
                  ).map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-3 border-b border-gray-100 dark:border-slate-800 pb-2">
                      <dt className="font-semibold text-gray-500 dark:text-gray-400">{k}</dt>
                      <dd className="text-gray-800 dark:text-gray-200 text-right truncate max-w-[65%]">
                        {v}
                      </dd>
                    </div>
                  ))}
                </dl>

                {report.fonts.length > 0 && (
                  <div className="pt-2">
                    <h4 className="text-xs font-bold text-gray-700 dark:text-gray-300 mb-2">
                      Detected Text Styles ({report.fonts.length})
                    </h4>
                    <div className="flex flex-wrap gap-1.5">
                      {report.fonts.slice(0, 12).map((f) => (
                        <span
                          key={f}
                          className="text-[11px] px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono"
                        >
                          {f}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Per-Page Breakdown */}
              <div className="lg:col-span-8 bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800 shadow-sm overflow-hidden">
                <div className="px-5 py-3.5 border-b border-gray-100 dark:border-slate-800 flex items-center justify-between">
                  <h3 className="text-sm font-bold text-gray-800 dark:text-white">
                    Page-by-Page Breakdown
                  </h3>
                  <span className="text-xs text-gray-500 dark:text-gray-400 tabular-nums">
                    {report.pages.length} rows
                  </span>
                </div>
                <div className="overflow-x-auto max-h-[460px]">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-800/70 text-gray-500 dark:text-gray-400 sticky top-0">
                      <tr>
                        <th className="py-2.5 px-4 font-semibold">Page</th>
                        <th className="py-2.5 px-4 font-semibold">Dimensions</th>
                        <th className="py-2.5 px-4 font-semibold">Paper Size</th>
                        <th className="py-2.5 px-4 font-semibold">Rotate</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Words</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Chars</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 dark:divide-slate-800">
                      {report.pages.map((row) => (
                        <tr key={row.pageNumber} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                          <td className="py-2.5 px-4 font-bold text-gray-800 dark:text-white tabular-nums">
                            #{row.pageNumber}
                          </td>
                          <td className="py-2.5 px-4 text-gray-600 dark:text-gray-300 tabular-nums">
                            {row.widthPt} × {row.heightPt} pt
                          </td>
                          <td className="py-2.5 px-4 text-gray-700 dark:text-gray-200">
                            {row.paperGuess}
                          </td>
                          <td className="py-2.5 px-4 text-gray-500 dark:text-gray-400 tabular-nums">
                            {row.rotation}°
                          </td>
                          <td className="py-2.5 px-4 font-semibold text-gray-800 dark:text-white text-right tabular-nums">
                            {row.words.toLocaleString()}
                          </td>
                          <td className="py-2.5 px-4 text-gray-600 dark:text-gray-300 text-right tabular-nums">
                            {row.chars.toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
};

export default PdfInspector;
