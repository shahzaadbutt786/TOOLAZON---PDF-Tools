import React, { useState, useRef } from 'react';
import { 
  FileUp, Image as ImageIcon, Download, Trash2, ArrowLeft, 
  RotateCw, Check, ArrowUp, ArrowDown, Plus, Sparkles, AlertCircle, RefreshCw 
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import { useLanguage } from '../../contexts/LanguageContext';
import { emitDocumentCleared, emitDocumentDirty } from '../../contexts/UnsavedChangesContext';
import ProcessingOverlay from '../ProcessingOverlay';

interface ImageItem {
  id: string;
  file: File;
  previewUrl: string;
  rotation: number;
  width: number;
  height: number;
}

type PageSizeOption = 'fit' | 'a4' | 'letter';
type MarginOption = 'none' | 'small' | 'big';
type OrientationOption = 'auto' | 'portrait' | 'landscape';

const PAGE_DIMENSIONS_PT: Record<'a4' | 'letter', { width: number; height: number }> = {
  a4: { width: 595.28, height: 841.89 },
  letter: { width: 612, height: 792 },
};

const JpgToPdf: React.FC = () => {
  const { t } = useLanguage();
  const [images, setImages] = useState<ImageItem[]>([]);
  const [step, setStep] = useState<'upload' | 'organize' | 'success'>('upload');
  const [pageSize, setPageSize] = useState<PageSizeOption>('a4');
  const [orientation, setOrientation] = useState<OrientationOption>('auto');
  const [margin, setMargin] = useState<MarginOption>('none');
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const addMoreInputRef = useRef<HTMLInputElement>(null);

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setErrorMessage(null);

    const validFiles = Array.from(fileList).filter(f => 
      f.type.startsWith('image/') || /\.(jpe?g|png|webp|bmp|gif|avif)$/i.test(f.name)
    );

    if (validFiles.length === 0) {
      setErrorMessage("No supported image files found. Please select JPG, PNG, WebP, or BMP files.");
      return;
    }

    const newItems: ImageItem[] = [];

    for (const file of validFiles) {
      const previewUrl = URL.createObjectURL(file);
      const dims = await new Promise<{ width: number; height: number }>((resolve) => {
        const img = new Image();
        const timer = setTimeout(() => resolve({ width: 800, height: 600 }), 3000);
        
        img.onload = () => {
          clearTimeout(timer);
          resolve({ width: img.naturalWidth || 800, height: img.naturalHeight || 600 });
        };
        img.onerror = () => {
          clearTimeout(timer);
          resolve({ width: 800, height: 600 });
        };
        img.src = previewUrl;
      });

      newItems.push({
        id: `${file.name}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        file,
        previewUrl,
        rotation: 0,
        width: dims.width,
        height: dims.height,
      });
    }

    setImages(prev => [...prev, ...newItems]);
    setStep('organize');
    if (newItems.length > 0) emitDocumentDirty();
  };

  const onFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    handleFiles(e.target.files);
    e.target.value = '';
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    handleFiles(e.dataTransfer.files);
  };

  const removeImage = (id: string) => {
    setImages(prev => {
      const updated = prev.filter(img => img.id !== id);
      if (updated.length === 0) {
        setStep('upload');
        emitDocumentCleared();
      } else {
        emitDocumentDirty();
      }
      return updated;
    });
  };

  const rotateImage = (id: string) => {
    setImages(prev => prev.map(img => {
      if (img.id === id) {
        return { ...img, rotation: (img.rotation + 90) % 360 };
      }
      return img;
    }));
    emitDocumentDirty();
  };

  const moveImage = (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= images.length) return;

    setImages(prev => {
      const copy = [...prev];
      const temp = copy[index];
      copy[index] = copy[targetIndex];
      copy[targetIndex] = temp;
      return copy;
    });
    emitDocumentDirty();
  };

  // Convert an image item to a clean rotated dataURL with guaranteed fallback
  const renderItemToDataUrl = (item: ImageItem): Promise<{ dataUrl: string; width: number; height: number }> => {
    return new Promise((resolve) => {
      const fallback = () => {
        const fallbackCanvas = document.createElement('canvas');
        fallbackCanvas.width = item.width || 800;
        fallbackCanvas.height = item.height || 600;
        const fCtx = fallbackCanvas.getContext('2d');
        if (fCtx) {
          fCtx.fillStyle = '#ffffff';
          fCtx.fillRect(0, 0, fallbackCanvas.width, fallbackCanvas.height);
        }
        resolve({ dataUrl: fallbackCanvas.toDataURL('image/jpeg', 0.9), width: fallbackCanvas.width, height: fallbackCanvas.height });
      };

      const timer = setTimeout(fallback, 4000);

      const processImage = (img: HTMLImageElement) => {
        clearTimeout(timer);
        try {
          const isRotated90or270 = item.rotation === 90 || item.rotation === 270;
          const origW = isRotated90or270 ? (img.naturalHeight || 800) : (img.naturalWidth || 800);
          const origH = isRotated90or270 ? (img.naturalWidth || 600) : (img.naturalHeight || 600);

          // Cap dimensions at 2400px to ensure rapid rendering and avoid mobile memory overflow
          const maxDim = 2400;
          let scale = 1;
          if (origW > maxDim || origH > maxDim) {
            scale = maxDim / Math.max(origW, origH);
          }
          const canvasW = Math.max(Math.round(origW * scale), 20);
          const canvasH = Math.max(Math.round(origH * scale), 20);

          const canvas = document.createElement('canvas');
          canvas.width = canvasW;
          canvas.height = canvasH;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            fallback();
            return;
          }

          // Fill white background for all images
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvasW, canvasH);

          ctx.save();
          ctx.translate(canvasW / 2, canvasH / 2);
          ctx.rotate((item.rotation * Math.PI) / 180);
          const drawImgW = (img.naturalWidth || 800) * scale;
          const drawImgH = (img.naturalHeight || 600) * scale;
          ctx.drawImage(img, -drawImgW / 2, -drawImgH / 2, drawImgW, drawImgH);
          ctx.restore();

          const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
          resolve({ dataUrl, width: canvasW, height: canvasH });
        } catch (e) {
          console.warn('Canvas render error, falling back:', e);
          fallback();
        }
      };

      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => processImage(img);
        img.onerror = () => {
          clearTimeout(timer);
          fallback();
        };
        img.src = reader.result as string;
      };
      reader.onerror = () => {
        clearTimeout(timer);
        fallback();
      };
      reader.readAsDataURL(item.file);
    });
  };

  const handleConvert = async () => {
    if (images.length === 0) return;
    setProcessing(true);
    setErrorMessage(null);
    setProgress(10);

    try {
      let doc: jsPDF | null = null;
      const total = images.length;

      for (let i = 0; i < total; i++) {
        const item = images[i];
        const { dataUrl, width: imgW, height: imgH } = await renderItemToDataUrl(item);

        let pageWidth = imgW;
        let pageHeight = imgH;
        let isLandscape = imgW > imgH;

        if (pageSize === 'fit') {
          pageWidth = imgW;
          pageHeight = imgH;
          isLandscape = imgW > imgH;
        } else {
          const std = PAGE_DIMENSIONS_PT[pageSize];
          if (orientation === 'landscape') isLandscape = true;
          else if (orientation === 'portrait') isLandscape = false;
          else isLandscape = imgW > imgH;

          pageWidth = isLandscape ? std.height : std.width;
          pageHeight = isLandscape ? std.width : std.height;
        }

        if (i === 0) {
          doc = new jsPDF({
            orientation: isLandscape ? 'landscape' : 'portrait',
            unit: 'pt',
            format: pageSize === 'fit' ? [pageWidth, pageHeight] : pageSize,
          });
        } else if (doc) {
          doc.addPage(
            pageSize === 'fit' ? [pageWidth, pageHeight] : pageSize,
            isLandscape ? 'landscape' : 'portrait'
          );
        }

        if (!doc) continue;

        let marginPt = 0;
        if (margin === 'small') marginPt = 24;
        else if (margin === 'big') marginPt = 48;

        if (pageSize === 'fit') {
          doc.addImage(dataUrl, 'JPEG', 0, 0, pageWidth, pageHeight, undefined, 'FAST');
        } else {
          const availW = Math.max(pageWidth - (marginPt * 2), 10);
          const availH = Math.max(pageHeight - (marginPt * 2), 10);
          const scale = Math.min(availW / imgW, availH / imgH);
          const drawW = imgW * scale;
          const drawH = imgH * scale;
          const x = marginPt + (availW - drawW) / 2;
          const y = marginPt + (availH - drawH) / 2;

          doc.addImage(dataUrl, 'JPEG', x, y, drawW, drawH, undefined, 'FAST');
        }

        setProgress(15 + Math.round(((i + 1) / total) * 80));
      }

      if (!doc) throw new Error('PDF Document could not be created.');

      // Standard Blob generation matching other working tools
      const pdfBlob = doc.output('blob');
      const url = URL.createObjectURL(pdfBlob);
      setResultUrl(url);
      setStep('success');
      emitDocumentDirty();
    } catch (err: any) {
      console.error('Error generating PDF from images:', err);
      setErrorMessage(err.message || 'Failed to convert images to PDF. Please try again.');
    } finally {
      setProcessing(false);
    }
  };

  const reset = () => {
    images.forEach(img => URL.revokeObjectURL(img.previewUrl));
    if (resultUrl) URL.revokeObjectURL(resultUrl);
    setImages([]);
    setStep('upload');
    setResultUrl(null);
    setErrorMessage(null);
    emitDocumentCleared();
  };

  return (
    <div className="min-h-[85vh] bg-transparent py-12 px-4 transition-colors font-sans">
      {processing && <ProcessingOverlay status="Converting Images to PDF..." progress={progress} />}

      <div className="max-w-5xl mx-auto">
        {errorMessage && (
          <div className="mb-6 p-4 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 flex items-center gap-3">
            <AlertCircle className="w-5 h-5 flex-shrink-0" />
            <span className="text-sm font-medium">{errorMessage}</span>
          </div>
        )}

        {step === 'upload' && (
          <div className="flex flex-col items-center justify-center pt-12 pb-20 text-center">
            <div className="w-16 h-16 rounded-2xl bg-brand-50 dark:bg-brand-950 flex items-center justify-center text-brand-600 dark:text-brand-400 mb-6 shadow-sm border border-brand-100 dark:border-brand-900">
              <ImageIcon className="w-8 h-8" />
            </div>
            <h1 className="text-4xl font-bold text-gray-800 dark:text-white mb-3">JPG to PDF</h1>
            <p className="text-gray-500 dark:text-gray-400 text-lg mb-8 max-w-xl">
              Convert JPG, PNG, and WebP images into a clean, professional PDF document in seconds.
            </p>

            <div 
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`w-full max-w-xl border-2 border-dashed rounded-3xl p-10 bg-white dark:bg-slate-900 transition-all cursor-pointer shadow-sm hover:shadow-md flex flex-col items-center justify-center group ${
                isDragging 
                  ? 'border-brand-500 bg-brand-50 dark:bg-brand-950 scale-[1.02]' 
                  : 'border-gray-300 dark:border-slate-700 hover:border-brand-500 dark:hover:border-brand-400'
              }`}
            >
              <div className="w-16 h-16 rounded-full bg-brand-50 dark:bg-brand-950 text-brand-600 dark:text-brand-400 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                <FileUp className="w-8 h-8" />
              </div>
              <span className="text-lg font-bold text-gray-800 dark:text-white mb-1">
                Choose or Drop Image Files Here
              </span>
              <span className="text-sm text-gray-400 dark:text-gray-500">
                Supports JPG, JPEG, PNG, WEBP, BMP (Multiple files allowed)
              </span>
              <div className="mt-6 bg-brand-500 group-hover:bg-brand-600 text-white font-bold py-3 px-8 rounded-xl shadow-md transition-all">
                Select JPG Images
              </div>
            </div>
            <input 
              type="file" 
              ref={fileInputRef} 
              onChange={onFileInputChange} 
              accept="image/*,.jpg,.jpeg,.png,.webp,.bmp" 
              multiple 
              className="hidden" 
            />
          </div>
        )}

        {step === 'organize' && (
          <div>
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between pb-6 border-b border-gray-200 dark:border-slate-800 gap-4 mb-8">
              <div>
                <button 
                  onClick={reset}
                  className="flex items-center gap-1.5 text-sm text-gray-500 dark:text-gray-400 hover:text-brand-600 mb-2 transition-colors"
                >
                  <ArrowLeft className="w-4 h-4" /> Start Over
                </button>
                <h2 className="text-2xl font-bold text-gray-800 dark:text-white flex items-center gap-2">
                  <span>Organize Images</span>
                  <span className="text-sm font-semibold bg-brand-100 dark:bg-brand-950 text-brand-700 dark:text-brand-300 px-2.5 py-0.5 rounded-full">
                    {images.length} {images.length === 1 ? 'image' : 'images'}
                  </span>
                </h2>
              </div>

              <div className="flex items-center gap-3">
                <button
                  onClick={() => addMoreInputRef.current?.click()}
                  className="flex items-center gap-2 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 hover:border-brand-500 text-gray-700 dark:text-gray-200 font-semibold py-2.5 px-4 rounded-xl shadow-sm text-sm transition-all"
                >
                  <Plus className="w-4 h-4" /> Add More Images
                </button>
                <input 
                  type="file" 
                  ref={addMoreInputRef} 
                  onChange={onFileInputChange} 
                  accept="image/*,.jpg,.jpeg,.png,.webp,.bmp" 
                  multiple 
                  className="hidden" 
                />

                <button
                  onClick={handleConvert}
                  className="flex items-center gap-2 bg-brand-500 hover:bg-brand-600 text-white font-bold py-2.5 px-6 rounded-xl shadow-md text-sm transition-all"
                >
                  <Sparkles className="w-4 h-4" /> Convert to PDF
                </button>
              </div>
            </div>

            {/* Layout & Page Options Bar */}
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-gray-200 dark:border-slate-800 shadow-sm mb-8 grid grid-cols-1 sm:grid-cols-3 gap-6">
              <div>
                <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2">
                  Page Size
                </label>
                <div className="flex rounded-xl bg-gray-100 dark:bg-slate-800 p-1">
                  {(['fit', 'a4', 'letter'] as PageSizeOption[]).map((option) => (
                    <button
                      key={option}
                      onClick={() => setPageSize(option)}
                      className={`flex-1 py-1.5 text-xs font-bold rounded-lg capitalize transition-all ${
                        pageSize === option 
                          ? 'bg-white dark:bg-slate-700 text-brand-600 dark:text-brand-400 shadow-sm' 
                          : 'text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-white'
                      }`}
                    >
                      {option === 'fit' ? 'Fit to Image' : option.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2">
                  Orientation
                </label>
                <div className="flex rounded-xl bg-gray-100 dark:bg-slate-800 p-1">
                  {(['auto', 'portrait', 'landscape'] as OrientationOption[]).map((option) => (
                    <button
                      key={option}
                      onClick={() => setOrientation(option)}
                      className={`flex-1 py-1.5 text-xs font-bold rounded-lg capitalize transition-all ${
                        orientation === option 
                          ? 'bg-white dark:bg-slate-700 text-brand-600 dark:text-brand-400 shadow-sm' 
                          : 'text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-white'
                      }`}
                    >
                      {option}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2">
                  Margin
                </label>
                <div className="flex rounded-xl bg-gray-100 dark:bg-slate-800 p-1">
                  {(['none', 'small', 'big'] as MarginOption[]).map((option) => (
                    <button
                      key={option}
                      onClick={() => setMargin(option)}
                      className={`flex-1 py-1.5 text-xs font-bold rounded-lg capitalize transition-all ${
                        margin === option 
                          ? 'bg-white dark:bg-slate-700 text-brand-600 dark:text-brand-400 shadow-sm' 
                          : 'text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-white'
                      }`}
                    >
                      {option}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Image Thumbnails Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
              {images.map((item, idx) => (
                <div 
                  key={item.id}
                  className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-3 shadow-sm hover:shadow-md transition-all flex flex-col group relative"
                >
                  <div className="relative aspect-[3/4] bg-gray-50 dark:bg-slate-800 rounded-xl overflow-hidden flex items-center justify-center mb-3">
                    <img 
                      src={item.previewUrl} 
                      alt={item.file.name} 
                      style={{ transform: `rotate(${item.rotation}deg)` }}
                      className="max-h-full max-w-full object-contain transition-transform duration-200" 
                    />
                    <span className="absolute top-2 left-2 w-6 h-6 rounded-full bg-black/60 text-white text-xs font-bold flex items-center justify-center">
                      {idx + 1}
                    </span>
                  </div>

                  <p className="text-xs font-medium text-gray-700 dark:text-gray-300 truncate mb-2" title={item.file.name}>
                    {item.file.name}
                  </p>

                  <div className="flex items-center justify-between pt-2 border-t border-gray-100 dark:border-slate-800 text-gray-500 dark:text-gray-400">
                    <div className="flex items-center gap-1">
                      <button 
                        onClick={() => moveImage(idx, 'up')}
                        disabled={idx === 0}
                        title="Move left"
                        className="p-1 rounded hover:bg-gray-100 dark:hover:bg-slate-800 disabled:opacity-30"
                      >
                        <ArrowUp className="w-3.5 h-3.5 -rotate-90" />
                      </button>
                      <button 
                        onClick={() => moveImage(idx, 'down')}
                        disabled={idx === images.length - 1}
                        title="Move right"
                        className="p-1 rounded hover:bg-gray-100 dark:hover:bg-slate-800 disabled:opacity-30"
                      >
                        <ArrowDown className="w-3.5 h-3.5 -rotate-90" />
                      </button>
                    </div>

                    <div className="flex items-center gap-1">
                      <button 
                        onClick={() => rotateImage(item.id)}
                        title="Rotate 90°"
                        className="p-1 rounded hover:bg-gray-100 dark:hover:bg-slate-800 hover:text-brand-600"
                      >
                        <RotateCw className="w-3.5 h-3.5" />
                      </button>
                      <button 
                        onClick={() => removeImage(item.id)}
                        title="Delete"
                        className="p-1 rounded hover:bg-red-50 dark:hover:bg-red-950/50 hover:text-red-500"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {step === 'success' && (
          <div className="pt-12 pb-20 flex flex-col items-center text-center">
            <div className="w-20 h-20 rounded-full bg-green-100 dark:bg-green-950 text-green-600 dark:text-green-400 flex items-center justify-center mb-6 shadow-sm">
              <Check className="w-10 h-10" />
            </div>
            <h2 className="text-3xl font-bold text-gray-800 dark:text-white mb-2">PDF Document Ready!</h2>
            <p className="text-gray-500 dark:text-gray-400 mb-8 max-w-md">
              {images.length} {images.length === 1 ? 'image has' : 'images have'} been converted into a high-quality PDF document.
            </p>

            <div className="flex flex-col sm:flex-row gap-4">
              <a 
                href={resultUrl || '#'} 
                download="toolazon_images.pdf"
                className="bg-brand-500 hover:bg-brand-600 text-white font-bold py-4 px-10 rounded-2xl shadow-lg flex items-center justify-center gap-3 text-lg transition-all"
              >
                <Download className="w-6 h-6" /> Download PDF
              </a>
              <button 
                onClick={reset}
                className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 text-gray-700 dark:text-gray-200 font-bold py-4 px-8 rounded-2xl hover:bg-gray-50 dark:hover:bg-slate-800 transition-all text-lg flex items-center justify-center gap-2"
              >
                <RefreshCw className="w-5 h-5" /> Convert More Images
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default JpgToPdf;
