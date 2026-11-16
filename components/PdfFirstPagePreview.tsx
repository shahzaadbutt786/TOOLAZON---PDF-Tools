import React, { useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import {
  Eye,
  EyeOff,
  Maximize2,
  X,
  Lock,
  AlertCircle,
  RotateCw,
  FileText,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { formatFileSize } from './BatchTaskQueue';

const pdfjs = (pdfjsLib as any).default || pdfjsLib;

if (pdfjs && pdfjs.GlobalWorkerOptions && !pdfjs.GlobalWorkerOptions.workerSrc) {
  pdfjs.GlobalWorkerOptions.workerSrc =
    'https://unpkg.com/pdfjs-dist@3.11.174/build/pdf.worker.min.js';
}

export interface PdfPageMeta {
  pageCount: number;
  widthPt: number;
  heightPt: number;
}

export interface PdfFirstPagePreviewProps {
  file: File | null | undefined;
  variant?: 'panel' | 'thumbnail';
  title?: string;
  defaultCollapsed?: boolean;
  className?: string;
  /** Optional pagination controls when browsing multiple files */
  fileIndex?: number;
  totalFiles?: number;
  onPrevFile?: () => void;
  onNextFile?: () => void;
  onMetadataLoaded?: (meta: PdfPageMeta) => void;
}

type RenderStatus = 'idle' | 'loading' | 'ready' | 'encrypted' | 'error';

function formatPtDimensions(widthPt: number, heightPt: number): string {
  const widthIn = (widthPt / 72).toFixed(1);
  const heightIn = (heightPt / 72).toFixed(1);
  return `${widthIn} × ${heightIn} in`;
}

const PdfFirstPagePreview: React.FC<PdfFirstPagePreviewProps> = ({
  file,
  variant = 'panel',
  title = 'First-Page Preview',
  defaultCollapsed = false,
  className = '',
  fileIndex,
  totalFiles,
  onPrevFile,
  onNextFile,
  onMetadataLoaded,
}) => {
  const [status, setStatus] = useState<RenderStatus>('idle');
  const [meta, setMeta] = useState<PdfPageMeta | null>(null);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [collapsed, setCollapsed] = useState<boolean>(defaultCollapsed);
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [retryToken, setRetryToken] = useState<number>(0);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const modalCanvasRef = useRef<HTMLCanvasElement>(null);
  const onMetadataRef = useRef(onMetadataLoaded);
  onMetadataRef.current = onMetadataLoaded;

  // Render page 1 onto the primary preview canvas whenever file changes (and not collapsed)
  useEffect(() => {
    if (!file) {
      setStatus('idle');
      setMeta(null);
      setErrorMessage('');
      return;
    }

    if (variant === 'panel' && collapsed) {
      return;
    }

    let cancelled = false;
    let loadingTask: any = null;
    let pdfDoc: any = null;
    let renderTask: any = null;

    const renderFirstPage = async () => {
      setStatus('loading');
      setErrorMessage('');

      try {
        const buffer = await file.arrayBuffer();
        if (cancelled) return;

        loadingTask = pdfjs.getDocument({ data: buffer });
        pdfDoc = await loadingTask.promise;
        if (cancelled) return;

        const page = await pdfDoc.getPage(1);
        if (cancelled) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const detectedMeta: PdfPageMeta = {
          pageCount: pdfDoc.numPages || 1,
          widthPt: Math.round(baseViewport.width),
          heightPt: Math.round(baseViewport.height),
        };
        setMeta(detectedMeta);
        onMetadataRef.current?.(detectedMeta);

        const canvas = canvasRef.current;
        if (!canvas || cancelled) return;

        const targetCssWidth = variant === 'thumbnail' ? 240 : 380;
        const cssScale = Math.min(2.2, Math.max(0.35, targetCssWidth / baseViewport.width));
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const renderViewport = page.getViewport({ scale: cssScale * dpr });

        canvas.width = Math.max(1, Math.floor(renderViewport.width));
        canvas.height = Math.max(1, Math.floor(renderViewport.height));

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          throw new Error('Canvas 2D context unavailable');
        }

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        renderTask = page.render({ canvasContext: ctx, viewport: renderViewport });
        await renderTask.promise;
        if (cancelled) return;

        setStatus('ready');
      } catch (err: any) {
        if (cancelled || err?.name === 'RenderingCancelledException') return;

        const msg = String(err?.message || '');
        if (
          err?.name === 'PasswordException' ||
          msg.toLowerCase().includes('password') ||
          msg.toLowerCase().includes('encrypted')
        ) {
          setStatus('encrypted');
          setErrorMessage('Password-protected PDF');
        } else {
          setStatus('error');
          setErrorMessage('Could not render first page preview.');
        }
      } finally {
        try {
          if (pdfDoc && typeof pdfDoc.destroy === 'function') {
            await pdfDoc.destroy();
          }
        } catch {
          // ignore cleanup errors
        }
      }
    };

    renderFirstPage();

    return () => {
      cancelled = true;
      try {
        renderTask?.cancel?.();
      } catch {
        // ignore
      }
      try {
        loadingTask?.destroy?.();
      } catch {
        // ignore
      }
    };
  }, [file, variant, collapsed, retryToken]);

  // High-resolution render when enlarged lightbox modal is open
  useEffect(() => {
    if (!isModalOpen || !file) return;

    let cancelled = false;
    let loadingTask: any = null;
    let pdfDoc: any = null;
    let renderTask: any = null;

    const renderModal = async () => {
      try {
        const buffer = await file.arrayBuffer();
        if (cancelled) return;
        loadingTask = pdfjs.getDocument({ data: buffer });
        pdfDoc = await loadingTask.promise;
        if (cancelled) return;

        const page = await pdfDoc.getPage(1);
        if (cancelled) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const targetCssWidth = Math.min(760, Math.max(320, window.innerWidth - 96));
        const cssScale = Math.min(2.5, Math.max(0.5, targetCssWidth / baseViewport.width));
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const renderViewport = page.getViewport({ scale: cssScale * dpr });

        const canvas = modalCanvasRef.current;
        if (!canvas || cancelled) return;

        canvas.width = Math.max(1, Math.floor(renderViewport.width));
        canvas.height = Math.max(1, Math.floor(renderViewport.height));
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        renderTask = page.render({ canvasContext: ctx, viewport: renderViewport });
        await renderTask.promise;
      } catch {
        // fallback handled by primary panel
      } finally {
        try {
          if (pdfDoc && typeof pdfDoc.destroy === 'function') {
            await pdfDoc.destroy();
          }
        } catch {
          // ignore
        }
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsModalOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    renderModal();

    return () => {
      cancelled = true;
      window.removeEventListener('keydown', handleKeyDown);
      try {
        renderTask?.cancel?.();
      } catch {}
      try {
        loadingTask?.destroy?.();
      } catch {}
    };
  }, [isModalOpen, file]);

  if (!file) {
    if (variant === 'thumbnail') {
      return (
        <div
          className={`w-full h-full flex items-center justify-center bg-gray-50 dark:bg-slate-800 rounded border border-gray-100 dark:border-slate-700 ${className}`}
        >
          <FileText className="w-8 h-8 text-gray-300 dark:text-slate-600" />
        </div>
      );
    }
    return null;
  }

  // --- COMPACT THUMBNAIL VARIANT (for grid cards like Merge PDF) ---
  if (variant === 'thumbnail') {
    return (
      <div
        className={`relative w-full h-full bg-gray-50 dark:bg-slate-800 rounded border border-gray-200/80 dark:border-slate-700 flex items-center justify-center overflow-hidden ${className}`}
      >
        <canvas
          ref={canvasRef}
          aria-label={`First page preview of ${file.name}`}
          className={
            status === 'ready'
              ? 'max-w-full max-h-full w-auto h-auto object-contain block'
              : 'hidden'
          }
        />

        {status === 'loading' && (
          <div className="flex flex-col items-center justify-center gap-1.5 text-gray-400 dark:text-slate-500">
            <div className="w-10 h-12 rounded bg-gray-200 dark:bg-slate-700 animate-pulse" />
            <span className="text-[10px] font-medium">Loading...</span>
          </div>
        )}

        {status === 'encrypted' && (
          <div className="flex flex-col items-center justify-center gap-1 px-2 text-center text-amber-600 dark:text-amber-400">
            <Lock className="w-6 h-6" />
            <span className="text-[10px] font-semibold leading-tight">Locked PDF</span>
          </div>
        )}

        {status === 'error' && (
          <div className="flex flex-col items-center justify-center gap-1 px-2 text-center text-gray-400 dark:text-slate-500">
            <FileText className="w-7 h-7" />
            <span className="text-[10px] font-medium leading-tight">Page 1</span>
          </div>
        )}

        {status === 'ready' && meta && (
          <span
            className="absolute bottom-1 right-1 bg-slate-900/75 text-white text-[10px] font-semibold px-1.5 py-0.5 rounded tabular-nums"
            data-no-translate="true"
          >
            {meta.pageCount}p
          </span>
        )}
      </div>
    );
  }

  // --- FULL PANEL PRE-OPERATION INSPECTOR ---
  const showSwitcher =
    typeof totalFiles === 'number' &&
    totalFiles > 1 &&
    typeof fileIndex === 'number' &&
    Boolean(onPrevFile || onNextFile);

  return (
    <>
      <div
        className={`w-full bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-xl overflow-hidden ${className}`}
      >
        {/* Header Bar */}
        <div className="px-4 py-2.5 bg-gray-50 dark:bg-slate-800/70 border-b border-gray-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-xs font-bold text-gray-800 dark:text-slate-100">
              <Eye className="w-3.5 h-3.5 text-brand-500 shrink-0" />
              <span className="truncate">{title}</span>
              {showSwitcher && (
                <span className="text-gray-400 dark:text-slate-500 font-normal tabular-nums shrink-0" data-no-translate="true">
                  ({fileIndex + 1} / {totalFiles})
                </span>
              )}
            </div>
            <div
              className="text-[11px] text-gray-500 dark:text-slate-400 truncate mt-0.5 tabular-nums"
              data-no-translate="true"
            >
              {file.name} · {formatFileSize(file.size)}
              {meta
                ? ` · ${meta.pageCount} ${meta.pageCount === 1 ? 'page' : 'pages'} · ${formatPtDimensions(meta.widthPt, meta.heightPt)}`
                : ''}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {showSwitcher && (
              <div className="flex items-center gap-1 mr-1">
                <button
                  type="button"
                  onClick={onPrevFile}
                  aria-label="Previous file preview"
                  className="p-1.5 rounded-md border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-600 dark:text-slate-300 hover:text-brand-600 dark:hover:text-brand-400 transition-colors"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={onNextFile}
                  aria-label="Next file preview"
                  className="p-1.5 rounded-md border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-600 dark:text-slate-300 hover:text-brand-600 dark:hover:text-brand-400 transition-colors"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {!collapsed && status === 'ready' && (
              <button
                type="button"
                onClick={() => setIsModalOpen(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-gray-700 dark:text-slate-200 hover:border-brand-400 hover:text-brand-600 dark:hover:text-brand-400 transition-colors whitespace-nowrap"
                title="Enlarge first-page preview"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Enlarge</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setCollapsed((prev) => !prev)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-gray-600 dark:text-slate-300 hover:text-gray-900 dark:hover:text-white transition-colors whitespace-nowrap"
            >
              {collapsed ? (
                <>
                  <Eye className="w-3.5 h-3.5" />
                  <span>Show</span>
                </>
              ) : (
                <>
                  <EyeOff className="w-3.5 h-3.5" />
                  <span>Hide</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Rendered First Page Stage */}
        {!collapsed && (
          <div className="bg-gray-50 dark:bg-slate-950/70 p-4 flex items-center justify-center min-h-[220px] max-h-[360px] overflow-hidden">
            <canvas
              ref={canvasRef}
              aria-label={`First page preview of ${file.name}`}
              onClick={() => status === 'ready' && setIsModalOpen(true)}
              className={
                status === 'ready'
                  ? 'max-h-[320px] max-w-full w-auto h-auto rounded border border-gray-200 dark:border-slate-700 shadow-sm cursor-zoom-in block'
                  : 'hidden'
              }
            />

            {status === 'loading' && (
              <div className="flex flex-col items-center justify-center py-6 gap-3">
                <div className="w-36 h-48 rounded-lg bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 p-4 flex flex-col gap-2.5 animate-pulse shadow-sm">
                  <div className="h-3 w-2/3 bg-gray-200 dark:bg-slate-700 rounded" />
                  <div className="h-2.5 w-full bg-gray-100 dark:bg-slate-700/70 rounded" />
                  <div className="h-2.5 w-5/6 bg-gray-100 dark:bg-slate-700/70 rounded" />
                  <div className="h-2.5 w-4/6 bg-gray-100 dark:bg-slate-700/70 rounded" />
                  <div className="mt-auto h-12 w-full bg-gray-100 dark:bg-slate-700/60 rounded" />
                </div>
                <span className="text-xs font-medium text-gray-500 dark:text-slate-400">
                  Rendering page 1 preview...
                </span>
              </div>
            )}

            {status === 'encrypted' && (
              <div className="flex flex-col items-center justify-center text-center max-w-sm py-8 px-4 gap-2">
                <div className="w-11 h-11 rounded-full bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 flex items-center justify-center text-amber-600 dark:text-amber-400 mb-1">
                  <Lock className="w-5 h-5" />
                </div>
                <p className="text-sm font-semibold text-gray-800 dark:text-slate-200">
                  Password-protected PDF
                </p>
                <p className="text-xs text-gray-500 dark:text-slate-400 leading-relaxed">
                  First-page preview is unavailable until this document is unlocked.
                </p>
              </div>
            )}

            {status === 'error' && (
              <div className="flex flex-col items-center justify-center text-center max-w-sm py-8 px-4 gap-2">
                <div className="w-11 h-11 rounded-full bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 flex items-center justify-center text-red-500 dark:text-red-400 mb-1">
                  <AlertCircle className="w-5 h-5" />
                </div>
                <p className="text-sm font-semibold text-gray-800 dark:text-slate-200">
                  {errorMessage}
                </p>
                <button
                  type="button"
                  onClick={() => setRetryToken((prev) => prev + 1)}
                  className="inline-flex items-center gap-1.5 mt-1 px-3 py-1.5 rounded-md border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-gray-700 dark:text-slate-200 hover:bg-gray-50 dark:hover:bg-slate-700 transition-colors"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>Retry Preview</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* High-Resolution Enlarged Lightbox Modal */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-[120] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 md:p-8"
          onClick={() => setIsModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label={`Expanded preview of ${file.name}`}
        >
          <div
            className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-xl max-w-4xl max-h-[90vh] w-full flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3 bg-gray-50 dark:bg-slate-800 border-b border-gray-200 dark:border-slate-700 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="text-sm font-bold text-gray-900 dark:text-slate-100 truncate" data-no-translate="true">
                  {file.name}
                </div>
                {meta && (
                  <div className="text-xs text-gray-500 dark:text-slate-400 tabular-nums" data-no-translate="true">
                    Page 1 of {meta.pageCount} · {formatPtDimensions(meta.widthPt, meta.heightPt)} · {formatFileSize(file.size)}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label="Close expanded preview"
                className="p-2 rounded-lg text-gray-500 dark:text-slate-400 hover:bg-gray-200 dark:hover:bg-slate-700 hover:text-gray-900 dark:hover:text-white transition-colors shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-auto bg-gray-100 dark:bg-slate-950 p-6 flex items-center justify-center">
              <canvas
                ref={modalCanvasRef}
                className="max-w-full h-auto rounded border border-gray-200 dark:border-slate-800 shadow-lg bg-white"
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default PdfFirstPagePreview;
