import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  FileUp,
  Bookmark,
  Download,
  RefreshCw,
  AlertCircle,
  X,
  Loader2,
  FileArchive,
  Check,
  Scissors,
} from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import { PDFDocument } from 'pdf-lib';
import JSZip from 'jszip';
import {
  emitDocumentCleared,
  emitDocumentDirty,
  emitDocumentDownloaded,
} from '../../contexts/UnsavedChangesContext';
import ProcessingOverlay from '../ProcessingOverlay';

const pdfjs = (pdfjsLib as any).default || pdfjsLib;

if (pdfjs && pdfjs.GlobalWorkerOptions) {
  pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@3.11.174/build/pdf.worker.min.js`;
}

interface OutlineNode {
  id: string;
  title: string;
  level: number;
  startPage: number; // 1-based
}

interface ChapterSegment {
  id: string;
  index: number;
  title: string;
  level: number;
  startPage: number;
  endPage: number;
  selected: boolean;
  filename: string;
}

interface BuiltChapterFile {
  id: string;
  filename: string;
  startPage: number;
  endPage: number;
  blob: Blob;
  url: string;
}

function sanitizeFilename(raw: string): string {
  return (
    raw
      .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
      .replace(/\s+/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 64) || 'Chapter'
  );
}

const SplitByBookmarksPdf: React.FC = () => {
  const [file, setFile] = useState<File | null>(null);
  const [totalPages, setTotalPages] = useState(0);
  const [step, setStep] = useState<'upload' | 'editor' | 'success'>('upload');

  const [rawBookmarks, setRawBookmarks] = useState<OutlineNode[]>([]);
  const [maxLevel, setMaxLevel] = useState<1 | 2 | 99>(1);
  const [deselectedIds, setDeselectedIds] = useState<Set<string>>(new Set());
  const [fallbackEveryN, setFallbackEveryN] = useState<number>(5);
  const [builtFiles, setBuiltFiles] = useState<BuiltChapterFile[]>([]);

  const [loading, setLoading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [isDragOverPage, setIsDragOverPage] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const builtRef = useRef<BuiltChapterFile[]>(builtFiles);
  builtRef.current = builtFiles;

  useEffect(() => {
    return () => {
      builtRef.current.forEach((f) => URL.revokeObjectURL(f.url));
    };
  }, []);

  const clearBuilt = () => {
    setBuiltFiles((prev) => {
      prev.forEach((f) => URL.revokeObjectURL(f.url));
      return [];
    });
  };

  const resolveDestinationPage = async (pdf: any, dest: any): Promise<number | null> => {
    try {
      let resolved = dest;
      if (typeof dest === 'string') {
        resolved = await pdf.getDestination(dest);
      }
      if (!Array.isArray(resolved) || resolved.length === 0) return null;
      const ref = resolved[0];
      if (typeof ref === 'number') {
        return Math.min(pdf.numPages, Math.max(1, ref + 1));
      }
      if (ref && typeof ref === 'object') {
        const idx = await pdf.getPageIndex(ref);
        return Math.min(pdf.numPages, Math.max(1, idx + 1));
      }
      return null;
    } catch {
      return null;
    }
  };

  const handleFileUpload = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const picked = Array.from(fileList).find(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );
    if (!picked) {
      setErrorBanner('Please upload a valid PDF (.pdf) file.');
      return;
    }

    setErrorBanner(null);
    clearBuilt();
    setFile(picked);
    setStep('editor');
    setLoading(true);
    setDeselectedIds(new Set());
    emitDocumentDirty();

    try {
      const buf = await picked.arrayBuffer();
      const pdf = await pdfjs.getDocument({ data: buf }).promise;
      setTotalPages(pdf.numPages);

      const outline = await pdf.getOutline();
      const collected: OutlineNode[] = [];
      let seq = 0;

      const walk = async (items: any[], level: number) => {
        if (!Array.isArray(items)) return;
        for (const item of items) {
          const pageNum = await resolveDestinationPage(pdf, item.dest);
          if (pageNum !== null) {
            seq += 1;
            collected.push({
              id: `bm-${seq}-${pageNum}`,
              title: String(item.title || `Bookmark ${seq}`).trim() || `Section ${seq}`,
              level,
              startPage: pageNum,
            });
          }
          if (Array.isArray(item.items) && item.items.length > 0) {
            await walk(item.items, level + 1);
          }
        }
      };

      if (outline && outline.length > 0) {
        await walk(outline, 1);
      }

      collected.sort((a, b) => a.startPage - b.startPage);
      setRawBookmarks(collected);

      if (collected.length > 0) {
        const hasL1 = collected.some((b) => b.level === 1);
        setMaxLevel(hasL1 ? 1 : 99);
      }
      try {
        await pdf.destroy();
      } catch {
        // ignore
      }
    } catch (err: any) {
      setErrorBanner(
        err?.name === 'PasswordException'
          ? 'Password protected — unlock first.'
          : 'Failed to read bookmarks from this PDF.'
      );
      setStep('upload');
      setFile(null);
    } finally {
      setLoading(false);
    }
  };

  const segments: ChapterSegment[] = useMemo(() => {
    if (totalPages === 0) return [];
    const baseName = (file?.name || 'document').replace(/\.pdf$/i, '');

    if (rawBookmarks.length === 0) {
      const stepSize = Math.max(1, Math.min(totalPages, fallbackEveryN || 5));
      const out: ChapterSegment[] = [];
      let idx = 1;
      for (let s = 1; s <= totalPages; s += stepSize) {
        const e = Math.min(totalPages, s + stepSize - 1);
        const id = `fallback-${idx}`;
        out.push({
          id,
          index: idx,
          title: `Part ${idx} (Pages ${s}–${e})`,
          level: 1,
          startPage: s,
          endPage: e,
          selected: !deselectedIds.has(id),
          filename: `${baseName}_part${String(idx).padStart(2, '0')}_p${s}-${e}.pdf`,
        });
        idx += 1;
      }
      return out;
    }

    const filtered = rawBookmarks.filter((b) => b.level <= maxLevel);
    // Deduplicate identical start pages keeping highest-level (smallest level number)
    const uniqueByPage: OutlineNode[] = [];
    const seenPages = new Set<number>();
    for (const node of filtered) {
      if (!seenPages.has(node.startPage)) {
        seenPages.add(node.startPage);
        uniqueByPage.push(node);
      }
    }

    if (uniqueByPage.length === 0) return [];

    const out: ChapterSegment[] = [];
    if (uniqueByPage[0].startPage > 1) {
      const id = 'bm-frontmatter';
      out.push({
        id,
        index: 0,
        title: 'Front Matter / Intro',
        level: 1,
        startPage: 1,
        endPage: uniqueByPage[0].startPage - 1,
        selected: !deselectedIds.has(id),
        filename: `${baseName}_00_Front_Matter.pdf`,
      });
    }

    uniqueByPage.forEach((bm, idx) => {
      const next = uniqueByPage[idx + 1];
      const endPage = next ? Math.max(bm.startPage, next.startPage - 1) : totalPages;
      const prefix = String(idx + 1).padStart(2, '0');
      out.push({
        id: bm.id,
        index: idx + 1,
        title: bm.title,
        level: bm.level,
        startPage: bm.startPage,
        endPage,
        selected: !deselectedIds.has(bm.id),
        filename: `${baseName}_${prefix}_${sanitizeFilename(bm.title)}.pdf`,
      });
    });

    return out;
  }, [rawBookmarks, maxLevel, totalPages, fallbackEveryN, deselectedIds, file]);

  const selectedSegments = useMemo(
    () => segments.filter((s) => s.selected),
    [segments]
  );

  const toggleSegment = (id: string) => {
    setDeselectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSplitByBookmarks = async () => {
    if (!file || selectedSegments.length === 0) return;
    setProcessing(true);
    setProgress(5);
    setErrorBanner(null);
    clearBuilt();

    try {
      const buf = await file.arrayBuffer();
      const srcDoc = await PDFDocument.load(buf, {
        password: '',
        ignoreEncryption: true,
      } as any);

      const results: BuiltChapterFile[] = [];
      for (let i = 0; i < selectedSegments.length; i++) {
        const seg = selectedSegments[i];
        const outDoc = await PDFDocument.create();
        const indices: number[] = [];
        for (let p = seg.startPage; p <= seg.endPage; p++) {
          indices.push(p - 1);
        }
        const copied = await outDoc.copyPages(srcDoc, indices);
        copied.forEach((pg) => outDoc.addPage(pg));
        const bytes = await outDoc.save();
        const blob = new Blob([bytes], { type: 'application/pdf' });
        const url = URL.createObjectURL(blob);
        results.push({
          id: seg.id,
          filename: seg.filename,
          startPage: seg.startPage,
          endPage: seg.endPage,
          blob,
          url,
        });
        setProgress(Math.round(((i + 1) / selectedSegments.length) * 100));
      }

      setBuiltFiles(results);
      setStep('success');
    } catch {
      setErrorBanner('Failed to extract chapter PDFs.');
    } finally {
      setProcessing(false);
    }
  };

  const downloadAllZip = async () => {
    if (builtFiles.length === 0) return;
    const zip = new JSZip();
    builtFiles.forEach((f) => zip.file(f.filename, f.blob));
    const zipBlob = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(zipBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(file?.name || 'chapters').replace(/\.pdf$/i, '')}_chapters.zip`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    emitDocumentDownloaded();
  };

  const resetAll = () => {
    clearBuilt();
    setFile(null);
    setRawBookmarks([]);
    setTotalPages(0);
    setDeselectedIds(new Set());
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
          Split PDF By Bookmarks
        </h1>
        <p className="text-gray-500 dark:text-gray-400 text-base sm:text-lg mb-9 text-center max-w-2xl">
          Automatically detect PDF table-of-contents bookmarks and extract each chapter into a cleanly named PDF.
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
            data-tour="split-bookmarks-upload"
            onClick={() => fileInputRef.current?.click()}
            className="w-full bg-brand-500 hover:bg-brand-600 text-white font-bold py-5 px-6 rounded-xl shadow-md transition-all flex items-center justify-center gap-3 text-xl group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
          >
            <FileUp className="w-7 h-7 group-hover:-translate-y-1 transition-transform" />
            <span>Upload PDF file</span>
          </button>
          <input
            type="file"
            ref={fileInputRef}
            onChange={(e) => {
              handleFileUpload(e.target.files);
              e.target.value = '';
            }}
            accept=".pdf,application/pdf"
            className="hidden"
          />
          <p className="text-xs text-center text-gray-500 dark:text-gray-400 mt-4">
            Supports multi-level outlines &amp; table of contents (with page-interval fallback if a PDF has no bookmarks).
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-transparent flex flex-col font-sans transition-colors">
      {processing && <ProcessingOverlay status="Extracting Chapter PDFs..." progress={progress} />}

      <div className="bg-white dark:bg-slate-900 border-b border-gray-200 dark:border-slate-800 py-3.5 px-4 sm:px-6 sticky top-[60px] z-30 shadow-sm">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-gray-800 dark:text-white truncate">
              {file?.name}
            </h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 tabular-nums">
              {totalPages} pages · {rawBookmarks.length} bookmarks found · {selectedSegments.length} chapters selected
            </p>
          </div>

          <div data-tour="split-bookmarks-controls" className="flex flex-wrap items-center gap-2">
            {rawBookmarks.length > 0 ? (
              <div className="flex items-center gap-0.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                {(
                  [
                    { id: 1, label: 'Level 1' },
                    { id: 2, label: 'Up to Level 2' },
                    { id: 99, label: 'All Levels' },
                  ] as const
                ).map((lvl) => (
                  <button
                    key={lvl.id}
                    type="button"
                    onClick={() => setMaxLevel(lvl.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      maxLevel === lvl.id
                        ? 'bg-white dark:bg-slate-900 text-brand-600 dark:text-brand-400 shadow-xs'
                        : 'text-gray-600 dark:text-gray-300'
                    }`}
                  >
                    {lvl.label}
                  </button>
                ))}
              </div>
            ) : (
              <div className="flex items-center gap-2 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1.5">
                <span className="text-xs font-semibold text-gray-600 dark:text-gray-300">
                  Fallback split every
                </span>
                <input
                  type="number"
                  min={1}
                  max={Math.max(1, totalPages)}
                  value={fallbackEveryN}
                  onChange={(e) => setFallbackEveryN(Math.max(1, Number(e.target.value) || 1))}
                  className="w-16 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs font-bold text-gray-800 dark:text-white tabular-nums"
                />
                <span className="text-xs text-gray-500 dark:text-gray-400">pages</span>
              </div>
            )}

            <button
              type="button"
              onClick={resetAll}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-slate-700 flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>New PDF</span>
            </button>
          </div>
        </div>
      </div>

      <div className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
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

        {loading ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800 p-16 flex flex-col items-center gap-3">
            <Loader2 className="w-8 h-8 animate-spin text-brand-500" />
            <span className="text-sm font-medium text-gray-500 dark:text-gray-400">
              Scanning PDF outline bookmarks...
            </span>
          </div>
        ) : step === 'success' && builtFiles.length > 0 ? (
          <section className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800 p-6 shadow-sm space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-bold text-base">
                <Check className="w-5 h-5" />
                <span>Extracted {builtFiles.length} chapter PDFs</span>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                {builtFiles.length > 1 && (
                  <button
                    type="button"
                    onClick={downloadAllZip}
                    className="bg-brand-500 hover:bg-brand-600 text-white font-bold py-2.5 px-5 rounded-xl shadow-md flex items-center gap-2 text-sm"
                  >
                    <FileArchive className="w-4 h-4" />
                    <span>Download All as ZIP</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setStep('editor')}
                  className="px-4 py-2.5 rounded-xl border border-gray-200 dark:border-slate-700 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-slate-800"
                >
                  Back to Chapters
                </button>
              </div>
            </div>

            <div className="divide-y divide-gray-100 dark:divide-slate-800 border border-gray-200 dark:border-slate-800 rounded-xl overflow-hidden">
              {builtFiles.map((bf) => (
                <div
                  key={bf.id}
                  className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-gray-800 dark:text-white truncate">
                      {bf.filename}
                    </div>
                    <div className="text-xs text-gray-500 dark:text-gray-400 tabular-nums">
                      Pages {bf.startPage}–{bf.endPage}
                    </div>
                  </div>
                  <a
                    href={bf.url}
                    download={bf.filename}
                    onClick={() => emitDocumentDownloaded()}
                    className="px-3.5 py-2 rounded-lg border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-brand-400 text-xs font-semibold text-gray-700 dark:text-gray-200 flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download</span>
                  </a>
                </div>
              ))}
            </div>
          </section>
        ) : (
          <section
            data-tour="split-bookmarks-list"
            className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800 p-6 shadow-sm space-y-4"
          >
            {rawBookmarks.length === 0 && (
              <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 px-4 py-3 rounded-xl text-xs">
                No embedded PDF bookmarks were found in this file. Switched automatically to fixed-interval splitting every{' '}
                <strong>{fallbackEveryN}</strong> pages (adjustable in the toolbar above).
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-gray-800 dark:text-white flex items-center gap-2">
                <Bookmark className="w-4 h-4 text-brand-500" />
                <span>Detected Chapters ({segments.length})</span>
              </h3>
              <div className="flex items-center gap-3 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setDeselectedIds(new Set())}
                  className="text-brand-600 dark:text-brand-400 hover:underline"
                >
                  Select All
                </button>
                <button
                  type="button"
                  onClick={() => setDeselectedIds(new Set(segments.map((s) => s.id)))}
                  className="text-gray-500 dark:text-gray-400 hover:underline"
                >
                  Clear All
                </button>
              </div>
            </div>

            <div className="divide-y divide-gray-100 dark:divide-slate-800 border border-gray-200 dark:border-slate-800 rounded-xl overflow-hidden max-h-[520px] overflow-y-auto">
              {segments.map((seg) => (
                <label
                  key={seg.id}
                  className="px-4 py-3 flex items-center justify-between gap-4 cursor-pointer hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <input
                      type="checkbox"
                      checked={seg.selected}
                      onChange={() => toggleSegment(seg.id)}
                      className="rounded border-gray-300 text-brand-500 focus:ring-brand-500 shrink-0"
                    />
                    <div className="min-w-0" style={{ paddingLeft: `${(seg.level - 1) * 14}px` }}>
                      <div className="text-sm font-semibold text-gray-800 dark:text-white truncate">
                        {seg.title}
                      </div>
                      <div className="text-xs text-gray-500 dark:text-gray-400 truncate">
                        {seg.filename}
                      </div>
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-gray-600 dark:text-gray-300 tabular-nums shrink-0">
                    p. {seg.startPage}–{seg.endPage} ({seg.endPage - seg.startPage + 1} pp)
                  </span>
                </label>
              ))}
            </div>
          </section>
        )}
      </div>

      {step === 'editor' && (
        <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border-t border-gray-200 dark:border-slate-800 p-4 sticky bottom-0 z-30 flex justify-center shadow-[0_-4px_20px_rgba(0,0,0,0.05)]">
          <button
            type="button"
            data-tour="split-bookmarks-export"
            onClick={handleSplitByBookmarks}
            disabled={processing || loading || selectedSegments.length === 0}
            className="bg-brand-500 hover:bg-brand-600 disabled:opacity-50 text-white font-bold py-3.5 px-9 rounded-xl shadow-lg flex items-center gap-2.5 text-base transition-all"
          >
            <Scissors className="w-5 h-5" />
            <span>Extract {selectedSegments.length} Selected Chapters</span>
          </button>
        </div>
      )}
    </div>
  );
};

export default SplitByBookmarksPdf;
