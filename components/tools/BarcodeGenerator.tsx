import React, { useState, useMemo, useRef } from 'react';
import {
  Barcode,
  Download,
  Copy,
  Check,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import { BarcodeSymbology, encodeBarcode } from '../../utils/barcodeEncoder';
import { emitDocumentDownloaded } from '../../contexts/UnsavedChangesContext';

const SYMBOLOGIES: Array<{ id: BarcodeSymbology; label: string; sample: string; hint: string }> = [
  { id: 'CODE128', label: 'Code 128', sample: 'TOOLAZON-2026', hint: 'Letters, numbers, and ASCII symbols' },
  { id: 'CODE39', label: 'Code 39', sample: 'SKU-4092', hint: 'Uppercase A–Z, 0–9, - . $ / + %' },
  { id: 'EAN13', label: 'EAN-13', sample: '590123412345', hint: '12 or 13 numeric digits' },
  { id: 'UPCA', label: 'UPC-A', sample: '03600029145', hint: '11 or 12 numeric digits' },
  { id: 'ITF', label: 'ITF (2 of 5)', sample: '1234567890', hint: 'Numeric digits (even count)' },
];

const BarcodeGenerator: React.FC = () => {
  const [symbology, setSymbology] = useState<BarcodeSymbology>('CODE128');
  const [value, setValue] = useState<string>('TOOLAZON-2026');
  const [caption, setCaption] = useState<string>('');
  const [barWidth, setBarWidth] = useState<number>(2);
  const [barHeight, setBarHeight] = useState<number>(84);
  const [showText, setShowText] = useState<boolean>(true);
  const [barColor, setBarColor] = useState<string>('#0f172a');
  const [bgColor, setBgColor] = useState<string>('#ffffff');
  const [copiedSvg, setCopiedSvg] = useState(false);

  const svgRef = useRef<SVGSVGElement>(null);

  const encoded = useMemo(() => encodeBarcode(symbology, value), [symbology, value]);

  const svgMetrics = useMemo(() => {
    if (!encoded.ok) {
      return { width: 320, height: 140, rects: [] as Array<{ x: number; w: number }> };
    }
    const quietZone = 16;
    const rects: Array<{ x: number; w: number }> = [];
    let i = 0;
    const bars = encoded.bars;
    while (i < bars.length) {
      if (bars[i] === '1') {
        const start = i;
        while (i < bars.length && bars[i] === '1') i += 1;
        rects.push({ x: quietZone + start * barWidth, w: (i - start) * barWidth });
      } else {
        i += 1;
      }
    }
    const width = quietZone * 2 + bars.length * barWidth;
    const captionOffset = caption.trim() ? 22 : 0;
    const textOffset = showText ? 26 : 0;
    const height = 16 + captionOffset + barHeight + textOffset + 12;
    return { width, height, rects, captionOffset };
  }, [encoded, barWidth, barHeight, showText, caption]);

  const getSvgString = (): string | null => {
    if (!svgRef.current) return null;
    const serializer = new XMLSerializer();
    return serializer.serializeToString(svgRef.current);
  };

  const downloadSvg = () => {
    const svg = getSvgString();
    if (!svg) return;
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `barcode_${symbology.toLowerCase()}.svg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    emitDocumentDownloaded();
  };

  const downloadRaster = (format: 'png' | 'jpeg') => {
    const svg = getSvgString();
    if (!svg) return;
    const img = new Image();
    const svgBlob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const svgUrl = URL.createObjectURL(svgBlob);
    img.onload = () => {
      const scale = 3;
      const canvas = document.createElement('canvas');
      canvas.width = svgMetrics.width * scale;
      canvas.height = svgMetrics.height * scale;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = bgColor;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (blob) => {
            if (!blob) return;
            const outUrl = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = outUrl;
            a.download = `barcode_${symbology.toLowerCase()}.${format === 'jpeg' ? 'jpg' : 'png'}`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(outUrl), 60000);
            emitDocumentDownloaded();
          },
          format === 'jpeg' ? 'image/jpeg' : 'image/png',
          0.95
        );
      }
      URL.revokeObjectURL(svgUrl);
    };
    img.src = svgUrl;
  };

  const downloadPdfLabel = () => {
    const svg = getSvgString();
    if (!svg) return;
    const img = new Image();
    const svgBlob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const svgUrl = URL.createObjectURL(svgBlob);
    img.onload = () => {
      const scale = 3;
      const canvas = document.createElement('canvas');
      canvas.width = svgMetrics.width * scale;
      canvas.height = svgMetrics.height * scale;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = bgColor;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/png');
        const pdf = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
        const pageW = pdf.internal.pageSize.getWidth();
        const drawW = Math.min(pageW - 80, Math.max(200, svgMetrics.width));
        const drawH = (canvas.height * drawW) / canvas.width;
        pdf.addImage(dataUrl, 'PNG', (pageW - drawW) / 2, 72, drawW, drawH);
        pdf.save(`barcode_${symbology.toLowerCase()}.pdf`);
        emitDocumentDownloaded();
      }
      URL.revokeObjectURL(svgUrl);
    };
    img.src = svgUrl;
  };

  const handleCopySvg = async () => {
    const svg = getSvgString();
    if (!svg) return;
    try {
      await navigator.clipboard.writeText(svg);
      setCopiedSvg(true);
      setTimeout(() => setCopiedSvg(false), 2000);
    } catch {
      // ignore
    }
  };

  const currentMeta = SYMBOLOGIES.find((s) => s.id === symbology) || SYMBOLOGIES[0];

  return (
    <div className="min-h-[85vh] bg-transparent py-10 px-4 sm:px-6 font-sans transition-colors">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="text-center max-w-2xl mx-auto">
          <h1 className="text-3xl sm:text-4xl font-bold text-gray-800 dark:text-white mb-2">
            Barcode Generator
          </h1>
          <p className="text-gray-500 dark:text-gray-400 text-sm sm:text-base">
            Create crisp vector barcodes in Code 128, Code 39, EAN-13, UPC-A, and ITF formats and export as PNG, JPG, SVG, or PDF.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Controls Panel */}
          <section
            data-tour="barcode-controls"
            className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800 p-6 shadow-sm space-y-5"
          >
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-2">
                Barcode Format
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {SYMBOLOGIES.map((sym) => (
                  <button
                    key={sym.id}
                    type="button"
                    onClick={() => {
                      setSymbology(sym.id);
                      setValue(sym.sample);
                    }}
                    className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                      symbology === sym.id
                        ? 'bg-brand-500 text-white border-brand-600 shadow-xs'
                        : 'bg-slate-50 dark:bg-slate-800 text-gray-700 dark:text-gray-200 border-gray-200 dark:border-slate-700 hover:border-brand-400'
                    }`}
                  >
                    {sym.label}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-2">
                {currentMeta.hint}
              </p>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold text-gray-700 dark:text-gray-200">
                  Barcode Data
                </label>
                <button
                  type="button"
                  onClick={() => setValue(currentMeta.sample)}
                  className="text-[11px] font-semibold text-brand-600 dark:text-brand-400 hover:underline flex items-center gap-1"
                >
                  <RefreshCw className="w-3 h-3" />
                  Sample
                </button>
              </div>
              <input
                type="text"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder={currentMeta.sample}
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono font-semibold text-gray-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 dark:text-gray-200 mb-1.5">
                Top Label Caption (Optional)
              </label>
              <input
                type="text"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="e.g., Warehouse Bin A-14"
                className="w-full px-3.5 py-2 rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-gray-800 dark:text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <div className="flex justify-between text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
                  <span>Bar Width</span>
                  <span className="tabular-nums">{barWidth}px</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={4}
                  step={0.5}
                  value={barWidth}
                  onChange={(e) => setBarWidth(Number(e.target.value))}
                  className="w-full accent-brand-500"
                />
              </div>
              <div>
                <div className="flex justify-between text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
                  <span>Bar Height</span>
                  <span className="tabular-nums">{barHeight}px</span>
                </div>
                <input
                  type="range"
                  min={44}
                  max={160}
                  value={barHeight}
                  onChange={(e) => setBarHeight(Number(e.target.value))}
                  className="w-full accent-brand-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 pt-1">
              <label className="flex items-center justify-between px-3 py-2 rounded-xl border border-gray-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-gray-700 dark:text-gray-200">
                <span>Bar Ink</span>
                <input
                  type="color"
                  value={barColor}
                  onChange={(e) => setBarColor(e.target.value)}
                />
              </label>
              <label className="flex items-center justify-between px-3 py-2 rounded-xl border border-gray-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-gray-700 dark:text-gray-200">
                <span>Background</span>
                <input
                  type="color"
                  value={bgColor}
                  onChange={(e) => setBgColor(e.target.value)}
                />
              </label>
            </div>

            <label className="flex items-center gap-2 text-xs font-semibold text-gray-700 dark:text-gray-200 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showText}
                onChange={(e) => setShowText(e.target.checked)}
                className="rounded border-gray-300 text-brand-500 focus:ring-brand-500"
              />
              <span>Show human-readable digits/text below bars</span>
            </label>
          </section>

          {/* Live Preview & Export */}
          <section className="lg:col-span-7 space-y-5">
            <div
              data-tour="barcode-preview"
              className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800 p-8 shadow-sm min-h-[300px] flex flex-col items-center justify-center"
            >
              {!encoded.ok ? (
                <div className="flex flex-col items-center text-center gap-2 text-amber-600 dark:text-amber-400 max-w-sm">
                  <AlertCircle className="w-7 h-7" />
                  <p className="text-sm font-semibold">{encoded.error}</p>
                </div>
              ) : (
                <>
                  <div className="p-4 rounded-xl border border-gray-200 dark:border-slate-700 bg-slate-100/60 dark:bg-slate-950/60 max-w-full overflow-x-auto">
                    <svg
                      ref={svgRef}
                      xmlns="http://www.w3.org/2000/svg"
                      width={svgMetrics.width}
                      height={svgMetrics.height}
                      viewBox={`0 0 ${svgMetrics.width} ${svgMetrics.height}`}
                      className="block rounded-md shadow-xs"
                    >
                      <rect
                        x={0}
                        y={0}
                        width={svgMetrics.width}
                        height={svgMetrics.height}
                        fill={bgColor}
                      />
                      {caption.trim() && (
                        <text
                          x={svgMetrics.width / 2}
                          y={20}
                          textAnchor="middle"
                          fill={barColor}
                          fontSize={12}
                          fontWeight="600"
                          fontFamily="Inter, Arial, sans-serif"
                        >
                          {caption.trim()}
                        </text>
                      )}
                      {svgMetrics.rects.map((r, idx) => (
                        <rect
                          key={idx}
                          x={r.x}
                          y={16 + (svgMetrics.captionOffset || 0)}
                          width={r.w}
                          height={barHeight}
                          fill={barColor}
                        />
                      ))}
                      {showText && (
                        <text
                          x={svgMetrics.width / 2}
                          y={16 + (svgMetrics.captionOffset || 0) + barHeight + 18}
                          textAnchor="middle"
                          fill={barColor}
                          fontSize={14}
                          fontWeight="700"
                          letterSpacing="2"
                          fontFamily="monospace"
                        >
                          {encoded.displayValue}
                        </text>
                      )}
                    </svg>
                  </div>
                  {encoded.note && (
                    <p className="mt-3 text-xs text-amber-600 dark:text-amber-400 font-medium">
                      {encoded.note}
                    </p>
                  )}
                </>
              )}
            </div>

            <div
              data-tour="barcode-export"
              className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800 p-5 shadow-sm flex flex-wrap items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-gray-500 dark:text-gray-400">
                <Barcode className="w-4 h-4 text-brand-500" />
                <span>Export Barcode Label</span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopySvg}
                  disabled={!encoded.ok}
                  className="px-3.5 py-2 rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:border-brand-400 flex items-center gap-1.5 disabled:opacity-40"
                >
                  {copiedSvg ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedSvg ? 'Copied SVG' : 'Copy SVG'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadRaster('png')}
                  disabled={!encoded.ok}
                  className="px-4 py-2 rounded-xl bg-brand-500 hover:bg-brand-600 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-40"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>PNG</span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadRaster('jpeg')}
                  disabled={!encoded.ok}
                  className="px-4 py-2 rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:border-brand-400 flex items-center gap-1.5 disabled:opacity-40"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>JPG</span>
                </button>
                <button
                  type="button"
                  onClick={downloadSvg}
                  disabled={!encoded.ok}
                  className="px-4 py-2 rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:border-brand-400 flex items-center gap-1.5 disabled:opacity-40"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>SVG</span>
                </button>
                <button
                  type="button"
                  onClick={downloadPdfLabel}
                  disabled={!encoded.ok}
                  className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-40"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>PDF</span>
                </button>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};

export default BarcodeGenerator;
