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
import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';
import { parsePptxSlides, PptxSlideData } from '../../utils/ooxmlParser';
import {
  emitDocumentCleared,
  emitDocumentDirty,
  emitDocumentDownloaded,
} from '../../contexts/UnsavedChangesContext';
import ProcessingOverlay from '../ProcessingOverlay';

type DeckTheme = 'light' | 'navy' | 'minimal';

const PptToPdf: React.FC = () => {
  const [file, setFile] = useState<File | null>(null);
  const [step, setStep] = useState<'upload' | 'editor' | 'success'>('upload');

  const [slides, setSlides] = useState<PptxSlideData[]>([]);
  const [theme, setTheme] = useState<DeckTheme>('light');
  const [includeNotes, setIncludeNotes] = useState(false);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [isDragOverPage, setIsDragOverPage] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const slideRefs = useRef<Array<HTMLDivElement | null>>([]);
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
    if (!lower.endsWith('.pptx')) {
      setErrorBanner(
        lower.endsWith('.ppt')
          ? 'Legacy binary .ppt files are not supported in browser. Save as .pptx and upload again.'
          : 'Please upload a PowerPoint (.pptx) presentation.'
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
      const buf = await picked.arrayBuffer();
      const parsed = await parsePptxSlides(buf);
      setSlides(parsed);
      slideRefs.current = [];
    } catch (err: any) {
      setErrorBanner(err?.message || 'Failed to read .pptx slides.');
      setStep('upload');
      setFile(null);
    } finally {
      setLoading(false);
    }
  };

  const handleExportPdf = async () => {
    if (slides.length === 0) return;
    setProcessing(true);
    setProgress(5);
    setErrorBanner(null);

    try {
      const pdf = new jsPDF({
        orientation: 'landscape',
        unit: 'pt',
        format: [960, 540],
      });

      for (let i = 0; i < slides.length; i++) {
        const el = slideRefs.current[i];
        if (!el) continue;
        const canvas = await html2canvas(el, {
          scale: 2,
          useCORS: true,
          backgroundColor: theme === 'navy' ? '#0f172a' : '#ffffff',
          logging: false,
        });
        const imgData = canvas.toDataURL('image/jpeg', 0.94);
        if (i > 0) pdf.addPage([960, 540], 'landscape');
        pdf.addImage(imgData, 'JPEG', 0, 0, 960, 540);
        setProgress(Math.round(((i + 1) / slides.length) * 100));
      }

      const blob = pdf.output('blob');
      if (pdfUrl) URL.revokeObjectURL(pdfUrl);
      const url = URL.createObjectURL(blob);
      setPdfUrl(url);
      setStep('success');
    } catch {
      setErrorBanner('Failed to render presentation slides to PDF.');
    } finally {
      setProcessing(false);
    }
  };

  const resetAll = () => {
    if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    setPdfUrl(null);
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
          PowerPoint (.pptx) To PDF
        </h1>
        <p className="text-gray-500 dark:text-gray-400 text-base sm:text-lg mb-9 text-center max-w-2xl">
          Convert .pptx decks into clean 16:9 widescreen PDF handouts with optional speaker notes.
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
            data-tour="ppt-pdf-upload"
            onClick={() => fileInputRef.current?.click()}
            className="w-full bg-brand-500 hover:bg-brand-600 text-white font-bold py-5 px-6 rounded-xl shadow-md transition-all flex items-center justify-center gap-3 text-xl group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
          >
            <FileUp className="w-7 h-7 group-hover:-translate-y-1 transition-transform" />
            <span>Upload PowerPoint (.pptx)</span>
          </button>
          <input
            type="file"
            ref={fileInputRef}
            onChange={(e) => {
              handleFileUpload(e.target.files);
              e.target.value = '';
            }}
            accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation"
            className="hidden"
          />
          <p className="text-xs text-center text-gray-500 dark:text-gray-400 mt-4">
            Extracts slide headings, bullet lists, embedded graphics, and speaker notes 100% locally.
          </p>
        </div>
      </div>
    );
  }

  if (step === 'success' && pdfUrl) {
    const outName = `${(file?.name || 'presentation').replace(/\.pptx$/i, '')}.pdf`;
    return (
      <div className="min-h-[80vh] bg-transparent flex flex-col items-center pt-12 pb-16 px-4 font-sans transition-colors">
        <h2 className="text-3xl font-bold text-gray-800 dark:text-white mb-6 text-center">
          Your Presentation PDF is ready
        </h2>
        <div className="bg-white dark:bg-slate-900 p-8 rounded-2xl shadow-sm border border-gray-200 dark:border-slate-800 max-w-xl w-full text-center">
          <div className="w-16 h-16 bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 rounded-full flex items-center justify-center mx-auto mb-5">
            <Check className="w-8 h-8" />
          </div>
          <div className="font-bold text-gray-800 dark:text-white mb-1 truncate">{outName}</div>
          <p className="text-sm text-gray-500 dark:text-gray-400 mb-7 tabular-nums">
            {slides.length} {slides.length === 1 ? 'slide' : 'slides'} exported at 16:9 widescreen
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
              Back to Deck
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
      {processing && <ProcessingOverlay status="Converting Slides to PDF..." progress={progress} />}

      <div className="bg-white dark:bg-slate-900 border-b border-gray-200 dark:border-slate-800 py-3 px-4 sm:px-6 sticky top-[60px] z-30 shadow-sm">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-gray-800 dark:text-white truncate">
              {file?.name || 'PowerPoint To PDF'}
            </h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 tabular-nums">
              {slides.length} {slides.length === 1 ? 'slide' : 'slides'} parsed
            </p>
          </div>

          <div data-tour="ppt-pdf-controls" className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-0.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              {(
                [
                  { id: 'light', label: 'Clean White' },
                  { id: 'navy', label: 'Executive Navy' },
                  { id: 'minimal', label: 'Slate Minimal' },
                ] as const
              ).map((th) => (
                <button
                  key={th.id}
                  type="button"
                  onClick={() => setTheme(th.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    theme === th.id
                      ? 'bg-white dark:bg-slate-900 text-brand-600 dark:text-brand-400 shadow-xs'
                      : 'text-gray-600 dark:text-gray-300'
                  }`}
                >
                  {th.label}
                </button>
              ))}
            </div>

            <label className="flex items-center gap-1.5 text-xs font-medium text-gray-700 dark:text-gray-300 cursor-pointer select-none px-2">
              <input
                type="checkbox"
                checked={includeNotes}
                onChange={(e) => setIncludeNotes(e.target.checked)}
                className="rounded border-gray-300 text-brand-500 focus:ring-brand-500"
              />
              <span>Include Speaker Notes</span>
            </label>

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
          <div className="max-w-4xl mx-auto mb-5 flex items-center justify-between gap-3 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 px-4 py-3 rounded-xl text-sm">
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
          <div className="max-w-4xl mx-auto bg-white dark:bg-slate-900 rounded-2xl p-16 flex flex-col items-center gap-3 shadow-sm">
            <Loader2 className="w-8 h-8 animate-spin text-brand-500" />
            <span className="text-sm font-medium text-gray-500 dark:text-gray-400">
              Extracting slides from .pptx...
            </span>
          </div>
        ) : (
          <div data-tour="ppt-pdf-preview" className="max-w-4xl mx-auto space-y-6">
            {slides.map((slide, idx) => {
              const isNavy = theme === 'navy';
              const isMinimal = theme === 'minimal';
              return (
                <div
                  key={slide.slideNumber}
                  ref={(el) => {
                    slideRefs.current[idx] = el;
                  }}
                  className={`w-full aspect-video rounded-xl shadow-lg border overflow-hidden flex flex-col justify-between p-8 sm:p-10 ${
                    isNavy
                      ? 'bg-slate-900 text-white border-slate-800'
                      : isMinimal
                      ? 'bg-slate-50 text-slate-900 border-slate-200'
                      : 'bg-white text-slate-900 border-gray-200'
                  }`}
                >
                  <div className="flex-1 min-h-0 flex gap-6 items-start">
                    <div className="flex-1 min-w-0 space-y-4">
                      <h3
                        className={`text-xl sm:text-2xl font-bold leading-snug ${
                          isNavy ? 'text-white' : 'text-slate-900'
                        }`}
                      >
                        {slide.title}
                      </h3>
                      {slide.bullets.length > 0 && (
                        <ul
                          className={`space-y-2 text-sm sm:text-base list-disc pl-5 ${
                            isNavy ? 'text-slate-200' : 'text-slate-700'
                          }`}
                        >
                          {slide.bullets.slice(0, 9).map((b, bIdx) => (
                            <li key={bIdx}>{b}</li>
                          ))}
                        </ul>
                      )}
                    </div>

                    {slide.images.length > 0 && (
                      <div className="w-2/5 shrink-0 flex flex-col gap-2 max-h-full overflow-hidden">
                        {slide.images.slice(0, 2).map((src, imIdx) => (
                          <img
                            key={imIdx}
                            src={src}
                            alt={`Slide ${slide.slideNumber} graphic`}
                            className="max-h-56 w-full object-contain rounded-lg border border-slate-200/40 bg-white/90 p-1"
                          />
                        ))}
                      </div>
                    )}
                  </div>

                  <div
                    className={`pt-3 border-t flex items-center justify-between gap-4 text-xs ${
                      isNavy
                        ? 'border-slate-700 text-slate-400'
                        : 'border-slate-200 text-slate-500'
                    }`}
                  >
                    <span className="truncate">
                      {includeNotes && slide.notes ? `Notes: ${slide.notes}` : file?.name}
                    </span>
                    <span className="tabular-nums font-semibold shrink-0">
                      Slide {slide.slideNumber} / {slides.length}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border-t border-gray-200 dark:border-slate-800 p-4 sticky bottom-0 z-30 flex justify-center shadow-[0_-4px_20px_rgba(0,0,0,0.05)]">
        <button
          type="button"
          data-tour="ppt-pdf-export"
          onClick={handleExportPdf}
          disabled={processing || loading || slides.length === 0}
          className="bg-brand-500 hover:bg-brand-600 disabled:opacity-50 text-white font-bold py-3.5 px-9 rounded-xl shadow-lg flex items-center gap-2.5 text-base transition-all"
        >
          <Monitor className="w-5 h-5" />
          <span>Convert {slides.length} Slides to PDF</span>
        </button>
      </div>
    </div>
  );
};

export default PptToPdf;
