import React, { useState, useRef, useEffect } from 'react';
import { X, Type, PenTool, Upload, Check, Trash2 } from 'lucide-react';

interface SignatureResult {
  dataUrl: string;
  width: number;
  height: number;
  label: string;
}

interface SignatureModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (result: SignatureResult) => void;
}

const SIGNATURE_FONTS = [
  { id: 'script', name: 'Signature Script', css: '"Brush Script MT", "Segoe Script", "Apple Chancery", cursive', style: 'normal', weight: 'normal' },
  { id: 'elegance', name: 'Elegance Serif', css: '"Georgia", "Times New Roman", serif', style: 'italic', weight: 'normal' },
  { id: 'hand', name: 'Handwriting', css: '"Lucida Handwriting", "Segoe Print", cursive', style: 'normal', weight: 'normal' },
  { id: 'classic', name: 'Classic Bold', css: '"Palatino Linotype", "Book Antiqua", Georgia, serif', style: 'italic', weight: 'bold' },
];

const INK_COLORS = [
  { hex: '#0f172a', label: 'Black' },
  { hex: '#1d4ed8', label: 'Blue' },
  { hex: '#dc2626', label: 'Red' },
];

function trimCanvasToPng(canvas: HTMLCanvasElement, padding = 10): SignatureResult | null {
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const { width, height } = canvas;
  const img = ctx.getImageData(0, 0, width, height).data;

  let minX = width, minY = height, maxX = -1, maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const alpha = img[(y * width + x) * 4 + 3];
      if (alpha > 8) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) return null;

  const cropW = maxX - minX + 1 + padding * 2;
  const cropH = maxY - minY + 1 + padding * 2;
  const out = document.createElement('canvas');
  out.width = cropW;
  out.height = cropH;
  const outCtx = out.getContext('2d');
  if (!outCtx) return null;
  outCtx.drawImage(
    canvas,
    minX,
    minY,
    maxX - minX + 1,
    maxY - minY + 1,
    padding,
    padding,
    maxX - minX + 1,
    maxY - minY + 1
  );

  // Normalize default placement width to ~160 PDF points while keeping exact aspect ratio
  const targetWidth = Math.min(200, Math.max(90, Math.round(cropW * 0.55)));
  const targetHeight = Math.max(28, Math.round((cropH / cropW) * targetWidth));

  return {
    dataUrl: out.toDataURL('image/png'),
    width: targetWidth,
    height: targetHeight,
    label: 'Signature',
  };
}

export const SignatureModal: React.FC<SignatureModalProps> = ({ isOpen, onClose, onSave }) => {
  const [tab, setTab] = useState<'type' | 'draw' | 'upload'>('type');
  const [typedText, setTypedText] = useState('');
  const [selectedFontIdx, setSelectedFontIdx] = useState(0);
  const [inkColor, setInkColor] = useState('#0f172a');
  const [strokeWidth, setStrokeWidth] = useState(3);
  const [hasDrawn, setHasDrawn] = useState(false);

  const [uploadedUrl, setUploadedUrl] = useState<string | null>(null);
  const [removeBg, setRemoveBg] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const isDrawingRef = useRef(false);
  const lastPtRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    setHasDrawn(false);
  };

  const getPointerPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getPointerPos(e);
    isDrawingRef.current = true;
    lastPtRef.current = pt;
    const ctx = canvasRef.current?.getContext('2d');
    if (ctx) {
      ctx.fillStyle = inkColor;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, strokeWidth * 0.9, 0, Math.PI * 2);
      ctx.fill();
      setHasDrawn(true);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !lastPtRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!ctx) return;

    const pt = getPointerPos(e);
    const midX = (lastPtRef.current.x + pt.x) / 2;
    const midY = (lastPtRef.current.y + pt.y) / 2;

    ctx.strokeStyle = inkColor;
    ctx.lineWidth = strokeWidth * 1.8;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(lastPtRef.current.x, lastPtRef.current.y);
    ctx.quadraticCurveTo(lastPtRef.current.x, lastPtRef.current.y, midX, midY);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();

    lastPtRef.current = pt;
    setHasDrawn(true);
  };

  const handlePointerUp = () => {
    isDrawingRef.current = false;
    lastPtRef.current = null;
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      if (typeof ev.target?.result === 'string') {
        setUploadedUrl(ev.target.result);
        setErrorMsg(null);
      }
    };
    reader.readAsDataURL(f);
    e.target.value = '';
  };

  const handleSave = () => {
    setErrorMsg(null);

    if (tab === 'type') {
      const text = typedText.trim();
      if (!text) {
        setErrorMsg('Please enter your signature text.');
        return;
      }
      const font = SIGNATURE_FONTS[selectedFontIdx];
      const offscreen = document.createElement('canvas');
      offscreen.width = 900;
      offscreen.height = 240;
      const ctx = offscreen.getContext('2d');
      if (!ctx) return;

      ctx.fillStyle = inkColor;
      ctx.font = `${font.style} ${font.weight} 88px ${font.css}`;
      ctx.textBaseline = 'middle';
      ctx.fillText(text, 30, 120);

      const res = trimCanvasToPng(offscreen, 12);
      if (!res) {
        setErrorMsg('Could not render signature.');
        return;
      }
      onSave({ ...res, label: text });
      onClose();
      return;
    }

    if (tab === 'draw') {
      if (!canvasRef.current || !hasDrawn) {
        setErrorMsg('Please draw your signature on the pad first.');
        return;
      }
      const res = trimCanvasToPng(canvasRef.current, 10);
      if (!res) {
        setErrorMsg('Signature pad is empty.');
        return;
      }
      onSave({ ...res, label: 'Drawn Signature' });
      onClose();
      return;
    }

    if (tab === 'upload') {
      if (!uploadedUrl) {
        setErrorMsg('Please upload a signature image.');
        return;
      }
      const img = new Image();
      img.onload = () => {
        const maxW = 600;
        const scale = img.naturalWidth > maxW ? maxW / img.naturalWidth : 1;
        const w = Math.max(20, Math.round(img.naturalWidth * scale));
        const h = Math.max(20, Math.round(img.naturalHeight * scale));
        const off = document.createElement('canvas');
        off.width = w;
        off.height = h;
        const ctx = off.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, w, h);

        if (removeBg) {
          const imgData = ctx.getImageData(0, 0, w, h);
          const data = imgData.data;
          for (let i = 0; i < data.length; i += 4) {
            if (data[i] > 230 && data[i + 1] > 230 && data[i + 2] > 230) {
              data[i + 3] = 0;
            }
          }
          ctx.putImageData(imgData, 0, 0);
        }

        const res = trimCanvasToPng(off, 8);
        if (res) {
          onSave({ ...res, label: 'Uploaded Signature' });
        } else {
          onSave({ dataUrl: off.toDataURL('image/png'), width: 160, height: Math.round((h / w) * 160), label: 'Uploaded Signature' });
        }
        onClose();
      };
      img.onerror = () => setErrorMsg('Could not decode uploaded image.');
      img.src = uploadedUrl;
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700 w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">Create Signature</h3>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 px-6 pt-2 gap-2">
          {[
            { id: 'type', label: 'Type', icon: Type },
            { id: 'draw', label: 'Draw', icon: PenTool },
            { id: 'upload', label: 'Upload', icon: Upload },
          ].map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => { setTab(t.id as any); setErrorMsg(null); }}
                className={`flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors ${
                  active
                    ? 'border-brand-600 text-brand-600 dark:border-brand-400 dark:text-brand-400'
                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <Icon className="w-4 h-4" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          {errorMsg && (
            <div className="text-sm text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg px-3.5 py-2.5">
              {errorMsg}
            </div>
          )}

          {tab === 'type' && (
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <input
                  type="text"
                  value={typedText}
                  onChange={(e) => setTypedText(e.target.value)}
                  placeholder="Type your name..."
                  autoFocus
                  className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 py-2.5 text-slate-900 dark:text-slate-100 text-sm focus:border-brand-500 outline-none"
                />
                <div className="flex items-center gap-1.5">
                  {INK_COLORS.map((c) => (
                    <button
                      key={c.hex}
                      onClick={() => setInkColor(c.hex)}
                      title={c.label}
                      className={`w-7 h-7 rounded-full border-2 transition-transform ${
                        inkColor === c.hex ? 'border-brand-500 scale-110' : 'border-slate-300 dark:border-slate-600'
                      }`}
                      style={{ backgroundColor: c.hex }}
                    />
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5">
                {SIGNATURE_FONTS.map((f, idx) => {
                  const selected = selectedFontIdx === idx;
                  return (
                    <button
                      key={f.id}
                      onClick={() => setSelectedFontIdx(idx)}
                      className={`flex items-center justify-between px-4 py-3 rounded-xl border text-left transition-all ${
                        selected
                          ? 'border-brand-500 bg-brand-50 dark:bg-brand-950 ring-1 ring-brand-500'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-slate-300 dark:hover:border-slate-600'
                      }`}
                    >
                      <span
                        className="text-3xl leading-none truncate pr-4"
                        style={{
                          fontFamily: f.css,
                          fontStyle: f.style,
                          fontWeight: f.weight as any,
                          color: inkColor,
                        }}
                      >
                        {typedText.trim() || 'Signature Preview'}
                      </span>
                      <span className={`w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 ${selected ? 'bg-brand-500 text-white' : 'border border-slate-300 dark:border-slate-600'}`}>
                        {selected && <Check className="w-3.5 h-3.5" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'draw' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Ink:</span>
                  {INK_COLORS.map((c) => (
                    <button
                      key={c.hex}
                      onClick={() => setInkColor(c.hex)}
                      title={c.label}
                      className={`w-6 h-6 rounded-full border-2 transition-transform ${
                        inkColor === c.hex ? 'border-brand-500 scale-110' : 'border-slate-300 dark:border-slate-600'
                      }`}
                      style={{ backgroundColor: c.hex }}
                    />
                  ))}
                  <div className="h-4 w-px bg-slate-200 dark:bg-slate-700 mx-1" />
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Size:</span>
                  {[2, 3.5, 5].map((w) => (
                    <button
                      key={w}
                      onClick={() => setStrokeWidth(w)}
                      className={`px-2 py-1 rounded text-xs font-semibold ${
                        strokeWidth === w
                          ? 'bg-brand-100 text-brand-700 dark:bg-brand-900 dark:text-brand-200'
                          : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                      }`}
                    >
                      {w === 2 ? 'Thin' : w === 3.5 ? 'Med' : 'Bold'}
                    </button>
                  ))}
                </div>
                <button
                  onClick={clearCanvas}
                  className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-red-600 px-2.5 py-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Clear
                </button>
              </div>

              <div className="relative rounded-xl border border-slate-200 dark:border-slate-700 bg-white overflow-hidden">
                <canvas
                  ref={canvasRef}
                  width={800}
                  height={280}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerLeave={handlePointerUp}
                  className="w-full h-44 touch-none cursor-crosshair block"
                />
                {!hasDrawn && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-slate-300 text-sm font-medium select-none">
                    Draw your signature here
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'upload' && (
            <div className="space-y-4">
              <div
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-6 text-center cursor-pointer hover:border-brand-400 hover:bg-brand-50 dark:hover:bg-brand-950 transition-all"
              >
                {uploadedUrl ? (
                  <img src={uploadedUrl} alt="Signature upload preview" className="max-h-36 mx-auto object-contain" />
                ) : (
                  <div className="flex flex-col items-center gap-2 text-slate-500 dark:text-slate-400">
                    <Upload className="w-8 h-8 text-brand-500" />
                    <span className="text-sm font-semibold">Click to select an image (PNG, JPG)</span>
                  </div>
                )}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={removeBg}
                  onChange={(e) => setRemoveBg(e.target.checked)}
                  className="rounded text-brand-600 focus:ring-brand-500"
                />
                Remove white background (recommended for scanned signatures)
              </label>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 px-6 py-4 bg-slate-50 dark:bg-slate-950/60 border-t border-slate-200 dark:border-slate-800">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            className="px-5 py-2 rounded-xl text-sm font-bold bg-brand-500 hover:bg-brand-600 text-white shadow-sm transition-colors flex items-center gap-2"
          >
            <Check className="w-4 h-4" /> Save Signature
          </button>
        </div>
      </div>
    </div>
  );
};
