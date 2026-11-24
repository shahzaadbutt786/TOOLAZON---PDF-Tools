import React, { useState, useRef, useEffect } from 'react';
import {
  FileUp,
  Monitor,
  Download,
  Check,
  RefreshCw,
  AlertCircle,
  X,
  Loader2,
  ArrowLeft,
} from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import { buildPptxFromSlideImages } from '../../utils/ooxmlParser';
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

type SlideAspect = '16:9' | '4:3' | 'original';

interface SlideThumbItem {
  pageNumber: number;
  thumbSrc: string;
  width: number;
  height: number;
  selected: boolean;
}

const PdfToPpt: React.FC = () => {
  const [file, setFile] = useState<File | null>(null);
  const [step, setStep] = useState<'upload' | 'editor' | 'success'>('upload');

  const [slides, setSlides] = useState<SlideThumbItem[]>([]);
  const [aspect, setAspect] = useState<SlideAspect>('16:9');
  const [renderScale, setRenderScale] = useState<1.5 | 2.0>(2.0);
  const [pptxUrl, setPptxUrl] = useState<string | null>(null);
  const [exportedSlideCount, setExportedSlideCount] = useState(0);

  const [loading, setLoading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [isDragOverPage, setIsDragOverPage] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const pdfDocRef = useRef<any>(null);
  const pptxUrlRef = useRef<string | null>(pptxUrl);
  pptxUrlRef.current = pptxUrl;

  useEffect(() => {
    return () => {
      if (pptxUrlRef.current) URL.revokeObjectURL(pptxUrlRef.current);
      if (pdfDocRef.current?.destroy) {
        try {
          pdfDocRef.current.destroy();
        } catch {
          // ignore
        }
      }
    };
  }, []);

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
    if (pptxUrl) {
      URL.revokeObjectURL(pptxUrl);
      setPptxUrl(null);
    }

    setFile(picked);
    setStep('editor');
    setLoading(true);
    emitDocumentDirty();

    try {
      if (pdfDocRef.current?.destroy) {
        try {
          await pdfDocRef.current.destroy();
        } catch {
          // ignore
        }
      }

      const buf = await picked.arrayBuffer();
      const pdf = await pdfjs.getDocument({ data: buf }).promise;
      pdfDocRef.current = pdf;

      const items: SlideThumbItem[] = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const vp1 = page.getViewport({ scale: 1.0 });
        const vpThumb = page.getViewport({ scale: 0.4 });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.floor(vpThumb.width));
        canvas.height = Math.max(1, Math.floor(vpThumb.height));
        const ctx = canvas.getContext('2d');
        let thumbSrc = '';
        if (ctx) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport: vpThumb }).promise;
          thumbSrc = canvas.toDataURL('image/png');
        }
        items.push({
          pageNumber: i,
          thumbSrc,
          width: vp1.width,
          height: vp1.height,
          selected: true,
        });
      }

      setSlides(items);
    } catch (err: any) {
      setErrorBanner(
        err?.name === 'PasswordException'
          ? 'Password protected — unlock first.'
          : 'Failed to load PDF pages.'
      );
      setStep('upload');
      setFile(null);
    } finally {
      setLoading(false);
    }
  };

  const toggleSlide = (pageNum: number) => {
    setSlides((prev) =>
      prev.map((s) => (s.pageNumber === pageNum ? { ...s, selected: !s.selected } : s))
    );
  };

  const selectedSlides = slides.filter((s) => s.selected);

  const handleExportPptx = async () => {
    if (!pdfDocRef.current || selectedSlides.length === 0) return;
    setProcessing(true);
    setProgress(5);
    setErrorBanner(null);

    try {
      const rendered: Array<{ dataUrl: string; width: number; height: number }> = [];
      for (let i = 0; i < selectedSlides.length; i++) {
        const item = selectedSlides[i];
        const page = await pdfDocRef.current.getPage(item.pageNumber);
        const vp = page.getViewport({ scale: renderScale });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.floor(vp.width));
        canvas.height = Math.max(1, Math.floor(vp.height));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport: vp }).promise;
          rendered.push({
            dataUrl: canvas.toDataURL('image/jpeg', 0.92),
            width: canvas.width,
            height: canvas.height,
          });
        }
        setProgress(Math.round(((i + 1) / selectedSlides.length) * 85));
      }

      const blob = await buildPptxFromSlideImages(rendered, aspect);
      if (pptxUrl) URL.revokeObjectURL(pptxUrl);
      const url = URL.createObjectURL(blob);
      setPptxUrl(url);
      setExportedSlideCount(rendered.length);
      setProgress(100);
      setStep('success');
    } catch {
      setErrorBanner('Failed to package PowerPoint (.pptx) presentation.');
    } finally {
      setProcessing(false);
    }
  };

  const resetAll = () => {
    if (pptxUrl) URL.revokeObjectURL(pptxUrl);
    setPptxUrl(null);
    setFile(null);
    setSlides([]);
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
          PDF To PowerPoint (.pptx)
        </h1>
        <p className="text-gray-500 dark:text-gray-400 text-base sm:text-lg mb-9 text-center max-w-2xl">
          Turn PDF pages into high-resolution slides inside a standard .pptx deck ready for PowerPoint or Google Slides.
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
            data-tour="pdf-ppt-upload"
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
            Supports 16:9 widescreen, 4:3 standard, and page-matched slide dimensions.
          </p>
        </div>
      </div>
    );
  }

  if (step === 'success' && pptxUrl) {
    const outName = `${(file?.name || 'presentation').replace(/\.pdf$/i, '')}.pptx`;
    return (
      <div className="min-h-[80vh] bg-transparent flex flex-col items-center pt-12 pb-16 px-4 font-sans transition-colors">
        <h2 className="text-3xl font-bold text-gray-800 dark:text-white mb-6 text-center">
          Your PowerPoint (.pptx) is ready
        </h2>
        <div className="bg-white dark:bg-slate-900 p-8 rounded-2xl shadow-sm border border-gray-200 dark:border-slate-800 max-w-xl w-full text-center">
          <div className="w-16 h-16 bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 rounded-full flex items-center justify-center mx-auto mb-5">
            <Check className="w-8 h-8" />
          </div>
          <div className="font-bold text-gray-800 dark:text-white mb-1 truncate">{outName}</div>
          <p className="text-sm text-gray-500 dark:text-gray-400 mb-7 tabular-nums">
            {exportedSlideCount} {exportedSlideCount === 1 ? 'slide' : 'slides'} · Aspect {aspect}
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <a
              href={pptxUrl}
              download={outName}
              onClick={() => emitDocumentDownloaded()}
              className="bg-brand-500 hover:bg-brand-600 text-white font-bold py-3 px-7 rounded-xl shadow-md flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              <Download className="w-5 h-5" />
              Download .PPTX
            </a>
            <button
              type="button"
              onClick={() => setStep('editor')}
              className="bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-700 text-gray-700 dark:text-gray-200 font-semibold py-3 px-5 rounded-xl hover:bg-gray-50 dark:hover:bg-slate-700 flex items-center justify-center gap-2"
            >
              <ArrowLeft className="w-4 h-4" />
              Edit Slides
            </button>
            <button
              type="button"
              onClick={resetAll}
              className="bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-700 text-gray-700 dark:text-gray-200 font-medium py-3 px-5 rounded-xl hover:bg-gray-50 dark:hover:bg-slate-700 flex items-center justify-center gap-2"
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
    <div className="min-h-screen bg-transparent flex flex-col font-sans transition-colors">
      {processing && <ProcessingOverlay status="Building PowerPoint (.pptx) Deck..." progress={progress} />}

      <div className="bg-white dark:bg-slate-900 border-b border-gray-200 dark:border-slate-800 py-3 px-4 sm:px-6 sticky top-[60px] z-30 shadow-sm">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-gray-800 dark:text-white truncate">
              {file?.name || 'PDF To PPT'}
            </h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 tabular-nums">
              {selectedSlides.length} of {slides.length} slides selected
            </p>
          </div>

          <div data-tour="pdf-ppt-controls" className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-0.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              {(
                [
                  { id: '16:9', label: '16:9 Wide' },
                  { id: '4:3', label: '4:3 Classic' },
                  { id: 'original', label: 'Match PDF' },
                ] as const
              ).map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => setAspect(a.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    aspect === a.id
                      ? 'bg-white dark:bg-slate-900 text-brand-600 dark:text-brand-400 shadow-xs'
                      : 'text-gray-600 dark:text-gray-300'
                  }`}
                >
                  {a.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-0.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setRenderScale(1.5)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  renderScale === 1.5
                    ? 'bg-white dark:bg-slate-900 text-gray-900 dark:text-white shadow-xs'
                    : 'text-gray-600 dark:text-gray-300'
                }`}
              >
                Fast Quality
              </button>
              <button
                type="button"
                onClick={() => setRenderScale(2.0)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  renderScale === 2.0
                    ? 'bg-white dark:bg-slate-900 text-gray-900 dark:text-white shadow-xs'
                    : 'text-gray-600 dark:text-gray-300'
                }`}
              >
                Crisp HD
              </button>
            </div>

            <button
              type="button"
              onClick={resetAll}
              className="px-3 py-2 rounded-xl text-xs font-semibold border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-slate-700 flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Change PDF</span>
            </button>
          </div>
        </div>
      </div>

      <div className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8">
        {errorBanner && (
          <div className="mb-5 flex items-center justify-between gap-3 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 px-4 py-3 rounded-xl text-sm">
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
              Rendering slide deck previews...
            </span>
          </div>
        ) : (
          <section
            data-tour="pdf-ppt-preview"
            className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800 p-6 shadow-sm space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-gray-800 dark:text-white">
                Slide Preview Grid (Click to Include/Exclude)
              </h3>
              <div className="flex items-center gap-3 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setSlides((p) => p.map((s) => ({ ...s, selected: true })))}
                  className="text-brand-600 dark:text-brand-400 hover:underline"
                >
                  Select All
                </button>
                <button
                  type="button"
                  onClick={() => setSlides((p) => p.map((s) => ({ ...s, selected: false })))}
                  className="text-gray-500 dark:text-gray-400 hover:underline"
                >
                  Clear All
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {slides.map((slide) => (
                <button
                  key={slide.pageNumber}
                  type="button"
                  onClick={() => toggleSlide(slide.pageNumber)}
                  className={`rounded-xl border p-2.5 text-left transition-all ${
                    slide.selected
                      ? 'border-brand-500 bg-brand-50/40 dark:bg-brand-950/25 ring-1 ring-brand-500/40'
                      : 'border-gray-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 opacity-55'
                  }`}
                >
                  <div
                    className={`w-full ${
                      aspect === '4:3' ? 'aspect-[4/3]' : 'aspect-video'
                    } bg-white rounded-lg border border-gray-200 dark:border-slate-700 overflow-hidden flex items-center justify-center p-1`}
                  >
                    <img
                      src={slide.thumbSrc}
                      alt={`Slide ${slide.pageNumber}`}
                      className="max-w-full max-h-full object-contain"
                    />
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs font-semibold text-gray-700 dark:text-gray-200 tabular-nums">
                    <span>Slide {slide.pageNumber}</span>
                    <span>{slide.selected ? 'Included' : 'Skipped'}</span>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>

      <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border-t border-gray-200 dark:border-slate-800 p-4 sticky bottom-0 z-30 flex justify-center shadow-[0_-4px_20px_rgba(0,0,0,0.05)]">
        <button
          type="button"
          data-tour="pdf-ppt-export"
          onClick={handleExportPptx}
          disabled={processing || loading || selectedSlides.length === 0}
          className="bg-brand-500 hover:bg-brand-600 disabled:opacity-50 text-white font-bold py-3.5 px-9 rounded-xl shadow-lg flex items-center gap-2.5 text-base transition-all"
        >
          <Monitor className="w-5 h-5" />
          <span>Convert {selectedSlides.length} Slides to .PPTX</span>
        </button>
      </div>
    </div>
  );
};

export default PdfToPpt;
