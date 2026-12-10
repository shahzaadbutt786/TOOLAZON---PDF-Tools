import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  QrCode,
  Download,
  Copy,
  Check,
  RefreshCw,
  AlertCircle,
  Link as LinkIcon,
  Type as TypeIcon,
} from 'lucide-react';
import {
  emitDocumentCleared,
  emitDocumentDirty,
  emitDocumentDownloaded,
} from '../../contexts/UnsavedChangesContext';
import { ensureCdnLibsForView } from '../../utils/cdnLibs';

type ErrorCorrectionLevel = 'L' | 'M' | 'Q' | 'H';
type ExportFormat = 'png' | 'jpg' | 'svg';

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.max(0, Math.min(r, Math.min(w, h) / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

const GenerateQrCode: React.FC = () => {
  const [content, setContent] = useState<string>('https://toolazon.app');
  const [fgColor, setFgColor] = useState<string>('#0f172a');
  const [bgColor, setBgColor] = useState<string>('#ffffff');
  const [borderColor, setBorderColor] = useState<string>('#0f172a');
  const [borderWidth, setBorderWidth] = useState<number>(18);
  const [cornerRadius, setCornerRadius] = useState<number>(28);
  const [sizePx, setSizePx] = useState<number>(360);
  const [ecLevel, setEcLevel] = useState<ErrorCorrectionLevel>('M');
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<boolean>(false);
  const [libReady, setLibReady] = useState<boolean>(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const matrixRef = useRef<{ size: number; data: Uint8Array | boolean[] } | null>(null);
  const isFirstRenderRef = useRef(true);

  useEffect(() => {
    let active = true;
    ensureCdnLibsForView('generate-qr-code')
      .then(() => {
        if (active) setLibReady(true);
      })
      .catch((err) => {
        if (active) {
          setError(err?.message || 'Failed to load QR Code generator library.');
        }
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (isFirstRenderRef.current) {
      isFirstRenderRef.current = false;
      return;
    }
    if (content.trim()) {
      emitDocumentDirty();
    } else {
      emitDocumentCleared();
    }
  }, [content, fgColor, bgColor, borderColor, borderWidth, cornerRadius, sizePx, ecLevel]);

  useEffect(() => {
    const trimmed = content.trim();
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (!trimmed) {
      matrixRef.current = null;
      setError(null);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        canvas.width = sizePx;
        canvas.height = sizePx;
        ctx.clearRect(0, 0, sizePx, sizePx);
      }
      return;
    }

    if (!libReady) return;

    try {
      const qr = QRCode.create(trimmed, { errorCorrectionLevel: ecLevel });
      const modules = qr.modules;
      const modCount = modules.size;
      const modData = modules.data;
      matrixRef.current = { size: modCount, data: modData };
      setError(null);

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const renderSize = sizePx;
      canvas.width = renderSize * dpr;
      canvas.height = renderSize * dpr;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, renderSize, renderSize);

      const outerR = Math.min(cornerRadius, renderSize / 2);
      const bw = Math.min(borderWidth, Math.floor(renderSize / 6));
      const quietZone = Math.max(12, Math.round(renderSize * 0.05));
      const innerStart = bw;
      const innerSpan = renderSize - bw * 2;
      const innerR = Math.max(0, outerR - bw * 0.6);

      // Thick rounded outer border
      if (bw > 0) {
        drawRoundedRectPath(ctx, 0, 0, renderSize, renderSize, outerR);
        ctx.fillStyle = borderColor;
        ctx.fill();
      }

      // Rounded inner background
      drawRoundedRectPath(ctx, innerStart, innerStart, innerSpan, innerSpan, innerR);
      ctx.fillStyle = bgColor;
      ctx.fill();

      // QR Matrix
      const qrSpan = Math.max(16, innerSpan - quietZone * 2);
      const cellSize = qrSpan / modCount;
      const offsetX = innerStart + quietZone;
      const offsetY = innerStart + quietZone;

      ctx.fillStyle = fgColor;
      for (let row = 0; row < modCount; row++) {
        for (let col = 0; col < modCount; col++) {
          if (modData[row * modCount + col]) {
            const x = offsetX + col * cellSize;
            const y = offsetY + row * cellSize;
            ctx.fillRect(x, y, Math.ceil(cellSize), Math.ceil(cellSize));
          }
        }
      }

      ctx.restore();
    } catch (err: any) {
      matrixRef.current = null;
      setError(err?.message || 'Input text is too long for the selected error correction level.');
    }
  }, [content, fgColor, bgColor, borderColor, borderWidth, cornerRadius, sizePx, ecLevel, libReady]);

  const buildSvgString = (): string | null => {
    const mat = matrixRef.current;
    if (!mat) return null;

    const total = sizePx;
    const outerR = Math.min(cornerRadius, total / 2);
    const bw = Math.min(borderWidth, Math.floor(total / 6));
    const quietZone = Math.max(12, Math.round(total * 0.05));
    const innerStart = bw;
    const innerSpan = total - bw * 2;
    const innerR = Math.max(0, outerR - bw * 0.6);
    const qrSpan = Math.max(16, innerSpan - quietZone * 2);
    const cellSize = qrSpan / mat.size;
    const offset = innerStart + quietZone;

    const rects: string[] = [];
    for (let r = 0; r < mat.size; r++) {
      for (let c = 0; c < mat.size; c++) {
        if (mat.data[r * mat.size + c]) {
          const x = (offset + c * cellSize).toFixed(2);
          const y = (offset + r * cellSize).toFixed(2);
          const w = (cellSize + 0.08).toFixed(2);
          rects.push(`<rect x="${x}" y="${y}" width="${w}" height="${w}" fill="${fgColor}" />`);
        }
      }
    }

    return [
      `<svg xmlns="http://www.w3.org/2000/svg" width="${total}" height="${total}" viewBox="0 0 ${total} ${total}">`,
      bw > 0
        ? `  <rect x="0" y="0" width="${total}" height="${total}" rx="${outerR}" ry="${outerR}" fill="${borderColor}" />`
        : '',
      `  <rect x="${innerStart}" y="${innerStart}" width="${innerSpan}" height="${innerSpan}" rx="${innerR}" ry="${innerR}" fill="${bgColor}" />`,
      `  <g>${rects.join('')}</g>`,
      `</svg>`,
    ]
      .filter(Boolean)
      .join('\n');
  };

  const handleDownload = (format: ExportFormat) => {
    if (!content.trim() || !matrixRef.current) return;

    if (format === 'svg') {
      const svg = buildSvgString();
      if (!svg) return;
      const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'toolazon_qrcode.svg';
      a.click();
      URL.revokeObjectURL(url);
      emitDocumentDownloaded();
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;

    if (format === 'jpg') {
      const jpgCanvas = document.createElement('canvas');
      jpgCanvas.width = canvas.width;
      jpgCanvas.height = canvas.height;
      const jCtx = jpgCanvas.getContext('2d');
      if (!jCtx) return;
      jCtx.fillStyle = '#ffffff';
      jCtx.fillRect(0, 0, jpgCanvas.width, jpgCanvas.height);
      jCtx.drawImage(canvas, 0, 0);
      const dataUrl = jpgCanvas.toDataURL('image/jpeg', 0.96);
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = 'toolazon_qrcode.jpg';
      a.click();
      emitDocumentDownloaded();
      return;
    }

    const pngUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = pngUrl;
    a.download = 'toolazon_qrcode.png';
    a.click();
    emitDocumentDownloaded();
  };

  const handleCopyPng = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !content.trim() || !matrixRef.current) return;

    try {
      const blob: Blob | null = await new Promise((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/png')
      );
      if (!blob) return;
      if (navigator.clipboard && 'ClipboardItem' in window) {
        await navigator.clipboard.write([
          new (window as any).ClipboardItem({ 'image/png': blob }),
        ]);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1800);
      }
    } catch {
      // Clipboard API may be restricted in non-HTTPS contexts
    }
  };

  const handleResetStyle = () => {
    setFgColor('#0f172a');
    setBgColor('#ffffff');
    setBorderColor('#0f172a');
    setBorderWidth(18);
    setCornerRadius(28);
    setSizePx(360);
    setEcLevel('M');
  };

  const hasValidQr = Boolean(content.trim()) && !error;

  return (
    <div className="min-h-[82vh] bg-transparent py-10 px-4 sm:px-6 font-sans transition-colors">
      <div className="max-w-5xl mx-auto">
        {/* Title & Summary */}
        <div className="text-center mb-8">
          <h1 className="text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white tracking-tight mb-2">
            QR Code Generator
          </h1>
          <p className="text-slate-500 dark:text-slate-400 text-base max-w-2xl mx-auto">
            Create crisp QR codes for URLs or plain text with custom rounded borders and export as PNG, JPG, or SVG.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Content & Border Customization */}
          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-6">
            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <label
                  htmlFor="qr-content-input"
                  className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5"
                >
                  <QrCode className="w-3.5 h-3.5 text-brand-500" />
                  <span>URL or Text Content</span>
                </label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setContent('https://')}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-brand-600 dark:hover:text-brand-400 transition-colors"
                  >
                    <LinkIcon className="w-3 h-3" />
                    <span>URL</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setContent('')}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-brand-600 dark:hover:text-brand-400 transition-colors"
                  >
                    <TypeIcon className="w-3 h-3" />
                    <span>Clear</span>
                  </button>
                </div>
              </div>

              <textarea
                id="qr-content-input"
                rows={3}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Enter a website URL (e.g. https://example.com) or any text..."
                data-no-translate="true"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 resize-y"
              />
              <div className="mt-1.5 flex items-center justify-between text-xs text-slate-400 dark:text-slate-500 tabular-nums">
                <span>100% client-side QR rendering</span>
                <span>{content.length} chars</span>
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Border & Corner Settings */}
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Thick Rounded Border &amp; Colors
                </h2>
                <button
                  type="button"
                  onClick={handleResetStyle}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-brand-600 dark:hover:text-brand-400 transition-colors"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Reset style</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5 tabular-nums">
                    <span>Border Thickness</span>
                    <span>{borderWidth} px</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={44}
                    value={borderWidth}
                    onChange={(e) => setBorderWidth(Number(e.target.value))}
                    className="w-full accent-brand-500"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5 tabular-nums">
                    <span>Corner Radius</span>
                    <span>{cornerRadius} px</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={72}
                    value={cornerRadius}
                    onChange={(e) => setCornerRadius(Number(e.target.value))}
                    className="w-full accent-brand-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <label className="flex flex-col gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                  <span>QR Code</span>
                  <div className="flex items-center gap-2 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1.5 bg-slate-50 dark:bg-slate-800">
                    <input
                      type="color"
                      value={fgColor}
                      onChange={(e) => setFgColor(e.target.value)}
                      className="w-6 h-6 rounded border-0 bg-transparent cursor-pointer shrink-0"
                    />
                    <span className="text-[11px] font-mono uppercase text-slate-600 dark:text-slate-300 truncate">
                      {fgColor}
                    </span>
                  </div>
                </label>

                <label className="flex flex-col gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                  <span>Background</span>
                  <div className="flex items-center gap-2 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1.5 bg-slate-50 dark:bg-slate-800">
                    <input
                      type="color"
                      value={bgColor}
                      onChange={(e) => setBgColor(e.target.value)}
                      className="w-6 h-6 rounded border-0 bg-transparent cursor-pointer shrink-0"
                    />
                    <span className="text-[11px] font-mono uppercase text-slate-600 dark:text-slate-300 truncate">
                      {bgColor}
                    </span>
                  </div>
                </label>

                <label className="flex flex-col gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                  <span>Border</span>
                  <div className="flex items-center gap-2 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1.5 bg-slate-50 dark:bg-slate-800">
                    <input
                      type="color"
                      value={borderColor}
                      onChange={(e) => setBorderColor(e.target.value)}
                      className="w-6 h-6 rounded border-0 bg-transparent cursor-pointer shrink-0"
                    />
                    <span className="text-[11px] font-mono uppercase text-slate-600 dark:text-slate-300 truncate">
                      {borderColor}
                    </span>
                  </div>
                </label>
              </div>
            </div>

            {/* Output Size & Error Correction */}
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="qr-size-select"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Export Size
                </label>
                <select
                  id="qr-size-select"
                  value={sizePx}
                  onChange={(e) => setSizePx(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 px-3 py-2 text-xs font-semibold tabular-nums focus:outline-none focus:ring-2 focus:ring-brand-500"
                >
                  <option value={256}>256 × 256 px</option>
                  <option value={360}>360 × 360 px</option>
                  <option value={512}>512 × 512 px</option>
                  <option value={768}>768 × 768 px</option>
                  <option value={1024}>1024 × 1024 px</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Error Correction
                </label>
                <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                  {(['L', 'M', 'Q', 'H'] as ErrorCorrectionLevel[]).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setEcLevel(lvl)}
                      className={`py-1.5 rounded-md text-xs font-bold transition-colors ${
                        ecLevel === lvl
                          ? 'bg-white dark:bg-slate-900 text-brand-600 dark:text-brand-400 shadow-xs'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Live QR Preview & Download Actions */}
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-col items-center">
            <div className="w-full flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-4">
              <span className="font-bold uppercase tracking-wider">Live Preview</span>
              <span className="tabular-nums" data-no-translate="true">
                {sizePx} × {sizePx} px
              </span>
            </div>

            <div className="w-full min-h-[280px] flex items-center justify-center rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 p-6 mb-5">
              {content.trim() ? (
                <canvas
                  ref={canvasRef}
                  aria-label="Generated QR code preview"
                  className={hasValidQr ? 'max-w-[260px] w-full h-auto block drop-shadow-sm' : 'hidden'}
                />
              ) : null}

              {!content.trim() && (
                <div className="text-center py-8 px-4 text-slate-400 dark:text-slate-500">
                  <QrCode className="w-12 h-12 mx-auto mb-2 opacity-60" />
                  <p className="text-xs font-medium">
                    Enter a URL or text on the left to generate your QR code.
                  </p>
                </div>
              )}
            </div>

            <div className="w-full space-y-2.5">
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={!hasValidQr}
                  onClick={() => handleDownload('png')}
                  className="bg-brand-500 hover:bg-brand-600 disabled:opacity-50 text-white font-bold py-2.5 px-3 rounded-xl text-xs flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>PNG</span>
                </button>
                <button
                  type="button"
                  disabled={!hasValidQr}
                  onClick={() => handleDownload('jpg')}
                  className="bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600 disabled:opacity-50 text-white font-bold py-2.5 px-3 rounded-xl text-xs flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>JPG</span>
                </button>
                <button
                  type="button"
                  disabled={!hasValidQr}
                  onClick={() => handleDownload('svg')}
                  className="bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:border-brand-400 disabled:opacity-50 text-slate-700 dark:text-slate-200 font-bold py-2.5 px-3 rounded-xl text-xs flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>SVG</span>
                </button>
              </div>

              <button
                type="button"
                disabled={!hasValidQr}
                onClick={handleCopyPng}
                className="w-full py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center justify-center gap-2 transition-colors"
              >
                {copied ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
                <span>{copied ? 'Copied PNG to Clipboard' : 'Copy QR Image'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default GenerateQrCode;
