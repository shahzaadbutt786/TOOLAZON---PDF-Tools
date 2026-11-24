import React, { useState, useRef, useEffect } from 'react';
import {
  FileUp,
  HardDrive,
  Download,
  RefreshCw,
  AlertCircle,
  X,
  Loader2,
  FileArchive,
  Check,
  Scissors,
} from 'lucide-react';
import { PDFDocument } from 'pdf-lib';
import JSZip from 'jszip';
import {
  emitDocumentCleared,
  emitDocumentDirty,
  emitDocumentDownloaded,
} from '../../contexts/UnsavedChangesContext';
import ProcessingOverlay from '../ProcessingOverlay';

interface SizeChunkPart {
  id: string;
  partNumber: number;
  filename: string;
  startPage: number;
  endPage: number;
  pageCount: number;
  sizeBytes: number;
  url: string;
  blob: Blob;
  oversizedSinglePage: boolean;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const PRESET_MB = [1, 2, 5, 10, 25];

const SplitBySizePdf: React.FC = () => {
  const [file, setFile] = useState<File | null>(null);
  const [totalPages, setTotalPages] = useState(0);
  const [step, setStep] = useState<'upload' | 'editor' | 'success'>('upload');

  const [targetMb, setTargetMb] = useState<number>(2);
  const [customMbInput, setCustomMbInput] = useState<string>('2');
  const [parts, setParts] = useState<SizeChunkPart[]>([]);

  const [loading, setLoading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [isDragOverPage, setIsDragOverPage] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const partsRef = useRef<SizeChunkPart[]>(parts);
  partsRef.current = parts;

  useEffect(() => {
    return () => {
      partsRef.current.forEach((p) => URL.revokeObjectURL(p.url));
    };
  }, []);

  const clearParts = () => {
    setParts((prev) => {
      prev.forEach((p) => URL.revokeObjectURL(p.url));
      return [];
    });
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
    clearParts();
    setFile(picked);
    setStep('editor');
    setLoading(true);
    emitDocumentDirty();

    try {
      const buf = await picked.arrayBuffer();
      const srcDoc = await PDFDocument.load(buf, {
        password: '',
        ignoreEncryption: true,
      } as any);
      const count = srcDoc.getPageCount();
      setTotalPages(count);

      // Pick a sensible initial preset based on file size
      const mb = picked.size / (1024 * 1024);
      const initialTarget = mb > 10 ? 5 : mb > 3 ? 2 : 1;
      setTargetMb(initialTarget);
      setCustomMbInput(String(initialTarget));
    } catch (err: any) {
      setErrorBanner(
        err?.message?.includes('encrypted') || err?.message?.includes('password')
          ? 'This PDF is password protected. Unlock it first before splitting by size.'
          : 'Failed to inspect PDF document.'
      );
      setStep('upload');
      setFile(null);
    } finally {
      setLoading(false);
    }
  };

  const estimatedPartCount =
    file && totalPages > 0
      ? Math.max(1, Math.ceil(file.size / Math.max(256 * 1024, targetMb * 1024 * 1024)))
      : 1;

  const runSplitBySize = async () => {
    if (!file || totalPages === 0) return;
    const clampedMb = Math.max(0.25, Math.min(500, targetMb || 1));
    const maxBytes = Math.round(clampedMb * 1024 * 1024);

    setProcessing(true);
    setProgress(5);
    setErrorBanner(null);
    clearParts();

    try {
      const buf = await file.arrayBuffer();
      const srcDoc = await PDFDocument.load(buf, {
        password: '',
        ignoreEncryption: true,
      } as any);
      const n = srcDoc.getPageCount();
      const baseName = file.name.replace(/\.pdf$/i, '');

      const generated: SizeChunkPart[] = [];
      let cursor = 0;
      let partNum = 1;

      while (cursor < n) {
        // Estimate average bytes per remaining page to jump quickly, then verify & refine
        const avgPerPage = Math.max(4096, Math.round(file.size / Math.max(1, n)));
        let guessCount = Math.max(1, Math.min(n - cursor, Math.floor((maxBytes * 0.92) / avgPerPage)));

        const buildRangeBytes = async (start: number, count: number): Promise<Uint8Array> => {
          const outDoc = await PDFDocument.create();
          const indices = Array.from({ length: count }, (_, idx) => start + idx);
          const copied = await outDoc.copyPages(srcDoc, indices);
          copied.forEach((pg) => outDoc.addPage(pg));
          return outDoc.save();
        };

        let chosenCount = guessCount;
        let chosenBytes = await buildRangeBytes(cursor, chosenCount);

        if (chosenBytes.length > maxBytes) {
          // Shrink until it fits (binary search down between 1 and chosenCount)
          let lo = 1;
          let hi = chosenCount - 1;
          let bestCount = 1;
          let bestBytes = await buildRangeBytes(cursor, 1);

          if (bestBytes.length <= maxBytes && hi >= 1) {
            while (lo <= hi) {
              const mid = Math.floor((lo + hi) / 2);
              const candidate = await buildRangeBytes(cursor, mid);
              if (candidate.length <= maxBytes) {
                bestCount = mid;
                bestBytes = candidate;
                lo = mid + 1;
              } else {
                hi = mid - 1;
              }
            }
          }
          chosenCount = bestCount;
          chosenBytes = bestBytes;
        } else {
          // Try expanding cleanly if still under limit
          while (cursor + chosenCount < n) {
            const stepUp = Math.min(
              n - cursor,
              chosenCount + Math.max(1, Math.floor(((maxBytes - chosenBytes.length) * 0.7) / avgPerPage))
            );
            if (stepUp <= chosenCount) break;
            const candidate = await buildRangeBytes(cursor, stepUp);
            if (candidate.length <= maxBytes) {
              chosenCount = stepUp;
              chosenBytes = candidate;
            } else {
              // Binary search between chosenCount and stepUp - 1
              let lo = chosenCount + 1;
              let hi = stepUp - 1;
              while (lo <= hi) {
                const mid = Math.floor((lo + hi) / 2);
                const midBytes = await buildRangeBytes(cursor, mid);
                if (midBytes.length <= maxBytes) {
                  chosenCount = mid;
                  chosenBytes = midBytes;
                  lo = mid + 1;
                } else {
                  hi = mid - 1;
                }
              }
              break;
            }
          }
        }

        const blob = new Blob([chosenBytes], { type: 'application/pdf' });
        const url = URL.createObjectURL(blob);
        const startPage = cursor + 1;
        const endPage = cursor + chosenCount;

        generated.push({
          id: `part-${partNum}-${startPage}-${endPage}`,
          partNumber: partNum,
          filename: `${baseName}_part${String(partNum).padStart(2, '0')}_p${startPage}-${endPage}.pdf`,
          startPage,
          endPage,
          pageCount: chosenCount,
          sizeBytes: chosenBytes.length,
          url,
          blob,
          oversizedSinglePage: chosenCount === 1 && chosenBytes.length > maxBytes,
        });

        cursor += chosenCount;
        partNum += 1;
        setProgress(Math.min(96, Math.round((cursor / n) * 100)));
      }

      setParts(generated);
      setProgress(100);
      setStep('success');
    } catch {
      setErrorBanner('Failed to split PDF by target size.');
    } finally {
      setProcessing(false);
    }
  };

  const downloadZipAll = async () => {
    if (parts.length === 0) return;
    const zip = new JSZip();
    parts.forEach((p) => {
      zip.file(p.filename, p.blob);
    });
    const zipBlob = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(zipBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(file?.name || 'document').replace(/\.pdf$/i, '')}_split_by_size.zip`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    emitDocumentDownloaded();
  };

  const resetAll = () => {
    clearParts();
    setFile(null);
    setTotalPages(0);
    setProgress(0);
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
          Split PDF By Size
        </h1>
        <p className="text-gray-500 dark:text-gray-400 text-base sm:text-lg mb-9 text-center max-w-2xl">
          Divide a large PDF into multiple smaller PDF documents that stay under your chosen megabyte size limit.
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
            data-tour="split-size-upload"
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
            Great for email attachments, upload size caps, and archival chunking. Processed 100% locally.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-transparent flex flex-col font-sans transition-colors">
      {processing && <ProcessingOverlay status="Packing PDF Chunks by File Size..." progress={progress} />}

      <div className="bg-white dark:bg-slate-900 border-b border-gray-200 dark:border-slate-800 py-3.5 px-4 sm:px-6 sticky top-[60px] z-30 shadow-sm">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-gray-800 dark:text-white truncate">
              {file?.name}
            </h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 tabular-nums">
              Original size: {file ? formatBytes(file.size) : '0 B'} · {totalPages} pages
            </p>
          </div>

          <button
            type="button"
            onClick={resetAll}
            className="px-3.5 py-2 rounded-xl text-xs font-semibold border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-slate-700 flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Choose Another PDF</span>
          </button>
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
              Analyzing PDF structure...
            </span>
          </div>
        ) : (
          <>
            {/* Size Controls */}
            <section
              data-tour="split-size-controls"
              className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800 p-6 shadow-sm space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-gray-800 dark:text-white">
                    Maximum Size Per Output PDF
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                    Every output chunk is byte-measured after serialization so it never exceeds your limit.
                  </p>
                </div>
                <span className="text-xs font-semibold text-brand-600 dark:text-brand-400 tabular-nums">
                  Est. ~{estimatedPartCount} {estimatedPartCount === 1 ? 'file' : 'files'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {PRESET_MB.map((mb) => (
                  <button
                    key={mb}
                    type="button"
                    onClick={() => {
                      setTargetMb(mb);
                      setCustomMbInput(String(mb));
                    }}
                    className={`px-4 py-2.5 rounded-xl text-sm font-semibold border transition-colors tabular-nums ${
                      targetMb === mb
                        ? 'bg-brand-500 text-white border-brand-600 shadow-xs'
                        : 'bg-slate-50 dark:bg-slate-800 text-gray-700 dark:text-gray-200 border-gray-200 dark:border-slate-700 hover:border-brand-400'
                    }`}
                  >
                    {mb} MB
                  </button>
                ))}

                <div className="flex items-center gap-2 bg-slate-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl px-3 py-1.5">
                  <HardDrive className="w-4 h-4 text-gray-400" />
                  <span className="text-xs font-semibold text-gray-600 dark:text-gray-300">Custom:</span>
                  <input
                    type="number"
                    min={0.25}
                    max={500}
                    step={0.25}
                    value={customMbInput}
                    onChange={(e) => {
                      setCustomMbInput(e.target.value);
                      const num = parseFloat(e.target.value);
                      if (!Number.isNaN(num) && num >= 0.25) {
                        setTargetMb(num);
                      }
                    }}
                    className="w-20 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-lg px-2 py-1 text-sm font-bold text-gray-800 dark:text-white tabular-nums"
                    aria-label="Custom size limit in megabytes"
                  />
                  <span className="text-xs font-semibold text-gray-500 dark:text-gray-400">MB</span>
                </div>
              </div>

              <div className="pt-2 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  data-tour="split-size-export"
                  onClick={runSplitBySize}
                  disabled={processing}
                  className="bg-brand-500 hover:bg-brand-600 disabled:opacity-50 text-white font-bold py-3 px-7 rounded-xl shadow-md flex items-center gap-2 transition-colors"
                >
                  <Scissors className="w-4 h-4" />
                  <span>{parts.length > 0 ? 'Re-Split With New Size' : 'Split PDF By Size'}</span>
                </button>
                {parts.length > 1 && (
                  <button
                    type="button"
                    onClick={downloadZipAll}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 px-6 rounded-xl shadow-md flex items-center gap-2 transition-colors"
                  >
                    <FileArchive className="w-4 h-4" />
                    <span>Download All ({parts.length} files) as ZIP</span>
                  </button>
                )}
              </div>
            </section>

            {/* Results / Preview Section */}
            <section
              data-tour="split-size-preview"
              className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800 p-6 shadow-sm"
            >
              {parts.length === 0 ? (
                <div className="py-10 text-center space-y-2">
                  <p className="text-sm font-semibold text-gray-700 dark:text-gray-200">
                    Ready to split {totalPages} pages into ≤ {targetMb} MB chunks
                  </p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Click &ldquo;Split PDF By Size&rdquo; above to measure exact serialized chunk sizes and generate downloads.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 text-sm font-bold">
                      <Check className="w-4 h-4" />
                      <span>Generated {parts.length} verified PDF {parts.length === 1 ? 'chunk' : 'chunks'}</span>
                    </div>
                    <span className="text-xs text-gray-500 dark:text-gray-400 tabular-nums">
                      Limit: {targetMb} MB per part
                    </span>
                  </div>

                  <div className="divide-y divide-gray-100 dark:divide-slate-800 border border-gray-200 dark:border-slate-800 rounded-xl overflow-hidden">
                    {parts.map((part) => (
                      <div
                        key={part.id}
                        className="px-4 py-3.5 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-brand-600 dark:text-brand-400 tabular-nums">
                              Part {part.partNumber}
                            </span>
                            <span className="text-sm font-semibold text-gray-800 dark:text-white truncate">
                              {part.filename}
                            </span>
                          </div>
                          <div className="text-xs text-gray-500 dark:text-gray-400 tabular-nums mt-0.5">
                            Pages {part.startPage}–{part.endPage} ({part.pageCount}{' '}
                            {part.pageCount === 1 ? 'page' : 'pages'}) ·{' '}
                            <span className="font-semibold text-gray-700 dark:text-gray-200">
                              {formatBytes(part.sizeBytes)}
                            </span>
                            {part.oversizedSinglePage && (
                              <span className="ml-2 text-amber-600 dark:text-amber-400">
                                (Single page alone exceeds {targetMb} MB)
                              </span>
                            )}
                          </div>
                        </div>

                        <a
                          href={part.url}
                          download={part.filename}
                          onClick={() => emitDocumentDownloaded()}
                          className="px-3.5 py-2 rounded-lg border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-brand-400 text-xs font-semibold text-gray-700 dark:text-gray-200 flex items-center gap-1.5 transition-colors whitespace-nowrap"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Download</span>
                        </a>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
};

export default SplitBySizePdf;
