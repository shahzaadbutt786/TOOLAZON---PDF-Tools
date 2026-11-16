import React, { useState, useEffect, useRef, useCallback } from 'react';
import QRCode from 'qrcode';
import {
  QrCode,
  Download,
  Copy,
  Check,
  RefreshCw,
  SlidersHorizontal,
  Link2,
  Type,
  Wifi,
  Mail,
  Phone,
  AlertCircle,
  Image as ImageIcon,
  FileCode,
  Trash2,
} from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';

type PayloadMode = 'url-text' | 'wifi' | 'email' | 'phone';
type ErrorCorrectionLevel = 'L' | 'M' | 'Q' | 'H';
type DownloadFormat = 'png' | 'svg' | 'jpg';
type BorderStyle = 'none' | 'thin' | 'medium' | 'thick' | 'extra-thick';

interface QrHistoryItem {
  id: string;
  label: string;
  payload: string;
  dataUrl: string;
  fgColor: string;
  bgColor: string;
  borderStyle: BorderStyle;
  borderColor: string;
  createdAt: string;
}

const COLOR_PRESETS: Array<{ name: string; fg: string; bg: string }> = [
  { name: 'Classic', fg: '#0f172a', bg: '#ffffff' },
  { name: 'Brand Violet', fg: '#6b21a8', bg: '#ffffff' },
  { name: 'Ocean Blue', fg: '#1d4ed8', bg: '#ffffff' },
  { name: 'Emerald', fg: '#047857', bg: '#ffffff' },
  { name: 'Dark Mode', fg: '#ffffff', bg: '#0f172a' },
];

const SIZE_OPTIONS = [256, 512, 1024, 2048];
const MARGIN_OPTIONS = [0, 1, 2, 4];
const BORDER_OPTIONS: Array<{ value: BorderStyle; label: string; ratio: number }> = [
  { value: 'none', label: 'None', ratio: 0 },
  { value: 'thin', label: 'Thin', ratio: 0.018 },
  { value: 'medium', label: 'Medium', ratio: 0.034 },
  { value: 'thick', label: 'Thick', ratio: 0.055 },
  { value: 'extra-thick', label: 'Heavy', ratio: 0.08 },
];

function getBorderPixels(canvasWidth: number, borderStyle: BorderStyle): number {
  const opt = BORDER_OPTIONS.find((b) => b.value === borderStyle);
  if (!opt || opt.ratio === 0) return 0;
  return Math.max(2, Math.round(canvasWidth * opt.ratio));
}

function getBorderRadii(canvasWidth: number, borderPx: number, margin: number) {
  const innerRadius = margin === 0 ? Math.round(canvasWidth * 0.015) : Math.round(canvasWidth * 0.045);
  const outerRadius = borderPx > 0 ? borderPx + innerRadius : 0;
  return { innerRadius, outerRadius };
}

function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.arcTo(x + w, y, x + w, y + radius, radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.arcTo(x + w, y + h, x + w - radius, y + h, radius);
  ctx.lineTo(x + radius, y + h);
  ctx.arcTo(x, y + h, x, y + h - radius, radius);
  ctx.lineTo(x, y + radius);
  ctx.arcTo(x, y, x + radius, y, radius);
  ctx.closePath();
}

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16) || 0,
      parseInt(clean[1] + clean[1], 16) || 0,
      parseInt(clean[2] + clean[2], 16) || 0,
    ];
  }
  return [
    parseInt(clean.slice(0, 2), 16) || 0,
    parseInt(clean.slice(2, 4), 16) || 0,
    parseInt(clean.slice(4, 6), 16) || 0,
  ];
}

function relativeLuminance([r, g, b]: [number, number, number]): number {
  const channel = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function getContrastRatio(hexA: string, hexB: string): number {
  const lumA = relativeLuminance(hexToRgbTuple(hexA));
  const lumB = relativeLuminance(hexToRgbTuple(hexB));
  const brightest = Math.max(lumA, lumB);
  const darkest = Math.min(lumA, lumB);
  return (brightest + 0.05) / (darkest + 0.05);
}

function escapeWifiField(value: string): string {
  return value.replace(/([\\;,:"])/g, '\\$1');
}

const GenerateQrCode: React.FC = () => {
  const { t } = useLanguage();

  // Content Input State
  const [payloadMode, setPayloadMode] = useState<PayloadMode>('url-text');
  const [textInput, setTextInput] = useState('https://toolazon.com');
  const [wifiSsid, setWifiSsid] = useState('');
  const [wifiPassword, setWifiPassword] = useState('');
  const [wifiEncryption, setWifiEncryption] = useState<'WPA' | 'WEP' | 'nopass'>('WPA');
  const [emailAddress, setEmailAddress] = useState('');
  const [emailSubject, setEmailSubject] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');

  // QR Appearance & Encoding Options
  const [size, setSize] = useState<number>(512);
  const [errorLevel, setErrorLevel] = useState<ErrorCorrectionLevel>('M');
  const [margin, setMargin] = useState<number>(2);
  const [fgColor, setFgColor] = useState<string>('#0f172a');
  const [bgColor, setBgColor] = useState<string>('#ffffff');
  const [borderStyle, setBorderStyle] = useState<BorderStyle>('thick');
  const [borderColor, setBorderColor] = useState<string>('#0f172a');
  const [filename, setFilename] = useState<string>('qr-code');

  // Render Output State
  const [qrPngUrl, setQrPngUrl] = useState<string>('');
  const [qrSvgString, setQrSvgString] = useState<string>('');
  const [generationError, setGenerationError] = useState<string | null>(null);
  const [copiedState, setCopiedState] = useState<'idle' | 'copied' | 'error'>('idle');
  const [recentHistory, setRecentHistory] = useState<QrHistoryItem[]>([]);

  const previewCanvasRef = useRef<HTMLCanvasElement>(null);

  const computedPayload = React.useMemo(() => {
    if (payloadMode === 'url-text') {
      return textInput.trim();
    }
    if (payloadMode === 'wifi') {
      const ssid = escapeWifiField(wifiSsid.trim());
      if (!ssid) return '';
      const pass = wifiEncryption === 'nopass' ? '' : escapeWifiField(wifiPassword);
      return `WIFI:T:${wifiEncryption};S:${ssid};P:${pass};;`;
    }
    if (payloadMode === 'email') {
      const addr = emailAddress.trim();
      if (!addr) return '';
      const subject = emailSubject.trim();
      return subject ? `mailto:${addr}?subject=${encodeURIComponent(subject)}` : `mailto:${addr}`;
    }
    const phone = phoneNumber.trim();
    return phone ? `tel:${phone}` : '';
  }, [
    payloadMode,
    textInput,
    wifiSsid,
    wifiPassword,
    wifiEncryption,
    emailAddress,
    emailSubject,
    phoneNumber,
  ]);

  const contrastRatio = React.useMemo(
    () => getContrastRatio(fgColor, bgColor),
    [fgColor, bgColor]
  );
  const hasLowContrast = contrastRatio < 3;

  const renderFramedQrToCanvas = useCallback(
    async (
      targetCanvas: HTMLCanvasElement,
      payload: string,
      targetWidth: number,
      outerCornerFill?: string
    ) => {
      const borderPx = getBorderPixels(targetWidth, borderStyle);
      const innerSize = Math.max(64, targetWidth - borderPx * 2);

      targetCanvas.width = targetWidth;
      targetCanvas.height = targetWidth;
      const ctx = targetCanvas.getContext('2d');
      if (!ctx) return;

      ctx.clearRect(0, 0, targetWidth, targetWidth);
      if (outerCornerFill) {
        ctx.fillStyle = outerCornerFill;
        ctx.fillRect(0, 0, targetWidth, targetWidth);
      }

      const offscreen = document.createElement('canvas');
      await QRCode.toCanvas(offscreen, payload, {
        width: innerSize,
        margin,
        errorCorrectionLevel: errorLevel,
        color: {
          dark: fgColor,
          light: bgColor,
        },
      });

      if (borderPx > 0) {
        const { innerRadius, outerRadius } = getBorderRadii(targetWidth, borderPx, margin);

        // Outer rounded border frame
        traceRoundedRect(ctx, 0, 0, targetWidth, targetWidth, outerRadius);
        ctx.fillStyle = borderColor;
        ctx.fill();

        // Inner rounded QR area
        ctx.save();
        traceRoundedRect(ctx, borderPx, borderPx, innerSize, innerSize, innerRadius);
        ctx.clip();
        ctx.fillStyle = bgColor;
        ctx.fillRect(borderPx, borderPx, innerSize, innerSize);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(offscreen, borderPx, borderPx, innerSize, innerSize);
        ctx.restore();
      } else {
        ctx.fillStyle = bgColor;
        ctx.fillRect(0, 0, targetWidth, targetWidth);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(offscreen, 0, 0, targetWidth, targetWidth);
      }
    },
    [borderStyle, borderColor, bgColor, fgColor, margin, errorLevel]
  );

  // Generate live Canvas, PNG Data URL, and SVG whenever inputs change
  useEffect(() => {
    let cancelled = false;

    if (!computedPayload) {
      setQrPngUrl('');
      setQrSvgString('');
      setGenerationError(null);
      const canvas = previewCanvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        ctx?.clearRect(0, 0, canvas.width, canvas.height);
      }
      return;
    }

    const generateAll = async () => {
      try {
        setGenerationError(null);
        const borderPx = getBorderPixels(size, borderStyle);
        const innerSize = Math.max(64, size - borderPx * 2);

        const exportCanvas = document.createElement('canvas');
        const [, rawSvg] = await Promise.all([
          renderFramedQrToCanvas(exportCanvas, computedPayload, size),
          QRCode.toString(computedPayload, {
            type: 'svg',
            width: innerSize,
            margin,
            errorCorrectionLevel: errorLevel,
            color: {
              dark: fgColor,
              light: bgColor,
            },
          }),
        ]);

        const pngUrl = exportCanvas.toDataURL('image/png');

        let framedSvg = rawSvg;
        if (borderPx > 0) {
          const { innerRadius, outerRadius } = getBorderRadii(size, borderPx, margin);
          const viewBoxMatch = rawSvg.match(/viewBox="([^"]+)"/i);
          const innerViewBox = viewBoxMatch ? viewBoxMatch[1] : `0 0 ${innerSize} ${innerSize}`;
          const innerContent = rawSvg
            .replace(/^<svg[^>]*>/i, '')
            .replace(/<\/svg>\s*$/i, '');
          framedSvg =
            `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">` +
            `<defs><clipPath id="qr-inner-clip"><rect x="${borderPx}" y="${borderPx}" width="${innerSize}" height="${innerSize}" rx="${innerRadius}" ry="${innerRadius}"/></clipPath></defs>` +
            `<rect width="${size}" height="${size}" rx="${outerRadius}" ry="${outerRadius}" fill="${borderColor}"/>` +
            `<g clip-path="url(#qr-inner-clip)"><svg x="${borderPx}" y="${borderPx}" width="${innerSize}" height="${innerSize}" viewBox="${innerViewBox}" shape-rendering="crispEdges">${innerContent}</svg></g>` +
            `</svg>`;
        }

        if (cancelled) return;
        setQrPngUrl(pngUrl);
        setQrSvgString(framedSvg);

        if (previewCanvasRef.current) {
          await renderFramedQrToCanvas(previewCanvasRef.current, computedPayload, 280);
        }
      } catch (err) {
        if (cancelled) return;
        console.error('QR generation failed:', err);
        setQrPngUrl('');
        setQrSvgString('');
        setGenerationError(
          'Text exceeds QR code capacity for the current error correction level. Try shorter text or lower error correction (L).'
        );
      }
    };

    generateAll();

    return () => {
      cancelled = true;
    };
  }, [computedPayload, size, margin, errorLevel, fgColor, bgColor, borderStyle, borderColor, renderFramedQrToCanvas]);

  const recordHistory = useCallback(() => {
    if (!computedPayload || !qrPngUrl) return;
    setRecentHistory((prev) => {
      const alreadySame =
        prev[0]?.payload === computedPayload &&
        prev[0]?.fgColor === fgColor &&
        prev[0]?.bgColor === bgColor &&
        prev[0]?.borderStyle === borderStyle &&
        prev[0]?.borderColor === borderColor;
      if (alreadySame) return prev;
      const entry: QrHistoryItem = {
        id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        label:
          computedPayload.length > 42
            ? `${computedPayload.slice(0, 42)}...`
            : computedPayload,
        payload: computedPayload,
        dataUrl: qrPngUrl,
        fgColor,
        bgColor,
        borderStyle,
        borderColor,
        createdAt: new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        }),
      };
      return [entry, ...prev].slice(0, 6);
    });
  }, [computedPayload, qrPngUrl, fgColor, bgColor, borderStyle, borderColor]);

  const sanitizeDownloadBase = () => {
    const clean = filename.trim().replace(/[\\/:*?"<>|]/g, '') || 'qr-code';
    return clean.replace(/\.(png|jpg|jpeg|svg)$/i, '');
  };

  const handleDownload = async (format: DownloadFormat) => {
    if (!computedPayload || !qrPngUrl) return;
    const baseName = sanitizeDownloadBase();

    if (format === 'png') {
      const link = document.createElement('a');
      link.href = qrPngUrl;
      link.download = `${baseName}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      recordHistory();
      return;
    }

    if (format === 'svg' && qrSvgString) {
      const blob = new Blob([qrSvgString], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${baseName}.svg`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      recordHistory();
      return;
    }

    if (format === 'jpg') {
      const exportCanvas = document.createElement('canvas');
      await renderFramedQrToCanvas(exportCanvas, computedPayload, size, '#ffffff');
      const jpgUrl = exportCanvas.toDataURL('image/jpeg', 0.96);
      const link = document.createElement('a');
      link.href = jpgUrl;
      link.download = `${baseName}.jpg`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      recordHistory();
    }
  };

  const handleCopyImage = async () => {
    if (!qrPngUrl) return;
    try {
      const res = await fetch(qrPngUrl);
      const blob = await res.blob();
      if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        setCopiedState('copied');
        recordHistory();
      } else {
        await navigator.clipboard.writeText(computedPayload);
        setCopiedState('copied');
      }
      setTimeout(() => setCopiedState('idle'), 2000);
    } catch {
      setCopiedState('error');
      setTimeout(() => setCopiedState('idle'), 2200);
    }
  };

  const handleReset = () => {
    setPayloadMode('url-text');
    setTextInput('');
    setWifiSsid('');
    setWifiPassword('');
    setWifiEncryption('WPA');
    setEmailAddress('');
    setEmailSubject('');
    setPhoneNumber('');
    setSize(512);
    setErrorLevel('M');
    setMargin(2);
    setFgColor('#0f172a');
    setBgColor('#ffffff');
    setBorderStyle('thick');
    setBorderColor('#0f172a');
    setFilename('qr-code');
  };

  const loadFromHistory = (item: QrHistoryItem) => {
    setPayloadMode('url-text');
    setTextInput(item.payload);
    setFgColor(item.fgColor);
    setBgColor(item.bgColor);
    setBorderStyle(item.borderStyle);
    setBorderColor(item.borderColor);
  };

  return (
    <div className="min-h-[85vh] bg-transparent py-10 px-4 md:px-6 font-sans transition-colors">
      <div className="max-w-[1200px] mx-auto">
        {/* Page Header */}
        <div className="text-center mb-8">
          <h1 className="text-3xl md:text-4xl font-bold text-gray-900 dark:text-slate-100 mb-2.5 tracking-tight">
            {t('tool.generate-qr-code.title', 'Generate QR Code')}
          </h1>
          <p className="text-gray-500 dark:text-slate-400 text-base md:text-lg max-w-2xl mx-auto">
            {t(
              'tool.generate-qr-code.desc',
              'Create scannable QR codes from any URL or text and download as PNG, JPG, or SVG'
            )}
          </p>
        </div>

        {/* Main Split Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Panel: Content & Styling Controls */}
          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-xl p-6 space-y-6">
            {/* Content Type Tabs */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <span className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-slate-400">
                  QR Content Type
                </span>
                <button
                  type="button"
                  onClick={handleReset}
                  className="text-xs font-semibold text-gray-500 dark:text-slate-400 hover:text-brand-600 dark:hover:text-brand-400 flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 bg-gray-100 dark:bg-slate-800 rounded-lg">
                <button
                  type="button"
                  onClick={() => setPayloadMode('url-text')}
                  className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                    payloadMode === 'url-text'
                      ? 'bg-white dark:bg-slate-900 text-gray-900 dark:text-white shadow-sm'
                      : 'text-gray-600 dark:text-slate-300 hover:text-gray-900 dark:hover:text-white'
                  }`}
                >
                  <Link2 className="w-3.5 h-3.5" />
                  <span>URL / Text</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPayloadMode('wifi')}
                  className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                    payloadMode === 'wifi'
                      ? 'bg-white dark:bg-slate-900 text-gray-900 dark:text-white shadow-sm'
                      : 'text-gray-600 dark:text-slate-300 hover:text-gray-900 dark:hover:text-white'
                  }`}
                >
                  <Wifi className="w-3.5 h-3.5" />
                  <span>Wi-Fi</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPayloadMode('email')}
                  className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                    payloadMode === 'email'
                      ? 'bg-white dark:bg-slate-900 text-gray-900 dark:text-white shadow-sm'
                      : 'text-gray-600 dark:text-slate-300 hover:text-gray-900 dark:hover:text-white'
                  }`}
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>Email</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPayloadMode('phone')}
                  className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                    payloadMode === 'phone'
                      ? 'bg-white dark:bg-slate-900 text-gray-900 dark:text-white shadow-sm'
                      : 'text-gray-600 dark:text-slate-300 hover:text-gray-900 dark:hover:text-white'
                  }`}
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>Phone</span>
                </button>
              </div>
            </div>

            {/* Dynamic Content Form */}
            {payloadMode === 'url-text' && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="qr-url-text-input"
                    className="text-xs font-semibold text-gray-700 dark:text-slate-300 flex items-center gap-1.5"
                  >
                    <Type className="w-3.5 h-3.5 text-brand-500" />
                    <span>Enter URL or Text</span>
                  </label>
                  <div className="flex items-center gap-2 text-xs text-gray-400 dark:text-slate-500 tabular-nums">
                    <span>{textInput.length} chars</span>
                    {textInput && (
                      <button
                        type="button"
                        onClick={() => setTextInput('')}
                        className="text-gray-500 hover:text-red-500 font-medium"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
                <textarea
                  id="qr-url-text-input"
                  rows={4}
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  placeholder="https://example.com or type any text..."
                  className="w-full border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 rounded-lg px-3.5 py-2.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-brand-500 resize-y"
                />
              </div>
            )}

            {payloadMode === 'wifi' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-gray-600 dark:text-slate-400 mb-1">
                    Network Name (SSID)
                  </label>
                  <input
                    type="text"
                    value={wifiSsid}
                    onChange={(e) => setWifiSsid(e.target.value)}
                    placeholder="MyOfficeWiFi"
                    className="w-full border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 dark:text-slate-400 mb-1">
                    Security Type
                  </label>
                  <select
                    value={wifiEncryption}
                    onChange={(e) => setWifiEncryption(e.target.value as 'WPA' | 'WEP' | 'nopass')}
                    className="w-full border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                  >
                    <option value="WPA">WPA / WPA2 / WPA3</option>
                    <option value="WEP">WEP</option>
                    <option value="nopass">None (Open)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 dark:text-slate-400 mb-1">
                    Password
                  </label>
                  <input
                    type="text"
                    value={wifiPassword}
                    onChange={(e) => setWifiPassword(e.target.value)}
                    disabled={wifiEncryption === 'nopass'}
                    placeholder={wifiEncryption === 'nopass' ? 'No password required' : 'Network password'}
                    className="w-full border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 rounded-lg px-3 py-2 text-sm disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                </div>
              </div>
            )}

            {payloadMode === 'email' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-600 dark:text-slate-400 mb-1">
                    Recipient Email
                  </label>
                  <input
                    type="email"
                    value={emailAddress}
                    onChange={(e) => setEmailAddress(e.target.value)}
                    placeholder="hello@example.com"
                    className="w-full border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 dark:text-slate-400 mb-1">
                    Subject (Optional)
                  </label>
                  <input
                    type="text"
                    value={emailSubject}
                    onChange={(e) => setEmailSubject(e.target.value)}
                    placeholder="Document inquiry"
                    className="w-full border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                </div>
              </div>
            )}

            {payloadMode === 'phone' && (
              <div>
                <label className="block text-xs font-medium text-gray-600 dark:text-slate-400 mb-1">
                  Phone Number
                </label>
                <input
                  type="tel"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  placeholder="+1 555 010 9988"
                  className="w-full border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>
            )}

            {/* Styling & Encoding Configuration */}
            <div className="pt-5 border-t border-gray-100 dark:border-slate-800 space-y-5">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-slate-400">
                <SlidersHorizontal className="w-3.5 h-3.5 text-brand-500" />
                <span>Customization &amp; Quality</span>
              </div>

              {/* Resolution & Margin */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-600 dark:text-slate-400 mb-1.5">
                    Image Resolution
                  </label>
                  <select
                    value={size}
                    onChange={(e) => setSize(Number(e.target.value))}
                    className="w-full border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 rounded-lg px-3 py-2 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-brand-500"
                  >
                    {SIZE_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt} × {opt} px
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-600 dark:text-slate-400 mb-1.5">
                    Quiet Zone Margin
                  </label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {MARGIN_OPTIONS.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setMargin(m)}
                        className={`py-2 rounded-lg border text-xs font-semibold tabular-nums transition-colors ${
                          margin === m
                            ? 'border-brand-500 bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300'
                            : 'border-gray-200 dark:border-slate-700 text-gray-700 dark:text-slate-300 hover:border-gray-300 dark:hover:border-slate-600'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Border Thickness */}
              <div>
                <label className="block text-xs font-medium text-gray-600 dark:text-slate-400 mb-1.5">
                  Border Thickness
                </label>
                <div className="grid grid-cols-5 gap-1.5">
                  {BORDER_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setBorderStyle(opt.value)}
                      className={`py-2 px-2 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap ${
                        borderStyle === opt.value
                          ? 'border-brand-500 bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300'
                          : 'border-gray-200 dark:border-slate-700 text-gray-700 dark:text-slate-300 hover:border-gray-300 dark:hover:border-slate-600'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Error Correction Level */}
              <div>
                <label className="block text-xs font-medium text-gray-600 dark:text-slate-400 mb-1.5">
                  Error Correction Level
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {(
                    [
                      { lvl: 'L', label: 'Low (7%)' },
                      { lvl: 'M', label: 'Medium (15%)' },
                      { lvl: 'Q', label: 'Quartile (25%)' },
                      { lvl: 'H', label: 'High (30%)' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.lvl}
                      type="button"
                      onClick={() => setErrorLevel(item.lvl)}
                      className={`px-2 py-2 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap ${
                        errorLevel === item.lvl
                          ? 'border-brand-500 bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300'
                          : 'border-gray-200 dark:border-slate-700 text-gray-700 dark:text-slate-300 hover:border-gray-300 dark:hover:border-slate-600'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Colors */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
                <div>
                  <label className="block text-xs font-medium text-gray-600 dark:text-slate-400 mb-1.5">
                    Foreground Color
                  </label>
                  <div className="flex items-center gap-2 border border-gray-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 bg-white dark:bg-slate-800">
                    <input
                      type="color"
                      value={fgColor}
                      onChange={(e) => setFgColor(e.target.value)}
                      className="w-6 h-6 rounded border-0 bg-transparent cursor-pointer shrink-0"
                      aria-label="Foreground color"
                    />
                    <span className="text-xs font-mono text-gray-700 dark:text-slate-200 uppercase">
                      {fgColor}
                    </span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-600 dark:text-slate-400 mb-1.5">
                    Background Color
                  </label>
                  <div className="flex items-center gap-2 border border-gray-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 bg-white dark:bg-slate-800">
                    <input
                      type="color"
                      value={bgColor}
                      onChange={(e) => setBgColor(e.target.value)}
                      className="w-6 h-6 rounded border-0 bg-transparent cursor-pointer shrink-0"
                      aria-label="Background color"
                    />
                    <span className="text-xs font-mono text-gray-700 dark:text-slate-200 uppercase">
                      {bgColor}
                    </span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-600 dark:text-slate-400 mb-1.5">
                    Border Color
                  </label>
                  <div className="flex items-center gap-2 border border-gray-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 bg-white dark:bg-slate-800">
                    <input
                      type="color"
                      value={borderColor}
                      onChange={(e) => setBorderColor(e.target.value)}
                      disabled={borderStyle === 'none'}
                      className="w-6 h-6 rounded border-0 bg-transparent cursor-pointer shrink-0 disabled:opacity-40"
                      aria-label="Border color"
                    />
                    <span className="text-xs font-mono text-gray-700 dark:text-slate-200 uppercase">
                      {borderColor}
                    </span>
                  </div>
                </div>
              </div>

              {/* Download Filename */}
              <div>
                <label className="block text-xs font-medium text-gray-600 dark:text-slate-400 mb-1.5">
                  Download Filename
                </label>
                <input
                  type="text"
                  value={filename}
                  onChange={(e) => setFilename(e.target.value)}
                  placeholder="qr-code"
                  className="w-full border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-900 dark:text-slate-100 rounded-lg px-3 py-2 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>

              {/* Color Presets */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-gray-500 dark:text-slate-400 mr-1">
                  Color themes:
                </span>
                {COLOR_PRESETS.map((preset) => (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() => {
                      setFgColor(preset.fg);
                      setBgColor(preset.bg);
                      setBorderColor(preset.fg);
                    }}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-medium transition-colors whitespace-nowrap ${
                      fgColor.toLowerCase() === preset.fg.toLowerCase() &&
                      bgColor.toLowerCase() === preset.bg.toLowerCase()
                        ? 'border-brand-500 bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300'
                        : 'border-gray-200 dark:border-slate-700 text-gray-600 dark:text-slate-300 hover:bg-gray-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span
                      className="w-3 h-3 rounded-sm border border-gray-300 dark:border-slate-600 shrink-0"
                      style={{ backgroundColor: preset.fg }}
                    />
                    <span>{preset.name}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right Panel: Live QR Preview & Download Actions */}
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-xl p-6 flex flex-col items-center">
            <div className="w-full flex items-center justify-between pb-3 mb-5 border-b border-gray-100 dark:border-slate-800">
              <span className="text-sm font-bold text-gray-800 dark:text-slate-100 flex items-center gap-2">
                <QrCode className="w-4 h-4 text-brand-500" />
                <span>Live QR Preview</span>
              </span>
              <span className="text-xs text-gray-400 dark:text-slate-500 font-mono tabular-nums">
                {size}×{size} · ECC {errorLevel}
              </span>
            </div>

            {/* QR Canvas Frame */}
            <div className="w-full max-w-[300px] aspect-square rounded-xl border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800/70 flex items-center justify-center p-4 mb-4 overflow-hidden">
              {computedPayload && !generationError ? (
                <canvas
                  ref={previewCanvasRef}
                  aria-label="Generated QR code preview"
                  className="max-w-full max-h-full drop-shadow-sm"
                />
              ) : (
                <div className="text-center px-4">
                  <QrCode className="w-12 h-12 text-gray-300 dark:text-slate-600 mx-auto mb-2" />
                  <p className="text-xs text-gray-500 dark:text-slate-400">
                    {generationError || 'Enter a URL or text on the left to generate your QR code.'}
                  </p>
                </div>
              )}
            </div>

            {hasLowContrast && computedPayload && !generationError && (
              <div className="w-full mb-4 px-3 py-2 rounded-lg bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Low color contrast ({contrastRatio.toFixed(1)}:1). Some cameras may struggle to scan unless foreground and background colors differ clearly.
                </span>
              </div>
            )}

            {/* Primary & Format Download Buttons */}
            <div className="w-full space-y-2.5">
              <button
                type="button"
                onClick={() => handleDownload('png')}
                disabled={!qrPngUrl || Boolean(generationError)}
                className="w-full bg-brand-500 hover:bg-brand-600 disabled:opacity-50 text-white font-bold py-3 px-5 rounded-lg shadow-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                <span>Download PNG</span>
              </button>

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => handleDownload('svg')}
                  disabled={!qrSvgString || Boolean(generationError)}
                  className="py-2.5 px-3 rounded-lg border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-gray-50 dark:hover:bg-slate-700 disabled:opacity-45 text-xs font-semibold text-gray-700 dark:text-slate-200 flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <FileCode className="w-3.5 h-3.5" />
                  <span>SVG</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleDownload('jpg')}
                  disabled={!qrPngUrl || Boolean(generationError)}
                  className="py-2.5 px-3 rounded-lg border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-gray-50 dark:hover:bg-slate-700 disabled:opacity-45 text-xs font-semibold text-gray-700 dark:text-slate-200 flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>JPG</span>
                </button>

                <button
                  type="button"
                  onClick={handleCopyImage}
                  disabled={!qrPngUrl || Boolean(generationError)}
                  className="py-2.5 px-3 rounded-lg border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-gray-50 dark:hover:bg-slate-700 disabled:opacity-45 text-xs font-semibold text-gray-700 dark:text-slate-200 flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  {copiedState === 'copied' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span className="text-emerald-600 dark:text-emerald-400">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {copiedState === 'error' && (
              <p className="text-xs text-amber-600 dark:text-amber-400 mt-2 text-center">
                Clipboard image copy is blocked by browser permissions. Use Download PNG instead.
              </p>
            )}

            {/* Recent Session QR History */}
            {recentHistory.length > 0 && (
              <div className="w-full mt-6 pt-5 border-t border-gray-100 dark:border-slate-800">
                <div className="flex items-center justify-between mb-2.5">
                  <span className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-slate-400">
                    Recent Downloads ({recentHistory.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => setRecentHistory([])}
                    className="text-xs text-gray-400 hover:text-red-500 flex items-center gap-1"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Clear</span>
                  </button>
                </div>
                <ul className="space-y-1.5">
                  {recentHistory.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => loadFromHistory(item)}
                        className="w-full flex items-center gap-2.5 p-2 rounded-lg border border-gray-100 dark:border-slate-800 hover:border-brand-300 dark:hover:border-brand-700 hover:bg-gray-50 dark:hover:bg-slate-800/60 text-left transition-colors"
                      >
                        <img
                          src={item.dataUrl}
                          alt="Saved QR preview"
                          className="w-8 h-8 rounded border border-gray-200 dark:border-slate-700 shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-mono font-medium text-gray-800 dark:text-slate-200 truncate" data-no-translate="true">
                            {item.label}
                          </div>
                          <div className="text-[11px] text-gray-400 dark:text-slate-500 tabular-nums">
                            {item.createdAt}
                          </div>
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default GenerateQrCode;
