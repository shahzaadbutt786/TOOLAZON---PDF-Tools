import React, { useState, useRef, useMemo } from 'react';
import {
  FileUp,
  Download,
  Copy,
  Check,
  RefreshCw,
  AlertCircle,
  X,
  Loader2,
  FileText,
  FileArchive,
  Search,
} from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import JSZip from 'jszip';
import {
  emitDocumentCleared,
  emitDocumentDirty,
  emitDocumentDownloaded,
} from '../../contexts/UnsavedChangesContext';

const pdfjs = (pdfjsLib as any).default || pdfjsLib;

if (pdfjs && pdfjs.GlobalWorkerOptions) {
  pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@3.11.174/build/pdf.worker.min.js`;
}

type TextFormat = 'txt' | 'md';

interface ExtractedPageText {
  pageNumber: number;
  lines: Array<{ text: string; fontSize: number }>;
}

interface ExtractedDocEntry {
  id: string;
  file: File;
  pages: ExtractedPageText[];
  medianFontSize: number;
}

function buildDocumentOutput(
  doc: ExtractedDocEntry,
  format: TextFormat,
  includePageHeaders: boolean
): string {
  const parts: string[] = [];
  for (const page of doc.pages) {
    if (includePageHeaders) {
      parts.push(
        format === 'md'
          ? `\n<!-- Page ${page.pageNumber} -->\n\n### Page ${page.pageNumber}\n`
          : `\n===== Page ${page.pageNumber} =====\n`
      );
    }

    for (const line of page.lines) {
      const trimmed = line.text.trim();
      if (!trimmed) continue;
      if (format === 'md') {
        if (line.fontSize >= doc.medianFontSize * 1.42 && trimmed.length < 140) {
          parts.push(`# ${trimmed}`);
        } else if (line.fontSize >= doc.medianFontSize * 1.18 && trimmed.length < 160) {
          parts.push(`## ${trimmed}`);
        } else {
          parts.push(trimmed);
        }
      } else {
        parts.push(trimmed);
      }
    }
  }
  return parts.join('\n').trim();
}

const PdfToText: React.FC = () => {
  const [docs, setDocs] = useState<ExtractedDocEntry[]>([]);
  const [activeDocId, setActiveDocId] = useState<string | null>(null);
  const [step, setStep] = useState<'upload' | 'editor'>('upload');

  const [format, setFormat] = useState<TextFormat>('txt');
  const [includePageHeaders, setIncludePageHeaders] = useState(true);
  const [editedOverrides, setEditedOverrides] = useState<Record<string, string>>({});
  const [searchQuery, setSearchQuery] = useState('');
  const [copied, setCopied] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [isDragOverPage, setIsDragOverPage] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const addMoreInputRef = useRef<HTMLInputElement>(null);

  const extractPdfText = async (file: File): Promise<ExtractedDocEntry> => {
    const buf = await file.arrayBuffer();
    const pdf = await pdfjs.getDocument({ data: buf }).promise;
    const pages: ExtractedPageText[] = [];
    const fontSizes: number[] = [];

    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      const rawItems = (content.items || []) as Array<any>;

      type LineBucket = { y: number; items: Array<{ x: number; str: string; size: number }> };
      const buckets: LineBucket[] = [];

      for (const item of rawItems) {
        if (!item.str) continue;
        const x = item.transform?.[4] ?? 0;
        const y = item.transform?.[5] ?? 0;
        const size = Math.max(6, Math.abs(item.transform?.[0] ?? item.height ?? 11));
        fontSizes.push(size);

        const existing = buckets.find((b) => Math.abs(b.y - y) <= Math.max(3, size * 0.45));
        if (existing) {
          existing.items.push({ x, str: item.str, size });
        } else {
          buckets.push({ y, items: [{ x, str: item.str, size }] });
        }
      }

      buckets.sort((a, b) => b.y - a.y);
      const lines = buckets.map((b) => {
        b.items.sort((a, c) => a.x - c.x);
        const text = b.items.map((it) => it.str).join(' ').replace(/\s+/g, ' ');
        const avgSize =
          b.items.reduce((acc, it) => acc + it.size, 0) / Math.max(1, b.items.length);
        return { text, fontSize: avgSize };
      });

      pages.push({ pageNumber: i, lines });
    }

    try {
      await pdf.destroy();
    } catch {
      // ignore
    }

    fontSizes.sort((a, b) => a - b);
    const medianFontSize =
      fontSizes.length > 0 ? fontSizes[Math.floor(fontSizes.length / 2)] : 11;

    return {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      file,
      pages,
      medianFontSize,
    };
  };

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const pdfs = Array.from(fileList).filter(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );
    if (pdfs.length === 0) {
      setErrorBanner('Please upload valid PDF (.pdf) files.');
      return;
    }

    setErrorBanner(null);
    setStep('editor');
    setLoading(true);
    emitDocumentDirty();

    try {
      const parsed: ExtractedDocEntry[] = [];
      for (const pdfFile of pdfs) {
        parsed.push(await extractPdfText(pdfFile));
      }
      setDocs((prev) => {
        const next = [...prev, ...parsed];
        if (!activeDocId && next.length > 0) {
          setActiveDocId(next[0].id);
        }
        return next;
      });
      if (!activeDocId && parsed.length > 0) {
        setActiveDocId(parsed[0].id);
      }
    } catch (err: any) {
      setErrorBanner(
        err?.name === 'PasswordException'
          ? 'Password protected — unlock first.'
          : 'Failed to extract text from PDF.'
      );
      if (docs.length === 0) setStep('upload');
    } finally {
      setLoading(false);
    }
  };

  const activeDoc = docs.find((d) => d.id === activeDocId) || docs[0] || null;
  const overrideKey = activeDoc ? `${activeDoc.id}:${format}:${includePageHeaders}` : '';

  const activeText = useMemo(() => {
    if (!activeDoc) return '';
    if (editedOverrides[overrideKey] !== undefined) {
      return editedOverrides[overrideKey];
    }
    return buildDocumentOutput(activeDoc, format, includePageHeaders);
  }, [activeDoc, format, includePageHeaders, editedOverrides, overrideKey]);

  const stats = useMemo(() => {
    const trimmed = activeText.trim();
    const words = trimmed ? trimmed.split(/\s+/).length : 0;
    const chars = activeText.length;
    const lines = activeText ? activeText.split('\n').length : 0;
    const matches =
      searchQuery.trim().length > 0
        ? (
            activeText
              .toLowerCase()
              .split(searchQuery.trim().toLowerCase()).length - 1
          )
        : 0;
    return { words, chars, lines, matches };
  }, [activeText, searchQuery]);

  const handleCopy = async () => {
    if (!activeText) return;
    try {
      await navigator.clipboard.writeText(activeText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setErrorBanner('Clipboard permission unavailable. Please use Download instead.');
    }
  };

  const handleDownloadCurrent = () => {
    if (!activeDoc) return;
    const ext = format === 'md' ? 'md' : 'txt';
    const mime = format === 'md' ? 'text/markdown;charset=utf-8' : 'text/plain;charset=utf-8';
    const blob = new Blob([activeText], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeDoc.file.name.replace(/\.pdf$/i, '')}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    emitDocumentDownloaded();
  };

  const handleDownloadAllZip = async () => {
    if (docs.length === 0) return;
    const ext = format === 'md' ? 'md' : 'txt';
    const zip = new JSZip();
    docs.forEach((doc) => {
      const k = `${doc.id}:${format}:${includePageHeaders}`;
      const content =
        editedOverrides[k] !== undefined
          ? editedOverrides[k]
          : buildDocumentOutput(doc, format, includePageHeaders);
      zip.file(`${doc.file.name.replace(/\.pdf$/i, '')}.${ext}`, content);
    });
    const zipBlob = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(zipBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `toolazon_pdf_to_${ext}.zip`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    emitDocumentDownloaded();
  };

  const resetAll = () => {
    setDocs([]);
    setActiveDocId(null);
    setEditedOverrides({});
    setSearchQuery('');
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
          handleFiles(e.dataTransfer.files);
        }}
      >
        <h1 className="text-3xl sm:text-4xl font-bold text-gray-800 dark:text-white mb-2 text-center">
          PDF To Text &amp; Markdown
        </h1>
        <p className="text-gray-500 dark:text-gray-400 text-base sm:text-lg mb-9 text-center max-w-2xl">
          Extract clean reading-order plain text (.txt) or heading-formatted Markdown (.md) directly from PDFs.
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
            data-tour="pdf-text-upload"
            onClick={() => fileInputRef.current?.click()}
            className="w-full bg-brand-500 hover:bg-brand-600 text-white font-bold py-5 px-6 rounded-xl shadow-md transition-all flex items-center justify-center gap-3 text-xl group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
          >
            <FileUp className="w-7 h-7 group-hover:-translate-y-1 transition-transform" />
            <span>Upload PDF file(s)</span>
          </button>
          <input
            type="file"
            ref={fileInputRef}
            onChange={(e) => {
              handleFiles(e.target.files);
              e.target.value = '';
            }}
            accept=".pdf,application/pdf"
            multiple
            className="hidden"
          />
          <p className="text-xs text-center text-gray-500 dark:text-gray-400 mt-4">
            Supports batch PDF uploads, instant live editing, clipboard copy, .txt/.md, and ZIP download.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-transparent flex flex-col font-sans transition-colors">
      <div className="bg-white dark:bg-slate-900 border-b border-gray-200 dark:border-slate-800 py-3 px-4 sm:px-6 sticky top-[60px] z-30 shadow-sm">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-gray-800 dark:text-white truncate">
              {activeDoc?.file.name || 'PDF To Text'}
            </h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 tabular-nums">
              {activeDoc?.pages.length || 0} pages · {stats.words} words · {stats.chars} chars
            </p>
          </div>

          <div data-tour="pdf-text-controls" className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-0.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setFormat('txt')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  format === 'txt'
                    ? 'bg-white dark:bg-slate-900 text-brand-600 dark:text-brand-400 shadow-xs'
                    : 'text-gray-600 dark:text-gray-300'
                }`}
              >
                Plain Text (.txt)
              </button>
              <button
                type="button"
                onClick={() => setFormat('md')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  format === 'md'
                    ? 'bg-white dark:bg-slate-900 text-brand-600 dark:text-brand-400 shadow-xs'
                    : 'text-gray-600 dark:text-gray-300'
                }`}
              >
                Markdown (.md)
              </button>
            </div>

            <label className="flex items-center gap-1.5 text-xs font-medium text-gray-700 dark:text-gray-300 cursor-pointer select-none px-2">
              <input
                type="checkbox"
                checked={includePageHeaders}
                onChange={(e) => setIncludePageHeaders(e.target.checked)}
                className="rounded border-gray-300 text-brand-500 focus:ring-brand-500"
              />
              <span>Page Headers</span>
            </label>

            <button
              type="button"
              onClick={() => addMoreInputRef.current?.click()}
              className="px-3 py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors"
            >
              + Add PDF
            </button>
            <input
              type="file"
              ref={addMoreInputRef}
              onChange={(e) => {
                handleFiles(e.target.files);
                e.target.value = '';
              }}
              accept=".pdf,application/pdf"
              multiple
              className="hidden"
            />

            <button
              type="button"
              onClick={resetAll}
              className="px-3 py-2 rounded-xl text-xs font-semibold border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-slate-700 flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          </div>
        </div>
      </div>

      <div className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 space-y-5">
        {errorBanner && (
          <div className="flex items-center justify-between gap-3 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 px-4 py-3 rounded-xl text-sm">
            <span className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {errorBanner}
            </span>
            <button type="button" onClick={() => setErrorBanner(null)} aria-label="Dismiss error">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {docs.length > 1 && (
          <div className="flex flex-wrap gap-2">
            {docs.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => setActiveDocId(d.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors flex items-center gap-1.5 ${
                  d.id === activeDoc?.id
                    ? 'bg-brand-50 dark:bg-brand-950/40 border-brand-400 text-brand-700 dark:text-brand-300'
                    : 'bg-white dark:bg-slate-900 border-gray-200 dark:border-slate-800 text-gray-600 dark:text-gray-300'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span className="max-w-[180px] truncate">{d.file.name}</span>
              </button>
            ))}
          </div>
        )}

        {loading ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800 p-16 flex flex-col items-center gap-3">
            <Loader2 className="w-8 h-8 animate-spin text-brand-500" />
            <span className="text-sm font-medium text-gray-500 dark:text-gray-400">
              Extracting text across PDF pages...
            </span>
          </div>
        ) : (
          <section
            data-tour="pdf-text-preview"
            className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col"
          >
            <div className="px-4 py-3 border-b border-gray-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/90 flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Count / search term in extracted text..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-gray-800 dark:text-white"
                />
              </div>
              <div className="flex items-center gap-4 text-xs text-gray-500 dark:text-gray-400 tabular-nums">
                {searchQuery.trim() && (
                  <span className="font-semibold text-brand-600 dark:text-brand-400">
                    {stats.matches} {stats.matches === 1 ? 'match' : 'matches'}
                  </span>
                )}
                <span>{stats.lines} lines</span>
                <span>{stats.words} words</span>
              </div>
            </div>

            <textarea
              value={activeText}
              onChange={(e) => {
                if (!overrideKey) return;
                setEditedOverrides((prev) => ({
                  ...prev,
                  [overrideKey]: e.target.value,
                }));
              }}
              rows={18}
              spellCheck={false}
              placeholder="No embedded text detected in this PDF. For image-only scans, use our OCR tool."
              className="w-full p-5 bg-white dark:bg-slate-950 text-gray-800 dark:text-gray-100 font-mono text-xs sm:text-sm leading-relaxed focus:outline-none resize-y min-h-[420px]"
            />
          </section>
        )}
      </div>

      <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border-t border-gray-200 dark:border-slate-800 p-4 sticky bottom-0 z-30 flex flex-wrap justify-center gap-3 shadow-[0_-4px_20px_rgba(0,0,0,0.05)]">
        <button
          type="button"
          onClick={handleCopy}
          disabled={!activeText}
          className="px-5 py-3 rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-brand-400 text-gray-700 dark:text-gray-200 font-semibold text-sm flex items-center gap-2 transition-colors disabled:opacity-40"
        >
          {copied ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
          <span>{copied ? 'Copied!' : 'Copy Text'}</span>
        </button>

        <button
          type="button"
          data-tour="pdf-text-export"
          onClick={handleDownloadCurrent}
          disabled={!activeDoc || loading}
          className="bg-brand-500 hover:bg-brand-600 disabled:opacity-50 text-white font-bold py-3 px-8 rounded-xl shadow-lg flex items-center gap-2 text-sm sm:text-base transition-all"
        >
          <Download className="w-4 h-4 sm:w-5 sm:h-5" />
          <span>Download .{format === 'md' ? 'MD' : 'TXT'}</span>
        </button>

        {docs.length > 1 && (
          <button
            type="button"
            onClick={handleDownloadAllZip}
            className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 px-6 rounded-xl shadow-lg flex items-center gap-2 text-sm sm:text-base transition-all"
          >
            <FileArchive className="w-4 h-4 sm:w-5 sm:h-5" />
            <span>Download All ({docs.length}) ZIP</span>
          </button>
        )}
      </div>
    </div>
  );
};

export default PdfToText;
