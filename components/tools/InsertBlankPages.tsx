import React, { useState, useRef, useEffect } from 'react';
import {
  FileUp,
  CopyPlus,
  FilePlus2,
  Trash2,
  Download,
  Check,
  RefreshCw,
  AlertCircle,
  X,
  Loader2,
  ArrowLeft,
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

interface PageNode {
  id: string;
  sourceIndex: number; // -1 for blank page
  label: string;
  thumbnailSrc: string | null;
  width: number;
  height: number;
}

const InsertBlankPages: React.FC = () => {
  const [file, setFile] = useState<File | null>(null);
  const [nodes, setNodes] = useState<PageNode[]>([]);
  const [loading, setLoading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const resultUrlRef = useRef<string | null>(null);
  resultUrlRef.current = resultUrl;

  useEffect(() => {
    return () => {
      if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current);
    };
  }, []);

  const handleFile = async (selected: File | null) => {
    if (!selected) return;
    if (selected.type !== 'application/pdf' && !selected.name.toLowerCase().endsWith('.pdf')) {
      setErrorBanner('Please select a valid PDF (.pdf) file.');
      return;
    }
    setErrorBanner(null);
    setLoading(true);
    setFile(selected);
    if (resultUrl) {
      URL.revokeObjectURL(resultUrl);
      setResultUrl(null);
    }

    try {
      const buf = await selected.arrayBuffer();
      const pdf = await pdfjs.getDocument({ data: buf }).promise;
      const loaded: PageNode[] = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const baseVp = page.getViewport({ scale: 1.0 });
        const vp = page.getViewport({ scale: 0.34 });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.floor(vp.width));
        canvas.height = Math.max(1, Math.floor(vp.height));
        const ctx = canvas.getContext('2d');
        let thumb: string | null = null;
        if (ctx) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport: vp }).promise;
          thumb = canvas.toDataURL('image/png');
        }
        loaded.push({
          id: `orig-${i}-${Math.random().toString(36).slice(2, 7)}`,
          sourceIndex: i - 1,
          label: `Page ${i}`,
          thumbnailSrc: thumb,
          width: baseVp.width,
          height: baseVp.height,
        });
      }
      setNodes(loaded);
      emitDocumentDirty();
    } catch {
      setErrorBanner('Failed to load PDF file. Make sure it is unlocked and valid.');
      setFile(null);
    } finally {
      setLoading(false);
    }
  };

  const makeBlankNode = (refWidth = 595.28, refHeight = 841.89): PageNode => ({
    id: `blank-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    sourceIndex: -1,
    label: 'Blank Page',
    thumbnailSrc: null,
    width: refWidth,
    height: refHeight,
  });

  const duplicatePageAt = (index: number) => {
    setNodes((prev) => {
      const target = prev[index];
      if (!target) return prev;
      const copy: PageNode = {
        ...target,
        id: `dup-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        label: `${target.label} (Copy)`,
      };
      const next = [...prev];
      next.splice(index + 1, 0, copy);
      return next;
    });
    emitDocumentDirty();
  };

  const insertBlankAt = (index: number, position: 'before' | 'after') => {
    setNodes((prev) => {
      const ref = prev[index];
      const blank = makeBlankNode(ref?.width, ref?.height);
      const next = [...prev];
      next.splice(position === 'before' ? index : index + 1, 0, blank);
      return next;
    });
    emitDocumentDirty();
  };

  const insertBlankAfterEveryPage = () => {
    setNodes((prev) => {
      const next: PageNode[] = [];
      for (const node of prev) {
        next.push(node);
        next.push(makeBlankNode(node.width, node.height));
      }
      return next;
    });
    emitDocumentDirty();
  };

  const duplicateAllPages = () => {
    setNodes((prev) => {
      const copies = prev.map((node) => ({
        ...node,
        id: `dupall-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        label: `${node.label} (Copy)`,
      }));
      return [...prev, ...copies];
    });
    emitDocumentDirty();
  };

  const removeNodeAt = (index: number) => {
    if (nodes.length <= 1) return;
    setNodes((prev) => prev.filter((_, i) => i !== index));
    emitDocumentDirty();
  };

  const handleSave = async () => {
    if (!file || nodes.length === 0) return;
    setProcessing(true);
    setProgress(5);
    try {
      const buf = await file.arrayBuffer();
      const srcDoc = await PDFDocument.load(buf, {
        password: '',
        ignoreEncryption: true,
      } as any);
      const outDoc = await PDFDocument.create();

      for (let i = 0; i < nodes.length; i++) {
        const node = nodes[i];
        if (node.sourceIndex < 0) {
          outDoc.addPage([node.width, node.height]);
        } else {
          const [copied] = await outDoc.copyPages(srcDoc, [node.sourceIndex]);
          outDoc.addPage(copied);
        }
        setProgress(Math.round(((i + 1) / nodes.length) * 95));
      }

      const bytes = await outDoc.save();
      setProgress(100);
      if (resultUrl) URL.revokeObjectURL(resultUrl);
      const blob = new Blob([bytes], { type: 'application/pdf' });
      setResultUrl(URL.createObjectURL(blob));
      emitDocumentDirty();
    } catch {
      setErrorBanner('Failed to generate updated PDF.');
    } finally {
      setProcessing(false);
    }
  };

  const resetAll = () => {
    if (resultUrl) URL.revokeObjectURL(resultUrl);
    setFile(null);
    setNodes([]);
    setResultUrl(null);
    setErrorBanner(null);
    emitDocumentCleared();
  };

  if (!file) {
    return (
      <div
        className="min-h-[80vh] flex flex-col items-center justify-center bg-transparent py-16 px-4 font-sans"
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragOver(true);
        }}
        onDragLeave={(e) => {
          if (e.currentTarget === e.target) setIsDragOver(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragOver(false);
          handleFile(e.dataTransfer.files?.[0] || null);
        }}
      >
        <h1 className="text-3xl sm:text-4xl font-bold text-gray-800 dark:text-white mb-2 text-center">
          Insert Blank &amp; Duplicate PDF Pages
        </h1>
        <p className="text-gray-500 dark:text-gray-400 text-base sm:text-lg mb-9 text-center max-w-2xl">
          Add blank note pages anywhere (or after every page) and duplicate specific pages or entire sections visually.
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
            isDragOver
              ? 'border-brand-500 bg-brand-50/70 dark:bg-brand-950/40 scale-[1.01]'
              : 'border-gray-200 dark:border-slate-800 bg-white/85 dark:bg-slate-900/75'
          }`}
        >
          <button
            type="button"
            data-tour="insert-pages-upload"
            onClick={() => fileInputRef.current?.click()}
            className="w-full bg-brand-500 hover:bg-brand-600 text-white font-bold py-5 px-6 rounded-xl shadow-md transition-all flex items-center justify-center gap-3 text-xl group"
          >
            <FileUp className="w-7 h-7 group-hover:-translate-y-1 transition-transform" />
            <span>Upload PDF file</span>
          </button>
          <input
            type="file"
            ref={fileInputRef}
            onChange={(e) => {
              handleFile(e.target.files?.[0] || null);
              e.target.value = '';
            }}
            accept=".pdf,application/pdf"
            className="hidden"
          />
          <p className="text-xs text-center text-gray-500 dark:text-gray-400 mt-4">
            Drop a PDF here to insert blank sheets or duplicate pages losslessly in your browser.
          </p>
        </div>
      </div>
    );
  }

  if (resultUrl) {
    return (
      <div className="min-h-[80vh] flex flex-col items-center pt-12 px-4 font-sans">
        <h2 className="text-3xl font-bold text-gray-800 dark:text-white mb-6 text-center">
          Your updated PDF is ready
        </h2>
        <div className="bg-white dark:bg-slate-900 p-8 rounded-2xl shadow-sm border border-gray-200 dark:border-slate-800 max-w-xl w-full text-center">
          <div className="w-16 h-16 bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 rounded-full flex items-center justify-center mx-auto mb-5">
            <Check className="w-8 h-8" />
          </div>
          <p className="text-sm text-gray-600 dark:text-gray-300 mb-7 tabular-nums">
            Output document contains {nodes.length} total pages.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <a
              href={resultUrl}
              download={`updated_${file.name}`}
              onClick={() => emitDocumentDownloaded()}
              className="bg-brand-500 hover:bg-brand-600 text-white font-bold py-3 px-7 rounded-xl shadow-md flex items-center justify-center gap-2"
            >
              <Download className="w-5 h-5" />
              Download PDF
            </a>
            <button
              type="button"
              onClick={() => {
                if (resultUrl) URL.revokeObjectURL(resultUrl);
                setResultUrl(null);
              }}
              className="bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-700 text-gray-700 dark:text-gray-200 font-semibold py-3 px-5 rounded-xl flex items-center justify-center gap-2"
            >
              <ArrowLeft className="w-4 h-4" />
              Edit Pages
            </button>
            <button
              type="button"
              onClick={resetAll}
              className="bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-700 text-gray-700 dark:text-gray-200 font-medium py-3 px-5 rounded-xl flex items-center justify-center gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              Start Over
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-transparent flex flex-col font-sans">
      {processing && <ProcessingOverlay status="Building PDF..." progress={progress} />}

      <div className="bg-white dark:bg-slate-900 border-b border-gray-200 dark:border-slate-800 py-3.5 px-4 sm:px-6 sticky top-[60px] z-30 shadow-sm">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-gray-800 dark:text-white truncate">
              {file.name}
            </h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 tabular-nums">
              {nodes.length} {nodes.length === 1 ? 'page' : 'pages'} in output
            </p>
          </div>

          <div data-tour="insert-pages-controls" className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={insertBlankAfterEveryPage}
              className="px-3 py-2 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-xs font-bold flex items-center gap-1.5"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              <span>Insert Blank After Every Page</span>
            </button>
            <button
              type="button"
              onClick={() => insertBlankAt(Math.max(0, nodes.length - 1), 'after')}
              className="px-3 py-2 rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-700 dark:text-gray-200 text-xs font-semibold flex items-center gap-1.5"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              <span>+ Blank at End</span>
            </button>
            <button
              type="button"
              onClick={duplicateAllPages}
              className="px-3 py-2 rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-700 dark:text-gray-200 text-xs font-semibold flex items-center gap-1.5"
            >
              <CopyPlus className="w-3.5 h-3.5" />
              <span>Duplicate All</span>
            </button>
            <button
              type="button"
              onClick={resetAll}
              className="px-3 py-2 rounded-xl text-xs font-semibold text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40"
            >
              Reset
            </button>
          </div>
        </div>
      </div>

      <div className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        {loading ? (
          <div className="py-24 flex flex-col items-center gap-2 text-gray-500">
            <Loader2 className="w-8 h-8 animate-spin text-brand-500" />
            <span className="text-sm font-medium">Loading PDF pages...</span>
          </div>
        ) : (
          <div
            data-tour="insert-pages-grid"
            className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4"
          >
            {nodes.map((node, idx) => (
              <div
                key={node.id}
                className={`rounded-2xl border p-2.5 flex flex-col gap-2 bg-white dark:bg-slate-900 shadow-xs ${
                  node.sourceIndex < 0
                    ? 'border-dashed border-indigo-300 dark:border-indigo-700'
                    : 'border-gray-200 dark:border-slate-800'
                }`}
              >
                <div className="aspect-[3/4] rounded-xl border border-gray-200 dark:border-slate-700 bg-white overflow-hidden flex items-center justify-center relative">
                  {node.thumbnailSrc ? (
                    <img
                      src={node.thumbnailSrc}
                      alt={node.label}
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <span className="text-xs font-semibold text-indigo-500">Blank Page</span>
                  )}
                  <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-slate-900/75 text-white text-[10px] font-bold tabular-nums">
                    #{idx + 1}
                  </span>
                </div>

                <div className="text-[11px] font-semibold text-gray-700 dark:text-gray-300 truncate px-0.5">
                  {node.label}
                </div>

                <div className="flex items-center justify-between gap-1 pt-1 border-t border-gray-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => duplicatePageAt(idx)}
                    title="Duplicate page"
                    className="p-1.5 rounded-lg text-gray-600 dark:text-gray-300 hover:bg-brand-50 dark:hover:bg-brand-950/50 hover:text-brand-600"
                  >
                    <CopyPlus className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => insertBlankAt(idx, 'after')}
                    title="Insert blank page after"
                    className="p-1.5 rounded-lg text-gray-600 dark:text-gray-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 hover:text-indigo-600"
                  >
                    <FilePlus2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeNodeAt(idx)}
                    disabled={nodes.length <= 1}
                    title="Delete page"
                    className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-950/50 disabled:opacity-30"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border-t border-gray-200 dark:border-slate-800 p-4 sticky bottom-0 z-30 flex justify-center shadow-[0_-4px_20px_rgba(0,0,0,0.05)]">
        <button
          type="button"
          data-tour="insert-pages-export"
          onClick={handleSave}
          disabled={processing || loading || nodes.length === 0}
          className="bg-brand-500 hover:bg-brand-600 disabled:opacity-50 text-white font-bold py-3.5 px-9 rounded-xl shadow-lg flex items-center gap-2 text-base"
        >
          <Download className="w-5 h-5" />
          <span>Save Updated PDF ({nodes.length} pages)</span>
        </button>
      </div>
    </div>
  );
};

export default InsertBlankPages;
