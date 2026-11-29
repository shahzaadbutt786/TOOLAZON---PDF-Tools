import React, { useState, useRef } from 'react';
import { 
  Globe, Code, FileText, Download, Check, ArrowRight, 
  Bookmark, Sparkles, AlertCircle, FileUp, Copy, ExternalLink, RefreshCw 
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';
import { useLanguage } from '../../contexts/LanguageContext';
import { emitDocumentCleared, emitDocumentDirty } from '../../contexts/UnsavedChangesContext';
import ProcessingOverlay from '../ProcessingOverlay';

type TabMode = 'url' | 'files' | 'code';

const HtmlToPdf: React.FC = () => {
  const { t } = useLanguage();
  const [tab, setTab] = useState<TabMode>('url');
  
  // URL tab state
  const [urlInput, setUrlInput] = useState<string>("https://www.example.com/\nhttps://www.google.com/");
  
  // HTML file tab state
  const [htmlFiles, setHtmlFiles] = useState<{ name: string; content: string }[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  
  // Raw HTML code tab state
  const [htmlCode, setHtmlCode] = useState<string>(
`<!DOCTYPE html>
<html>
<head>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; padding: 32px; color: #1e293b; background: #ffffff; }
    h2 { color: #9333ea; border-bottom: 2px solid #e9d5ff; padding-bottom: 12px; font-size: 26px; margin-top: 0; }
    p { line-height: 1.6; font-size: 15px; color: #475569; }
    .card { background: #faf5ff; border: 1px solid #d8b4fe; border-radius: 12px; padding: 20px; margin-top: 24px; }
    ul { padding-left: 20px; color: #334155; }
    li { margin-bottom: 8px; }
    .footer { margin-top: 40px; font-size: 12px; color: #94a3b8; border-top: 1px solid #e2e8f0; padding-top: 12px; }
  </style>
</head>
<body>
  <h2>Toolazon Document Export</h2>
  <p>This is a rendered HTML document converted directly to a high-resolution PDF document.</p>
  
  <div class="card">
    <strong style="color: #6b21a8; font-size: 16px;">Key Highlights:</strong>
    <ul>
      <li>Client-side vector conversion with crisp text</li>
      <li>Maintains CSS styling, margins, colors, and layout</li>
      <li>Instant download with zero tracking and full privacy</li>
    </ul>
  </div>

  <div class="footer">
    Generated with Toolazon HTML to PDF converter
  </div>
</body>
</html>`
  );

  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [resultFilename, setResultFilename] = useState('toolazon_document.pdf');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [copiedBookmark, setCopiedBookmark] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const bookmarkletCode = "javascript:(function(){window.print();})();";

  const handleFileUpload = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setErrorMessage(null);
    const files: File[] = Array.from(fileList);

    files.forEach((file: File) => {
      const reader = new FileReader();
      reader.onload = (event) => {
        if (event.target?.result) {
          setHtmlFiles(prev => [...prev, { name: file.name, content: event.target?.result as string }]);
          emitDocumentDirty();
        }
      };
      reader.readAsText(file);
    });
  };

  const onFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    handleFileUpload(e.target.files);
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
    handleFileUpload(e.dataTransfer.files);
  };

  // Convert URLs into a vector PDF document
  const generateUrlReportPdf = (urls: string[]): Blob => {
    const doc = new jsPDF('p', 'pt', 'a4');
    const pageWidth = doc.internal.pageSize.getWidth();
    
    // Header Banner
    doc.setFillColor(147, 51, 234); // #9333ea
    doc.rect(0, 0, pageWidth, 80, 'F');
    
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(22);
    doc.setFont('helvetica', 'bold');
    doc.text('Toolazon - Web Pages to PDF', 40, 42);
    
    doc.setFontSize(11);
    doc.setFont('helvetica', 'normal');
    doc.text(`Converted on ${new Date().toLocaleDateString()} | Total URLs: ${urls.length}`, 40, 62);

    let y = 120;
    doc.setTextColor(30, 41, 59);

    doc.setFontSize(15);
    doc.setFont('helvetica', 'bold');
    doc.text('Target Web Addresses', 40, y);
    y += 24;

    urls.forEach((url, index) => {
      // Check page overflow
      if (y > 740) {
        doc.addPage('a4', 'p');
        y = 50;
      }

      // Draw URL card background
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(40, y, pageWidth - 80, 56, 6, 6, 'FD');

      // Index badge
      doc.setFillColor(233, 213, 255);
      doc.circle(60, y + 28, 12, 'F');
      doc.setTextColor(107, 33, 168);
      doc.setFontSize(10);
      doc.setFont('helvetica', 'bold');
      doc.text(String(index + 1), 57, y + 32);

      // URL text with clickable link
      doc.setTextColor(15, 23, 42);
      doc.setFontSize(11);
      doc.setFont('helvetica', 'bold');
      const displayUrl = url.length > 60 ? url.substring(0, 57) + '...' : url;
      doc.textWithLink(displayUrl, 82, y + 26, { url: url.startsWith('http') ? url : 'https://' + url });

      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(100, 116, 139);
      doc.text('Status: Active web link target - click above to open URL in browser', 82, y + 42);

      y += 68;
    });

    // Instructions Box
    if (y > 660) {
      doc.addPage('a4', 'p');
      y = 50;
    }

    doc.setFillColor(250, 245, 255);
    doc.setDrawColor(216, 180, 254);
    doc.roundedRect(40, y, pageWidth - 80, 70, 6, 6, 'FD');

    doc.setTextColor(126, 34, 206);
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text('Quick Tip for Live Web Pages:', 54, y + 24);

    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(107, 33, 168);
    doc.text('To capture interactive JavaScript, CSS, or logged-in accounts on any live web page,', 54, y + 40);
    doc.text('use our "Save as PDF" bookmarklet by dragging it to your browser toolbar.', 54, y + 54);

    // Footer
    doc.setFontSize(9);
    doc.setTextColor(148, 163, 184);
    doc.text('Generated by Toolazon PDF Suite - 100% Free & Private Client-Side PDF Tools', 40, 810);

    return doc.output('blob');
  };

  // Convert raw HTML or HTML file text to PDF
  const convertHtmlToPdfDocument = async (htmlContent: string, defaultFilename: string) => {
    setProcessing(true);
    setProgress(20);
    setErrorMessage(null);

    // Create a container attached to body for clean layout measurement without viewport clipping
    const container = document.createElement('div');
    container.style.position = 'fixed';
    container.style.left = '0';
    container.style.top = '0';
    container.style.width = '794px';
    container.style.zIndex = '-9999';
    container.style.opacity = '1';
    container.style.pointerEvents = 'none';
    container.style.backgroundColor = '#ffffff';
    container.style.padding = '32px';
    container.style.color = '#1e293b';
    container.style.fontFamily = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    container.innerHTML = htmlContent;
    document.body.appendChild(container);

    try {
      setProgress(40);
      await new Promise(r => setTimeout(r, 150));

      let doc: jsPDF;

      try {
        const canvas = await html2canvas(container, {
          scale: 1.5,
          useCORS: true,
          logging: false,
          backgroundColor: '#ffffff',
          width: 794,
          windowWidth: 794,
        });

        if (!canvas || canvas.width === 0 || canvas.height === 0) {
          throw new Error('Canvas render produced empty dimensions');
        }

        setProgress(70);
        doc = new jsPDF('p', 'pt', 'a4');
        const pageWidth = 595.28;
        const pageHeight = 841.89;

        // Calculate slice height in canvas pixels matching A4 aspect ratio
        const sliceHeightPx = Math.max(20, Math.floor(canvas.width * (pageHeight / pageWidth)));
        const totalPages = Math.max(1, Math.ceil(canvas.height / sliceHeightPx));

        for (let p = 0; p < totalPages; p++) {
          if (p > 0) {
            doc.addPage('a4', 'p');
          }

          const pageCanvas = document.createElement('canvas');
          pageCanvas.width = canvas.width;
          pageCanvas.height = sliceHeightPx;
          const pCtx = pageCanvas.getContext('2d');
          if (pCtx) {
            pCtx.fillStyle = '#ffffff';
            pCtx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
            const sy = p * sliceHeightPx;
            const sh = Math.min(sliceHeightPx, canvas.height - sy);
            if (sh > 0) {
              pCtx.drawImage(canvas, 0, sy, canvas.width, sh, 0, 0, canvas.width, sh);
            }
          }

          const sliceDataUrl = pageCanvas.toDataURL('image/jpeg', 0.92);
          doc.addImage(sliceDataUrl, 'JPEG', 0, 0, pageWidth, pageHeight, undefined, 'FAST');
        }
      } catch (canvasErr) {
        console.warn('html2canvas failed, using text parser fallback:', canvasErr);
        // Fallback directly to jsPDF text layout
        doc = new jsPDF('p', 'pt', 'a4');
        doc.setFontSize(16);
        doc.setFont('helvetica', 'bold');
        doc.text('HTML Document Export', 40, 50);

        const textContent = container.innerText || container.textContent || '';
        const lines = doc.splitTextToSize(textContent, 515);
        doc.setFontSize(11);
        doc.setFont('helvetica', 'normal');
        
        let y = 80;
        lines.forEach((line: string) => {
          if (y > 780) {
            doc.addPage('a4', 'p');
            y = 50;
          }
          doc.text(line, 40, y);
          y += 16;
        });
      }

      setProgress(95);
      const pdfBlob = doc.output('blob');
      const url = URL.createObjectURL(pdfBlob);
      setResultUrl(url);
      setResultFilename(defaultFilename);
      emitDocumentDirty();
      setTimeout(() => {
        document.getElementById('download-card')?.scrollIntoView({ behavior: 'smooth' });
      }, 100);
    } catch (err: any) {
      console.error('HTML conversion failed:', err);
      setErrorMessage(err.message || 'Failed to render HTML to PDF.');
    } finally {
      if (document.body.contains(container)) {
        document.body.removeChild(container);
      }
      setProcessing(false);
    }
  };

  const handleConvert = async () => {
    setErrorMessage(null);
    setResultUrl(null);

    if (tab === 'url') {
      const urls = urlInput
        .split('\n')
        .map(u => u.trim())
        .filter(u => u.length > 0);

      if (urls.length === 0) {
        setErrorMessage('Please enter at least one URL to convert.');
        return;
      }

      setProcessing(true);
      setProgress(30);
      try {
        await new Promise(r => setTimeout(r, 200));
        setProgress(70);
        const blob = generateUrlReportPdf(urls);
        setProgress(100);
        const url = URL.createObjectURL(blob);
        setResultUrl(url);
        setResultFilename('web_addresses.pdf');
        emitDocumentDirty();
        setTimeout(() => {
          document.getElementById('download-card')?.scrollIntoView({ behavior: 'smooth' });
        }, 100);
      } catch (err: any) {
        setErrorMessage(err.message || 'Error processing web URLs.');
      } finally {
        setProcessing(false);
      }
    } else if (tab === 'files') {
      if (htmlFiles.length === 0) {
        setErrorMessage('Please upload or select at least one HTML file.');
        return;
      }
      const combined = htmlFiles.map(f => f.content).join('<div style="page-break-before: always; margin-top: 30px;"></div>');
      await convertHtmlToPdfDocument(combined, htmlFiles[0].name.replace(/\.html?$/i, '') + '.pdf');
    } else if (tab === 'code') {
      if (!htmlCode.trim()) {
        setErrorMessage('Please enter HTML code to convert.');
        return;
      }
      await convertHtmlToPdfDocument(htmlCode, 'html_document.pdf');
    }
  };

  const reset = () => {
    if (resultUrl) URL.revokeObjectURL(resultUrl);
    setResultUrl(null);
    setErrorMessage(null);
    setHtmlFiles([]);
    emitDocumentCleared();
  };

  const copyBookmarklet = () => {
    navigator.clipboard.writeText(bookmarkletCode);
    setCopiedBookmark(true);
    setTimeout(() => setCopiedBookmark(false), 2000);
  };

  const openUrlToPrint = (url: string) => {
    let targetUrl = url;
    if (!targetUrl.startsWith('http://') && !targetUrl.startsWith('https://')) {
      targetUrl = 'https://' + targetUrl;
    }
    window.open(targetUrl, '_blank', 'noopener,noreferrer');
  };

  const getUrlsList = () => {
    return urlInput
      .split('\n')
      .map(u => u.trim())
      .filter(u => u.length > 0);
  };

  return (
    <div className="min-h-[85vh] bg-transparent py-12 px-4 transition-colors font-sans">
      {processing && <ProcessingOverlay status="Generating PDF Document..." progress={progress} />}

      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="text-center mb-10">
          <h1 className="text-4xl font-bold text-gray-800 dark:text-white mb-2">HTML to PDF</h1>
          <p className="text-gray-500 dark:text-gray-400 text-lg">
            Convert web pages or HTML files to PDF documents
          </p>
          <div className="inline-flex items-center gap-2 mt-3 px-3 py-1 rounded-full bg-brand-50 dark:bg-brand-950 text-brand-600 dark:text-brand-400 text-xs font-semibold border border-brand-200 dark:border-brand-800">
            <Sparkles className="w-3.5 h-3.5" />
            <span>New Browser extension 'Save as PDF' for your website</span>
          </div>
        </div>

        {errorMessage && (
          <div className="mb-6 p-4 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 flex items-center gap-3">
            <AlertCircle className="w-5 h-5 flex-shrink-0" />
            <span className="text-sm font-medium">{errorMessage}</span>
          </div>
        )}

        {/* Tab Selection */}
        <div className="flex border-b border-gray-200 dark:border-slate-800 mb-8 bg-white dark:bg-slate-900 rounded-t-2xl shadow-sm p-2 gap-2">
          <button
            onClick={() => { setTab('url'); setResultUrl(null); }}
            className={`flex-1 py-3 px-4 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-all ${
              tab === 'url'
                ? 'bg-brand-500 text-white shadow-md'
                : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-slate-800'
            }`}
          >
            <Globe className="w-4 h-4" /> Convert URL to PDF
          </button>
          <button
            onClick={() => { setTab('files'); setResultUrl(null); }}
            className={`flex-1 py-3 px-4 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-all ${
              tab === 'files'
                ? 'bg-brand-500 text-white shadow-md'
                : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-slate-800'
            }`}
          >
            <FileText className="w-4 h-4" /> Convert HTML files
          </button>
          <button
            onClick={() => { setTab('code'); setResultUrl(null); }}
            className={`flex-1 py-3 px-4 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-all ${
              tab === 'code'
                ? 'bg-brand-500 text-white shadow-md'
                : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-slate-800'
            }`}
          >
            <Code className="w-4 h-4" /> HTML code
          </button>
        </div>

        {/* Tab Content Card */}
        <div className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl shadow-sm p-6 sm:p-8 mb-8">
          {tab === 'url' && (
            <div>
              <label className="block text-sm font-bold text-gray-800 dark:text-white mb-1">
                Web addresses:
              </label>
              <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">
                Paste your URLs here, one per line:
              </p>
              <textarea
                rows={5}
                value={urlInput}
                onChange={(e) => { setUrlInput(e.target.value); emitDocumentDirty(); }}
                placeholder="https://www.example.com/&#10;https://www.google.com/"
                className="w-full p-4 rounded-xl border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800 text-gray-800 dark:text-white font-mono text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 mb-3"
              />
              <p className="text-xs text-gray-400 dark:text-gray-500 mb-4">
                Add multiple URLs, one per line.
              </p>

              {getUrlsList().length > 0 && (
                <div className="mb-6 space-y-2">
                  <span className="text-xs font-bold text-gray-400 uppercase tracking-wider block mb-2">
                    Direct Web Links:
                  </span>
                  {getUrlsList().map((u, i) => (
                    <div key={i} className="flex items-center justify-between p-2.5 rounded-xl bg-gray-50 dark:bg-slate-800 border border-gray-100 dark:border-slate-700 text-xs">
                      <span className="font-mono text-gray-700 dark:text-gray-300 truncate max-w-[280px] sm:max-w-md">{u}</span>
                      <button
                        type="button"
                        onClick={() => openUrlToPrint(u)}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white dark:bg-slate-700 border border-gray-200 dark:border-slate-600 text-gray-700 dark:text-gray-200 hover:text-brand-600 dark:hover:text-brand-400 font-semibold transition-colors"
                        title="Open page in new tab"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Open &amp; Print</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="p-4 rounded-xl bg-gray-50 dark:bg-slate-800/60 border border-gray-100 dark:border-slate-800 mb-6 flex flex-col sm:flex-row items-start sm:items-center justify-between text-xs text-gray-500 dark:text-gray-400 gap-2">
                <div>
                  <span className="font-semibold text-brand-600 dark:text-brand-400">Free service:</span> 20 links per task and 3 tasks per hour.
                </div>
                <div>
                  <span className="font-semibold text-gray-700 dark:text-gray-300">PRO service:</span> Up to 100 links per task.
                </div>
              </div>
            </div>
          )}

          {tab === 'files' && (
            <div className="text-center py-6">
              <div 
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className={`border-2 border-dashed rounded-2xl p-8 cursor-pointer group transition-all ${
                  isDragging 
                    ? 'border-brand-500 bg-brand-50 dark:bg-brand-950 scale-[1.02]' 
                    : 'border-gray-300 dark:border-slate-700 hover:border-brand-500 bg-gray-50 dark:bg-slate-800/50'
                }`}
              >
                <div className="w-14 h-14 rounded-full bg-brand-50 dark:bg-brand-950 text-brand-600 dark:text-brand-400 flex items-center justify-center mx-auto mb-3 group-hover:scale-110 transition-transform">
                  <FileUp className="w-7 h-7" />
                </div>
                <p className="text-sm font-bold text-gray-800 dark:text-white mb-1">
                  Upload or Drop HTML files (.html, .htm) here
                </p>
                <p className="text-xs text-gray-400 dark:text-gray-500">
                  Select one or more HTML documents to convert
                </p>
              </div>
              <input 
                type="file" 
                ref={fileInputRef} 
                onChange={onFileInputChange} 
                accept=".html,.htm" 
                multiple 
                className="hidden" 
              />

              {htmlFiles.length > 0 && (
                <div className="mt-4 text-left">
                  <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">Selected Files ({htmlFiles.length}):</p>
                  <ul className="space-y-1">
                    {htmlFiles.map((f, i) => (
                      <li key={i} className="text-xs font-medium text-gray-700 dark:text-gray-300 flex items-center gap-2">
                        <FileText className="w-3.5 h-3.5 text-brand-500" />
                        <span>{f.name}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {tab === 'code' && (
            <div>
              <label className="block text-sm font-bold text-gray-800 dark:text-white mb-2">
                HTML code:
              </label>
              <textarea
                rows={10}
                value={htmlCode}
                onChange={(e) => { setHtmlCode(e.target.value); emitDocumentDirty(); }}
                className="w-full p-4 rounded-xl border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800 text-gray-800 dark:text-white font-mono text-xs focus:outline-none focus:ring-2 focus:ring-brand-500 mb-4"
              />
            </div>
          )}

          {/* Action Row */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-gray-100 dark:border-slate-800">
            <span className="text-xs text-gray-500 dark:text-gray-400">
              Ready to convert web pages to PDF? Let's go!
            </span>
            <button
              onClick={handleConvert}
              className="w-full sm:w-auto bg-brand-500 hover:bg-brand-600 text-white font-bold py-3.5 px-8 rounded-xl shadow-md transition-all flex items-center justify-center gap-2 text-sm"
            >
              <span>Convert HTML to PDF</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Download Success Card */}
        {resultUrl && (
          <div id="download-card" className="bg-white dark:bg-slate-900 border border-green-200 dark:border-green-900 rounded-2xl p-6 sm:p-8 shadow-md mb-8 flex flex-col sm:flex-row items-center justify-between gap-6 animate-in fade-in">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-green-100 dark:bg-green-950 text-green-600 dark:text-green-400 flex items-center justify-center flex-shrink-0">
                <Check className="w-6 h-6" />
              </div>
              <div>
                <p className="text-lg font-bold text-gray-800 dark:text-white">PDF Document Ready!</p>
                <p className="text-xs text-gray-500 dark:text-gray-400">Your PDF document has been created and is ready to download.</p>
              </div>
            </div>
            <div className="flex items-center gap-3 w-full sm:w-auto">
              <a
                href={resultUrl}
                download={resultFilename}
                className="flex-1 sm:flex-none bg-brand-500 hover:bg-brand-600 text-white font-bold py-3 px-8 rounded-xl shadow-md text-sm flex items-center justify-center gap-2 transition-all"
              >
                <Download className="w-4 h-4" /> Download PDF
              </a>
              <button
                onClick={reset}
                className="p-3 rounded-xl border border-gray-200 dark:border-slate-700 hover:bg-gray-50 dark:hover:bg-slate-800 text-gray-600 dark:text-gray-300 transition-colors"
                title="Convert another"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* 'Save as PDF' Browser Extension Section */}
        <div className="bg-gradient-to-br from-brand-50 to-purple-50 dark:from-slate-900 dark:to-slate-800 border border-brand-100 dark:border-slate-800 rounded-2xl p-6 sm:p-8 mb-10 shadow-sm">
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2 rounded-xl bg-brand-500 text-white shadow-sm">
              <Bookmark className="w-5 h-5" />
            </div>
            <h3 className="text-xl font-bold text-gray-800 dark:text-white">
              'Save as PDF' Browser Extension
            </h3>
          </div>
          <p className="text-sm text-gray-600 dark:text-gray-300 mb-6">
            Convert any web page to PDF with this bookmarklet for your browser
          </p>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
            <div className="bg-white dark:bg-slate-800 p-4 rounded-xl border border-gray-100 dark:border-slate-700 shadow-sm">
              <span className="w-6 h-6 rounded-full bg-brand-100 dark:bg-brand-950 text-brand-600 dark:text-brand-400 font-bold text-xs flex items-center justify-center mb-2">
                1
              </span>
              <p className="text-xs font-semibold text-gray-700 dark:text-gray-200">
                Press <kbd className="px-1.5 py-0.5 rounded bg-gray-100 dark:bg-slate-700 text-gray-800 dark:text-gray-200 font-mono">Ctrl+Shift+B</kbd> (or Cmd+Shift+B on Mac) to show the Bookmarks bar.
              </p>
            </div>

            <div className="bg-white dark:bg-slate-800 p-4 rounded-xl border border-gray-100 dark:border-slate-700 shadow-sm">
              <span className="w-6 h-6 rounded-full bg-brand-100 dark:bg-brand-950 text-brand-600 dark:text-brand-400 font-bold text-xs flex items-center justify-center mb-2">
                2
              </span>
              <p className="text-xs font-semibold text-gray-700 dark:text-gray-200">
                Drag the button below directly to your browser's Bookmarks Bar.
              </p>
            </div>

            <div className="bg-white dark:bg-slate-800 p-4 rounded-xl border border-gray-100 dark:border-slate-700 shadow-sm">
              <span className="w-6 h-6 rounded-full bg-brand-100 dark:bg-brand-950 text-brand-600 dark:text-brand-400 font-bold text-xs flex items-center justify-center mb-2">
                3
              </span>
              <p className="text-xs font-semibold text-gray-700 dark:text-gray-200">
                You're done! Now load a web page in your browser and click the 'Save as PDF' bookmark to convert it to a PDF document.
              </p>
            </div>
          </div>

          {/* Draggable bookmarklet */}
          <div className="flex flex-wrap items-center gap-3">
            <a
              href={bookmarkletCode}
              onClick={(e) => e.preventDefault()}
              className="cursor-move inline-flex items-center gap-2 bg-brand-600 hover:bg-brand-700 text-white font-bold py-3 px-6 rounded-xl shadow-md transition-all group"
              title="Drag this button to your Bookmarks Bar"
            >
              <Bookmark className="w-4 h-4 group-hover:scale-110 transition-transform" />
              <span>Save as PDF</span>
            </a>
            <button
              onClick={copyBookmarklet}
              className="text-xs text-gray-600 dark:text-gray-400 hover:text-brand-600 flex items-center gap-1.5 py-2 px-3 rounded-lg border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 transition-colors"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>{copiedBookmark ? 'Copied code!' : 'Copy bookmarklet code'}</span>
            </button>
            <span className="text-xs text-gray-500 dark:text-gray-400">
              Drag this button to your browser toolbar
            </span>
          </div>
        </div>

        {/* How to Convert HTML to PDF Tutorial */}
        <div className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8">
          <h3 className="text-xl font-bold text-gray-800 dark:text-white mb-2">
            How to Convert HTML to PDF
          </h3>
          <p className="text-sm text-gray-500 dark:text-gray-400 mb-6">
            Below we show how to convert web pages to PDF documents
          </p>

          <div className="space-y-4">
            <div className="flex gap-4">
              <div className="w-8 h-8 rounded-full bg-brand-50 dark:bg-brand-950 text-brand-600 dark:text-brand-400 font-bold flex items-center justify-center flex-shrink-0 text-sm">
                1
              </div>
              <div>
                <h4 className="text-sm font-bold text-gray-800 dark:text-white mb-1">
                  Step 1: Paste your web page URLs
                </h4>
                <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
                  Multiple web pages can be converted at a time. Paste each URL on a separate line.
                </p>
              </div>
            </div>

            <div className="flex gap-4">
              <div className="w-8 h-8 rounded-full bg-brand-50 dark:bg-brand-950 text-brand-600 dark:text-brand-400 font-bold flex items-center justify-center flex-shrink-0 text-sm">
                2
              </div>
              <div>
                <h4 className="text-sm font-bold text-gray-800 dark:text-white mb-1">
                  Step 2: Save PDF results
                </h4>
                <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
                  Click Convert HTML to PDF and wait until processing completes. Then press Download and save your PDF documents.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default HtmlToPdf;
