import React, { useState, useRef, useEffect } from 'react';
import {
  FileUp,
  Image as ImageIcon,
  Download,
  Check,
  RefreshCw,
  AlertCircle,
  X,
  Loader2,
  CheckSquare,
  Square,
  Archive,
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

interface ExtractedImageItem {
  id: string;
  pageNumber: number;
  width: number;
  height: number;
  dataUrl: string;
  selected: boolean;
  sourceType: 'embedded' | 'page-snapshot';
}

function imageDataObjToDataUrl(imgObj: any): { dataUrl: string; width: number; height: number } | null {
  try {
    if (!imgObj || !imgObj.width || !imgObj.height) return null;
    const { width, height } = imgObj;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    if (imgObj.bitmap) {
      ctx.drawImage(imgObj.bitmap, 0, 0);
      return { dataUrl: canvas.toDataURL('image/png'), width, height };
    }

    const raw = imgObj.data;
    if (!raw) return null;

    const rgba = new Uint8ClampedArray(width * height * 4);
    const totalPixels = width * height;
    if (raw.length === totalPixels * 4) {
      rgba.set(raw);
    } else if (raw.length === totalPixels * 3) {
      for (let i = 0, j = 0; i < totalPixels; i++, j += 3) {
        rgba[i * 4] = raw[j];
        rgba[i * 4 + 1] = raw[j + 1];
        rgba[i * 4 + 2] = raw[j + 2];
        rgba[i * 4 + 3] = 255;
      }
    } else if (raw.length === totalPixels) {
      for (let i = 0; i < totalPixels; i++) {
        const g = raw[i];
        rgba[i * 4] = g;
        rgba[i * 4 + 1] = g;
        rgba[i * 4 + 2] = g;
        rgba[i * 4 + 3] = 255;
      }
    } else {
      return null;
    }

    const imageData = new ImageData(rgba, width, height);
    ctx.putImageData(imageData, 0, 0);
    return { dataUrl: canvas.toDataURL('image/png'), width, height };
  } catch {
    return null;
  }
}

const ExtractImages: React.FC = () => {
  const [file, setFile] = useState<File | null>(null);
  const [images, setImages] = useState<ExtractedImageItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [scanProgress, setScanProgress] = useState(0);
  const [exportingZip, setExportingZip] = useState(false);
  const [format, setFormat] = useState<'png' | 'jpeg'>('png');
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => emitDocumentCleared();
  }, []);

  const extractFromPdf = async (selected: File | null) => {
    if (!selected) return;
    if (selected.type !== 'application/pdf' && !selected.name.toLowerCase().endsWith('.pdf')) {
      setErrorBanner('Please select a valid PDF (.pdf) file.');
      return;
    }

    setFile(selected);
    setImages([]);
    setErrorBanner(null);
    setNote(null);
    setLoading(true);
    setScanProgress(0);

    try {
      const buf = await selected.arrayBuffer();
      const pdf = await pdfjs.getDocument({ data: buf }).promise;
      const found: ExtractedImageItem[] = [];
      const seenKeys = new Set<string>();
      const OPS = pdfjs.OPS || {};

      for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
        const page = await pdf.getPage(pageNum);
        const opList = await page.getOperatorList();
        // Trigger page render cleanly into an offscreen canvas so pdf.js decodes all XObject images into page.objs
        const vp = page.getViewport({ scale: 0.5 });
        const scratchCanvas = document.createElement('canvas');
        scratchCanvas.width = Math.max(1, Math.floor(vp.width));
        scratchCanvas.height = Math.max(1, Math.floor(vp.height));
        const scratchCtx = scratchCanvas.getContext('2d');
        if (scratchCtx) {
          await page.render({ canvasContext: scratchCtx, viewport: vp }).promise;
        }

        const fnArray: number[] = opList?.fnArray || [];
        const argsArray: any[] = opList?.argsArray || [];

        for (let k = 0; k < fnArray.length; k++) {
          const fn = fnArray[k];
          if (
            fn === OPS.paintImageXObject ||
            fn === OPS.paintJpegXObject ||
            fn === OPS.paintImageXObjectRepeat
          ) {
            const imgName = argsArray[k]?.[0];
            if (!imgName || seenKeys.has(`${pageNum}:${imgName}`)) continue;
            seenKeys.add(`${pageNum}:${imgName}`);

            let imgObj: any = null;
            try {
              imgObj = page.objs?.has?.(imgName)
                ? page.objs.get(imgName)
                : page.commonObjs?.has?.(imgName)
                ? page.commonObjs.get(imgName)
                : null;
            } catch {
              imgObj = null;
            }

            const converted = imageDataObjToDataUrl(imgObj);
            if (converted && converted.width >= 24 && converted.height >= 24) {
              found.push({
                id: `img-${pageNum}-${found.length + 1}`,
                pageNumber: pageNum,
                width: converted.width,
                height: converted.height,
                dataUrl: converted.dataUrl,
                selected: true,
                sourceType: 'embedded',
              });
            }
          } else if (fn === OPS.paintInlineImageXObject) {
            const inlineImg = argsArray[k]?.[0];
            const converted = imageDataObjToDataUrl(inlineImg);
            if (converted && converted.width >= 24 && converted.height >= 24) {
              found.push({
                id: `inline-${pageNum}-${found.length + 1}`,
                pageNumber: pageNum,
                width: converted.width,
                height: converted.height,
                dataUrl: converted.dataUrl,
                selected: true,
                sourceType: 'embedded',
              });
            }
          }
        }

        setScanProgress(Math.round((pageNum / pdf.numPages) * 100));
      }

      if (found.length === 0 && pdf.numPages > 0) {
        setNote(
          'No standalone raster image XObjects were embedded in this PDF. Showing high-resolution page snapshots so you can still save pages as images.'
        );
        const snapCap = Math.min(pdf.numPages, 25);
        for (let p = 1; p <= snapCap; p++) {
          const page = await pdf.getPage(p);
          const vp = page.getViewport({ scale: 1.5 });
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.floor(vp.width));
          canvas.height = Math.max(1, Math.floor(vp.height));
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            await page.render({ canvasContext: ctx, viewport: vp }).promise;
            found.push({
              id: `snap-${p}`,
              pageNumber: p,
              width: canvas.width,
              height: canvas.height,
              dataUrl: canvas.toDataURL('image/png'),
              selected: true,
              sourceType: 'page-snapshot',
            });
          }
        }
      }

      setImages(found);
      if (found.length > 0) emitDocumentDirty();
    } catch (err) {
      console.error('Extract images error:', err);
      setErrorBanner('Failed to scan PDF for images. Make sure the file is valid and unlocked.');
      setFile(null);
    } finally {
      setLoading(false);
    }
  };

  const convertDataUrlToTargetBlob = async (dataUrl: string): Promise<Blob> => {
    if (format === 'png') {
      return fetch(dataUrl).then((r) => r.blob());
    }
    const img = new window.Image();
    img.src = dataUrl;
    await new Promise<void>((res, rej) => {
      img.onload = () => res();
      img.onerror = () => rej();
    });
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0);
    }
    const jpgUrl = canvas.toDataURL('image/jpeg', 0.92);
    return fetch(jpgUrl).then((r) => r.blob());
  };

  const downloadSingleImage = async (item: ExtractedImageItem, index: number) => {
    const blob = await convertDataUrlToTargetBlob(item.dataUrl);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `page_${item.pageNumber}_image_${index + 1}.${format === 'png' ? 'png' : 'jpg'}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    emitDocumentDownloaded();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const downloadSelectedZip = async () => {
    const selected = images.filter((img) => img.selected);
    if (selected.length === 0 || !file) return;
    setExportingZip(true);
    try {
      const zip = new JSZip();
      const ext = format === 'png' ? 'png' : 'jpg';
      for (let i = 0; i < selected.length; i++) {
        const item = selected[i];
        const blob = await convertDataUrlToTargetBlob(item.dataUrl);
        zip.file(`page_${item.pageNumber}_image_${i + 1}.${ext}`, blob);
      }
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${file.name.replace(/\.pdf$/i, '')}_images.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      emitDocumentDownloaded();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } finally {
      setExportingZip(false);
    }
  };

  const selectedCount = images.filter((img) => img.selected).length;

  const resetAll = () => {
    setFile(null);
    setImages([]);
    setNote(null);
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
          extractFromPdf(e.dataTransfer.files?.[0] || null);
        }}
      >
        <h1 className="text-3xl sm:text-4xl font-bold text-gray-800 dark:text-white mb-2 text-center">
          Extract Images from PDF
        </h1>
        <p className="text-gray-500 dark:text-gray-400 text-base sm:text-lg mb-9 text-center max-w-2xl">
          Pull embedded photos, illustrations, and graphics directly out of any PDF file into crisp PNG or JPG files.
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
            data-tour="extract-img-upload"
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
              extractFromPdf(e.target.files?.[0] || null);
              e.target.value = '';
            }}
            accept=".pdf,application/pdf"
            className="hidden"
          />
          <p className="text-xs text-center text-gray-500 dark:text-gray-400 mt-4">
            Drop a PDF here to scan for embedded images privately in your browser.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-transparent flex flex-col font-sans">
      <div className="bg-white dark:bg-slate-900 border-b border-gray-200 dark:border-slate-800 py-3.5 px-4 sm:px-6 sticky top-[60px] z-30 shadow-sm">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-gray-800 dark:text-white truncate">
              {file.name}
            </h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 tabular-nums">
              {images.length} {images.length === 1 ? 'image' : 'images'} found · {selectedCount} selected
            </p>
          </div>

          <div data-tour="extract-img-controls" className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-0.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              {(['png', 'jpeg'] as const).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setFormat(fmt)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold uppercase transition-colors ${
                    format === fmt
                      ? 'bg-white dark:bg-slate-900 text-gray-900 dark:text-white shadow-xs'
                      : 'text-gray-600 dark:text-gray-300'
                  }`}
                >
                  {fmt === 'jpeg' ? 'JPG' : 'PNG'}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                const allSel = selectedCount === images.length;
                setImages((prev) => prev.map((img) => ({ ...img, selected: !allSel })));
              }}
              className="px-3 py-2 rounded-xl text-xs font-semibold border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-700 dark:text-gray-200 flex items-center gap-1.5"
            >
              {selectedCount === images.length ? (
                <CheckSquare className="w-3.5 h-3.5 text-brand-500" />
              ) : (
                <Square className="w-3.5 h-3.5" />
              )}
              <span>{selectedCount === images.length ? 'Deselect All' : 'Select All'}</span>
            </button>

            <button
              type="button"
              data-tour="extract-img-export"
              onClick={downloadSelectedZip}
              disabled={exportingZip || selectedCount === 0}
              className="bg-brand-500 hover:bg-brand-600 disabled:opacity-50 text-white px-4 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 transition-colors"
            >
              {exportingZip ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Archive className="w-4 h-4" />
              )}
              <span>Download Selected ZIP ({selectedCount})</span>
            </button>

            <button
              type="button"
              onClick={resetAll}
              className="px-3 py-2 rounded-xl text-xs font-semibold text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center gap-1"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>New PDF</span>
            </button>
          </div>
        </div>
      </div>

      <div className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-5">
        {note && (
          <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 px-4 py-3 rounded-xl text-sm">
            {note}
          </div>
        )}

        {loading ? (
          <div className="py-24 flex flex-col items-center justify-center gap-3 text-gray-500 dark:text-gray-400">
            <Loader2 className="w-9 h-9 animate-spin text-brand-500" />
            <p className="text-sm font-semibold tabular-nums">
              Scanning PDF pages for embedded images... {scanProgress}%
            </p>
          </div>
        ) : (
          <div
            data-tour="extract-img-gallery"
            className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5"
          >
            {images.map((item, idx) => (
              <div
                key={item.id}
                className={`bg-white dark:bg-slate-900 rounded-2xl border overflow-hidden shadow-sm transition-all flex flex-col ${
                  item.selected
                    ? 'border-brand-400 dark:border-brand-600 ring-1 ring-brand-400/30'
                    : 'border-gray-200 dark:border-slate-800 opacity-75'
                }`}
              >
                <div className="px-3.5 py-2.5 border-b border-gray-100 dark:border-slate-800 flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={() =>
                      setImages((prev) =>
                        prev.map((img) =>
                          img.id === item.id ? { ...img, selected: !img.selected } : img
                        )
                      )
                    }
                    className="flex items-center gap-2 font-semibold text-gray-700 dark:text-gray-200"
                  >
                    <span
                      className={`w-4 h-4 rounded flex items-center justify-center border ${
                        item.selected
                          ? 'bg-brand-500 border-brand-500 text-white'
                          : 'border-gray-300 dark:border-slate-600'
                      }`}
                    >
                      {item.selected && <Check className="w-3 h-3" />}
                    </span>
                    <span className="tabular-nums">Page {item.pageNumber}</span>
                  </button>
                  <span className="text-[11px] text-gray-500 dark:text-gray-400 tabular-nums">
                    {item.width} × {item.height}px
                  </span>
                </div>

                <div className="p-4 bg-slate-100/70 dark:bg-slate-950/60 h-48 flex items-center justify-center">
                  <img
                    src={item.dataUrl}
                    alt={`Extracted ${idx + 1}`}
                    className="max-w-full max-h-full object-contain rounded shadow-xs bg-white"
                  />
                </div>

                <div className="p-3 border-t border-gray-100 dark:border-slate-800 flex justify-between items-center">
                  <span className="text-[11px] text-gray-400">
                    {item.sourceType === 'embedded' ? 'Embedded Asset' : 'Page Snapshot'}
                  </span>
                  <button
                    type="button"
                    onClick={() => downloadSingleImage(item, idx)}
                    className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-brand-500 hover:text-white text-xs font-semibold text-gray-700 dark:text-gray-200 flex items-center gap-1.5 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Save</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default ExtractImages;
