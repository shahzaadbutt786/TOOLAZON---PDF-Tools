
import React, { useState, useRef, useEffect } from 'react';
import { FileUp, ChevronDown, Check, Loader2, Download, RefreshCw, Plus, Trash2, GripVertical, FileText, ArrowUp, ArrowDown, Hash, LayoutTemplate, Palette } from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import JSZip from 'jszip';
import { useLanguage } from '../../contexts/LanguageContext';
import { emitDocumentCleared, emitDocumentDirty } from '../../contexts/UnsavedChangesContext';
import ProcessingOverlay from '../ProcessingOverlay';

// Safely handle pdfjs-dist import
const pdfjs = (pdfjsLib as any).default || pdfjsLib;

if (pdfjs && pdfjs.GlobalWorkerOptions) {
    pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@3.11.174/build/pdf.worker.min.js`;
}

interface UploadedFile {
  id: string;
  file: File;
}

interface BatesConfig {
    prefix: string;
    suffix: string;
    startNumber: number;
    digits: number; // e.g., 6 for 000001
    fontSize: number;
    color: string;
    position: 'topLeft' | 'topCenter' | 'topRight' | 'bottomLeft' | 'bottomCenter' | 'bottomRight';
    margin: number;
}

const BatesNumbering: React.FC = () => {
  const { t } = useLanguage();
  const [step, setStep] = useState<'upload' | 'options' | 'success'>('upload');
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  
  // Preview
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  
  // Config
  const [config, setConfig] = useState<BatesConfig>({
      prefix: 'CASE-',
      suffix: '',
      startNumber: 1,
      digits: 6,
      fontSize: 12,
      color: '#000000',
      position: 'bottomRight',
      margin: 30
  });

  const fileInputRef = useRef<HTMLInputElement>(null);
  const addMoreInputRef = useRef<HTMLInputElement>(null);

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList) return;
    
    const newFiles: UploadedFile[] = Array.from(fileList).map(f => ({
      id: Math.random().toString(36).substr(2, 9),
      file: f
    }));

    setFiles(prev => {
        const updated = [...prev, ...newFiles];
        // Load preview if it's the first file added
        if (prev.length === 0 && updated.length > 0) {
            loadPreview(updated[0].file);
        }
        return updated;
    });
    
    if (step === 'upload') setStep('options');
    if (newFiles.length > 0) emitDocumentDirty();
  };

  const loadPreview = async (file: File) => {
      try {
          const arrayBuffer = await file.arrayBuffer();
          const loadingTask = pdfjs.getDocument({ data: arrayBuffer });
          const pdf = await loadingTask.promise;
          const page = await pdf.getPage(1);
          const viewport = page.getViewport({ scale: 1.0 });
          
          const canvas = document.createElement('canvas');
          const context = canvas.getContext('2d');
          if (context) {
              canvas.width = viewport.width;
              canvas.height = viewport.height;
              await page.render({ canvasContext: context, viewport }).promise;
              setPreviewImage(canvas.toDataURL());
          }
      } catch (e) {
          console.error("Error loading preview", e);
      }
  };

  const moveFile = (index: number, direction: 'up' | 'down') => {
    if (direction === 'up' && index === 0) return;
    if (direction === 'down' && index === files.length - 1) return;

    const newFiles = [...files];
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    [newFiles[index], newFiles[targetIndex]] = [newFiles[targetIndex], newFiles[index]];
    
    setFiles(newFiles);
    emitDocumentDirty();
    // Update preview if the first file changed
    if (index === 0 || targetIndex === 0) {
        loadPreview(newFiles[0].file);
    }
  };

  const removeFile = (id: string) => {
    const newFiles = files.filter(f => f.id !== id);
    setFiles(newFiles);
    if (newFiles.length === 0) {
        setStep('upload');
        setPreviewImage(null);
        emitDocumentCleared();
    } else {
        emitDocumentDirty();
        if (files[0].id === id) {
            loadPreview(newFiles[0].file);
        }
    }
  };

  // Drag and drop handlers
  const onDragStart = (e: React.DragEvent, index: number) => {
    setDraggedIndex(index);
    e.dataTransfer.effectAllowed = "move";
  };

  const onDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
  };

  const onDrop = (e: React.DragEvent, dropIndex: number) => {
    e.preventDefault();
    if (draggedIndex === null || draggedIndex === dropIndex) return;

    const newFiles = [...files];
    const [movedFile] = newFiles.splice(draggedIndex, 1);
    newFiles.splice(dropIndex, 0, movedFile);
    
    setFiles(newFiles);
    emitDocumentDirty();
    if (dropIndex === 0 || draggedIndex === 0) {
        loadPreview(newFiles[0].file);
    }
    setDraggedIndex(null);
  };

  const handleProcess = async () => {
      if (files.length === 0) return;
      setProcessing(true);
      setProgress(0);

      try {
          const zip = new JSZip();
          let currentBatesNumber = config.startNumber;
          const totalFiles = files.length;

          for (let i = 0; i < totalFiles; i++) {
              const fileData = files[i];
              const arrayBuffer = await fileData.file.arrayBuffer();
              const pdfDoc = await PDFDocument.load(arrayBuffer, { password: '' } as any);
              const pages = pdfDoc.getPages();
              const helvetica = await pdfDoc.embedFont(StandardFonts.Helvetica);

              for (const page of pages) {
                  const { width, height } = page.getSize();
                  const numberStr = String(currentBatesNumber).padStart(config.digits, '0');
                  const batesText = `${config.prefix}${numberStr}${config.suffix}`;
                  
                  // Calculate Position
                  const margin = config.margin;
                  const textWidth = helvetica.widthOfTextAtSize(batesText, config.fontSize);
                  const textHeight = config.fontSize;
                  
                  let x = margin;
                  let y = margin; // PDF coords, bottom is 0

                  if (config.position.includes('Right')) x = width - margin - textWidth;
                  if (config.position.includes('Center')) x = (width - textWidth) / 2;
                  if (config.position.includes('top')) y = height - margin - textHeight;

                  // Parse color
                  const r = parseInt(config.color.slice(1, 3), 16) / 255;
                  const g = parseInt(config.color.slice(3, 5), 16) / 255;
                  const b = parseInt(config.color.slice(5, 7), 16) / 255;

                  page.drawText(batesText, {
                      x,
                      y,
                      size: config.fontSize,
                      font: helvetica,
                      color: rgb(r, g, b)
                  });

                  currentBatesNumber++;
              }

              const pdfBytes = await pdfDoc.save();
              zip.file(fileData.file.name, pdfBytes);
              
              setProgress(Math.round(((i + 1) / totalFiles) * 100));
          }

          const zipContent = await zip.generateAsync({ type: 'blob' });
          setResultUrl(URL.createObjectURL(zipContent));
          setStep('success');
          emitDocumentDirty();

      } catch (e: any) {
          console.error(e);
          alert("Error processing files. Please check if any file is password protected.");
      } finally {
          setProcessing(false);
      }
  };

  const reset = () => {
      setFiles([]);
      setResultUrl(null);
      setStep('upload');
      setPreviewImage(null);
      setProgress(0);
      emitDocumentCleared();
  };

  // Upload Screen
  if (step === 'upload') {
    return (
      <div className="min-h-[80vh] flex flex-col items-center justify-center bg-transparent py-20 px-4 font-sans transition-colors">
        <h1 className="text-4xl font-bold text-gray-800 dark:text-slate-100 mb-2 text-center">Bates Numbering</h1>
        <p className="text-gray-500 dark:text-slate-400 text-lg mb-10 text-center">Add sequential numbering to multiple PDF files</p>
        
        <div className="w-full max-w-xl">
           <button 
             onClick={() => fileInputRef.current?.click()}
             className="w-full bg-brand-500 hover:bg-brand-600 text-white font-bold py-6 rounded-lg shadow-md transition-all flex items-center justify-center gap-3 text-xl group"
           >
             <FileUp className="w-8 h-8 group-hover:-translate-y-1 transition-transform" />
             Upload PDF files
             <ChevronDown className="w-5 h-5 ml-2" />
           </button>
           <input type="file" ref={fileInputRef} onChange={(e) => handleFiles(e.target.files)} accept=".pdf" multiple className="hidden" />
        </div>
      </div>
    );
  }

  // Success Screen
  if (step === 'success' && resultUrl) {
    return (
      <div className="min-h-[80vh] bg-transparent flex flex-col items-center pt-12 px-4 font-sans transition-colors">
        <h2 className="text-3xl font-bold text-gray-800 dark:text-slate-100 mb-6">Your documents are ready</h2>
        <div className="bg-white dark:bg-slate-900 p-8 rounded-lg shadow-sm border border-gray-100 dark:border-slate-800 max-w-2xl w-full text-center">
            <div className="w-16 h-16 bg-green-100 dark:bg-green-950 text-green-600 dark:text-green-400 rounded-full flex items-center justify-center mx-auto mb-6">
                <Check className="w-8 h-8" />
            </div>
            <p className="text-gray-500 dark:text-slate-400 mb-8">Bates numbering applied successfully.</p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
                <a href={resultUrl} download="bates_stamped_files.zip" className="bg-brand-500 hover:bg-brand-600 text-white font-bold py-3 px-8 rounded-md shadow-md flex items-center justify-center gap-2 transition-colors">
                    <Download className="w-5 h-5" /> Download ZIP
                </a>
                <button onClick={reset} className="bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-700 text-gray-700 dark:text-slate-200 font-medium py-3 px-6 rounded-md hover:bg-gray-50 dark:hover:bg-slate-700 flex items-center justify-center gap-2 transition-colors">
                    <RefreshCw className="w-4 h-4" /> Start Over
                </button>
            </div>
        </div>
      </div>
    );
  }

  // Options Screen
  return (
    <div className="min-h-screen bg-transparent flex flex-col font-sans transition-colors">
        {processing && <ProcessingOverlay status="Applying Bates Numbering..." progress={progress} />}
        
        {/* Top Bar */}
        <div className="bg-white dark:bg-slate-900 border-b border-gray-200 dark:border-slate-800 py-4 px-6 flex items-center justify-between sticky top-[60px] z-30 shadow-sm">
            <div>
                <h2 className="text-xl font-bold text-gray-800 dark:text-slate-100">Bates Numbering</h2>
                <div className="text-sm text-gray-500 dark:text-slate-400">{files.length} files selected</div>
            </div>
            <div className="flex gap-2">
                <button onClick={() => addMoreInputRef.current?.click()} className="bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-700 text-gray-700 dark:text-slate-200 px-4 py-2 rounded shadow-sm hover:bg-gray-50 dark:hover:bg-slate-700 flex items-center gap-2 text-sm transition-colors">
                    <Plus className="w-4 h-4" /> Add Files
                </button>
                <input type="file" ref={addMoreInputRef} onChange={(e) => handleFiles(e.target.files)} accept=".pdf" multiple className="hidden" />
                
                <button 
                    onClick={handleProcess}
                    disabled={processing}
                    className="bg-brand-500 hover:bg-brand-600 disabled:opacity-70 text-white font-bold py-2 px-6 rounded shadow-sm flex items-center justify-center transition-colors"
                >
                    {processing ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                    Stamp PDF
                </button>
            </div>
        </div>

        <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
            {/* Left: File List */}
            <div className="w-full md:w-80 bg-white dark:bg-slate-900 border-r border-gray-200 dark:border-slate-800 flex flex-col">
                <div className="p-4 border-b border-gray-100 dark:border-slate-800 bg-gray-50 dark:bg-slate-800/50 text-xs font-bold text-gray-500 dark:text-slate-400 uppercase tracking-wider">
                    Files ({files.length}) - Drag to reorder
                </div>
                <div className="flex-1 overflow-y-auto p-2 space-y-2">
                    {files.map((fileData, index) => (
                        <div 
                            key={fileData.id}
                            draggable
                            onDragStart={(e) => onDragStart(e, index)}
                            onDragOver={(e) => onDragOver(e, index)}
                            onDrop={(e) => onDrop(e, index)}
                            className={`flex items-center gap-3 p-3 rounded border bg-white dark:bg-slate-800 group hover:shadow-sm transition-all cursor-move
                                ${draggedIndex === index ? 'opacity-50 border-brand-300' : 'border-gray-200 dark:border-slate-700 hover:border-gray-300 dark:hover:border-slate-600'}
                            `}
                        >
                            <div className="text-gray-400 dark:text-slate-500 group-hover:text-gray-600 dark:group-hover:text-slate-300"><GripVertical className="w-4 h-4" /></div>
                            <div className="flex-1 min-w-0">
                                <div data-no-translate="true" className="text-sm font-medium text-gray-700 dark:text-slate-200 truncate">{fileData.file.name}</div>
                                <div className="text-xs text-gray-400 dark:text-slate-500">{(fileData.file.size / 1024 / 1024).toFixed(2)} MB</div>
                            </div>
                            <button onClick={() => removeFile(fileData.id)} className="text-gray-300 dark:text-slate-500 hover:text-red-500 p-1"><Trash2 className="w-4 h-4" /></button>
                        </div>
                    ))}
                </div>
            </div>

            {/* Middle: Preview */}
            <div className="flex-1 bg-transparent p-8 flex items-center justify-center overflow-auto relative">
                {previewImage ? (
                    <div data-no-translate="true" dir="ltr" className="relative shadow-xl bg-white max-w-full max-h-full">
                        <img src={previewImage} alt="Preview" className="max-w-full max-h-[80vh] border border-gray-200 dark:border-slate-700" />
                        
                        {/* Overlay Preview */}
                        <div className="absolute inset-0 pointer-events-none">
                            {/* We use a simplified positioning for preview since actual PDF rendering is complex */}
                            <div 
                                style={{
                                    position: 'absolute',
                                    top: config.position.includes('top') ? '20px' : 'auto',
                                    bottom: config.position.includes('bottom') ? '20px' : 'auto',
                                    left: config.position.includes('Left') ? '20px' : config.position.includes('Center') ? '50%' : 'auto',
                                    right: config.position.includes('Right') ? '20px' : 'auto',
                                    transform: config.position.includes('Center') ? 'translateX(-50%)' : 'none',
                                    color: config.color,
                                    fontSize: `${config.fontSize * 1.5}px`, // Slight scale for viewing
                                    fontFamily: 'sans-serif',
                                    fontWeight: 'bold',
                                    backgroundColor: 'rgba(255, 255, 0, 0.2)', // Highlight for visibility
                                    border: '1px dashed orange',
                                    padding: '4px'
                                }}
                            >
                                {config.prefix}{String(config.startNumber).padStart(config.digits, '0')}{config.suffix}
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="text-center text-gray-400 dark:text-slate-500">
                        <Loader2 className="w-12 h-12 animate-spin mx-auto mb-2" />
                        <p>Loading preview...</p>
                    </div>
                )}
            </div>

            {/* Right: Config */}
            <div className="w-full md:w-80 bg-white dark:bg-slate-900 border-l border-gray-200 dark:border-slate-800 p-6 overflow-y-auto">
                <h3 className="text-xs font-bold text-gray-400 dark:text-slate-500 uppercase tracking-wider mb-6 flex items-center gap-2">
                    <Hash className="w-4 h-4" /> Configuration
                </h3>

                <div className="space-y-6">
                    <div>
                        <label className="block text-xs font-bold text-gray-500 dark:text-slate-400 uppercase mb-2">Format</label>
                        <div className="grid grid-cols-2 gap-3 mb-3">
                            <div>
                                <span className="text-xs text-gray-400 dark:text-slate-400 block mb-1">Prefix</span>
                                <input type="text" value={config.prefix} onChange={(e) => setConfig({...config, prefix: e.target.value})} className="w-full border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-800 dark:text-slate-100 rounded p-2 text-sm focus:outline-none focus:ring-1 focus:ring-brand-500" placeholder="CASE-" />
                            </div>
                            <div>
                                <span className="text-xs text-gray-400 dark:text-slate-400 block mb-1">Suffix</span>
                                <input type="text" value={config.suffix} onChange={(e) => setConfig({...config, suffix: e.target.value})} className="w-full border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-800 dark:text-slate-100 rounded p-2 text-sm focus:outline-none focus:ring-1 focus:ring-brand-500" placeholder="-CONF" />
                            </div>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <span className="text-xs text-gray-400 dark:text-slate-400 block mb-1">Start Number</span>
                                <input type="number" value={config.startNumber} onChange={(e) => setConfig({...config, startNumber: Number(e.target.value)})} className="w-full border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-800 dark:text-slate-100 rounded p-2 text-sm focus:outline-none focus:ring-1 focus:ring-brand-500" />
                            </div>
                            <div>
                                <span className="text-xs text-gray-400 dark:text-slate-400 block mb-1">Digits</span>
                                <select value={config.digits} onChange={(e) => setConfig({...config, digits: Number(e.target.value)})} className="w-full border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-800 dark:text-slate-100 rounded p-2 text-sm focus:outline-none focus:ring-1 focus:ring-brand-500">
                                    <option value="3">3 (001)</option>
                                    <option value="4">4 (0001)</option>
                                    <option value="5">5 (00001)</option>
                                    <option value="6">6 (000001)</option>
                                    <option value="8">8</option>
                                </select>
                            </div>
                        </div>
                    </div>

                    <div>
                        <label className="block text-xs font-bold text-gray-500 dark:text-slate-400 uppercase mb-2 flex items-center gap-2">
                            <LayoutTemplate className="w-3 h-3" /> Position
                        </label>
                        <div className="grid grid-cols-3 gap-2 bg-gray-100 dark:bg-slate-800 p-2 rounded-lg">
                            {['topLeft', 'topCenter', 'topRight', 'bottomLeft', 'bottomCenter', 'bottomRight'].map((pos) => (
                                <button
                                    key={pos}
                                    onClick={() => setConfig({...config, position: pos as any})}
                                    className={`h-10 rounded border transition-all ${config.position === pos ? 'bg-brand-500 border-brand-600 shadow-sm' : 'bg-white dark:bg-slate-900 border-gray-200 dark:border-slate-700 hover:border-gray-300 dark:hover:border-slate-600'}`}
                                >
                                    <div className={`w-2 h-2 rounded-full mx-auto ${config.position === pos ? 'bg-white' : 'bg-gray-300 dark:bg-slate-600'}`} />
                                </button>
                            ))}
                        </div>
                        <div className="mt-3">
                             <span className="text-xs text-gray-400 dark:text-slate-400 block mb-1">Margin (pts)</span>
                             <input type="number" value={config.margin} onChange={(e) => setConfig({...config, margin: Number(e.target.value)})} className="w-full border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-800 dark:text-slate-100 rounded p-2 text-sm focus:outline-none focus:ring-1 focus:ring-brand-500" />
                        </div>
                    </div>

                    <div>
                        <label className="block text-xs font-bold text-gray-500 dark:text-slate-400 uppercase mb-2 flex items-center gap-2">
                            <Palette className="w-3 h-3" /> Style
                        </label>
                        <div className="flex gap-4">
                            <div className="flex-1">
                                <span className="text-xs text-gray-400 dark:text-slate-400 block mb-1">Font Size</span>
                                <input type="number" value={config.fontSize} onChange={(e) => setConfig({...config, fontSize: Number(e.target.value)})} className="w-full border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-800 dark:text-slate-100 rounded p-2 text-sm focus:outline-none focus:ring-1 focus:ring-brand-500" />
                            </div>
                            <div>
                                <span className="text-xs text-gray-400 dark:text-slate-400 block mb-1">Color</span>
                                <input type="color" value={config.color} onChange={(e) => setConfig({...config, color: e.target.value})} className="w-full h-9 p-0.5 border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 rounded cursor-pointer" />
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </div>
  );
};

export default BatesNumbering;
