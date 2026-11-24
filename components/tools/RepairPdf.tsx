import React, { useState, useRef, useEffect } from 'react';
import {
  FileUp,
  Wrench,
  Download,
  RefreshCw,
  AlertCircle,
  X,
  Check,
  ShieldCheck,
  Loader2,
} from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import { PDFDocument } from 'pdf-lib';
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

interface DiagnosticLogItem {
  id: string;
  label: string;
  detail: string;
  severity: 'ok' | 'fixed' | 'warn';
}

interface RecoveredThumb {
  pageNumber: number;
  src: string;
  method: 'vector' | 'raster';
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const RepairPdf: React.FC = () => {
  const [file, setFile] = useState<File | null>(null);
  const [step, setStep] = useState<'upload' | 'result'>('upload');

  const [logs, setLogs] = useState<DiagnosticLogItem[]>([]);
  const [thumbs, setThumbs] = useState<RecoveredThumb[]>([]);
  const [repairedUrl, setRepairedUrl] = useState<string | null>(null);
  const [repairedSize, setRepairedSize] = useState(0);

  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [isDragOverPage, setIsDragOverPage] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const repairedUrlRef = useRef<string | null>(repairedUrl);
  repairedUrlRef.current = repairedUrl;

  useEffect(() => {
    return () => {
      if (repairedUrlRef.current) URL.revokeObjectURL(repairedUrlRef.current);
    };
  }, []);

  const runRepair = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const picked = fileList[0];
    if (!picked) return;

    setErrorBanner(null);
    if (repairedUrl) {
      URL.revokeObjectURL(repairedUrl);
      setRepairedUrl(null);
    }

    setFile(picked);
    setProcessing(true);
    setProgress(8);
    emitDocumentDirty();

    const auditLogs: DiagnosticLogItem[] = [];
    const recoveredPreviews: RecoveredThumb[] = [];

    try {
      const buf = await picked.arrayBuffer();
      const rawBytes = new Uint8Array(buf);

      // Check PDF header offset (some damaged PDFs have leading garbage bytes)
      let headerOffset = -1;
      const limit = Math.min(rawBytes.length, 4096);
      for (let i = 0; i <= limit - 5; i++) {
        if (
          rawBytes[i] === 0x25 && // %
          rawBytes[i + 1] === 0x50 && // P
          rawBytes[i + 2] === 0x44 && // D
          rawBytes[i + 3] === 0x46 && // F
          rawBytes[i + 4] === 0x2d // -
        ) {
          headerOffset = i;
          break;
        }
      }

      let cleanBytes = rawBytes;
      if (headerOffset > 0) {
        cleanBytes = rawBytes.slice(headerOffset);
        auditLogs.push({
          id: 'header-trim',
          label: 'Trimmed leading non-PDF header bytes',
          detail: `Removed ${headerOffset} corrupt bytes before %PDF- signature.`,
          severity: 'fixed',
        });
      } else if (headerOffset === 0) {
        auditLogs.push({
          id: 'header-ok',
          label: 'PDF header signature verified',
          detail: '%PDF- header found cleanly at byte offset 0.',
          severity: 'ok',
        });
      } else {
        auditLogs.push({
          id: 'header-missing',
          label: 'Missing standard %PDF- header',
          detail: 'Attempting deep tolerant stream recovery via PDF.js.',
          severity: 'warn',
        });
      }

      setProgress(22);

      let srcDoc: PDFDocument | null = null;
      try {
        srcDoc = await PDFDocument.load(cleanBytes, {
          password: '',
          ignoreEncryption: true,
          updateMetadata: false,
          throwOnInvalidObject: false,
        } as any);
        auditLogs.push({
          id: 'xref-load',
          label: 'Parsed object tree & cross-reference table',
          detail: `Detected ${srcDoc.getPageCount()} pages structurally.`,
          severity: 'fixed',
        });
      } catch {
        auditLogs.push({
          id: 'xref-fail',
          label: 'Damaged cross-reference table detected',
          detail: 'Falling back to tolerant page-by-page stream recovery.',
          severity: 'warn',
        });
      }

      let pdfJsDoc: any = null;
      try {
        pdfJsDoc = await pdfjs.getDocument({
          data: cleanBytes.slice(),
          stopAtErrors: false,
        }).promise;
      } catch {
        pdfJsDoc = null;
      }

      const outDoc = await PDFDocument.create();
      const totalPages = Math.max(srcDoc?.getPageCount() || 0, pdfJsDoc?.numPages || 0);

      if (totalPages === 0) {
        throw new Error('No recoverable PDF pages could be extracted from this file.');
      }

      let vectorPages = 0;
      let rasterRecoveredPages = 0;

      for (let i = 0; i < totalPages; i++) {
        let copiedOk = false;
        if (srcDoc && i < srcDoc.getPageCount()) {
          try {
            const [copied] = await outDoc.copyPages(srcDoc, [i]);
            outDoc.addPage(copied);
            vectorPages += 1;
            copiedOk = true;
          } catch {
            copiedOk = false;
          }
        }

        // Render thumbnail OR recover damaged page via PDF.js
        let thumbSrc = '';
        if (pdfJsDoc && i < pdfJsDoc.numPages) {
          try {
            const page = await pdfJsDoc.getPage(i + 1);
            const scale = copiedOk ? 0.3 : 1.75;
            const vp = page.getViewport({ scale });
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.floor(vp.width));
            canvas.height = Math.max(1, Math.floor(vp.height));
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(0, 0, canvas.width, canvas.height);
              await page.render({ canvasContext: ctx, viewport: vp }).promise;
              thumbSrc = canvas.toDataURL('image/png');

              if (!copiedOk) {
                const pngBytes = await fetch(thumbSrc).then((r) => r.arrayBuffer());
                const pngImg = await outDoc.embedPng(pngBytes);
                const ptVp = page.getViewport({ scale: 1.0 });
                const newPg = outDoc.addPage([ptVp.width, ptVp.height]);
                newPg.drawImage(pngImg, {
                  x: 0,
                  y: 0,
                  width: ptVp.width,
                  height: ptVp.height,
                });
                rasterRecoveredPages += 1;
                copiedOk = true;
              }
            }
          } catch {
            // ignore page preview failure
          }
        }

        if (copiedOk) {
          recoveredPreviews.push({
            pageNumber: i + 1,
            src: thumbSrc,
            method: thumbSrc && rasterRecoveredPages > 0 && vectorPages < i + 1 ? 'raster' : 'vector',
          });
        }

        setProgress(25 + Math.round(((i + 1) / totalPages) * 65));
      }

      if (pdfJsDoc?.destroy) {
        try {
          await pdfJsDoc.destroy();
        } catch {
          // ignore
        }
      }

      if (outDoc.getPageCount() === 0) {
        throw new Error('Document streams are unreadable.');
      }

      auditLogs.push({
        id: 'rebuild-summary',
        label: 'Rebuilt clean PDF XRef & trailer',
        detail: `${vectorPages} vector page(s) rebuilt, ${rasterRecoveredPages} damaged page(s) recovered via stream rendering.`,
        severity: 'fixed',
      });

      const finalBytes = await outDoc.save({ useObjectStreams: true });
      const blob = new Blob([finalBytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);

      setLogs(auditLogs);
      setThumbs(recoveredPreviews);
      setRepairedUrl(url);
      setRepairedSize(finalBytes.length);
      setProgress(100);
      setStep('result');
    } catch (err: any) {
      setErrorBanner(
        err?.message || 'Unable to recover readable pages from this file.'
      );
      setStep('upload');
    } finally {
      setProcessing(false);
    }
  };

  const resetAll = () => {
    if (repairedUrl) URL.revokeObjectURL(repairedUrl);
    setRepairedUrl(null);
    setFile(null);
    setLogs([]);
    setThumbs([]);
    setRepairedSize(0);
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
          runRepair(e.dataTransfer.files);
        }}
      >
        {processing && <ProcessingOverlay status="Inspecting & Repairing PDF Structure..." progress={progress} />}

        <h1 className="text-3xl sm:text-4xl font-bold text-gray-800 dark:text-white mb-2 text-center">
          Repair Damaged PDF
        </h1>
        <p className="text-gray-500 dark:text-gray-400 text-base sm:text-lg mb-9 text-center max-w-2xl">
          Rebuild corrupted XRef tables, strip malformed leading bytes, and recover readable pages into a valid PDF.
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
            data-tour="repair-upload"
            onClick={() => fileInputRef.current?.click()}
            disabled={processing}
            className="w-full bg-brand-500 hover:bg-brand-600 text-white font-bold py-5 px-6 rounded-xl shadow-md transition-all flex items-center justify-center gap-3 text-xl group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
          >
            {processing ? (
              <Loader2 className="w-7 h-7 animate-spin" />
            ) : (
              <FileUp className="w-7 h-7 group-hover:-translate-y-1 transition-transform" />
            )}
            <span>Upload Damaged PDF</span>
          </button>
          <input
            type="file"
            ref={fileInputRef}
            onChange={(e) => {
              runRepair(e.target.files);
              e.target.value = '';
            }}
            accept=".pdf,application/pdf"
            className="hidden"
          />
          <p className="text-xs text-center text-gray-500 dark:text-gray-400 mt-4">
            100% browser-based structural rebuild &amp; page recovery. Sensitive files never leave your device.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[85vh] bg-transparent py-10 px-4 sm:px-6 font-sans transition-colors">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800 p-6 shadow-sm flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-xl bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <h2 className="text-xl font-bold text-gray-800 dark:text-white truncate">
                Repaired: {file?.name}
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400 tabular-nums mt-0.5">
                Recovered {thumbs.length} {thumbs.length === 1 ? 'page' : 'pages'} · Output size:{' '}
                {formatBytes(repairedSize)} (Original: {file ? formatBytes(file.size) : '0 B'})
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {repairedUrl && (
              <a
                data-tour="repair-export"
                href={repairedUrl}
                download={`repaired_${file?.name || 'document.pdf'}`}
                onClick={() => emitDocumentDownloaded()}
                className="bg-brand-500 hover:bg-brand-600 text-white font-bold py-3 px-6 rounded-xl shadow-md flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                <span>Download Repaired PDF</span>
              </a>
            )}
            <button
              type="button"
              onClick={resetAll}
              className="bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 text-gray-700 dark:text-gray-200 font-semibold py-3 px-5 rounded-xl hover:bg-gray-50 dark:hover:bg-slate-700 flex items-center gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Repair Another PDF</span>
            </button>
          </div>
        </div>

        <section
          data-tour="repair-diagnostics"
          className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800 p-6 shadow-sm space-y-4"
        >
          <h3 className="text-sm font-bold text-gray-800 dark:text-white flex items-center gap-2">
            <Wrench className="w-4 h-4 text-brand-500" />
            <span>Diagnostic &amp; Recovery Report</span>
          </h3>
          <div className="space-y-2.5">
            {logs.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-gray-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 px-4 py-3 flex items-start gap-3"
              >
                <span
                  className={`mt-0.5 w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                    item.severity === 'warn'
                      ? 'bg-amber-100 dark:bg-amber-950 text-amber-600 dark:text-amber-400'
                      : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  {item.severity === 'warn' ? (
                    <AlertCircle className="w-3.5 h-3.5" />
                  ) : (
                    <Check className="w-3.5 h-3.5" />
                  )}
                </span>
                <div>
                  <div className="text-sm font-semibold text-gray-800 dark:text-white">
                    {item.label}
                  </div>
                  <div className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                    {item.detail}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {thumbs.length > 0 && (
          <section className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800 p-6 shadow-sm space-y-4">
            <h3 className="text-sm font-bold text-gray-800 dark:text-white">
              Recovered Pages Preview
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-3.5">
              {thumbs.map((th) => (
                <div
                  key={th.pageNumber}
                  className="rounded-xl border border-gray-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-2 flex flex-col items-center gap-1.5"
                >
                  <div className="w-full aspect-[3/4] bg-white rounded border border-gray-100 dark:border-slate-700 overflow-hidden flex items-center justify-center">
                    {th.src ? (
                      <img
                        src={th.src}
                        alt={`Recovered page ${th.pageNumber}`}
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <span className="text-[11px] text-gray-400">Page {th.pageNumber}</span>
                    )}
                  </div>
                  <span className="text-[11px] font-semibold text-gray-600 dark:text-gray-300 tabular-nums">
                    p.{th.pageNumber} ({th.method})
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};

export default RepairPdf;
