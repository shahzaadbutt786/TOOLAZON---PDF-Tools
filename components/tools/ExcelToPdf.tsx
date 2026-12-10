import React, { useState, useRef } from 'react';
import { 
  FileUp, ChevronDown, Check, Loader2, Download, RefreshCw, 
  FileSpreadsheet, Settings, AlertCircle, Eye, Columns, Grid, Layout
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable, { UserOptions } from 'jspdf-autotable';
import { useLanguage } from '../../contexts/LanguageContext';
import { emitDocumentCleared, emitDocumentDirty } from '../../contexts/UnsavedChangesContext';
import { ensureCdnLibsForView } from '../../utils/cdnLibs';
import ProcessingOverlay from '../ProcessingOverlay';

interface SheetInfo {
  name: string;
  rowCount: number;
  colCount: number;
  data: string[][];
  selected: boolean;
  cols?: Array<{ wch?: number; wpx?: number }>;
  merges?: Array<{ s: { r: number; c: number }; e: { r: number; c: number } }>;
}

type ColorTheme = 'excel' | 'blue' | 'slate' | 'minimal';

const ExcelToPdf: React.FC = () => {
  const { t } = useLanguage();
  const [file, setFile] = useState<File | null>(null);
  const [step, setStep] = useState<'upload' | 'options' | 'success'>('upload');
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  
  // Conversion Settings
  const [orientation, setOrientation] = useState<'portrait' | 'landscape' | 'auto'>('auto');
  const [pageSize, setPageSize] = useState<'a4' | 'letter'>('a4');
  const [theme, setTheme] = useState<ColorTheme>('excel');
  const [showGridlines, setShowGridlines] = useState(true);
  const [showRowColHeaders, setShowRowColHeaders] = useState(false);
  const [fitToWidth, setFitToWidth] = useState(true);
  const [firstRowIsHeader, setFirstRowIsHeader] = useState(true);
  
  // Sheet Data
  const [sheets, setSheets] = useState<SheetInfo[]>([]);
  const [activePreviewSheet, setActivePreviewSheet] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  
  const fileInputRef = useRef<HTMLInputElement>(null);

  const getColLetter = (index: number): string => {
    let letter = '';
    while (index >= 0) {
      letter = String.fromCharCode((index % 26) + 65) + letter;
      index = Math.floor(index / 26) - 1;
    }
    return letter;
  };

  const handleFile = async (selectedFile: File) => {
    if (!selectedFile) return;
    setFile(selectedFile);
    setProcessing(true);
    setProgress(20);

    try {
      await ensureCdnLibsForView('excel-to-pdf');
      const arrayBuffer = await selectedFile.arrayBuffer();
      const lib = (XLSX as any).default || XLSX;
      const workbook = lib.read(arrayBuffer, { 
        type: 'array',
        cellDates: true,
        cellNF: true,
      });

      const parsedSheets: SheetInfo[] = [];
      let maxColsOverall = 0;

      for (const name of workbook.SheetNames) {
        const ws = workbook.Sheets[name];
        if (!ws['!ref']) continue;

        // Extract raw 2D array of formatted cell strings
        const rawRows: any[][] = lib.utils.sheet_to_json(ws, { 
          header: 1, 
          raw: false,
          defval: '' 
        });

        // Find true bounds
        let colCount = 0;
        const stringRows: string[][] = rawRows.map(row => {
          if (row.length > colCount) colCount = row.length;
          return row.map(cell => (cell !== null && cell !== undefined ? String(cell).trim() : ''));
        });

        // Trim completely empty trailing rows
        while (stringRows.length > 0 && stringRows[stringRows.length - 1].every(c => c === '')) {
          stringRows.pop();
        }

        if (stringRows.length > 0) {
          if (colCount > maxColsOverall) maxColsOverall = colCount;
          parsedSheets.push({
            name,
            rowCount: stringRows.length,
            colCount,
            data: stringRows,
            selected: true,
            cols: ws['!cols'] || [],
            merges: ws['!merges'] || []
          });
        }
      }

      if (parsedSheets.length === 0) {
        alert("The selected Excel workbook does not contain printable data.");
        setFile(null);
        return;
      }

      // Auto-set orientation based on column count (if more than 6 columns, landscape fits much better)
      if (maxColsOverall > 6) {
        setOrientation('landscape');
      } else {
        setOrientation('portrait');
      }

      setSheets(parsedSheets);
      setActivePreviewSheet(0);
      setStep('options');
      emitDocumentDirty();
    } catch (err: any) {
      console.error("Error reading Excel workbook:", err);
      alert("Failed to parse Excel file. Please ensure it is a valid .xlsx, .xls, or .csv document.");
      setFile(null);
    } finally {
      setProcessing(false);
      setProgress(0);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFile(e.dataTransfer.files[0]);
    }
  };

  const toggleSheetSelection = (index: number) => {
    setSheets(prev => prev.map((s, i) => i === index ? { ...s, selected: !s.selected } : s));
    emitDocumentDirty();
  };

  const selectAllSheets = (select: boolean) => {
    setSheets(prev => prev.map(s => ({ ...s, selected: select })));
    emitDocumentDirty();
  };

  const getThemePalette = (t: ColorTheme) => {
    switch (t) {
      case 'excel':
        return {
          headFill: [16, 124, 65] as [number, number, number], // Excel #107c41
          headText: [255, 255, 255] as [number, number, number],
          altFill: [243, 248, 244] as [number, number, number],
          gridColor: [209, 219, 211] as [number, number, number]
        };
      case 'blue':
        return {
          headFill: [30, 64, 175] as [number, number, number], // Blue 800
          headText: [255, 255, 255] as [number, number, number],
          altFill: [240, 246, 255] as [number, number, number],
          gridColor: [219, 234, 254] as [number, number, number]
        };
      case 'slate':
        return {
          headFill: [30, 41, 59] as [number, number, number], // Slate 800
          headText: [255, 255, 255] as [number, number, number],
          altFill: [248, 250, 252] as [number, number, number],
          gridColor: [226, 232, 240] as [number, number, number]
        };
      case 'minimal':
      default:
        return {
          headFill: [241, 245, 249] as [number, number, number], // Slate 100
          headText: [30, 41, 59] as [number, number, number],
          altFill: [255, 255, 255] as [number, number, number],
          gridColor: [226, 232, 240] as [number, number, number]
        };
    }
  };

  const convertToPdf = async () => {
    const selectedSheets = sheets.filter(s => s.selected);
    if (selectedSheets.length === 0) {
      alert("Please select at least one sheet to convert.");
      return;
    }

    setProcessing(true);
    setProgress(10);

    try {
      await ensureCdnLibsForView('excel-to-pdf');
      const palette = getThemePalette(theme);

      // Determine initial orientation
      let finalOrientation: 'portrait' | 'landscape' = orientation === 'auto' 
        ? (selectedSheets.some(s => s.colCount > 6) ? 'landscape' : 'portrait') 
        : orientation;

      const doc = new jsPDF({
        orientation: finalOrientation,
        unit: 'pt',
        format: pageSize
      });

      let sheetPageIndex = 0;

      for (let sIdx = 0; sIdx < selectedSheets.length; sIdx++) {
        const sheet = selectedSheets[sIdx];
        setProgress(20 + Math.round((sIdx / selectedSheets.length) * 70));

        if (sheet.data.length === 0) continue;

        // Auto page break or sheet orientation if auto
        if (sheetPageIndex > 0) {
          if (orientation === 'auto') {
            const sheetOrient = sheet.colCount > 6 ? 'landscape' : 'portrait';
            doc.addPage(pageSize, sheetOrient);
          } else {
            doc.addPage(pageSize, finalOrientation);
          }
        }

        const currentOrientation = doc.internal.pageSize.getWidth() > doc.internal.pageSize.getHeight() ? 'landscape' : 'portrait';
        const pageWidth = doc.internal.pageSize.getWidth();
        const pageHeight = doc.internal.pageSize.getHeight();
        const margin = 28;
        const availableWidth = pageWidth - (margin * 2);

        // Header: Sheet title banner
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(14);
        doc.setTextColor(30, 41, 59);
        doc.text(sheet.name, margin, margin + 4);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        doc.setTextColor(148, 163, 184);
        doc.text(`${sheet.rowCount} rows x ${sheet.colCount} columns`, margin, margin + 18);

        // Prepare table data
        let head: any[][] = [];
        let body: any[][] = [];

        if (firstRowIsHeader && sheet.data.length > 1) {
          head = [sheet.data[0]];
          body = sheet.data.slice(1);
        } else {
          // Generated column letters (A, B, C...)
          if (showRowColHeaders) {
            head = [Array.from({ length: sheet.colCount }, (_, i) => getColLetter(i))];
          }
          body = sheet.data;
        }

        // Pre-calculate column widths
        const columnStyles: Record<number, any> = {};
        
        // Check for numeric columns to right-align
        for (let colIdx = 0; colIdx < sheet.colCount; colIdx++) {
          let numCount = 0;
          let totalChecked = 0;
          for (let rowIdx = 0; rowIdx < Math.min(20, body.length); rowIdx++) {
            const val = body[rowIdx]?.[colIdx];
            if (val && val.trim() !== '') {
              totalChecked++;
              if (/^[\$\€\£\¥]?\s*[\d,]+(\.\d+)?%?$/.test(val.trim())) {
                numCount++;
              }
            }
          }
          if (totalChecked > 0 && numCount / totalChecked >= 0.7) {
            columnStyles[colIdx] = { halign: 'right' };
          }
        }

        // Adjust font size dynamically if there are many columns to fit nicely
        let baseFontSize = 9;
        let cellPadding = 4;
        if (fitToWidth && sheet.colCount > 8) {
          baseFontSize = Math.max(6, Math.min(9, 60 / sheet.colCount));
          cellPadding = Math.max(2, Math.min(4, 25 / sheet.colCount));
        }

        autoTable(doc, {
          startY: margin + 28,
          margin: { left: margin, right: margin, top: margin + 28, bottom: margin + 15 },
          head: head.length > 0 ? head : undefined,
          body: body,
          theme: showGridlines ? 'grid' : 'plain',
          styles: {
            font: 'helvetica',
            fontSize: baseFontSize,
            cellPadding: cellPadding,
            lineColor: palette.gridColor,
            lineWidth: showGridlines ? 0.5 : 0,
            textColor: [30, 41, 59],
            overflow: 'linebreak',
            valign: 'middle',
          },
          headStyles: {
            fillColor: palette.headFill,
            textColor: palette.headText,
            fontStyle: 'bold',
            halign: 'left',
          },
          alternateRowStyles: {
            fillColor: palette.altFill,
          },
          columnStyles: columnStyles,
          didDrawPage: (data) => {
            // Footer: Page number
            doc.setFontSize(8);
            doc.setTextColor(148, 163, 184);
            const str = `Page ${doc.internal.pages.length - 1} | Toolazon Excel to PDF`;
            doc.text(str, pageWidth - margin - 120, pageHeight - 12);
          }
        });

        sheetPageIndex++;
      }

      setProgress(95);
      const pdfBlob = doc.output('blob');
      const url = URL.createObjectURL(pdfBlob);
      setResultUrl(url);
      setStep('success');
      emitDocumentDirty();
    } catch (err: any) {
      console.error("PDF generation failed:", err);
      alert("Failed to generate PDF from spreadsheet: " + (err.message || err));
    } finally {
      setProcessing(false);
      setProgress(0);
    }
  };

  const reset = () => {
    if (resultUrl) URL.revokeObjectURL(resultUrl);
    setFile(null);
    setSheets([]);
    setResultUrl(null);
    setStep('upload');
    emitDocumentCleared();
  };

  return (
    <div className="min-h-[85vh] bg-transparent py-12 px-4 transition-colors font-sans">
      {processing && <ProcessingOverlay status="Converting Excel Spreadsheet to PDF..." progress={progress} />}

      <div className="max-w-5xl mx-auto">
        {step === 'upload' && (
          <div className="flex flex-col items-center justify-center pt-8 pb-16 text-center">
            <div className="w-16 h-16 rounded-2xl bg-brand-50 dark:bg-brand-950 text-brand-600 dark:text-brand-400 flex items-center justify-center mb-6 shadow-sm border border-brand-200 dark:border-brand-800">
              <FileSpreadsheet className="w-8 h-8" />
            </div>
            <h1 className="text-4xl font-bold text-gray-800 dark:text-white mb-3">
              Excel to PDF Converter
            </h1>
            <p className="text-gray-500 dark:text-gray-400 text-lg mb-8 max-w-xl">
              Convert Excel spreadsheets (.xlsx, .xls, .csv) into clean, perfectly formatted vector PDF documents matching your original spreadsheet layout.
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
                Choose or Drop Excel File Here
              </span>
              <span className="text-sm text-gray-400 dark:text-gray-500">
                Supports Microsoft Excel (.xlsx, .xls) and CSV files
              </span>
              <div className="mt-6 bg-brand-500 group-hover:bg-brand-600 text-white font-bold py-3.5 px-8 rounded-xl shadow-md transition-all">
                Select Excel File
              </div>
            </div>
            <input 
              type="file" 
              ref={fileInputRef} 
              onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])} 
              accept=".xlsx,.xls,.csv" 
              className="hidden" 
            />

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-16 max-w-3xl w-full text-left">
              <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-gray-100 dark:border-slate-800 shadow-sm">
                <div className="w-9 h-9 rounded-xl bg-brand-50 dark:bg-brand-950 text-brand-600 dark:text-brand-400 flex items-center justify-center font-bold mb-3">
                  <Grid className="w-5 h-5" />
                </div>
                <h4 className="font-bold text-gray-800 dark:text-white text-sm mb-1">Exact Gridlines</h4>
                <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
                  Maintains Excel borders, cell alignments, headers, and column proportions.
                </p>
              </div>

              <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-gray-100 dark:border-slate-800 shadow-sm">
                <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950 text-blue-600 flex items-center justify-center font-bold mb-3">
                  <Columns className="w-5 h-5" />
                </div>
                <h4 className="font-bold text-gray-800 dark:text-white text-sm mb-1">Auto-Fit Columns</h4>
                <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
                  Automatically fits wide spreadsheets onto the page without awkward column splits.
                </p>
              </div>

              <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-gray-100 dark:border-slate-800 shadow-sm">
                <div className="w-9 h-9 rounded-xl bg-purple-50 dark:bg-purple-950 text-purple-600 flex items-center justify-center font-bold mb-3">
                  <Layout className="w-5 h-5" />
                </div>
                <h4 className="font-bold text-gray-800 dark:text-white text-sm mb-1">Multi-Sheet Support</h4>
                <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
                  Select and convert individual sheets or entire workbooks with seamless pagination.
                </p>
              </div>
            </div>
          </div>
        )}

        {step === 'options' && (
          <div>
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between pb-6 border-b border-gray-200 dark:border-slate-800 gap-4 mb-8">
              <div>
                <button 
                  onClick={reset}
                  className="text-xs font-semibold text-gray-500 dark:text-gray-400 hover:text-brand-600 dark:hover:text-brand-400 mb-2 transition-colors flex items-center gap-1"
                >
                  &larr; Choose Different File
                </button>
                <h2 className="text-2xl font-bold text-gray-800 dark:text-white flex items-center gap-3">
                  <span>Excel to PDF Settings</span>
                  <span className="text-xs bg-brand-100 dark:bg-brand-950 text-brand-700 dark:text-brand-300 font-mono py-1 px-3 rounded-full">
                    {file?.name}
                  </span>
                </h2>
              </div>

              <button
                onClick={convertToPdf}
                disabled={processing || sheets.filter(s => s.selected).length === 0}
                className="bg-brand-500 hover:bg-brand-600 disabled:opacity-50 text-white font-bold py-3 px-8 rounded-xl shadow-md text-sm transition-all flex items-center gap-2"
              >
                <span>Convert to PDF</span>
                &rarr;
              </button>
            </div>

            {/* Layout Options Grid */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
              {/* Orientation */}
              <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-gray-200 dark:border-slate-800 shadow-sm">
                <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2">
                  Orientation
                </label>
                <div className="grid grid-cols-3 gap-1 bg-gray-100 dark:bg-slate-800 p-1 rounded-xl">
                  {(['portrait', 'landscape', 'auto'] as const).map(opt => (
                    <button
                      key={opt}
                      onClick={() => setOrientation(opt)}
                      className={`py-1.5 text-xs font-bold rounded-lg capitalize transition-all ${
                        orientation === opt
                          ? 'bg-white dark:bg-slate-700 text-brand-600 dark:text-brand-400 shadow-sm'
                          : 'text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-white'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              {/* Theme */}
              <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-gray-200 dark:border-slate-800 shadow-sm">
                <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2">
                  Header Theme
                </label>
                <div className="grid grid-cols-4 gap-1.5 bg-gray-100 dark:bg-slate-800 p-1 rounded-xl">
                  {(['excel', 'blue', 'slate', 'minimal'] as const).map(tOpt => (
                    <button
                      key={tOpt}
                      onClick={() => setTheme(tOpt)}
                      className={`py-1.5 text-xs font-bold rounded-lg capitalize transition-all ${
                        theme === tOpt
                          ? 'bg-white dark:bg-slate-700 text-brand-600 dark:text-brand-400 shadow-sm'
                          : 'text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-white'
                      }`}
                    >
                      {tOpt === 'excel' ? 'Excel' : tOpt}
                    </button>
                  ))}
                </div>
              </div>

              {/* Page Format */}
              <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-gray-200 dark:border-slate-800 shadow-sm">
                <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2">
                  Paper Size
                </label>
                <div className="grid grid-cols-2 gap-1 bg-gray-100 dark:bg-slate-800 p-1 rounded-xl">
                  {(['a4', 'letter'] as const).map(pOpt => (
                    <button
                      key={pOpt}
                      onClick={() => setPageSize(pOpt)}
                      className={`py-1.5 text-xs font-bold rounded-lg uppercase transition-all ${
                        pageSize === pOpt
                          ? 'bg-white dark:bg-slate-700 text-brand-600 dark:text-brand-400 shadow-sm'
                          : 'text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-white'
                      }`}
                    >
                      {pOpt}
                    </button>
                  ))}
                </div>
              </div>

              {/* Toggles */}
              <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-gray-200 dark:border-slate-800 shadow-sm flex flex-col justify-center space-y-2.5">
                <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-gray-700 dark:text-gray-300">
                  <input 
                    type="checkbox" 
                    checked={showGridlines} 
                    onChange={(e) => setShowGridlines(e.target.checked)}
                    className="rounded text-brand-600 focus:ring-brand-500"
                  />
                  <span>Show Gridlines</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-gray-700 dark:text-gray-300">
                  <input 
                    type="checkbox" 
                    checked={fitToWidth} 
                    onChange={(e) => setFitToWidth(e.target.checked)}
                    className="rounded text-brand-600 focus:ring-brand-500"
                  />
                  <span>Fit Table to Page Width</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-gray-700 dark:text-gray-300">
                  <input 
                    type="checkbox" 
                    checked={firstRowIsHeader} 
                    onChange={(e) => setFirstRowIsHeader(e.target.checked)}
                    className="rounded text-brand-600 focus:ring-brand-500"
                  />
                  <span>First Row is Header</span>
                </label>
              </div>
            </div>

            {/* Sheet Selector & Spreadsheet Preview */}
            <div className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm mb-8">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6 pb-4 border-b border-gray-100 dark:border-slate-800">
                <div>
                  <h3 className="font-bold text-gray-800 dark:text-white flex items-center gap-2">
                    <Eye className="w-4 h-4 text-brand-600 dark:text-brand-400" />
                    <span>Worksheet Preview</span>
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Select sheets to include in your PDF document:
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button 
                    onClick={() => selectAllSheets(true)}
                    className="text-xs font-semibold text-brand-600 dark:text-brand-400 hover:text-brand-700 px-2 py-1 rounded bg-brand-50 dark:bg-brand-950"
                  >
                    Select All
                  </button>
                  <button 
                    onClick={() => selectAllSheets(false)}
                    className="text-xs font-semibold text-gray-500 hover:text-gray-700 dark:text-gray-400 px-2 py-1"
                  >
                    Deselect All
                  </button>
                </div>
              </div>

              {/* Sheet Tabs */}
              <div className="flex gap-2 mb-6 overflow-x-auto pb-2 scrollbar-thin">
                {sheets.map((s, idx) => (
                  <div
                    key={s.name}
                    className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition-all whitespace-nowrap ${
                      activePreviewSheet === idx
                        ? 'border-brand-500 bg-brand-50 dark:bg-brand-950 text-brand-700 dark:text-brand-300 shadow-sm'
                        : 'border-gray-200 dark:border-slate-800 text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-slate-800'
                    }`}
                    onClick={() => setActivePreviewSheet(idx)}
                  >
                    <input 
                      type="checkbox"
                      checked={s.selected}
                      onChange={(e) => {
                        e.stopPropagation();
                        toggleSheetSelection(idx);
                      }}
                      className="rounded text-brand-600 focus:ring-brand-500"
                    />
                    <FileSpreadsheet className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" />
                    <span>{s.name}</span>
                    <span className="text-[10px] opacity-60">({s.rowCount}x{s.colCount})</span>
                  </div>
                ))}
              </div>

              {/* Interactive Excel-style Data Grid Preview */}
              {sheets[activePreviewSheet] && (
                <div className="border border-gray-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900 shadow-inner">
                  <div className="overflow-x-auto max-h-[420px] scrollbar-thin">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="bg-gray-100 dark:bg-slate-800 text-gray-500 dark:text-gray-400 font-mono text-[11px]">
                          <th className="w-10 p-2 text-center border-r border-b border-gray-200 dark:border-slate-700 font-normal">#</th>
                          {Array.from({ length: sheets[activePreviewSheet].colCount }).map((_, cIdx) => (
                            <th key={cIdx} className="p-2 border-r border-b border-gray-200 dark:border-slate-700 font-bold min-w-[90px] text-left">
                              {getColLetter(cIdx)}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {sheets[activePreviewSheet].data.slice(0, 30).map((row, rIdx) => {
                          const isHeader = firstRowIsHeader && rIdx === 0;
                          return (
                            <tr 
                              key={rIdx} 
                              className={`border-b border-gray-100 dark:border-slate-800 transition-colors ${
                                isHeader 
                                  ? 'bg-brand-50 dark:bg-brand-950 font-bold text-gray-900 dark:text-white' 
                                  : rIdx % 2 === 1 
                                    ? 'bg-gray-50/50 dark:bg-slate-800/50' 
                                    : 'hover:bg-gray-50 dark:hover:bg-slate-800'
                              }`}
                            >
                              <td className="p-2 text-center font-mono text-[10px] text-gray-400 border-r border-gray-100 dark:border-slate-800 bg-gray-50/50 dark:bg-slate-800/50">
                                {rIdx + 1}
                              </td>
                              {Array.from({ length: sheets[activePreviewSheet].colCount }).map((_, cIdx) => (
                                <td key={cIdx} className="p-2 text-gray-700 dark:text-gray-300 border-r border-gray-100 dark:border-slate-800 truncate max-w-[200px]">
                                  {row[cIdx] || ''}
                                </td>
                              ))}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  {sheets[activePreviewSheet].rowCount > 30 && (
                    <div className="p-2.5 text-center text-xs text-gray-400 bg-gray-50 dark:bg-slate-800/80 border-t border-gray-100 dark:border-slate-800">
                      Showing preview of first 30 rows ({sheets[activePreviewSheet].rowCount} total rows will be converted to PDF)
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {step === 'success' && (
          <div className="pt-12 pb-20 flex flex-col items-center text-center">
            <div className="w-20 h-20 rounded-full bg-green-100 dark:bg-green-950 text-green-600 dark:text-green-400 flex items-center justify-center mb-6 shadow-sm">
              <Check className="w-10 h-10" />
            </div>
            <h2 className="text-3xl font-bold text-gray-800 dark:text-white mb-2">Excel to PDF Ready!</h2>
            <p className="text-gray-500 dark:text-gray-400 mb-8 max-w-md">
              Your spreadsheet has been converted to a high-resolution, vector PDF document.
            </p>

            <div className="flex flex-col sm:flex-row gap-4">
              <a 
                href={resultUrl || '#'} 
                download={`${file?.name.replace(/\.xlsx?$/i, '') || 'spreadsheet'}.pdf`}
                className="bg-brand-500 hover:bg-brand-600 text-white font-bold py-4 px-10 rounded-2xl shadow-lg flex items-center justify-center gap-3 text-lg transition-all"
              >
                <Download className="w-6 h-6" /> Download PDF
              </a>
              <button 
                onClick={reset}
                className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 text-gray-700 dark:text-gray-200 font-bold py-4 px-8 rounded-2xl hover:bg-gray-50 dark:hover:bg-slate-800 transition-all text-lg flex items-center justify-center gap-2"
              >
                <RefreshCw className="w-5 h-5" /> Convert Another File
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default ExcelToPdf;
