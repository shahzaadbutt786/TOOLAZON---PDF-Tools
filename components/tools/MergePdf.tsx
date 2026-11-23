import React, { useState, useRef } from 'react';
import { FileUp, ChevronDown, Check, Loader2, FileText, Trash2, ArrowUp, ArrowDown, Download, RefreshCw, Plus, GripVertical } from 'lucide-react';
import { PDFDocument } from 'pdf-lib';
import { useLanguage } from '../../contexts/LanguageContext';
import { emitDocumentCleared, emitDocumentDirty } from '../../contexts/UnsavedChangesContext';
import ProcessingOverlay from '../ProcessingOverlay';

interface UploadedFile {
  id: string;
  file: File;
}

const MergePdf: React.FC = () => {
  const { t } = useLanguage();
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  
  const fileInputRef = useRef<HTMLInputElement>(null);
  const addMoreInputRef = useRef<HTMLInputElement>(null);

  const handleFiles = (fileList: FileList | null) => {
    if (!fileList) return;
    
    const newFiles: UploadedFile[] = Array.from(fileList).map(f => ({
      id: Math.random().toString(36).substr(2, 9),
      file: f
    }));

    setFiles(prev => [...prev, ...newFiles]);
    if (newFiles.length > 0) emitDocumentDirty();
  };

  const moveFile = (index: number, direction: 'up' | 'down') => {
    if (direction === 'up' && index === 0) return;
    if (direction === 'down' && index === files.length - 1) return;

    const newFiles = [...files];
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    
    [newFiles[index], newFiles[targetIndex]] = [newFiles[targetIndex], newFiles[index]];
    setFiles(newFiles);
    emitDocumentDirty();
  };

  const removeFile = (id: string) => {
    setFiles(prev => {
      const next = prev.filter(f => f.id !== id);
      if (next.length === 0) emitDocumentCleared();
      else emitDocumentDirty();
      return next;
    });
  };

  // Drag and Drop Handlers
  const onDragStart = (e: React.DragEvent, index: number) => {
    setDraggedIndex(index);
    e.dataTransfer.effectAllowed = "move";
    // Optional: set custom drag image if needed
  };

  const onDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault(); // Essential to allow drop
    if (draggedIndex === null) return;
    e.dataTransfer.dropEffect = "move";
  };

  const onDrop = (e: React.DragEvent, dropIndex: number) => {
    e.preventDefault();
    if (draggedIndex === null || draggedIndex === dropIndex) return;

    const newFiles = [...files];
    const [movedFile] = newFiles.splice(draggedIndex, 1);
    newFiles.splice(dropIndex, 0, movedFile);
    
    setFiles(newFiles);
    setDraggedIndex(null);
    emitDocumentDirty();
  };

  const handleMerge = async () => {
    if (files.length === 0) return;
    setIsProcessing(true);
    setProgress(0);

    try {
      const mergedPdf = await PDFDocument.create();
      const totalFiles = files.length;

      for (let i = 0; i < totalFiles; i++) {
        const uploadedFile = files[i];
        const arrayBuffer = await uploadedFile.file.arrayBuffer();
        // Fix: Support owner-locked files by passing empty password
        const pdf = await PDFDocument.load(arrayBuffer, { password: '' } as any);
        const copiedPages = await mergedPdf.copyPages(pdf, pdf.getPageIndices());
        copiedPages.forEach((page) => mergedPdf.addPage(page));
        
        // Update progress (allocating 90% for processing, 10% for saving)
        setProgress(Math.round(((i + 1) / totalFiles) * 90));
      }

      const pdfBytes = await mergedPdf.save();
      setProgress(100);
      
      const blob = new Blob([pdfBytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      setResultUrl(url);
      emitDocumentDirty();

    } catch (error) {
      console.error("Merge error:", error);
      alert("Failed to merge PDFs. One of the files might be password protected with a User Password. Please unlock it first.");
    } finally {
      setIsProcessing(false);
    }
  };

  const reset = () => {
    setFiles([]);
    setResultUrl(null);
    setProgress(0);
    if (resultUrl) URL.revokeObjectURL(resultUrl);
    emitDocumentCleared();
  };

  // 1. Initial Upload View
  if (files.length === 0) {
    return (
      <div className="min-h-[80vh] flex flex-col items-center justify-center bg-transparent py-20 px-4 font-sans transition-colors">
        <h1 className="text-4xl font-bold text-gray-800 dark:text-white mb-4 text-center">Merge PDF files online</h1>
        <p className="text-gray-500 dark:text-gray-400 text-lg mb-10 text-center">Combine multiple PDFs and images into one</p>
        
        <div className="w-full max-w-xl">
           <button 
             data-tour="merge-upload"
             onClick={() => fileInputRef.current?.click()}
             className="w-full bg-brand-500 hover:bg-brand-600 text-white font-bold py-6 rounded-lg shadow-md transition-all flex items-center justify-center gap-3 text-xl group"
           >
             <FileUp className="w-8 h-8 group-hover:-translate-y-1 transition-transform" />
             Upload PDF files
             <ChevronDown className="w-5 h-5 ml-2" />
           </button>
           <input 
             type="file" 
             ref={fileInputRef} 
             onChange={(e) => handleFiles(e.target.files)} 
             accept=".pdf" 
             multiple
             className="hidden" 
           />
           <p className="text-xs text-center text-gray-400 dark:text-gray-500 mt-4">
             Or drag and drop files here
           </p>
        </div>

        <div className="mt-16 max-w-2xl text-center">
            <h3 className="font-bold text-gray-700 dark:text-gray-200 mb-2">How to merge PDF files</h3>
            <p className="text-sm text-gray-500 dark:text-gray-400">
                Select multiple PDF files and merge them in seconds. Merge & combine PDF files online, easily and free.
            </p>
        </div>
      </div>
    );
  }

  // 3. Result View
  if (resultUrl) {
    return (
      <div className="min-h-[80vh] bg-transparent flex flex-col items-center pt-12 px-4 font-sans transition-colors">
        <h2 className="text-3xl font-bold text-gray-800 dark:text-white mb-6">Your document is ready</h2>
        
        <div className="bg-white dark:bg-slate-900 p-8 rounded-lg shadow-sm border border-gray-100 dark:border-slate-800 max-w-2xl w-full text-center">
            <div className="w-16 h-16 bg-green-100 dark:bg-green-950 text-green-600 dark:text-green-400 rounded-full flex items-center justify-center mx-auto mb-6">
                <Check className="w-8 h-8" />
            </div>
            
            <p className="text-gray-500 dark:text-gray-400 mb-8">
                {files.length} PDF files merged successfully.
            </p>

            <div className="flex flex-col sm:flex-row gap-4 justify-center">
                <a 
                    href={resultUrl} 
                    download="toolazon_merged.pdf"
                    className="bg-brand-500 hover:bg-brand-600 text-white font-bold py-3 px-8 rounded-md shadow-md flex items-center justify-center gap-2 transition-colors"
                >
                    <Download className="w-5 h-5" />
                    Download Merged PDF
                </a>
                <button 
                    onClick={reset}
                    className="bg-white dark:bg-slate-800 border border-gray-300 dark:border-slate-700 text-gray-700 dark:text-gray-200 font-medium py-3 px-6 rounded-md hover:bg-gray-50 dark:hover:bg-slate-700 flex items-center justify-center gap-2 transition-colors"
                >
                    <RefreshCw className="w-4 h-4" />
                    Start Over
                </button>
            </div>
        </div>
      </div>
    );
  }

  // 2. Organize View
  return (
    <div className="min-h-screen bg-transparent flex flex-col font-sans transition-colors">
        {isProcessing && <ProcessingOverlay status="Merging PDF Files..." progress={progress} />}
        
        {/* Top Header */}
        <div className="bg-white dark:bg-slate-900 border-b border-gray-200 dark:border-slate-800 py-4 px-6 flex flex-col sm:flex-row justify-between items-center gap-4 shadow-sm sticky top-[60px] z-30">
            <h2 className="text-xl font-bold text-gray-800 dark:text-white">Merge PDF files</h2>
            <div className="flex gap-2">
                <button 
                  data-tour="merge-add-more"
                  onClick={() => addMoreInputRef.current?.click()}
                  className="bg-gray-100 dark:bg-slate-800 hover:bg-gray-200 dark:hover:bg-slate-700 text-gray-700 dark:text-gray-200 px-4 py-2 rounded-md text-sm font-medium flex items-center gap-2"
                >
                    <Plus className="w-4 h-4" /> Add more files
                </button>
                <input 
                    type="file" 
                    ref={addMoreInputRef} 
                    onChange={(e) => handleFiles(e.target.files)} 
                    accept=".pdf" 
                    multiple
                    className="hidden" 
                />
                <button onClick={reset} className="text-brand-500 hover:text-brand-600 dark:text-brand-400 text-sm font-medium px-2">Clear all</button>
            </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 md:p-8">
            <div data-tour="merge-grid" className="max-w-4xl mx-auto grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                {files.map((fileData, index) => (
                    <div 
                        key={fileData.id} 
                        className={`bg-white dark:bg-slate-900 p-4 rounded-lg shadow-sm border relative group transition-all cursor-move
                            ${draggedIndex === index 
                                ? 'border-brand-500 shadow-lg opacity-50 scale-95' 
                                : 'border-gray-200 dark:border-slate-800 hover:shadow-md hover:border-brand-300 dark:hover:border-brand-600'
                            }`}
                        draggable
                        onDragStart={(e) => onDragStart(e, index)}
                        onDragOver={(e) => onDragOver(e, index)}
                        onDrop={(e) => onDrop(e, index)}
                    >
                        <div className="h-32 bg-gray-50 dark:bg-slate-800 rounded mb-3 flex items-center justify-center border border-gray-100 dark:border-slate-700 relative">
                             <FileText className="w-12 h-12 text-gray-300 dark:text-slate-600" />
                             
                             <div className="absolute top-2 left-2 text-gray-300 dark:text-slate-500 opacity-0 group-hover:opacity-100 transition-opacity">
                                <GripVertical className="w-4 h-4" />
                             </div>
                        </div>
                        <p className="text-sm font-medium text-gray-700 dark:text-gray-200 truncate mb-1" title={fileData.file.name}>{fileData.file.name}</p>
                        <p className="text-xs text-gray-400 dark:text-gray-500">{(fileData.file.size / 1024 / 1024).toFixed(2)} MB</p>

                        <div className="absolute top-2 right-2 flex flex-col gap-1 opacity-0 group-hover:opacity-100 transition-opacity bg-white/90 dark:bg-slate-800/90 rounded p-1 shadow-sm">
                            <button onClick={() => removeFile(fileData.id)} className="p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/50 rounded"><Trash2 className="w-4 h-4" /></button>
                        </div>
                        
                        <div className="absolute bottom-2 right-2 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                             <button 
                               onClick={() => moveFile(index, 'up')} 
                               disabled={index === 0}
                               className="p-1 bg-gray-100 dark:bg-slate-800 hover:bg-gray-200 dark:hover:bg-slate-700 text-gray-700 dark:text-gray-200 rounded disabled:opacity-30"
                             >
                                <ArrowUp className="w-4 h-4" />
                             </button>
                             <button 
                               onClick={() => moveFile(index, 'down')} 
                               disabled={index === files.length - 1}
                               className="p-1 bg-gray-100 dark:bg-slate-800 hover:bg-gray-200 dark:hover:bg-slate-700 text-gray-700 dark:text-gray-200 rounded disabled:opacity-30"
                             >
                                <ArrowDown className="w-4 h-4" />
                             </button>
                        </div>
                    </div>
                ))}
                
                {/* Add Card */}
                <button 
                  onClick={() => addMoreInputRef.current?.click()}
                  className="border-2 border-dashed border-gray-300 dark:border-slate-700 rounded-lg flex flex-col items-center justify-center h-[220px] hover:bg-gray-50 dark:hover:bg-slate-900 hover:border-brand-400 transition-colors text-gray-400 dark:text-gray-500 hover:text-brand-500"
                >
                    <Plus className="w-8 h-8 mb-2" />
                    <span className="text-sm font-medium">Add more files</span>
                </button>
            </div>
        </div>

        {/* Bottom Bar */}
        <div className="bg-white dark:bg-slate-900 border-t border-gray-200 dark:border-slate-800 p-4 sticky bottom-0 z-40">
            <div className="max-w-md mx-auto">
                <button 
                    data-tour="merge-submit"
                    onClick={handleMerge}
                    disabled={isProcessing}
                    className="w-full bg-brand-500 hover:bg-brand-600 disabled:opacity-70 text-white font-bold py-4 rounded-lg shadow-md flex items-center justify-center text-lg transition-colors"
                >
                    Merge PDF files
                </button>
            </div>
        </div>
    </div>
  );
};

export default MergePdf;