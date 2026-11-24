import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  FileUp, ChevronDown, ChevronUp, Check, Loader2, Type, Link as LinkIcon, Image as ImageIcon,
  PenTool, Eraser, Undo, Redo, Trash2, RotateCw, RotateCcw, PlusCircle,
  Download, RefreshCw, X, Square, Circle, Minus, Save, Bold, Italic,
  ZoomIn, ZoomOut, Highlighter, MousePointer2, CheckSquare, Move, Copy, Palette,
  Plus, Hand, Search, ArrowLeft, ArrowRight, Underline, ExternalLink, AlertCircle,
  AlignLeft, AlignCenter, AlignRight, Grid3X3, Magnet, Eye, EyeOff,
  Triangle, Diamond, Pentagon, Hexagon, Star, MessageSquare, ArrowUpRight, MoveHorizontal,
  BringToFront, SendToBack, PaintBucket, Ban
} from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import { PDFDocument, rgb, degrees } from 'pdf-lib';
import { useLanguage } from '../../contexts/LanguageContext';
import { emitDocumentCleared, emitDocumentDirty } from '../../contexts/UnsavedChangesContext';
import {
  ToolType,
  Annotation,
  TextChange,
  PageState,
  SearchMatch,
  PdfTextItem,
  SavedSignature,
  AlignmentTarget,
  SnapGuideResult,
  BoxAlignmentTarget,
  BoxSnapGuideResult,
  BoxShapeType,
  hexToRgb,
  escapeRegExp,
  detectPdfFontStyle,
  sampleCanvasColors,
  measureBaselineOffset,
  measureMaxTextLineWidth,
  hasVisualSeparatorInGap,
  splitWidePdfTextRun,
  wrapTextLinesForPdf,
  normalizeImageForPdf,
  safePdfText,
  createFontResolver,
  addPdfLinkAnnotation,
  computeTextAlignment,
  computeBoxAlignment,
  snapPointToGrid,
  buildBoxShapeSvgPath,
  buildArrowGeometry,
  getNextPageZOrder,
  getPageLayerRanks,
  reorderPageElement,
} from './pdfEditorHelpers';
import { SignatureModal } from './SignatureModal';

const pdfjs = (pdfjsLib as any).default || pdfjsLib;

if (pdfjs && pdfjs.GlobalWorkerOptions) {
  pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@3.11.174/build/pdf.worker.min.js`;
}

const COLOR_PRESETS = [
  '#000000', '#334155', '#64748b', '#ffffff',
  '#dc2626', '#ea580c', '#ca8a04', '#16a34a',
  '#0d9488', '#2563eb', '#4f46e5', '#9333ea',
];

const FILLABLE_SHAPE_TYPES: ReadonlySet<string> = new Set([
  'rect',
  'rounded-rect',
  'circle',
  'triangle',
  'diamond',
  'pentagon',
  'hexagon',
  'star',
  'callout',
]);

const cssFontFamily = (family?: string) => {
  if (!family) return 'Helvetica, Arial, sans-serif';
  if (family.includes('Times')) return '"Times New Roman", Times, Georgia, serif';
  if (family.includes('Courier')) return '"Courier New", Courier, monospace';
  return 'Helvetica, Arial, sans-serif';
};

const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

const getTextAnnBaselineOffsetPt = (
  ann: { fontSize?: number; fontFamily?: string; fontWeight?: string; fontStyle?: string },
  scale: number
) =>
  measureBaselineOffset(
    ann.fontSize || 14,
    cssFontFamily(ann.fontFamily),
    ann.fontWeight || 'normal',
    ann.fontStyle || 'normal',
    1.2
  ) +
  2 / Math.max(0.25, scale);

const getTextAnnLeftOffsetPt = (scale: number) => 4 / Math.max(0.25, scale);

// --- FLOATING TEXT TOOLBAR ---

const FloatingToolbar: React.FC<{
  currentStyle: {
    weight: string;
    style: string;
    decoration: string;
    color: string;
    size: number;
    family: string;
    align?: 'left' | 'center' | 'right';
  };
  onStyleChange: (key: string, val: any) => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onBringToFront?: () => void;
  onSendToBack?: () => void;
  onStartMove?: (e: React.MouseEvent) => void;
  onDone?: () => void;
  isEditing?: boolean;
  isNearTop?: boolean;
}> = ({ currentStyle, onStyleChange, onDelete, onDuplicate, onBringToFront, onSendToBack, onStartMove, onDone, isEditing, isNearTop }) => {
  const [colorOpen, setColorOpen] = useState(false);

  const handleMouseDown = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target.tagName === 'INPUT' || target.tagName === 'SELECT') {
      e.stopPropagation();
      return;
    }
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <div
      className={`absolute ${isNearTop ? 'top-[100%] mt-2' : 'bottom-[100%] mb-2'} left-0 z-[110] flex items-center gap-1 bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-700 p-1.5 min-w-max pointer-events-auto ring-1 ring-black/5`}
      onMouseDown={handleMouseDown}
      onClick={(e) => e.stopPropagation()}
    >
      {onStartMove && (
        <>
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onStartMove(e);
            }}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-grab active:cursor-grabbing"
            title="Drag to move"
          >
            <Move className="w-4 h-4" />
          </button>
          <div className="h-5 w-px bg-slate-200 dark:bg-slate-700 mx-0.5" />
        </>
      )}

      <button
        type="button"
        onClick={() => onStyleChange('weight', currentStyle.weight === 'bold' ? 'normal' : 'bold')}
        className={`p-1.5 rounded-lg transition-colors ${
          currentStyle.weight === 'bold'
            ? 'bg-brand-100 text-brand-700 dark:bg-brand-900 dark:text-brand-200'
            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
        }`}
        title="Bold"
      >
        <Bold className="w-4 h-4" />
      </button>
      <button
        type="button"
        onClick={() => onStyleChange('style', currentStyle.style === 'italic' ? 'normal' : 'italic')}
        className={`p-1.5 rounded-lg transition-colors ${
          currentStyle.style === 'italic'
            ? 'bg-brand-100 text-brand-700 dark:bg-brand-900 dark:text-brand-200'
            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
        }`}
        title="Italic"
      >
        <Italic className="w-4 h-4" />
      </button>
      <button
        type="button"
        onClick={() => onStyleChange('decoration', currentStyle.decoration === 'underline' ? 'none' : 'underline')}
        className={`p-1.5 rounded-lg transition-colors ${
          currentStyle.decoration === 'underline'
            ? 'bg-brand-100 text-brand-700 dark:bg-brand-900 dark:text-brand-200'
            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
        }`}
        title="Underline"
      >
        <Underline className="w-4 h-4" />
      </button>

      <div className="h-5 w-px bg-slate-200 dark:bg-slate-700 mx-1" />

      <div className="flex items-center text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 rounded-lg px-1 py-0.5 border border-slate-200 dark:border-slate-700">
        <button
          type="button"
          onClick={() => onStyleChange('size', Math.max(4, Math.round(currentStyle.size) - 1))}
          className="p-1 hover:bg-white dark:hover:bg-slate-700 rounded transition-colors"
          title="Decrease font size"
        >
          <Minus className="w-3 h-3" />
        </button>
        <input
          type="number"
          value={Math.round(currentStyle.size)}
          min={4}
          max={144}
          onChange={(e) => {
            const v = Number(e.target.value);
            if (!Number.isNaN(v) && v >= 4 && v <= 144) onStyleChange('size', v);
          }}
          className="w-10 text-xs font-bold text-center border-none focus:ring-0 p-0 bg-transparent text-slate-800 dark:text-slate-100"
        />
        <button
          type="button"
          onClick={() => onStyleChange('size', Math.min(144, Math.round(currentStyle.size) + 1))}
          className="p-1 hover:bg-white dark:hover:bg-slate-700 rounded transition-colors"
          title="Increase font size"
        >
          <Plus className="w-3 h-3" />
        </button>
      </div>

      <select
        value={currentStyle.family}
        onChange={(e) => onStyleChange('family', e.target.value)}
        className="text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg focus:ring-0 px-2 py-1.5 max-w-[120px] cursor-pointer"
      >
        <option value="Helvetica">Helvetica</option>
        <option value="Times New Roman">Times Roman</option>
        <option value="Courier New">Courier</option>
      </select>

      <div className="relative">
        <button
          type="button"
          onClick={() => setColorOpen((prev) => !prev)}
          className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1 border border-slate-200 dark:border-slate-700"
          title="Text Color"
        >
          <span
            className="w-4 h-4 rounded-full border border-slate-300 dark:border-slate-600"
            style={{ backgroundColor: currentStyle.color }}
          />
          <ChevronDown className="w-3 h-3 text-slate-400" />
        </button>

        {colorOpen && (
          <div className="absolute top-full left-0 mt-1.5 bg-white dark:bg-slate-900 shadow-2xl border border-slate-200 dark:border-slate-700 p-3 rounded-xl z-[120] w-44">
            <div className="grid grid-cols-4 gap-2 mb-2.5">
              {COLOR_PRESETS.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={`w-7 h-7 rounded-full border transition-transform hover:scale-110 ${
                    currentStyle.color.toLowerCase() === c ? 'ring-2 ring-brand-500 border-white' : 'border-slate-300 dark:border-slate-600'
                  }`}
                  style={{ backgroundColor: c }}
                  onClick={() => {
                    onStyleChange('color', c);
                    setColorOpen(false);
                  }}
                />
              ))}
            </div>
            <label className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300 pt-2 border-t border-slate-100 dark:border-slate-800 cursor-pointer">
              <span>Custom Color</span>
              <input
                type="color"
                value={currentStyle.color.startsWith('#') && currentStyle.color.length === 7 ? currentStyle.color : '#000000'}
                onChange={(e) => onStyleChange('color', e.target.value)}
                className="w-7 h-6 rounded border border-slate-300 cursor-pointer bg-transparent"
              />
            </label>
          </div>
        )}
      </div>

      <div className="h-5 w-px bg-slate-200 dark:bg-slate-700 mx-0.5" />

      <div className="flex items-center">
        <button
          type="button"
          onClick={() => onStyleChange('align', 'left')}
          className={`p-1.5 rounded-lg transition-colors ${
            (currentStyle.align || 'left') === 'left'
              ? 'bg-brand-100 text-brand-700 dark:bg-brand-900 dark:text-brand-200'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
          title="Align Left"
        >
          <AlignLeft className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onStyleChange('align', 'center')}
          className={`p-1.5 rounded-lg transition-colors ${
            currentStyle.align === 'center'
              ? 'bg-brand-100 text-brand-700 dark:bg-brand-900 dark:text-brand-200'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
          title="Align Center"
        >
          <AlignCenter className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onStyleChange('align', 'right')}
          className={`p-1.5 rounded-lg transition-colors ${
            currentStyle.align === 'right'
              ? 'bg-brand-100 text-brand-700 dark:bg-brand-900 dark:text-brand-200'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
          title="Align Right"
        >
          <AlignRight className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="h-5 w-px bg-slate-200 dark:bg-slate-700 mx-0.5" />

      {isEditing && onDone && (
        <button
          type="button"
          onClick={onDone}
          className="p-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900 text-emerald-600 dark:text-emerald-400"
          title="Finish editing (Ctrl+Enter)"
        >
          <Check className="w-4 h-4" />
        </button>
      )}
      {onBringToFront && (
        <button
          type="button"
          onClick={onBringToFront}
          className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400"
          title="Bring to Front"
        >
          <BringToFront className="w-4 h-4" />
        </button>
      )}
      {onSendToBack && (
        <button
          type="button"
          onClick={onSendToBack}
          className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400"
          title="Send to Back"
        >
          <SendToBack className="w-4 h-4" />
        </button>
      )}
      <button
        type="button"
        onClick={onDuplicate}
        className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400"
        title="Duplicate"
      >
        <Copy className="w-4 h-4" />
      </button>
      <button
        type="button"
        onClick={onDelete}
        className="p-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/50 text-red-500"
        title="Delete"
      >
        <Trash2 className="w-4 h-4" />
      </button>
    </div>
  );
};

// --- SIMPLE FLOATING TOOLBAR FOR NON-TEXT ITEMS ---

const ItemActionToolbar: React.FC<{
  ann: Annotation;
  onUpdate: (updates: Partial<Annotation>, recordHistory?: boolean) => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onBringToFront?: () => void;
  onSendToBack?: () => void;
  isNearTop?: boolean;
}> = ({ ann, onUpdate, onDelete, onDuplicate, onBringToFront, onSendToBack, isNearTop }) => {
  const [urlDraft, setUrlDraft] = useState(ann.url || 'https://');
  const [colorOpen, setColorOpen] = useState(false);
  const [fillColorOpen, setFillColorOpen] = useState(false);

  useEffect(() => {
    setUrlDraft(ann.url || 'https://');
  }, [ann.url]);

  const supportsFill = FILLABLE_SHAPE_TYPES.has(ann.type);
  const isNoFill = !ann.fillColor || ann.fillColor === 'transparent';

  const supportsColor =
    supportsFill ||
    ann.type === 'line' ||
    ann.type === 'arrow' ||
    ann.type === 'double-arrow' ||
    ann.type === 'path' ||
    ann.type === 'highlight' ||
    ann.type === 'form-check' ||
    ann.type === 'form-cross' ||
    ann.type === 'form-dot' ||
    ann.type === 'whiteout';

  const supportsStrokeWidth =
    supportsFill ||
    ann.type === 'line' ||
    ann.type === 'arrow' ||
    ann.type === 'double-arrow' ||
    ann.type === 'path';

  return (
    <div
      className={`absolute ${isNearTop ? 'top-[100%] mt-2' : 'bottom-[100%] mb-2'} left-0 z-[110] flex items-center gap-1.5 bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-700 p-1.5 min-w-max pointer-events-auto ring-1 ring-black/5`}
      onMouseDown={(e) => {
        const tag = (e.target as HTMLElement).tagName;
        if (tag !== 'INPUT') e.preventDefault();
        e.stopPropagation();
      }}
      onClick={(e) => e.stopPropagation()}
    >
      {ann.type === 'link' && (
        <div className="flex items-center gap-1.5 px-1">
          <LinkIcon className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400 flex-shrink-0" />
          <input
            type="text"
            value={urlDraft}
            onChange={(e) => {
              setUrlDraft(e.target.value);
              onUpdate({ url: e.target.value }, false);
            }}
            onBlur={() => onUpdate({ url: urlDraft }, true)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') onUpdate({ url: urlDraft }, true);
            }}
            placeholder="https://example.com"
            className="w-52 text-xs px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 focus:border-brand-500 outline-none"
          />
          {urlDraft && (
            <a
              href={/^https?:\/\//i.test(urlDraft) ? urlDraft : `https://${urlDraft}`}
              target="_blank"
              rel="noopener noreferrer"
              className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-brand-600 dark:hover:text-brand-400"
              title="Test link in new tab"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
          <div className="h-5 w-px bg-slate-200 dark:bg-slate-700 mx-0.5" />
        </div>
      )}

      {supportsColor && (
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setFillColorOpen(false);
              setColorOpen((p) => !p);
            }}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1 border border-slate-200 dark:border-slate-700"
            title={supportsFill ? 'Stroke Color' : ann.type === 'whiteout' ? 'Mask Color' : 'Color'}
          >
            <span
              className="w-4 h-4 rounded-full border border-slate-300 dark:border-slate-600"
              style={{ backgroundColor: ann.color || '#000000' }}
            />
            <ChevronDown className="w-3 h-3 text-slate-400" />
          </button>
          {colorOpen && (
            <div className="absolute top-full left-0 mt-1.5 bg-white dark:bg-slate-900 shadow-2xl border border-slate-200 dark:border-slate-700 p-2.5 rounded-xl z-[120] w-44">
              <div className="grid grid-cols-4 gap-1.5 mb-2">
                {COLOR_PRESETS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={`w-7 h-7 rounded-full border transition-transform hover:scale-110 ${
                      (ann.color || '#000000').toLowerCase() === c
                        ? 'ring-2 ring-brand-500 border-white'
                        : 'border-slate-300 dark:border-slate-600'
                    }`}
                    style={{ backgroundColor: c }}
                    onClick={() => {
                      onUpdate({ color: c }, true);
                      setColorOpen(false);
                    }}
                  />
                ))}
              </div>
              <label className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300 pt-2 border-t border-slate-100 dark:border-slate-800 cursor-pointer">
                <span>Custom</span>
                <input
                  type="color"
                  value={ann.color && ann.color.startsWith('#') && ann.color.length === 7 ? ann.color : '#000000'}
                  onChange={(e) => onUpdate({ color: e.target.value }, true)}
                  className="w-7 h-6 rounded border border-slate-300 cursor-pointer bg-transparent"
                />
              </label>
            </div>
          )}
        </div>
      )}

      {supportsFill && (
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setColorOpen(false);
              setFillColorOpen((p) => !p);
            }}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1 border border-slate-200 dark:border-slate-700"
            title={isNoFill ? 'Fill: No Fill' : `Fill Color: ${ann.fillColor}`}
          >
            <PaintBucket className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
            {isNoFill ? (
              <span className="relative w-4 h-4 rounded-full border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 overflow-hidden flex items-center justify-center">
                <span className="w-5 h-0.5 bg-red-500 -rotate-45 block" />
              </span>
            ) : (
              <span
                className="w-4 h-4 rounded-full border border-slate-300 dark:border-slate-600"
                style={{ backgroundColor: ann.fillColor }}
              />
            )}
            <ChevronDown className="w-3 h-3 text-slate-400" />
          </button>
          {fillColorOpen && (
            <div className="absolute top-full left-0 mt-1.5 bg-white dark:bg-slate-900 shadow-2xl border border-slate-200 dark:border-slate-700 p-2.5 rounded-xl z-[120] w-44 space-y-2">
              <button
                type="button"
                onClick={() => {
                  onUpdate({ fillColor: 'transparent' }, true);
                  setFillColorOpen(false);
                }}
                className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                  isNoFill
                    ? 'bg-brand-50 text-brand-700 border-brand-300 dark:bg-brand-950 dark:text-brand-200 dark:border-brand-700'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                }`}
              >
                <Ban className="w-3.5 h-3.5 text-red-500" />
                <span>No Fill</span>
              </button>
              <div className="grid grid-cols-4 gap-1.5">
                {COLOR_PRESETS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={`w-7 h-7 rounded-full border transition-transform hover:scale-110 ${
                      !isNoFill && ann.fillColor?.toLowerCase() === c
                        ? 'ring-2 ring-brand-500 border-white'
                        : 'border-slate-300 dark:border-slate-600'
                    }`}
                    style={{ backgroundColor: c }}
                    onClick={() => {
                      onUpdate({ fillColor: c }, true);
                      setFillColorOpen(false);
                    }}
                  />
                ))}
              </div>
              <label className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300 pt-2 border-t border-slate-100 dark:border-slate-800 cursor-pointer">
                <span>Custom Fill</span>
                <input
                  type="color"
                  value={!isNoFill && ann.fillColor?.startsWith('#') && ann.fillColor.length === 7 ? ann.fillColor : '#bae6fd'}
                  onChange={(e) => onUpdate({ fillColor: e.target.value }, true)}
                  className="w-7 h-6 rounded border border-slate-300 cursor-pointer bg-transparent"
                />
              </label>
            </div>
          )}
        </div>
      )}

      {supportsStrokeWidth && (
        <div className="flex items-center bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-1 py-0.5">
          <button
            type="button"
            onClick={() => onUpdate({ strokeWidth: Math.max(1, (ann.strokeWidth || 2) - 1) }, true)}
            className="p-1 text-slate-500 hover:text-slate-800 dark:hover:text-white"
          >
            <Minus className="w-3 h-3" />
          </button>
          <span className="text-xs font-bold px-1.5 text-slate-700 dark:text-slate-200">{ann.strokeWidth || 2}px</span>
          <button
            type="button"
            onClick={() => onUpdate({ strokeWidth: Math.min(20, (ann.strokeWidth || 2) + 1) }, true)}
            className="p-1 text-slate-500 hover:text-slate-800 dark:hover:text-white"
          >
            <Plus className="w-3 h-3" />
          </button>
        </div>
      )}

      {onBringToFront && (
        <button
          type="button"
          onClick={onBringToFront}
          className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400"
          title="Bring to Front"
        >
          <BringToFront className="w-4 h-4" />
        </button>
      )}
      {onSendToBack && (
        <button
          type="button"
          onClick={onSendToBack}
          className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400"
          title="Send to Back"
        >
          <SendToBack className="w-4 h-4" />
        </button>
      )}
      <button
        type="button"
        onClick={onDuplicate}
        className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400"
        title="Duplicate"
      >
        <Copy className="w-4 h-4" />
      </button>
      <button
        type="button"
        onClick={onDelete}
        className="p-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/50 text-red-500"
        title="Delete"
      >
        <Trash2 className="w-4 h-4" />
      </button>
    </div>
  );
};

// --- EDITABLE PDF TEXT ITEM ---

const EditableTextItem: React.FC<{
  change: TextChange;
  scale: number;
  pageRotation: number;
  pageWidth: number;
  onSave: (val: Partial<TextChange>, recordHistory?: boolean) => void;
  onRemove: () => void;
  onDuplicate: () => void;
  onBringToFront: () => void;
  onSendToBack: () => void;
  layerZIndex: number;
  isSelected: boolean;
  onSelect: () => void;
  onDragComplete?: () => void;
  onSnapMove?: (
    candidateVx: number,
    candidateVy: number,
    bypassSnap: boolean,
    excludeId: string
  ) => { viewportX: number; viewportY: number };
  onSnapEnd?: () => void;
}> = ({
  change,
  scale,
  pageRotation,
  pageWidth,
  onSave,
  onRemove,
  onDuplicate,
  onBringToFront,
  onSendToBack,
  layerZIndex,
  isSelected,
  onSelect,
  onDragComplete,
  onSnapMove,
  onSnapEnd,
}) => {
  const [isEditing, setIsEditing] = useState(Boolean(change.isNew));
  const [val, setVal] = useState(change.newText);
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef<{
    mouseX: number;
    mouseY: number;
    origVx: number;
    origVy: number;
    origPdfX: number;
    origPdfY: number;
    moved: boolean;
    lastCoords: { viewportX: number; viewportY: number; x: number; y: number };
  } | null>(null);
  const justDraggedRef = useRef(false);
  const onSaveRef = useRef(onSave);
  onSaveRef.current = onSave;
  const valRef = useRef(val);
  valRef.current = val;
  const onDragCompleteRef = useRef(onDragComplete);
  onDragCompleteRef.current = onDragComplete;
  const onSnapMoveRef = useRef(onSnapMove);
  onSnapMoveRef.current = onSnapMove;
  const onSnapEndRef = useRef(onSnapEnd);
  onSnapEndRef.current = onSnapEnd;

  const inputRef = useRef<HTMLTextAreaElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setVal(change.newText);
  }, [change.newText]);

  useEffect(() => {
    if (change.isNew) {
      setIsEditing(true);
    }
  }, [change.isNew]);

  const styleState = {
    weight: change.fontWeight || 'normal',
    style: change.fontStyle || 'normal',
    decoration: change.textDecoration || 'none',
    color: change.color || '#000000',
    size: change.fontSize || 12,
    family: change.fontFamily || 'Helvetica',
    align: (change.textAlign || 'left') as 'left' | 'center' | 'right',
  };

  const adjustHeight = useCallback(() => {
    const el = inputRef.current;
    if (el) {
      el.style.height = 'auto';
      el.style.height = `${el.scrollHeight}px`;
    }
  }, []);

  useEffect(() => {
    if (isEditing && inputRef.current) {
      adjustHeight();
      inputRef.current.focus();
      inputRef.current.selectionStart = inputRef.current.value.length;
      inputRef.current.selectionEnd = inputRef.current.value.length;
    }
  }, [isEditing, adjustHeight]);

  useEffect(() => {
    if (isEditing) {
      requestAnimationFrame(adjustHeight);
    }
  }, [isEditing, val, change.boxWidth, styleState.size, styleState.family, styleState.weight, styleState.style, scale, adjustHeight]);

  const isModifiedFromOriginal = useCallback(
    (candidateText: string) =>
      candidateText !== change.originalText ||
      change.fontWeight !== change.origFontWeight ||
      change.fontStyle !== change.origFontStyle ||
      change.color.toLowerCase() !== change.origColor.toLowerCase() ||
      Math.abs(change.fontSize - change.origFontSize) > 0.2 ||
      change.fontFamily !== change.origFontFamily ||
      change.textDecoration !== 'none' ||
      (change.textAlign && change.textAlign !== 'left') ||
      change.boxWidth !== undefined ||
      Math.abs(change.viewportX - change.origViewportX) > 0.5 ||
      Math.abs(change.viewportY - change.origViewportY) > 0.5,
    [change]
  );

  const commitEdit = useCallback(() => {
    setIsEditing(false);
    if (!isModifiedFromOriginal(val)) {
      // Remove temporary overlay cleanly so original canvas text shows without doubling
      onRemove();
      return;
    }
    if (val !== change.newText || change.isNew) {
      onSave({ newText: val, isNew: false }, true);
    }
  }, [val, change.newText, change.isNew, isModifiedFromOriginal, onRemove, onSave]);

  useEffect(() => {
    if (!isSelected && isEditing) {
      commitEdit();
    }
  }, [isSelected, isEditing, commitEdit]);

  useEffect(() => {
    if (!isEditing) return;
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        (containerRef.current && containerRef.current.contains(target)) ||
        (toolbarRef.current && toolbarRef.current.contains(target))
      ) {
        return;
      }
      commitEdit();
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isEditing, commitEdit]);

  useEffect(() => {
    if (!isEditing) return;
    const handleFlushEdit = () => {
      if (valRef.current !== change.newText || change.isNew) {
        onSaveRef.current({ newText: valRef.current, isNew: false }, false);
      }
      setIsEditing(false);
    };
    window.addEventListener('toolazon:commit-text-edit', handleFlushEdit);
    return () => window.removeEventListener('toolazon:commit-text-edit', handleFlushEdit);
  }, [isEditing, change.newText, change.isNew]);

  // Handle drag-to-move for existing text block
  useEffect(() => {
    if (!isDragging || !dragStartRef.current) return;
    const start = dragStartRef.current;

    const computeCoords = (clientX: number, clientY: number, shiftKey: boolean) => {
      const dx = (clientX - start.mouseX) / scale;
      const dy = (clientY - start.mouseY) / scale;

      const rawVx = start.origVx + dx;
      const rawVy = start.origVy + dy;
      const snapped = onSnapMoveRef.current
        ? onSnapMoveRef.current(rawVx, rawVy, shiftKey, change.id)
        : { viewportX: rawVx, viewportY: rawVy };

      const snappedDx = snapped.viewportX - start.origVx;
      const snappedDy = snapped.viewportY - start.origVy;

      let pdfDx = snappedDx;
      let pdfDy = -snappedDy;
      const normRot = ((pageRotation % 360) + 360) % 360;
      if (normRot === 90) {
        pdfDx = -snappedDy;
        pdfDy = -snappedDx;
      } else if (normRot === 180) {
        pdfDx = -snappedDx;
        pdfDy = snappedDy;
      } else if (normRot === 270) {
        pdfDx = snappedDy;
        pdfDy = snappedDx;
      }

      return {
        viewportX: snapped.viewportX,
        viewportY: snapped.viewportY,
        x: start.origPdfX + pdfDx,
        y: start.origPdfY + pdfDy,
      };
    };

    const handleMove = (e: MouseEvent) => {
      if (Math.hypot(e.clientX - start.mouseX, e.clientY - start.mouseY) > 2) {
        start.moved = true;
      }
      if (!start.moved) return;
      const coords = computeCoords(e.clientX, e.clientY, e.shiftKey);
      start.lastCoords = coords;
      onSaveRef.current(
        {
          newText: valRef.current,
          isNew: false,
          ...coords,
        },
        false
      );
    };

    const handleUp = (e: MouseEvent) => {
      const moved = start.moved;
      const finalCoords = moved ? computeCoords(e.clientX, e.clientY, e.shiftKey) : start.lastCoords;
      setIsDragging(false);
      dragStartRef.current = null;
      onSnapEndRef.current?.();
      if (moved) {
        justDraggedRef.current = true;
        onDragCompleteRef.current?.();
        onSaveRef.current(
          {
            newText: valRef.current,
            isNew: false,
            ...finalCoords,
          },
          true
        );
        setTimeout(() => {
          justDraggedRef.current = false;
        }, 80);
      }
    };

    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseup', handleUp);
    return () => {
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mouseup', handleUp);
    };
  }, [isDragging, scale, pageRotation]);

  const handleStartMove = (e: React.MouseEvent) => {
    setIsDragging(true);
    dragStartRef.current = {
      mouseX: e.clientX,
      mouseY: e.clientY,
      origVx: change.viewportX,
      origVy: change.viewportY,
      origPdfX: change.x,
      origPdfY: change.y,
      moved: false,
      lastCoords: {
        viewportX: change.viewportX,
        viewportY: change.viewportY,
        x: change.x,
        y: change.y,
      },
    };
  };

  const handleStartWidthResize = (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    onSelect();
    const startX = e.clientX;
    const currentWidthUnscaled =
      change.boxWidth ||
      Math.max(
        change.width,
        measureMaxTextLineWidth(
          isEditing ? val : change.newText,
          styleState.size,
          cssFontFamily(styleState.family),
          styleState.weight,
          styleState.style
        ) + 8
      );
    let moved = false;
    let finalW = currentWidthUnscaled;

    const onMove = (ev: MouseEvent) => {
      const dx = (ev.clientX - startX) / scale;
      if (Math.abs(ev.clientX - startX) > 2) moved = true;
      finalW = Math.max(24, Math.min(pageWidth - change.viewportX - 4, Math.round((currentWidthUnscaled + dx) * 10) / 10));
      onSaveRef.current({ newText: valRef.current, isNew: false, boxWidth: finalW }, false);
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      if (moved) {
        onDragCompleteRef.current?.();
        onSaveRef.current({ newText: valRef.current, isNew: false, boxWidth: finalW }, true);
      }
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handleStyleChange = (key: string, value: any) => {
    const updates: Partial<TextChange> = { newText: val, isNew: false };
    if (key === 'weight') updates.fontWeight = value;
    if (key === 'style') updates.fontStyle = value;
    if (key === 'decoration') updates.textDecoration = value;
    if (key === 'color') updates.color = value;
    if (key === 'size') updates.fontSize = value;
    if (key === 'family') updates.fontFamily = value;
    if (key === 'align') updates.textAlign = value;
    onSave(updates, true);
  };

  const handleDelete = () => {
    setIsEditing(false);
    onSave({ newText: '', isNew: false }, true);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    e.stopPropagation();
    if (e.key === 'Escape') {
      commitEdit();
      return;
    }
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      commitEdit();
      return;
    }
    if (e.metaKey || e.ctrlKey) {
      const k = e.key.toLowerCase();
      if (k === 'b') {
        e.preventDefault();
        handleStyleChange('weight', styleState.weight === 'bold' ? 'normal' : 'bold');
      } else if (k === 'i') {
        e.preventDefault();
        handleStyleChange('style', styleState.style === 'italic' ? 'normal' : 'italic');
      } else if (k === 'u') {
        e.preventDefault();
        handleStyleChange('decoration', styleState.decoration === 'underline' ? 'none' : 'underline');
      }
    }
  };

  const origBaselineOffset = measureBaselineOffset(
    change.origFontSize * scale,
    cssFontFamily(change.origFontFamily),
    change.origFontWeight,
    change.origFontStyle,
    1.18
  );
  const liveBaselineOffset = measureBaselineOffset(
    styleState.size * scale,
    cssFontFamily(styleState.family),
    styleState.weight,
    styleState.style,
    1.18
  );

  // Tight mask covering original PDF glyph run without spilling over neighboring table borders
  const origLeft = change.origViewportX * scale - 0.5;
  const origTop = change.origViewportY * scale - origBaselineOffset - 0.5;
  const origMaskW = Math.max(10, change.origWidth * scale + 2);
  const origMaskH = Math.max(12, change.origFontSize * 1.24 * scale);

  // Rendered text box aligned pixel-for-pixel at PDF baseline
  const left = change.viewportX * scale;
  const top = change.viewportY * scale - liveBaselineOffset;
  const isNearTop = top < 70;
  const isDeleted = change.newText === '';
  const isMoved =
    Math.abs(change.viewportX - change.origViewportX) > 2 ||
    Math.abs(change.viewportY - change.origViewportY) > 2;

  // Match textarea and committed preview box widths identically so wrapped lines never collapse into 1 line
  const activeText = isEditing ? val : change.newText;
  const measuredLineWidthPx = measureMaxTextLineWidth(
    activeText,
    styleState.size * scale,
    cssFontFamily(styleState.family),
    styleState.weight,
    styleState.style
  );
  const maxAllowedPx = Math.max(40, (pageWidth - change.viewportX - 8) * scale);
  const computedBoxWidthPx = change.boxWidth
    ? Math.max(24, change.boxWidth * scale)
    : Math.min(
        maxAllowedPx,
        Math.max(
          Math.max(24, change.width * scale),
          Math.ceil(measuredLineWidthPx + (isEditing ? 10 : 4))
        )
      );

  const cssStyle: React.CSSProperties = {
    fontSize: `${styleState.size * scale}px`,
    fontFamily: cssFontFamily(styleState.family),
    fontWeight: styleState.weight,
    fontStyle: styleState.style,
    textDecoration: styleState.decoration,
    textAlign: styleState.align,
    color: styleState.color,
    lineHeight: 1.18,
    whiteSpace: 'pre-wrap',
    overflowWrap: 'break-word',
    wordBreak: 'normal',
    cursor: isEditing ? 'text' : 'move',
    outline: 'none',
    border: 'none',
    padding: 0,
    margin: 0,
    boxSizing: 'border-box',
    width: `${computedBoxWidthPx}px`,
  };

  return (
    <>
      {/* Solid local-background mask completely hiding the canvas copy underneath */}
      <div
        style={{
          position: 'absolute',
          left: origLeft,
          top: origTop,
          width: origMaskW,
          height: origMaskH,
          backgroundColor: change.bgColor || '#ffffff',
          pointerEvents: 'none',
          zIndex: 15,
        }}
      />

      {!isDeleted && (isSelected || isEditing) && (
        <div
          ref={toolbarRef}
          style={{
            position: 'absolute',
            left,
            top,
            width: `${computedBoxWidthPx}px`,
            height: containerRef.current?.offsetHeight || Math.ceil(styleState.size * 1.18 * scale),
            pointerEvents: 'none',
            zIndex: 1100,
          }}
        >
          <FloatingToolbar
            currentStyle={styleState}
            onStyleChange={handleStyleChange}
            onDelete={handleDelete}
            onDuplicate={() => {
              if (isEditing && val !== change.newText) {
                onSave({ newText: val, isNew: false }, false);
              }
              setIsEditing(false);
              onDuplicate();
            }}
            onBringToFront={onBringToFront}
            onSendToBack={onSendToBack}
            onStartMove={handleStartMove}
            onDone={commitEdit}
            isEditing={isEditing}
            isNearTop={isNearTop}
          />
          <div
            onMouseDown={handleStartWidthResize}
            onDoubleClick={(e) => {
              e.stopPropagation();
              onSave({ newText: val, isNew: false, boxWidth: undefined }, true);
            }}
            onClick={(e) => e.stopPropagation()}
            title="Drag to wrap cell width (double-click to auto-fit)"
            className="pointer-events-auto absolute -right-1.5 top-0 bottom-0 w-3 cursor-ew-resize flex items-center justify-center group/resize"
          >
            <div className="w-1 h-4 rounded-full bg-brand-500 opacity-75 group-hover/resize:opacity-100" />
          </div>
        </div>
      )}

      {!isDeleted && (
        <div
          ref={containerRef}
          onMouseDown={(e) => {
            e.stopPropagation();
            if (!isEditing && e.button === 0) {
              onSelect();
              handleStartMove(e);
            }
          }}
          onClick={(e) => {
            e.stopPropagation();
            if (justDraggedRef.current) return;
            onSelect();
            if (!isEditing) setIsEditing(true);
          }}
          className={`absolute pointer-events-auto rounded-sm ${
            isSelected || isEditing
              ? 'ring-2 ring-brand-500'
              : 'hover:ring-1 hover:ring-brand-400'
          }`}
          style={{
            left,
            top,
            width: `${computedBoxWidthPx}px`,
            minHeight: styleState.size * 1.18 * scale + 'px',
            backgroundColor: isMoved ? 'transparent' : change.bgColor || '#ffffff',
            zIndex: isEditing ? 1000 : layerZIndex,
          }}
        >
          {isEditing ? (
            <textarea
              ref={inputRef}
              value={val}
              onChange={(e) => {
                setVal(e.target.value);
                requestAnimationFrame(adjustHeight);
              }}
              onKeyDown={handleKeyDown}
              style={{
                ...cssStyle,
                minHeight: `${styleState.size * 1.18 * scale}px`,
                background: isMoved ? 'rgba(255,255,255,0.92)' : change.bgColor || '#ffffff',
                overflow: 'hidden',
                resize: 'none',
                display: 'block',
              }}
              className="select-text"
            />
          ) : (
            <div style={cssStyle} className="select-none">
              {change.newText}
            </div>
          )}
        </div>
      )}
    </>
  );
};

// --- ANNOTATION ITEM WITH RESIZE HANDLES & CONTROLS ---

const AnnotationItem: React.FC<{
  ann: Annotation;
  isSelected: boolean;
  onSelect: () => void;
  scale: number;
  pageWidth: number;
  onUpdate: (updates: Partial<Annotation>, recordHistory?: boolean) => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onBringToFront: () => void;
  onSendToBack: () => void;
  layerZIndex: number;
  onDragComplete?: () => void;
  onSnapTextDrag?: (
    candidateX: number,
    candidateY: number,
    bypassSnap: boolean,
    ann: Annotation
  ) => { x: number; y: number };
  onSnapTextDragEnd?: () => void;
  onSnapBoxDrag?: (
    candidateX: number,
    candidateY: number,
    width: number,
    height: number,
    bypassSnap: boolean,
    ann: Annotation
  ) => { x: number; y: number };
  onSnapBoxResize?: (
    rect: { x: number; y: number; width: number; height: number },
    corner: 'nw' | 'ne' | 'sw' | 'se',
    bypassSnap: boolean,
    ann: Annotation
  ) => { x: number; y: number; width: number; height: number };
  onSnapBoxDragEnd?: () => void;
}> = ({
  ann,
  isSelected,
  onSelect,
  scale,
  pageWidth,
  onUpdate,
  onDelete,
  onDuplicate,
  onBringToFront,
  onSendToBack,
  layerZIndex,
  onDragComplete,
  onSnapTextDrag,
  onSnapTextDragEnd,
  onSnapBoxDrag,
  onSnapBoxResize,
  onSnapBoxDragEnd,
}) => {
  const [isEditing, setIsEditing] = useState(Boolean(ann.isNew));
  const [val, setVal] = useState(ann.content || '');
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const onUpdateRef = useRef(onUpdate);
  onUpdateRef.current = onUpdate;
  const onDragCompleteRef = useRef(onDragComplete);
  onDragCompleteRef.current = onDragComplete;
  const onSnapTextDragRef = useRef(onSnapTextDrag);
  onSnapTextDragRef.current = onSnapTextDrag;
  const onSnapTextDragEndRef = useRef(onSnapTextDragEnd);
  onSnapTextDragEndRef.current = onSnapTextDragEnd;
  const onSnapBoxDragRef = useRef(onSnapBoxDrag);
  onSnapBoxDragRef.current = onSnapBoxDrag;
  const onSnapBoxResizeRef = useRef(onSnapBoxResize);
  onSnapBoxResizeRef.current = onSnapBoxResize;
  const onSnapBoxDragEndRef = useRef(onSnapBoxDragEnd);
  onSnapBoxDragEndRef.current = onSnapBoxDragEnd;

  const dragRef = useRef<{ mouseX: number; mouseY: number; origX: number; origY: number; moved: boolean } | null>(null);
  const resizeRef = useRef<{
    corner: 'nw' | 'ne' | 'sw' | 'se';
    mouseX: number;
    mouseY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
    moved: boolean;
  } | null>(null);

  useEffect(() => {
    setVal(ann.content || '');
  }, [ann.content]);

  useEffect(() => {
    if (isEditing && textareaRef.current) {
      const el = textareaRef.current;
      requestAnimationFrame(() => {
        el.focus();
        el.selectionStart = el.value.length;
        el.selectionEnd = el.value.length;
        el.style.height = 'auto';
        el.style.height = `${el.scrollHeight}px`;
      });
    }
  }, [isEditing]);

  const commitTextEdit = useCallback(() => {
    setIsEditing(false);
    if (!val.trim()) {
      onDelete();
    } else if (val !== ann.content || ann.isNew) {
      onUpdate({ content: val, isNew: false }, true);
    }
  }, [val, ann.content, ann.isNew, onDelete, onUpdate]);

  useEffect(() => {
    if (!isSelected && isEditing) {
      commitTextEdit();
    }
  }, [isSelected, isEditing, commitTextEdit]);

  useEffect(() => {
    if (!isEditing) return;
    const onOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        (containerRef.current && containerRef.current.contains(target)) ||
        (toolbarRef.current && toolbarRef.current.contains(target))
      ) {
        return;
      }
      commitTextEdit();
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [isEditing, commitTextEdit]);

  useEffect(() => {
    if (!isEditing || ann.type !== 'text') return;
    const handleFlushEdit = () => {
      if (val.trim() && (val !== ann.content || ann.isNew)) {
        onUpdateRef.current({ content: val, isNew: false }, false);
      }
      setIsEditing(false);
    };
    window.addEventListener('toolazon:commit-text-edit', handleFlushEdit);
    return () => window.removeEventListener('toolazon:commit-text-edit', handleFlushEdit);
  }, [isEditing, ann.type, ann.content, ann.isNew, val]);

  // Global mouse listeners for dragging & resizing
  const startDrag = (e: React.MouseEvent, forceMove = false) => {
    if ((!forceMove && isEditing) || e.button !== 0) return;
    e.stopPropagation();
    onSelect();
    dragRef.current = { mouseX: e.clientX, mouseY: e.clientY, origX: ann.x, origY: ann.y, moved: false };

    const computePos = (ev: MouseEvent) => {
      if (!dragRef.current) return { x: ann.x, y: ann.y };
      const dx = (ev.clientX - dragRef.current.mouseX) / scale;
      const dy = (ev.clientY - dragRef.current.mouseY) / scale;
      const rawX = Math.max(0, Math.round((dragRef.current.origX + dx) * 10) / 10);
      const rawY = Math.max(0, Math.round((dragRef.current.origY + dy) * 10) / 10);
      if (ann.type === 'text' && onSnapTextDragRef.current) {
        return onSnapTextDragRef.current(rawX, rawY, ev.shiftKey, ann);
      }
      if (ann.type !== 'text' && onSnapBoxDragRef.current) {
        return onSnapBoxDragRef.current(rawX, rawY, ann.width || 24, ann.height || 24, ev.shiftKey, ann);
      }
      return { x: rawX, y: rawY };
    };

    const onMove = (ev: MouseEvent) => {
      if (!dragRef.current) return;
      if (Math.hypot(ev.clientX - dragRef.current.mouseX, ev.clientY - dragRef.current.mouseY) > 2) {
        dragRef.current.moved = true;
      }
      if (!dragRef.current.moved) return;
      onUpdateRef.current(computePos(ev), false);
    };

    const onUp = (ev: MouseEvent) => {
      const moved = Boolean(dragRef.current?.moved);
      const finalPos = moved ? computePos(ev) : null;
      dragRef.current = null;
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      if (ann.type === 'text') {
        onSnapTextDragEndRef.current?.();
      } else {
        onSnapBoxDragEndRef.current?.();
      }
      if (moved && finalPos) {
        onDragCompleteRef.current?.();
        onUpdateRef.current(finalPos, true);
      }
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const startPointsDrag = (e: React.MouseEvent) => {
    if (e.button !== 0 || !ann.points || ann.points.length < 2) return;
    e.stopPropagation();
    onSelect();
    const startMouseX = e.clientX;
    const startMouseY = e.clientY;
    const origPoints = ann.points.map((p) => ({ ...p }));
    const minX = Math.min(...origPoints.map((p) => p.x));
    const minY = Math.min(...origPoints.map((p) => p.y));
    const maxX = Math.max(...origPoints.map((p) => p.x));
    const maxY = Math.max(...origPoints.map((p) => p.y));
    const boxW = Math.max(4, maxX - minX);
    const boxH = Math.max(4, maxY - minY);
    let moved = false;

    const computePoints = (ev: MouseEvent) => {
      const dx = (ev.clientX - startMouseX) / scale;
      const dy = (ev.clientY - startMouseY) / scale;
      const rawX = Math.max(0, Math.round((minX + dx) * 10) / 10);
      const rawY = Math.max(0, Math.round((minY + dy) * 10) / 10);
      const snapped = onSnapBoxDragRef.current
        ? onSnapBoxDragRef.current(rawX, rawY, boxW, boxH, ev.shiftKey, ann)
        : { x: rawX, y: rawY };
      const appliedDx = snapped.x - minX;
      const appliedDy = snapped.y - minY;
      return {
        x: snapped.x,
        y: snapped.y,
        points: origPoints.map((pt) => ({
          x: Math.max(0, Math.round((pt.x + appliedDx) * 10) / 10),
          y: Math.max(0, Math.round((pt.y + appliedDy) * 10) / 10),
        })),
      };
    };

    const onMove = (ev: MouseEvent) => {
      if (Math.hypot(ev.clientX - startMouseX, ev.clientY - startMouseY) > 2) {
        moved = true;
      }
      if (!moved) return;
      onUpdateRef.current(computePoints(ev), false);
    };

    const onUp = (ev: MouseEvent) => {
      const finalUpdate = moved ? computePoints(ev) : null;
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      onSnapBoxDragEndRef.current?.();
      if (moved && finalUpdate) {
        onDragCompleteRef.current?.();
        onUpdateRef.current(finalUpdate, true);
      }
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const startResize = (e: React.MouseEvent, corner: 'nw' | 'ne' | 'sw' | 'se') => {
    e.stopPropagation();
    e.preventDefault();
    onSelect();
    resizeRef.current = {
      corner,
      mouseX: e.clientX,
      mouseY: e.clientY,
      origX: ann.x,
      origY: ann.y,
      origW: ann.width || 40,
      origH: ann.height || 40,
      moved: false,
    };

    const computeRect = (ev: MouseEvent) => {
      const r = resizeRef.current!;
      const dx = (ev.clientX - r.mouseX) / scale;
      const dy = (ev.clientY - r.mouseY) / scale;
      let newX = r.origX;
      let newY = r.origY;
      let newW = r.origW;
      let newH = r.origH;

      if (r.corner.includes('e')) newW = Math.max(12, r.origW + dx);
      if (r.corner.includes('s')) newH = Math.max(12, r.origH + dy);
      if (r.corner.includes('w')) {
        const w = Math.max(12, r.origW - dx);
        newX = r.origX + (r.origW - w);
        newW = w;
      }
      if (r.corner.includes('n')) {
        const h = Math.max(12, r.origH - dy);
        newY = r.origY + (r.origH - h);
        newH = h;
      }
      const rawRect = { x: newX, y: newY, width: newW, height: newH };
      if (onSnapBoxResizeRef.current) {
        return onSnapBoxResizeRef.current(rawRect, r.corner, ev.shiftKey, ann);
      }
      return rawRect;
    };

    const onMove = (ev: MouseEvent) => {
      if (!resizeRef.current) return;
      if (Math.hypot(ev.clientX - resizeRef.current.mouseX, ev.clientY - resizeRef.current.mouseY) > 1) {
        resizeRef.current.moved = true;
      }
      if (!resizeRef.current.moved) return;
      onUpdateRef.current(computeRect(ev), false);
    };

    const onUp = (ev: MouseEvent) => {
      const moved = Boolean(resizeRef.current?.moved);
      const finalRect = moved ? computeRect(ev) : null;
      resizeRef.current = null;
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      onSnapBoxDragEndRef.current?.();
      if (moved && finalRect) {
        onDragCompleteRef.current?.();
        onUpdateRef.current(finalRect, true);
      }
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const renderResizeHandles = () => {
    if (!isSelected) return null;
    const handles: { corner: 'nw' | 'ne' | 'sw' | 'se'; pos: string; cursor: string }[] = [
      { corner: 'nw', pos: '-top-1.5 -left-1.5', cursor: 'nwse-resize' },
      { corner: 'ne', pos: '-top-1.5 -right-1.5', cursor: 'nesw-resize' },
      { corner: 'sw', pos: '-bottom-1.5 -left-1.5', cursor: 'nesw-resize' },
      { corner: 'se', pos: '-bottom-1.5 -right-1.5', cursor: 'nwse-resize' },
    ];
    return handles.map((h) => (
      <div
        key={h.corner}
        onMouseDown={(e) => startResize(e, h.corner)}
        onClick={(e) => e.stopPropagation()}
        style={{ cursor: h.cursor }}
        className={`pointer-events-auto absolute ${h.pos} w-3 h-3 bg-white border-2 border-brand-600 rounded-full z-[60] shadow-xs`}
      />
    ));
  };

  // --- TEXT ANNOTATION ---
  if (ann.type === 'text') {
    const fontSize = (ann.fontSize || 14) * scale;
    const fontFamily = cssFontFamily(ann.fontFamily);
    const styleState = {
      weight: ann.fontWeight || 'normal',
      style: ann.fontStyle || 'normal',
      decoration: ann.textDecoration || 'none',
      color: ann.color || '#000000',
      size: ann.fontSize || 14,
      family: ann.fontFamily || 'Helvetica',
      align: (ann.textAlign || 'left') as 'left' | 'center' | 'right',
    };
    const isNearTop = ann.y * scale < 70;
    const activeText = isEditing ? val : (ann.content || '');
    const measuredW = measureMaxTextLineWidth(activeText || 'Type text...', fontSize, fontFamily, styleState.weight, styleState.style);
    const maxAllowedPx = Math.max(40, (pageWidth - ann.x - 8) * scale);
    const boxWidthPx = ann.boxWidth
      ? Math.max(24, ann.boxWidth * scale)
      : Math.min(maxAllowedPx, Math.max(80, Math.ceil(measuredW + 18)));

    const handleAnnStyleChange = (key: string, value: any) => {
      const updates: Partial<Annotation> = { content: val, isNew: false };
      if (key === 'weight') updates.fontWeight = value;
      if (key === 'style') updates.fontStyle = value;
      if (key === 'decoration') updates.textDecoration = value;
      if (key === 'color') updates.color = value;
      if (key === 'size') updates.fontSize = value;
      if (key === 'family') updates.fontFamily = value;
      if (key === 'align') updates.textAlign = value;
      onUpdate(updates, true);
    };

    const startTextBoxWidthResize = (e: React.MouseEvent) => {
      e.stopPropagation();
      e.preventDefault();
      onSelect();
      const startX = e.clientX;
      const origWUnscaled = boxWidthPx / scale;
      let moved = false;
      let finalW = origWUnscaled;

      const onMove = (ev: MouseEvent) => {
        const dx = (ev.clientX - startX) / scale;
        if (Math.abs(ev.clientX - startX) > 2) moved = true;
        finalW = Math.max(24, Math.min(pageWidth - ann.x - 4, Math.round((origWUnscaled + dx) * 10) / 10));
        onUpdateRef.current({ content: val, isNew: false, boxWidth: finalW }, false);
      };

      const onUp = () => {
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
        if (moved) {
          onDragCompleteRef.current?.();
          onUpdateRef.current({ content: val, isNew: false, boxWidth: finalW }, true);
        }
      };

      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    };

    return (
      <>
        {(isSelected || isEditing) && (
          <div
            ref={toolbarRef}
            style={{
              position: 'absolute',
              left: ann.x * scale,
              top: ann.y * scale,
              width: `${boxWidthPx}px`,
              height: containerRef.current?.offsetHeight || Math.ceil(fontSize * 1.3),
              pointerEvents: 'none',
              zIndex: 1100,
            }}
          >
            <FloatingToolbar
              currentStyle={styleState}
              onStyleChange={handleAnnStyleChange}
              onDelete={onDelete}
              onDuplicate={() => {
                if (isEditing && val !== ann.content) {
                  onUpdate({ content: val, isNew: false }, false);
                }
                setIsEditing(false);
                onDuplicate();
              }}
              onBringToFront={onBringToFront}
              onSendToBack={onSendToBack}
              onStartMove={(e) => startDrag(e, true)}
              onDone={commitTextEdit}
              isEditing={isEditing}
              isNearTop={isNearTop}
            />
            <div
              onMouseDown={startTextBoxWidthResize}
              onDoubleClick={(e) => {
                e.stopPropagation();
                onUpdate({ content: val, isNew: false, boxWidth: undefined }, true);
              }}
              onClick={(e) => e.stopPropagation()}
              title="Drag to wrap text width (double-click to auto-fit)"
              className="pointer-events-auto absolute -right-1.5 top-0 bottom-0 w-3 cursor-ew-resize flex items-center justify-center group/resize"
            >
              <div className="w-1 h-4 rounded-full bg-brand-500 opacity-75 group-hover/resize:opacity-100" />
            </div>
          </div>
        )}

        <div
          ref={containerRef}
          onMouseDown={startDrag}
          onClick={(e) => {
            e.stopPropagation();
            onSelect();
          }}
          onDoubleClick={(e) => {
            e.stopPropagation();
            setIsEditing(true);
          }}
          style={{
            position: 'absolute',
            left: ann.x * scale,
            top: ann.y * scale,
            width: `${boxWidthPx}px`,
            zIndex: isEditing ? 1000 : layerZIndex,
            cursor: isEditing ? 'text' : 'move',
          }}
          className={`group rounded ${isSelected || isEditing ? 'ring-2 ring-brand-500' : 'hover:ring-1 hover:ring-brand-300'}`}
        >

        {isEditing ? (
          <div className="bg-white/95 rounded shadow-xl">
            <textarea
              ref={textareaRef}
              value={val}
              placeholder="Type text..."
              onChange={(e) => {
                setVal(e.target.value);
                e.target.style.height = 'auto';
                e.target.style.height = `${e.target.scrollHeight}px`;
              }}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === 'Escape') {
                  commitTextEdit();
                } else if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                  e.preventDefault();
                  commitTextEdit();
                } else if (e.metaKey || e.ctrlKey) {
                  const k = e.key.toLowerCase();
                  if (k === 'b') {
                    e.preventDefault();
                    handleAnnStyleChange('weight', styleState.weight === 'bold' ? 'normal' : 'bold');
                  } else if (k === 'i') {
                    e.preventDefault();
                    handleAnnStyleChange('style', styleState.style === 'italic' ? 'normal' : 'italic');
                  } else if (k === 'u') {
                    e.preventDefault();
                    handleAnnStyleChange('decoration', styleState.decoration === 'underline' ? 'none' : 'underline');
                  }
                }
              }}
              style={{
                fontSize: `${fontSize}px`,
                fontFamily,
                fontWeight: styleState.weight,
                fontStyle: styleState.style,
                textDecoration: styleState.decoration,
                textAlign: styleState.align,
                color: styleState.color,
                background: 'transparent',
                outline: 'none',
                border: 'none',
                padding: '2px 4px',
                margin: 0,
                lineHeight: 1.2,
                whiteSpace: 'pre-wrap',
                overflowWrap: 'break-word',
                wordBreak: 'normal',
                overflow: 'hidden',
                resize: 'none',
                width: '100%',
                minHeight: '1.3em',
                boxSizing: 'border-box',
              }}
            />
          </div>
        ) : (
          <div
            style={{
              fontSize: `${fontSize}px`,
              fontFamily,
              fontWeight: styleState.weight,
              fontStyle: styleState.style,
              textDecoration: styleState.decoration,
              textAlign: styleState.align,
              color: styleState.color,
              lineHeight: 1.2,
              whiteSpace: 'pre-wrap',
              overflowWrap: 'break-word',
              wordBreak: 'normal',
              padding: '2px 4px',
              width: '100%',
              boxSizing: 'border-box',
            }}
          >
            {ann.content || <span className="opacity-50 italic text-xs">Empty text</span>}
          </div>
        )}
        </div>
      </>
    );
  }

  // --- SVG PATHS (Pen, Freehand Highlight, Line, Arrow, Double Arrow) ---
  if (
    ann.type === 'path' ||
    (ann.type === 'highlight' && ann.points && ann.points.length >= 2) ||
    ann.type === 'line' ||
    ann.type === 'arrow' ||
    ann.type === 'double-arrow'
  ) {
    if (!ann.points || ann.points.length < 2) return null;
    const minX = Math.min(...ann.points.map((p) => p.x));
    const minY = Math.min(...ann.points.map((p) => p.y));
    const isArrow = ann.type === 'arrow' || ann.type === 'double-arrow';
    const strokePx = (ann.strokeWidth || 2) * scale;
    const arrowGeom =
      isArrow && ann.points.length >= 2
        ? buildArrowGeometry(
            { x: ann.points[0].x * scale, y: ann.points[0].y * scale },
            { x: ann.points[1].x * scale, y: ann.points[1].y * scale },
            strokePx,
            ann.type === 'double-arrow'
          )
        : null;
    const pathData = arrowGeom
      ? `M ${arrowGeom.lineStart.x} ${arrowGeom.lineStart.y} L ${arrowGeom.lineEnd.x} ${arrowGeom.lineEnd.y}`
      : `M ${ann.points.map((p) => `${p.x * scale} ${p.y * scale}`).join(' L ')}`;

    return (
      <>
        {isSelected && (
          <div style={{ position: 'absolute', left: minX * scale, top: minY * scale, zIndex: 1100 }}>
            <ItemActionToolbar
              ann={ann}
              onUpdate={onUpdate}
              onDelete={onDelete}
              onDuplicate={onDuplicate}
              onBringToFront={onBringToFront}
              onSendToBack={onSendToBack}
              isNearTop={minY * scale < 70}
            />
          </div>
        )}
        <svg
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: '100%',
            height: '100%',
            pointerEvents: 'none',
            overflow: 'visible',
            zIndex: layerZIndex,
          }}
        >
          <path
            d={pathData}
            stroke={ann.color || '#2563eb'}
            strokeWidth={strokePx}
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={ann.type === 'highlight' ? 0.35 : 1}
            className={`pointer-events-auto cursor-move ${isSelected ? 'drop-shadow-[0_0_4px_rgba(14,165,233,0.9)]' : 'hover:opacity-80'}`}
            onMouseDown={startPointsDrag}
            onClick={(e) => {
              e.stopPropagation();
              onSelect();
            }}
          />
          {arrowGeom &&
            arrowGeom.headPaths.map((hp, hpIdx) => (
              <path
                key={hpIdx}
                d={hp}
                fill={ann.color || '#2563eb'}
                className="pointer-events-auto cursor-move"
                onMouseDown={startPointsDrag}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelect();
                }}
              />
            ))}
        </svg>
      </>
    );
  }

  // --- BOX-BASED ANNOTATIONS (Image, Signature, Shapes, Whiteout, Link, Forms) ---
  const w = (ann.width || 24) * scale;
  const h = (ann.height || 24) * scale;
  const isNearTop = ann.y * scale < 70;
  const boxShapeTypes: BoxShapeType[] = [
    'rounded-rect',
    'triangle',
    'diamond',
    'pentagon',
    'hexagon',
    'star',
    'callout',
  ];
  const isVectorBoxShape = boxShapeTypes.includes(ann.type as BoxShapeType);

  return (
    <>
      {isSelected && (
        <div
          style={{
            position: 'absolute',
            left: ann.x * scale,
            top: ann.y * scale,
            width: w,
            height: h,
            pointerEvents: 'none',
            zIndex: 1100,
          }}
        >
          <ItemActionToolbar
            ann={ann}
            onUpdate={onUpdate}
            onDelete={onDelete}
            onDuplicate={onDuplicate}
            onBringToFront={onBringToFront}
            onSendToBack={onSendToBack}
            isNearTop={isNearTop}
          />
          {renderResizeHandles()}
        </div>
      )}

      <div
        ref={containerRef}
        onMouseDown={startDrag}
        onClick={(e) => {
          e.stopPropagation();
          onSelect();
        }}
        style={{
          position: 'absolute',
          left: ann.x * scale,
          top: ann.y * scale,
          width: w,
          height: h,
          zIndex: layerZIndex,
          cursor: 'move',
        }}
        className={
          isSelected
            ? 'ring-2 ring-brand-500'
            : ann.type === 'whiteout'
            ? ''
            : 'hover:ring-1 hover:ring-brand-300'
        }
      >

      {ann.type === 'image' && ann.dataUrl && (
        <img
          src={ann.dataUrl}
          alt="Inserted"
          draggable={false}
          className="w-full h-full object-contain pointer-events-none select-none"
        />
      )}

      {ann.type === 'rect' && (
        <div
          className="w-full h-full"
          style={{
            border: `${(ann.strokeWidth || 2) * scale}px solid ${ann.color || '#000000'}`,
            backgroundColor: ann.fillColor && ann.fillColor !== 'transparent' ? ann.fillColor : 'transparent',
          }}
        />
      )}

      {ann.type === 'circle' && (
        <div
          className="w-full h-full rounded-full"
          style={{
            border: `${(ann.strokeWidth || 2) * scale}px solid ${ann.color || '#000000'}`,
            backgroundColor: ann.fillColor && ann.fillColor !== 'transparent' ? ann.fillColor : 'transparent',
          }}
        />
      )}

      {isVectorBoxShape && (
        <svg viewBox={`0 0 ${Math.max(1, w)} ${Math.max(1, h)}`} className="w-full h-full overflow-visible">
          <path
            d={buildBoxShapeSvgPath(
              ann.type as BoxShapeType,
              Math.max(1, w),
              Math.max(1, h),
              ((ann.strokeWidth || 2) * scale) / 2
            )}
            stroke={ann.color || '#000000'}
            strokeWidth={(ann.strokeWidth || 2) * scale}
            strokeLinejoin="round"
            fill={ann.fillColor && ann.fillColor !== 'transparent' ? ann.fillColor : 'none'}
          />
        </svg>
      )}

      {ann.type === 'whiteout' && (
        <div
          className="w-full h-full"
          style={{ backgroundColor: ann.color || '#ffffff' }}
        />
      )}

      {ann.type === 'highlight' && !ann.points && (
        <div
          className="w-full h-full rounded-[2px]"
          style={{ backgroundColor: ann.color || '#facc15', opacity: 0.38 }}
        />
      )}

      {ann.type === 'link' && (
        <div
          className="w-full h-full border border-dashed border-brand-600 flex items-center justify-center px-1 overflow-hidden"
          style={{ backgroundColor: 'color-mix(in srgb, var(--brand-100) 60%, transparent)' }}
        >
          <span className="text-[10px] font-semibold text-brand-800 bg-white/85 px-1.5 py-0.5 rounded truncate max-w-full">
            {ann.url || 'https://'}
          </span>
        </div>
      )}

      {ann.type === 'form-check' && (
        <svg viewBox="0 0 24 24" className="w-full h-full" fill="none" stroke={ann.color || '#0f172a'} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="4 13 9 18 20 6" />
        </svg>
      )}

      {ann.type === 'form-cross' && (
        <svg viewBox="0 0 24 24" className="w-full h-full" fill="none" stroke={ann.color || '#0f172a'} strokeWidth="3" strokeLinecap="round">
          <line x1="5" y1="5" x2="19" y2="19" />
          <line x1="19" y1="5" x2="5" y2="19" />
        </svg>
      )}

      {ann.type === 'form-dot' && (
        <svg viewBox="0 0 24 24" className="w-full h-full">
          <circle cx="12" cy="12" r="7" fill={ann.color || '#0f172a'} />
        </svg>
      )}
      </div>
    </>
  );
};

// --- PDF PAGE RENDERER ---

interface PdfPageRendererProps {
  page: PageState;
  index: number;
  file: File | null;
  activeTool: ToolType;
  selectedId: string | null;
  isDrawing: boolean;
  currentPath: { x: number; y: number }[];
  dragStart: { x: number; y: number } | null;
  shapeSettings: { strokeColor: string; fillColor: string; strokeWidth: number };
  annotateSettings: { penColor: string; penWidth: number; highlightColor: string; highlightWidth: number };
  whiteoutColor: string;
  textSettings: { fontSize: number; fontFamily: string; color: string; fontWeight: 'normal' | 'bold'; fontStyle: 'normal' | 'italic' };
  showTextGrid: boolean;
  gridOpacity: number;
  isGridSettingsOpen: boolean;
  snapToGrid: boolean;
  snapToLines: boolean;
  gridSpacing: number;
  searchResults: SearchMatch[];
  currentMatchId: string | null;
  onSelect: (id: string) => void;
  onMouseDown: (e: React.MouseEvent) => void;
  onMouseMove: (e: React.MouseEvent) => void;
  onMouseUp: () => void;
  onPageClick: (e: React.MouseEvent, snappedPoint?: { x: number; y: number }) => void;
  onEdit: (change: TextChange, recordHistory?: boolean) => void;
  onEditChange: (id: string, updates: Partial<TextChange>, fallbackChange: TextChange, recordHistory?: boolean) => void;
  onRemoveChange: (id: string) => void;
  onDuplicate: (change: TextChange) => void;
  onUpdateAnnotation: (id: string, updates: Partial<Annotation>, recordHistory?: boolean) => void;
  onDeleteAnnotation: (id: string) => void;
  onDuplicateAnnotation: (id: string) => void;
  onBringToFront: (id: string) => void;
  onSendToBack: (id: string) => void;
  onDragComplete?: () => void;
}

const PdfPageRenderer: React.FC<PdfPageRendererProps> = ({
  page,
  index,
  file,
  activeTool,
  selectedId,
  isDrawing,
  currentPath,
  dragStart,
  shapeSettings,
  annotateSettings,
  whiteoutColor,
  textSettings,
  showTextGrid,
  gridOpacity,
  isGridSettingsOpen,
  snapToGrid,
  snapToLines,
  gridSpacing,
  searchResults,
  currentMatchId,
  onSelect,
  onMouseDown,
  onMouseMove,
  onMouseUp,
  onPageClick,
  onEdit,
  onEditChange,
  onRemoveChange,
  onDuplicate,
  onUpdateAnnotation,
  onDeleteAnnotation,
  onDuplicateAnnotation,
  onBringToFront,
  onSendToBack,
  onDragComplete,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [originalDims, setOriginalDims] = useState<{ width: number; height: number } | null>(null);
  const [textItems, setTextItems] = useState<PdfTextItem[]>([]);
  const [hoverPreview, setHoverPreview] = useState<{
    leftX: number;
    baselineY: number;
    boxY: number;
    guide: SnapGuideResult;
  } | null>(null);
  const [activeDragGuide, setActiveDragGuide] = useState<{
    leftX: number;
    baselineY: number;
    guide: SnapGuideResult;
  } | null>(null);
  const [activeBoxDragGuide, setActiveBoxDragGuide] = useState<{
    x: number;
    y: number;
    width: number;
    height: number;
    guide: BoxSnapGuideResult;
  } | null>(null);
  const [hoveredTextHitbox, setHoveredTextHitbox] = useState(false);

  useEffect(() => {
    if (!file || !canvasRef.current) return;
    let isMounted = true;

    const renderPage = async () => {
      try {
        if (page.isInserted) {
          setOriginalDims({ width: 612, height: 792 });
          const vw = 612 * page.scale;
          const vh = 792 * page.scale;
          if (canvasRef.current) {
            canvasRef.current.width = vw;
            canvasRef.current.height = vh;
            const ctx = canvasRef.current.getContext('2d');
            if (ctx) {
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(0, 0, vw, vh);
            }
          }
          if (isMounted) setTextItems([]);
          return;
        }

        const arrayBuffer = await file.arrayBuffer();
        const pdf = await pdfjs.getDocument({ data: arrayBuffer }).promise;
        const pdfPage = await pdf.getPage(page.index + 1);
        const unscaledViewport = pdfPage.getViewport({ scale: 1, rotation: page.rotation });
        if (!isMounted) return;
        setOriginalDims({ width: unscaledViewport.width, height: unscaledViewport.height });

        const viewport = pdfPage.getViewport({ scale: page.scale, rotation: page.rotation });
        const offscreen = document.createElement('canvas');
        offscreen.width = Math.max(1, Math.floor(viewport.width));
        offscreen.height = Math.max(1, Math.floor(viewport.height));
        const ctx = offscreen.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;

        // Render page first so fonts populate commonObjs and pixels can be color-sampled
        await pdfPage.render({ canvasContext: ctx, viewport }).promise;
        if (!isMounted) return;

        const textContent = await pdfPage.getTextContent();
        const rawItems: PdfTextItem[] = [];

        (textContent.items as any[]).forEach((item, i) => {
          if (!item || typeof item.str !== 'string' || item.str.length === 0) return;

          const tx = pdfjs.Util.transform(unscaledViewport.transform, item.transform);
          const fontSize = Math.hypot(tx[2], tx[3]) || Math.hypot(tx[0], tx[1]) || item.height || 12;
          const viewportX = tx[4];
          const viewportY = tx[5]; // baseline in unscaled viewport coords

          const tLen = Math.hypot(item.transform[0], item.transform[1]) || 1;
          const pdfUx = item.transform[0] / tLen;
          const pdfUy = item.transform[1] / tLen;
          const itemWidth = item.width || 0;
          const txEnd = pdfjs.Util.transform(unscaledViewport.transform, [
            item.transform[4] + pdfUx * itemWidth,
            item.transform[5] + pdfUy * itemWidth,
          ]);

          const styleEntry = textContent.styles?.[item.fontName];
          const detectedFont = detectPdfFontStyle(item.fontName || '', styleEntry, pdfPage.commonObjs);

          const segments = splitWidePdfTextRun({
            str: item.str,
            width: itemWidth,
            fontSize,
            cssFont: cssFontFamily(detectedFont.fontFamily),
            fontWeight: detectedFont.fontWeight,
            fontStyle: detectedFont.fontStyle,
            viewportX,
            viewportY,
            endViewportX: txEnd[4],
            endViewportY: txEnd[5],
            pdfX: item.transform[4],
            pdfY: item.transform[5],
            transform: item.transform,
          });

          segments.forEach((seg, segIdx) => {
            const sampled =
              seg.str.trim().length > 0
                ? sampleCanvasColors(
                    ctx,
                    offscreen.width,
                    offscreen.height,
                    seg.viewportX * page.scale,
                    (seg.viewportY - fontSize * 1.02) * page.scale,
                    Math.max(seg.width, 4) * page.scale,
                    fontSize * 1.38 * page.scale
                  )
                : { color: '#000000', bgColor: '#ffffff' };

            // Detect & eliminate double-struck duplicate glyphs stacked at the same position anywhere on page
            if (seg.str.trim().length > 0) {
              const dupRaw = rawItems.find(
                (r) =>
                  r.str === seg.str &&
                  Math.abs(r.viewportX - seg.viewportX) <= 2.2 &&
                  Math.abs(r.viewportY - seg.viewportY) <= 2.2
              );
              if (dupRaw) {
                dupRaw.fontWeight = 'bold';
                return;
              }
            }

            rawItems.push({
              id: segments.length > 1 ? `original-${page.index}-${i}-${segIdx}` : `original-${page.index}-${i}`,
              str: seg.str,
              x: seg.x,
              y: seg.y,
              width: Math.max(seg.width || 0, 2),
              height: fontSize,
              viewportX: seg.viewportX,
              viewportY: seg.viewportY,
              fontName: item.fontName || '',
              fontFamily: detectedFont.fontFamily,
              fontWeight: detectedFont.fontWeight,
              fontStyle: detectedFont.fontStyle,
              color: sampled.color,
              bgColor: sampled.bgColor,
              transform: item.transform,
            });
          });
        });

        // Group adjacent runs on the same baseline sharing font, color, and no table border/cell gap into editable phrases
        const grouped: PdfTextItem[] = [];
        let forceBreak = false;
        for (const curr of rawItems) {
          if (grouped.length === 0) {
            if (curr.str.trim().length > 0) {
              grouped.push({ ...curr });
              forceBreak = false;
            }
            continue;
          }

          if (curr.str.trim().length === 0) {
            const prevForSpace = grouped[grouped.length - 1];
            if (
              curr.width > prevForSpace.height * 0.48 ||
              curr.str.length >= 2 ||
              curr.str.includes('\t')
            ) {
              forceBreak = true;
            }
            continue;
          }

          // Double-struck bold phrase check against any existing group on page
          const dupGroup = grouped.find(
            (g) =>
              g.str === curr.str &&
              Math.abs(g.viewportX - curr.viewportX) <= 2.2 &&
              Math.abs(g.viewportY - curr.viewportY) <= 2.2
          );
          if (dupGroup) {
            dupGroup.fontWeight = 'bold';
            continue;
          }

          const prev = grouped[grouped.length - 1];

          const sameFont = curr.fontName === prev.fontName;
          const similarSize = Math.abs(curr.height - prev.height) < 1.5;
          const sameLine = Math.abs(curr.viewportY - prev.viewportY) < Math.min(prev.height, curr.height) * 0.35;
          const gap = curr.viewportX - (prev.viewportX + prev.width);
          const closeHoriz = gap >= -prev.height * 0.25 && gap <= prev.height * 0.55;
          const sameColor = curr.color.toLowerCase() === prev.color.toLowerCase();

          const hasSeparator =
            sameFont &&
            similarSize &&
            sameLine &&
            closeHoriz &&
            sameColor &&
            !forceBreak &&
            hasVisualSeparatorInGap(
              ctx,
              offscreen.width,
              offscreen.height,
              (prev.viewportX + prev.width) * page.scale,
              curr.viewportX * page.scale,
              prev.viewportY * page.scale,
              prev.height * page.scale,
              prev.bgColor,
              curr.bgColor
            );

          if (!forceBreak && sameFont && similarSize && sameLine && closeHoriz && sameColor && !hasSeparator) {
            const needSpace = gap > prev.height * 0.16 && !prev.str.endsWith(' ') && !curr.str.startsWith(' ');
            prev.str = prev.str + (needSpace ? ' ' : '') + curr.str;
            prev.width = curr.viewportX + curr.width - prev.viewportX;
          } else {
            grouped.push({ ...curr });
          }
          forceBreak = false;
        }

        // Re-sample each merged phrase box cleanly with full margin clearance
        grouped.forEach((g) => {
          const sampled = sampleCanvasColors(
            ctx,
            offscreen.width,
            offscreen.height,
            g.viewportX * page.scale,
            (g.viewportY - g.height * 1.02) * page.scale,
            g.width * page.scale,
            g.height * 1.38 * page.scale
          );
          g.color = sampled.color;
          g.bgColor = sampled.bgColor;
        });

        if (!isMounted) return;
        setTextItems(grouped);

        const canvas = canvasRef.current;
        if (canvas) {
          canvas.width = offscreen.width;
          canvas.height = offscreen.height;
          const destCtx = canvas.getContext('2d');
          destCtx?.drawImage(offscreen, 0, 0);
        }
      } catch (err) {
        console.error('Error rendering page', err);
      }
    };

    renderPage();
    return () => {
      isMounted = false;
    };
  }, [file, page.index, page.rotation, page.scale, page.isInserted]);

  const width = originalDims ? originalDims.width * page.scale : 612 * page.scale;
  const height = originalDims ? originalDims.height * page.scale : 792 * page.scale;
  const pageMatches = searchResults.filter((m) => m.pageIndex === index);

  const allowOriginalTextClick = activeTool === 'text' || activeTool === 'cursor';

  // Collect all visible text lines (original PDF lines + edited lines + other text annotations) for baseline/column alignment
  const allAlignmentTargets = useMemo<AlignmentTarget[]>(() => {
    const list: AlignmentTarget[] = [];
    for (const item of textItems) {
      const edited = page.textChanges[item.id];
      if (edited) {
        if (edited.newText !== '') {
          list.push({
            id: edited.id,
            leftX: edited.viewportX,
            rightX: edited.viewportX + Math.max(edited.width, edited.boxWidth || edited.width),
            baselineY: edited.viewportY,
            height: edited.fontSize,
            str: edited.newText,
          });
        }
        continue;
      }
      list.push({
        id: item.id,
        leftX: item.viewportX,
        rightX: item.viewportX + item.width,
        baselineY: item.viewportY,
        height: item.height,
        str: item.str,
      });
    }
    for (const change of Object.values(page.textChanges) as TextChange[]) {
      if (change.newText !== '' && !textItems.some((it) => it.id === change.id)) {
        list.push({
          id: change.id,
          leftX: change.viewportX,
          rightX: change.viewportX + Math.max(change.width, change.boxWidth || change.width),
          baselineY: change.viewportY,
          height: change.fontSize,
          str: change.newText,
        });
      }
    }
    for (const ann of page.annotations) {
      if (ann.type === 'text') {
        const baselineOff = getTextAnnBaselineOffsetPt(ann, page.scale);
        const leftOff = getTextAnnLeftOffsetPt(page.scale);
        const size = ann.fontSize || 14;
        const measuredW = measureMaxTextLineWidth(
          ann.content || 'Text',
          size,
          cssFontFamily(ann.fontFamily),
          ann.fontWeight || 'normal',
          ann.fontStyle || 'normal'
        );
        const w = ann.boxWidth || Math.max(24, measuredW);
        list.push({
          id: ann.id,
          leftX: ann.x + leftOff,
          rightX: ann.x + leftOff + w,
          baselineY: ann.y + baselineOff,
          height: size,
          str: ann.content || '',
        });
      }
    }
    return list;
  }, [textItems, page.textChanges, page.annotations, page.scale]);

  const getFilteredTargets = useCallback(
    (excludeId?: string) => (excludeId ? allAlignmentTargets.filter((t) => t.id !== excludeId) : allAlignmentTargets),
    [allAlignmentTargets]
  );

  const pageUnscaledW = originalDims ? originalDims.width : 612;
  const pageUnscaledH = originalDims ? originalDims.height : 792;

  const getAnnotationBounds = useCallback(
    (ann: Annotation): { x: number; y: number; width: number; height: number } => {
      if (
        (ann.type === 'line' ||
          ann.type === 'arrow' ||
          ann.type === 'double-arrow' ||
          ann.type === 'path' ||
          (ann.type === 'highlight' && ann.points && ann.points.length >= 2)) &&
        ann.points &&
        ann.points.length >= 2
      ) {
        const minX = Math.min(...ann.points.map((p) => p.x));
        const minY = Math.min(...ann.points.map((p) => p.y));
        const maxX = Math.max(...ann.points.map((p) => p.x));
        const maxY = Math.max(...ann.points.map((p) => p.y));
        return {
          x: minX,
          y: minY,
          width: Math.max(4, maxX - minX),
          height: Math.max(4, maxY - minY),
        };
      }
      if (ann.type === 'text') {
        const size = ann.fontSize || 14;
        const measuredW = measureMaxTextLineWidth(
          ann.content || 'Text',
          size,
          cssFontFamily(ann.fontFamily),
          ann.fontWeight || 'normal',
          ann.fontStyle || 'normal'
        );
        return {
          x: ann.x,
          y: ann.y,
          width: ann.boxWidth || Math.max(24, measuredW + 10),
          height: size * 1.25,
        };
      }
      return {
        x: ann.x,
        y: ann.y,
        width: Math.max(8, ann.width || 24),
        height: Math.max(8, ann.height || 24),
      };
    },
    []
  );

  const allBoxAlignmentTargets = useMemo<BoxAlignmentTarget[]>(() => {
    const list: BoxAlignmentTarget[] = [
      {
        id: '__page-center__',
        x: pageUnscaledW / 2,
        y: pageUnscaledH / 2,
        width: 0,
        height: 0,
        centerX: pageUnscaledW / 2,
        centerY: pageUnscaledH / 2,
        right: pageUnscaledW / 2,
        bottom: pageUnscaledH / 2,
        isPageCenter: true,
      },
    ];
    for (const ann of page.annotations) {
      const b = getAnnotationBounds(ann);
      list.push({
        id: ann.id,
        x: b.x,
        y: b.y,
        width: b.width,
        height: b.height,
        centerX: b.x + b.width / 2,
        centerY: b.y + b.height / 2,
        right: b.x + b.width,
        bottom: b.y + b.height,
      });
    }
    for (const t of allAlignmentTargets) {
      if (page.annotations.some((a) => a.id === t.id)) continue;
      const w = Math.max(8, t.rightX - t.leftX);
      const h = Math.max(8, t.height * 1.12);
      const topY = Math.max(0, t.baselineY - t.height * 0.88);
      list.push({
        id: t.id,
        x: t.leftX,
        y: topY,
        width: w,
        height: h,
        centerX: t.leftX + w / 2,
        centerY: topY + h / 2,
        right: t.leftX + w,
        bottom: topY + h,
      });
    }
    return list;
  }, [page.annotations, allAlignmentTargets, pageUnscaledW, pageUnscaledH, getAnnotationBounds]);

  const getFilteredBoxTargets = useCallback(
    (excludeId?: string) =>
      excludeId ? allBoxAlignmentTargets.filter((t) => t.id !== excludeId) : allBoxAlignmentTargets,
    [allBoxAlignmentTargets]
  );

  const hasSelectedElementOnPage = Boolean(
    selectedId &&
      (page.textChanges[selectedId] || page.annotations.some((a) => a.id === selectedId))
  );
  const isGridVisible =
    showTextGrid &&
    gridOpacity > 0 &&
    (activeTool === 'text' ||
      activeTool === 'cursor' ||
      activeTool.startsWith('shape-') ||
      activeTool === 'link' ||
      activeTool === 'whiteout' ||
      activeTool.startsWith('form-') ||
      isGridSettingsOpen ||
      hasSelectedElementOnPage ||
      activeDragGuide !== null ||
      activeBoxDragGuide !== null);

  // Selected/editing static alignment feedback so users can see baseline or grid alignment even while typing or nudging
  const selectedTextGuide = useMemo<{
    leftX: number;
    baselineY: number;
    guide: SnapGuideResult;
  } | null>(() => {
    if (activeDragGuide || activeBoxDragGuide || !selectedId || (!isGridVisible && !snapToGrid && !snapToLines)) return null;
    const selectedChange = page.textChanges[selectedId];
    if (selectedChange && selectedChange.newText !== '') {
      const guide = computeTextAlignment({
        candidateLeftX: selectedChange.viewportX,
        candidateBaselineY: selectedChange.viewportY,
        targets: getFilteredTargets(selectedId),
        snapToLines,
        snapToGrid,
        gridSpacing,
        lineThreshold: 2.5,
        gridThreshold: 0.75,
      });
      return { leftX: selectedChange.viewportX, baselineY: selectedChange.viewportY, guide };
    }
    const selectedAnn = page.annotations.find((a) => a.id === selectedId && a.type === 'text');
    if (selectedAnn) {
      const leftX = selectedAnn.x + getTextAnnLeftOffsetPt(page.scale);
      const baselineY = selectedAnn.y + getTextAnnBaselineOffsetPt(selectedAnn, page.scale);
      const guide = computeTextAlignment({
        candidateLeftX: leftX,
        candidateBaselineY: baselineY,
        targets: getFilteredTargets(selectedId),
        snapToLines,
        snapToGrid,
        gridSpacing,
        lineThreshold: 2.5,
        gridThreshold: 0.75,
      });
      return { leftX, baselineY, guide };
    }
    return null;
  }, [activeDragGuide, activeBoxDragGuide, selectedId, isGridVisible, snapToGrid, snapToLines, page.textChanges, page.annotations, page.scale, getFilteredTargets, gridSpacing]);

  const computeClickSnap = useCallback(
    (clientX: number, clientY: number, rect: DOMRect, bypassSnap: boolean) => {
      const rawX = Math.max(0, (clientX - rect.left) / page.scale);
      const rawY = Math.max(0, (clientY - rect.top) / page.scale);
      const baselineOff = getTextAnnBaselineOffsetPt(textSettings, page.scale);
      const leftOff = getTextAnnLeftOffsetPt(page.scale);
      // Center the cursor visually near middle-lower half of the text height so clicking in front of a line aligns cleanly
      const candidateBaselineY = rawY + textSettings.fontSize * 0.35;
      const candidateLeftX = rawX;

      const guide = computeTextAlignment({
        candidateLeftX,
        candidateBaselineY,
        targets: allAlignmentTargets,
        snapToLines: snapToLines && !bypassSnap,
        snapToGrid: snapToGrid && !bypassSnap,
        gridSpacing,
      });

      const boxX = Math.max(0, Math.round((guide.leftX - leftOff) * 10) / 10);
      const boxY = Math.max(0, Math.round((guide.baselineY - baselineOff) * 10) / 10);
      return { boxX, boxY, leftX: guide.leftX, baselineY: guide.baselineY, guide };
    },
    [page.scale, textSettings, allAlignmentTargets, snapToLines, snapToGrid, gridSpacing]
  );

  const handleSnapTextDrag = useCallback(
    (candidateX: number, candidateY: number, bypassSnap: boolean, ann: Annotation) => {
      const baselineOff = getTextAnnBaselineOffsetPt(ann, page.scale);
      const leftOff = getTextAnnLeftOffsetPt(page.scale);
      const candidateLeftX = candidateX + leftOff;
      const candidateBaselineY = candidateY + baselineOff;

      const guide = computeTextAlignment({
        candidateLeftX,
        candidateBaselineY,
        targets: getFilteredTargets(ann.id),
        snapToLines: snapToLines && !bypassSnap,
        snapToGrid: snapToGrid && !bypassSnap,
        gridSpacing,
      });

      const snappedX = Math.max(0, Math.round((guide.leftX - leftOff) * 10) / 10);
      const snappedY = Math.max(0, Math.round((guide.baselineY - baselineOff) * 10) / 10);
      setActiveBoxDragGuide(null);
      setActiveDragGuide({ leftX: guide.leftX, baselineY: guide.baselineY, guide });
      return { x: snappedX, y: snappedY };
    },
    [page.scale, getFilteredTargets, snapToLines, snapToGrid, gridSpacing]
  );

  const handleSnapEditableDrag = useCallback(
    (candidateVx: number, candidateVy: number, bypassSnap: boolean, excludeId: string) => {
      const guide = computeTextAlignment({
        candidateLeftX: candidateVx,
        candidateBaselineY: candidateVy,
        targets: getFilteredTargets(excludeId),
        snapToLines: snapToLines && !bypassSnap,
        snapToGrid: snapToGrid && !bypassSnap,
        gridSpacing,
      });
      setActiveBoxDragGuide(null);
      setActiveDragGuide({ leftX: guide.leftX, baselineY: guide.baselineY, guide });
      return { viewportX: guide.leftX, viewportY: guide.baselineY };
    },
    [getFilteredTargets, snapToLines, snapToGrid, gridSpacing]
  );

  const handleSnapBoxDrag = useCallback(
    (candidateX: number, candidateY: number, boxW: number, boxH: number, bypassSnap: boolean, ann: Annotation) => {
      const guide = computeBoxAlignment({
        candidateX,
        candidateY,
        width: boxW,
        height: boxH,
        pageWidth: pageUnscaledW,
        pageHeight: pageUnscaledH,
        targets: getFilteredBoxTargets(ann.id),
        snapToGuides: snapToLines && !bypassSnap,
        snapToGrid: snapToGrid && !bypassSnap,
        gridSpacing,
      });
      setActiveDragGuide(null);
      setActiveBoxDragGuide({
        x: guide.x,
        y: guide.y,
        width: boxW,
        height: boxH,
        guide,
      });
      return { x: guide.x, y: guide.y };
    },
    [pageUnscaledW, pageUnscaledH, getFilteredBoxTargets, snapToLines, snapToGrid, gridSpacing]
  );

  const handleSnapBoxResize = useCallback(
    (
      rect: { x: number; y: number; width: number; height: number },
      corner: 'nw' | 'ne' | 'sw' | 'se',
      bypassSnap: boolean,
      ann: Annotation
    ) => {
      if (bypassSnap || (!snapToGrid && !snapToLines)) {
        setActiveBoxDragGuide(null);
        return rect;
      }

      const targets = getFilteredBoxTargets(ann.id);
      let { x, y, width: w, height: h } = rect;
      const rightEdge = x + w;
      const bottomEdge = y + h;
      const activeEdgeX = corner.includes('w') ? x : rightEdge;
      const activeEdgeY = corner.includes('n') ? y : bottomEdge;
      const tol = 5.5;

      let matchedX: BoxSnapGuideResult['matchedX'] = null;
      let matchedY: BoxSnapGuideResult['matchedY'] = null;
      let snappedToGridX = false;
      let snappedToGridY = false;
      let gridGuideX: number | undefined;
      let gridGuideY: number | undefined;

      if (snapToLines) {
        let bestDx = tol;
        for (const t of targets) {
          const edgeVals = t.isPageCenter ? [t.centerX] : [t.x, t.centerX, t.right];
          for (const tv of edgeVals) {
            const dx = Math.abs(activeEdgeX - tv);
            if (dx <= bestDx) {
              bestDx = dx;
              matchedX = {
                guideX: tv,
                anchor: corner.includes('w') ? 'left' : 'right',
                target: t,
                spanY1: t.isPageCenter ? 0 : Math.max(0, Math.min(y, t.y) - 10),
                spanY2: t.isPageCenter ? pageUnscaledH : Math.min(pageUnscaledH, Math.max(bottomEdge, t.bottom) + 10),
              };
            }
          }
        }
        if (matchedX) {
          if (corner.includes('w')) {
            const nextW = Math.max(12, rightEdge - matchedX.guideX);
            x = rightEdge - nextW;
            w = nextW;
          } else {
            w = Math.max(12, matchedX.guideX - x);
          }
        }

        let bestDy = tol;
        for (const t of targets) {
          const edgeVals = t.isPageCenter ? [t.centerY] : [t.y, t.centerY, t.bottom];
          for (const tv of edgeVals) {
            const dy = Math.abs(activeEdgeY - tv);
            if (dy <= bestDy) {
              bestDy = dy;
              matchedY = {
                guideY: tv,
                anchor: corner.includes('n') ? 'top' : 'bottom',
                target: t,
                spanX1: t.isPageCenter ? 0 : Math.max(0, Math.min(x, t.x) - 10),
                spanX2: t.isPageCenter ? pageUnscaledW : Math.min(pageUnscaledW, Math.max(x + w, t.right) + 10),
              };
            }
          }
        }
        if (matchedY) {
          if (corner.includes('n')) {
            const nextH = Math.max(12, bottomEdge - matchedY.guideY);
            y = bottomEdge - nextH;
            h = nextH;
          } else {
            h = Math.max(12, matchedY.guideY - y);
          }
        }
      }

      if (snapToGrid && gridSpacing > 0) {
        const gTol = Math.min(Math.max(5, gridSpacing * 0.46), 16);
        if (!matchedX) {
          const gx = Math.round(activeEdgeX / gridSpacing) * gridSpacing;
          if (Math.abs(activeEdgeX - gx) <= gTol) {
            if (corner.includes('w')) {
              const nextW = Math.max(12, rightEdge - gx);
              x = rightEdge - nextW;
              w = nextW;
            } else {
              w = Math.max(12, gx - x);
            }
            snappedToGridX = true;
            gridGuideX = gx;
          }
        }
        if (!matchedY) {
          const gy = Math.round(activeEdgeY / gridSpacing) * gridSpacing;
          if (Math.abs(activeEdgeY - gy) <= gTol) {
            if (corner.includes('n')) {
              const nextH = Math.max(12, bottomEdge - gy);
              y = bottomEdge - nextH;
              h = nextH;
            } else {
              h = Math.max(12, gy - y);
            }
            snappedToGridY = true;
            gridGuideY = gy;
          }
        }
      }

      const finalRect = {
        x: Math.max(0, Math.round(x * 10) / 10),
        y: Math.max(0, Math.round(y * 10) / 10),
        width: Math.max(12, Math.round(w * 10) / 10),
        height: Math.max(12, Math.round(h * 10) / 10),
      };
      setActiveDragGuide(null);
      setActiveBoxDragGuide({
        ...finalRect,
        guide: {
          x: finalRect.x,
          y: finalRect.y,
          matchedX,
          matchedY,
          snappedToGridX,
          snappedToGridY,
          gridGuideX,
          gridGuideY,
        },
      });
      return finalRect;
    },
    [pageUnscaledW, pageUnscaledH, getFilteredBoxTargets, snapToGrid, snapToLines, gridSpacing]
  );

  useEffect(() => {
    if (activeTool !== 'text') {
      setHoverPreview(null);
    }
  }, [activeTool]);

  const activeGuideDisplay =
    activeDragGuide ||
    (activeTool === 'text' && hoverPreview && !hoveredTextHitbox ? hoverPreview : null) ||
    selectedTextGuide;

  const layerRanks = useMemo(
    () => getPageLayerRanks(page),
    [page.annotations, page.textChanges]
  );

  const minorGridPx = Math.max(4, gridSpacing * page.scale);
  const majorGridPx = minorGridPx * 4;

  return (
    <div
      style={{ width, height, position: 'relative', isolation: 'isolate' }}
      onMouseDown={onMouseDown}
      onMouseMove={(e) => {
        onMouseMove(e);
        if (activeTool === 'text' && !isDrawing && !activeDragGuide) {
          const rect = (e.currentTarget as HTMLDivElement).getBoundingClientRect();
          const res = computeClickSnap(e.clientX, e.clientY, rect, e.shiftKey);
          setHoverPreview({ leftX: res.leftX, baselineY: res.baselineY, boxY: res.boxY, guide: res.guide });
        }
      }}
      onMouseLeave={() => {
        setHoverPreview(null);
        setHoveredTextHitbox(false);
      }}
      onMouseUp={onMouseUp}
      onClick={(e) => {
        e.stopPropagation();
        if (activeTool === 'text') {
          const rect = (e.currentTarget as HTMLDivElement).getBoundingClientRect();
          const res = computeClickSnap(e.clientX, e.clientY, rect, e.shiftKey);
          onPageClick(e, { x: res.boxX, y: res.boxY });
          return;
        }
        onPageClick(e);
      }}
      className={`bg-white shadow-xl ${
        activeTool === 'hand'
          ? 'cursor-grab'
          : activeTool === 'text'
          ? 'cursor-text'
          : activeTool === 'cursor'
          ? 'cursor-default'
          : 'cursor-crosshair'
      }`}
    >
      <canvas
        ref={canvasRef}
        className="block pointer-events-none origin-top-left"
        style={{ width: '100%', height: '100%' }}
      />

      {/* Visual Alignment Grid Overlay for placing & lining up new text */}
      {isGridVisible && (() => {
        const opacityRatio = Math.max(0, Math.min(1, gridOpacity / 100));
        const minorStroke = `rgba(14, 165, 233, ${(0.06 + 0.34 * opacityRatio).toFixed(3)})`;
        const majorStroke = `rgba(2, 132, 199, ${(0.12 + 0.52 * opacityRatio).toFixed(3)})`;
        const dotFill = `rgba(2, 132, 199, ${(0.16 + 0.62 * opacityRatio).toFixed(3)})`;
        return (
          <svg
            className="pointer-events-none"
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              zIndex: 10,
            }}
          >
            <defs>
              <pattern id={`pdf-minor-grid-${index}`} width={minorGridPx} height={minorGridPx} patternUnits="userSpaceOnUse">
                <path
                  d={`M ${minorGridPx} 0 L 0 0 0 ${minorGridPx}`}
                  fill="none"
                  stroke={minorStroke}
                  strokeWidth="1"
                />
              </pattern>
              <pattern id={`pdf-major-grid-${index}`} width={majorGridPx} height={majorGridPx} patternUnits="userSpaceOnUse">
                <rect width={majorGridPx} height={majorGridPx} fill={`url(#pdf-minor-grid-${index})`} />
                <path
                  d={`M ${majorGridPx} 0 L 0 0 0 ${majorGridPx}`}
                  fill="none"
                  stroke={majorStroke}
                  strokeWidth="1"
                />
                <circle cx="0" cy="0" r="1.3" fill={dotFill} />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill={`url(#pdf-major-grid-${index})`} />
          </svg>
        );
      })()}

      {/* Interactive hitboxes for existing PDF text (Sejda-style inline editing in Text & Select modes) */}
      {!page.isInserted &&
        originalDims &&
        allowOriginalTextClick &&
        textItems.map((item) => {
          if (page.textChanges[item.id]) return null;

          const left = item.viewportX * page.scale;
          const top = (item.viewportY - item.height * 0.92) * page.scale;
          const w = Math.max(12, item.width * page.scale);
          const h = Math.max(12, item.height * 1.18 * page.scale);

          const openInlineEditor = (e: React.MouseEvent) => {
            e.stopPropagation();
            const change: TextChange = {
              id: item.id,
              originalText: item.str,
              newText: item.str,
              origX: item.x,
              origY: item.y,
              origWidth: item.width,
              origHeight: item.height,
              x: item.x,
              y: item.y,
              width: item.width,
              height: item.height,
              viewportX: item.viewportX,
              viewportY: item.viewportY,
              origViewportX: item.viewportX,
              origViewportY: item.viewportY,
              fontSize: Math.round(item.height * 10) / 10,
              fontFamily: item.fontFamily,
              fontWeight: item.fontWeight,
              fontStyle: item.fontStyle,
              color: item.color,
              bgColor: item.bgColor,
              textDecoration: 'none',
              origFontSize: Math.round(item.height * 10) / 10,
              origFontFamily: item.fontFamily,
              origFontWeight: item.fontWeight,
              origFontStyle: item.fontStyle,
              origColor: item.color,
              transform: item.transform,
              isNew: true,
            };
            onEdit(change, false);
            onSelect(item.id);
          };

          return (
            <div
              key={item.id}
              onMouseEnter={() => setHoveredTextHitbox(true)}
              onMouseLeave={() => setHoveredTextHitbox(false)}
              onMouseDown={(e) => e.stopPropagation()}
              onClick={openInlineEditor}
              style={{
                position: 'absolute',
                left,
                top,
                width: w,
                height: h,
                cursor: 'text',
                zIndex: 12,
              }}
              className="hover:ring-2 hover:ring-brand-400 transition-colors rounded-sm"
              title="Click to edit text"
            />
          );
        })}

      {/* Search highlights */}
      {pageMatches.map((match) => {
        const isCurrent = currentMatchId === match.id;
        return (
          <div
            key={match.id}
            id={`search-match-${match.id}`}
            style={{
              position: 'absolute',
              left: match.x * page.scale,
              top: match.y * page.scale,
              width: match.width * page.scale,
              height: match.height * page.scale,
              backgroundColor: isCurrent ? 'rgba(249, 115, 22, 0.5)' : 'rgba(250, 204, 21, 0.38)',
              border: isCurrent ? '2px solid #ea580c' : '1px solid rgba(217, 119, 6, 0.55)',
              borderRadius: '2px',
              boxShadow: isCurrent ? '0 0 0 2px rgba(249, 115, 22, 0.25)' : 'none',
              zIndex: isCurrent ? 32 : 30,
              pointerEvents: 'none',
              transition: 'background-color 150ms ease, border-color 150ms ease',
            }}
          />
        );
      })}

      {/* Active edited PDF text items */}
      {Object.values(page.textChanges).map((change: TextChange) => (
        <EditableTextItem
          key={change.id}
          change={change}
          scale={page.scale}
          pageRotation={page.rotation}
          pageWidth={originalDims ? originalDims.width : 612}
          onSave={(updates, record) => onEditChange(change.id, updates, change, record)}
          onRemove={() => onRemoveChange(change.id)}
          onDuplicate={() => onDuplicate(change)}
          onBringToFront={() => onBringToFront(change.id)}
          onSendToBack={() => onSendToBack(change.id)}
          layerZIndex={40 + (layerRanks.get(change.id) ?? 0)}
          isSelected={selectedId === change.id}
          onSelect={() => onSelect(change.id)}
          onDragComplete={onDragComplete}
          onSnapMove={handleSnapEditableDrag}
          onSnapEnd={() => setActiveDragGuide(null)}
        />
      ))}

      {/* User-added annotations */}
      {page.annotations.map((ann) => (
        <AnnotationItem
          key={ann.id}
          ann={ann}
          isSelected={selectedId === ann.id}
          onSelect={() => onSelect(ann.id)}
          scale={page.scale}
          pageWidth={originalDims ? originalDims.width : 612}
          onUpdate={(updates, record) => onUpdateAnnotation(ann.id, updates, record)}
          onDelete={() => onDeleteAnnotation(ann.id)}
          onDuplicate={() => onDuplicateAnnotation(ann.id)}
          onBringToFront={() => onBringToFront(ann.id)}
          onSendToBack={() => onSendToBack(ann.id)}
          layerZIndex={40 + (layerRanks.get(ann.id) ?? 0)}
          onDragComplete={onDragComplete}
          onSnapTextDrag={handleSnapTextDrag}
          onSnapTextDragEnd={() => setActiveDragGuide(null)}
          onSnapBoxDrag={handleSnapBoxDrag}
          onSnapBoxResize={handleSnapBoxResize}
          onSnapBoxDragEnd={() => setActiveBoxDragGuide(null)}
        />
      ))}

      {/* Smart Baseline & Column Alignment Guides Overlay */}
      {activeGuideDisplay && (
        <svg
          className="pointer-events-none"
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            overflow: 'visible',
            zIndex: 1200,
          }}
        >
          {/* Matched reference PDF line highlight box so user sees exact line they align with */}
          {activeGuideDisplay.guide.matchedH && (
            <rect
              x={activeGuideDisplay.guide.matchedH.leftX * page.scale - 2}
              y={(activeGuideDisplay.guide.matchedH.baselineY - activeGuideDisplay.guide.matchedH.height * 0.92) * page.scale}
              width={Math.max(8, (activeGuideDisplay.guide.matchedH.rightX - activeGuideDisplay.guide.matchedH.leftX) * page.scale + 4)}
              height={Math.max(8, activeGuideDisplay.guide.matchedH.height * 1.16 * page.scale)}
              rx="2"
              fill="rgba(236, 72, 153, 0.12)"
              stroke="rgba(236, 72, 153, 0.72)"
              strokeWidth="1.2"
              strokeDasharray="3 2"
            />
          )}

          {/* Full-page horizontal baseline guide */}
          <line
            x1={0}
            y1={activeGuideDisplay.baselineY * page.scale}
            x2={width}
            y2={activeGuideDisplay.baselineY * page.scale}
            stroke={activeGuideDisplay.guide.matchedH ? '#ec4899' : '#0284c7'}
            strokeWidth={activeGuideDisplay.guide.matchedH || activeGuideDisplay.guide.snappedToGridY ? '1.5' : '1'}
            strokeDasharray={activeGuideDisplay.guide.matchedH || activeGuideDisplay.guide.snappedToGridY ? 'none' : '4 3'}
            opacity={activeGuideDisplay.guide.matchedH || activeGuideDisplay.guide.snappedToGridY ? 0.92 : 0.6}
          />

          {/* Full-page vertical column guide */}
          <line
            x1={activeGuideDisplay.leftX * page.scale}
            y1={0}
            x2={activeGuideDisplay.leftX * page.scale}
            y2={height}
            stroke={activeGuideDisplay.guide.matchedV ? '#ec4899' : '#0284c7'}
            strokeWidth={activeGuideDisplay.guide.matchedV || activeGuideDisplay.guide.snappedToGridX ? '1.5' : '1'}
            strokeDasharray={activeGuideDisplay.guide.matchedV || activeGuideDisplay.guide.snappedToGridX ? 'none' : '4 3'}
            opacity={activeGuideDisplay.guide.matchedV || activeGuideDisplay.guide.snappedToGridX ? 0.9 : 0.55}
          />

          {/* Intersection crosshair dot */}
          <circle
            cx={activeGuideDisplay.leftX * page.scale}
            cy={activeGuideDisplay.baselineY * page.scale}
            r="3.2"
            fill={activeGuideDisplay.guide.matchedH || activeGuideDisplay.guide.matchedV ? '#ec4899' : '#0284c7'}
          />

          {/* Hover ghost box before clicking in New Text mode */}
          {activeTool === 'text' && hoverPreview && !hoveredTextHitbox && !activeDragGuide && (
            <g>
              <rect
                x={(hoverPreview.leftX - getTextAnnLeftOffsetPt(page.scale)) * page.scale}
                y={hoverPreview.boxY * page.scale}
                width={Math.max(76, textSettings.fontSize * 5 * page.scale)}
                height={Math.max(18, textSettings.fontSize * 1.2 * page.scale + 4)}
                rx="3"
                fill="rgba(14, 165, 233, 0.08)"
                stroke={hoverPreview.guide.matchedH ? '#ec4899' : '#0284c7'}
                strokeWidth="1.2"
                strokeDasharray="3 2"
              />
              <line
                x1={hoverPreview.leftX * page.scale}
                y1={(hoverPreview.baselineY - textSettings.fontSize * 0.88) * page.scale}
                x2={hoverPreview.leftX * page.scale}
                y2={(hoverPreview.baselineY + textSettings.fontSize * 0.2) * page.scale}
                stroke={hoverPreview.guide.matchedH ? '#ec4899' : '#0284c7'}
                strokeWidth="1.8"
              />
            </g>
          )}
        </svg>
      )}

      {/* Compact alignment badge next to baseline guide */}
      {activeGuideDisplay &&
        (activeGuideDisplay.guide.matchedH ||
          activeGuideDisplay.guide.matchedV ||
          activeGuideDisplay.guide.snappedToGridX ||
          activeGuideDisplay.guide.snappedToGridY ||
          activeDragGuide) && (
        <div
          className="pointer-events-none select-none shadow-md"
          style={{
            position: 'absolute',
            left: Math.min(width - 150, Math.max(6, activeGuideDisplay.leftX * page.scale + 8)),
            top: Math.max(6, activeGuideDisplay.baselineY * page.scale - 26),
            zIndex: 1205,
          }}
        >
          <div
            className={`px-2 py-0.5 rounded-md text-[10px] font-bold tracking-tight text-white whitespace-nowrap ${
              activeGuideDisplay.guide.matchedH || activeGuideDisplay.guide.matchedV ? 'bg-pink-600' : 'bg-sky-600'
            }`}
          >
            {activeGuideDisplay.guide.matchedH
              ? activeGuideDisplay.guide.matchedV?.kind === 'left'
                ? 'Line + Column Aligned'
                : activeGuideDisplay.guide.matchedV?.kind === 'inline-after'
                ? 'Inline Aligned (+6pt)'
                : activeGuideDisplay.guide.snappedToGridX
                ? 'Line + Grid X Aligned'
                : 'Line Baseline Aligned'
              : activeGuideDisplay.guide.matchedV
              ? activeGuideDisplay.guide.snappedToGridY
                ? 'Column + Grid Y Aligned'
                : 'Column Aligned'
              : activeGuideDisplay.guide.snappedToGridX && activeGuideDisplay.guide.snappedToGridY
              ? `Grid Snap · X:${Math.round(activeGuideDisplay.leftX)} Y:${Math.round(activeGuideDisplay.baselineY)}`
              : activeGuideDisplay.guide.snappedToGridX || activeGuideDisplay.guide.snappedToGridY
              ? `Grid ${activeGuideDisplay.guide.snappedToGridX ? 'Vertical' : 'Horizontal'} Snap`
              : `X:${Math.round(activeGuideDisplay.leftX)} · Y:${Math.round(activeGuideDisplay.baselineY)}`}
          </div>
        </div>
      )}

      {/* Box & Shape Smart Alignment Guides + Grid Snap Overlay */}
      {activeBoxDragGuide && (
        <>
          <svg
            className="pointer-events-none"
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              overflow: 'visible',
              zIndex: 1202,
            }}
          >
            {/* Reference target highlight when aligned */}
            {activeBoxDragGuide.guide.matchedX && !activeBoxDragGuide.guide.matchedX.target.isPageCenter && (
              <rect
                x={activeBoxDragGuide.guide.matchedX.target.x * page.scale - 1}
                y={activeBoxDragGuide.guide.matchedX.target.y * page.scale - 1}
                width={Math.max(4, activeBoxDragGuide.guide.matchedX.target.width * page.scale + 2)}
                height={Math.max(4, activeBoxDragGuide.guide.matchedX.target.height * page.scale + 2)}
                rx="2"
                fill="rgba(236, 72, 153, 0.08)"
                stroke="rgba(236, 72, 153, 0.65)"
                strokeWidth="1.2"
                strokeDasharray="3 2"
              />
            )}
            {activeBoxDragGuide.guide.matchedY &&
              !activeBoxDragGuide.guide.matchedY.target.isPageCenter &&
              activeBoxDragGuide.guide.matchedY.target.id !== activeBoxDragGuide.guide.matchedX?.target.id && (
                <rect
                  x={activeBoxDragGuide.guide.matchedY.target.x * page.scale - 1}
                  y={activeBoxDragGuide.guide.matchedY.target.y * page.scale - 1}
                  width={Math.max(4, activeBoxDragGuide.guide.matchedY.target.width * page.scale + 2)}
                  height={Math.max(4, activeBoxDragGuide.guide.matchedY.target.height * page.scale + 2)}
                  rx="2"
                  fill="rgba(236, 72, 153, 0.08)"
                  stroke="rgba(236, 72, 153, 0.65)"
                  strokeWidth="1.2"
                  strokeDasharray="3 2"
                />
              )}

            {/* Vertical smart alignment guide */}
            {activeBoxDragGuide.guide.matchedX && (
              <>
                <line
                  x1={activeBoxDragGuide.guide.matchedX.guideX * page.scale}
                  y1={activeBoxDragGuide.guide.matchedX.spanY1 * page.scale}
                  x2={activeBoxDragGuide.guide.matchedX.guideX * page.scale}
                  y2={activeBoxDragGuide.guide.matchedX.spanY2 * page.scale}
                  stroke="#ec4899"
                  strokeWidth="1.5"
                  strokeDasharray={activeBoxDragGuide.guide.matchedX.target.isPageCenter ? '5 3' : 'none'}
                  opacity={0.94}
                />
                <circle
                  cx={activeBoxDragGuide.guide.matchedX.guideX * page.scale}
                  cy={(activeBoxDragGuide.y + activeBoxDragGuide.height / 2) * page.scale}
                  r="3"
                  fill="#ec4899"
                />
              </>
            )}

            {/* Horizontal smart alignment guide */}
            {activeBoxDragGuide.guide.matchedY && (
              <>
                <line
                  x1={activeBoxDragGuide.guide.matchedY.spanX1 * page.scale}
                  y1={activeBoxDragGuide.guide.matchedY.guideY * page.scale}
                  x2={activeBoxDragGuide.guide.matchedY.spanX2 * page.scale}
                  y2={activeBoxDragGuide.guide.matchedY.guideY * page.scale}
                  stroke="#ec4899"
                  strokeWidth="1.5"
                  strokeDasharray={activeBoxDragGuide.guide.matchedY.target.isPageCenter ? '5 3' : 'none'}
                  opacity={0.94}
                />
                <circle
                  cx={(activeBoxDragGuide.x + activeBoxDragGuide.width / 2) * page.scale}
                  cy={activeBoxDragGuide.guide.matchedY.guideY * page.scale}
                  r="3"
                  fill="#ec4899"
                />
              </>
            )}

            {/* Grid snap X guide */}
            {activeBoxDragGuide.guide.snappedToGridX &&
              activeBoxDragGuide.guide.gridGuideX !== undefined && (
                <line
                  x1={activeBoxDragGuide.guide.gridGuideX * page.scale}
                  y1={0}
                  x2={activeBoxDragGuide.guide.gridGuideX * page.scale}
                  y2={height}
                  stroke="#0284c7"
                  strokeWidth="1.35"
                  opacity={0.85}
                />
              )}

            {/* Grid snap Y guide */}
            {activeBoxDragGuide.guide.snappedToGridY &&
              activeBoxDragGuide.guide.gridGuideY !== undefined && (
                <line
                  x1={0}
                  y1={activeBoxDragGuide.guide.gridGuideY * page.scale}
                  x2={width}
                  y2={activeBoxDragGuide.guide.gridGuideY * page.scale}
                  stroke="#0284c7"
                  strokeWidth="1.35"
                  opacity={0.85}
                />
              )}

            {/* Grid intersection dot */}
            {activeBoxDragGuide.guide.snappedToGridX &&
              activeBoxDragGuide.guide.snappedToGridY &&
              activeBoxDragGuide.guide.gridGuideX !== undefined &&
              activeBoxDragGuide.guide.gridGuideY !== undefined && (
                <circle
                  cx={activeBoxDragGuide.guide.gridGuideX * page.scale}
                  cy={activeBoxDragGuide.guide.gridGuideY * page.scale}
                  r="3.2"
                  fill="#0284c7"
                />
              )}
          </svg>

          {/* Compact alignment readout badge */}
          <div
            className="pointer-events-none select-none shadow-md"
            style={{
              position: 'absolute',
              left: Math.min(width - 170, Math.max(6, activeBoxDragGuide.x * page.scale)),
              top: Math.max(
                6,
                activeBoxDragGuide.y * page.scale < 34
                  ? (activeBoxDragGuide.y + activeBoxDragGuide.height) * page.scale + 8
                  : activeBoxDragGuide.y * page.scale - 26
              ),
              zIndex: 1206,
            }}
          >
            <div
              className={`px-2 py-0.5 rounded-md text-[10px] font-bold tracking-tight text-white whitespace-nowrap ${
                activeBoxDragGuide.guide.matchedX || activeBoxDragGuide.guide.matchedY
                  ? 'bg-pink-600'
                  : activeBoxDragGuide.guide.snappedToGridX || activeBoxDragGuide.guide.snappedToGridY
                  ? 'bg-sky-600'
                  : 'bg-slate-700'
              }`}
            >
              {(() => {
                const { matchedX, matchedY, snappedToGridX, snappedToGridY } = activeBoxDragGuide.guide;
                const xLabel = matchedX
                  ? matchedX.target.isPageCenter
                    ? 'Page Center X'
                    : `${matchedX.anchor[0].toUpperCase() + matchedX.anchor.slice(1)} Aligned`
                  : snappedToGridX
                  ? 'Grid X'
                  : null;
                const yLabel = matchedY
                  ? matchedY.target.isPageCenter
                    ? 'Page Center Y'
                    : `${matchedY.anchor[0].toUpperCase() + matchedY.anchor.slice(1)} Aligned`
                  : snappedToGridY
                  ? 'Grid Y'
                  : null;
                if (xLabel && yLabel) return `${xLabel} · ${yLabel}`;
                if (xLabel) return xLabel;
                if (yLabel) return yLabel;
                return `X:${Math.round(activeBoxDragGuide.x)} · Y:${Math.round(activeBoxDragGuide.y)}`;
              })()}
            </div>
          </div>
        </>
      )}

      {/* Live drawing preview overlay */}
      {isDrawing && (
        <svg
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: '100%',
            height: '100%',
            pointerEvents: 'none',
            overflow: 'visible',
            zIndex: 1250,
          }}
        >
          {(activeTool === 'annotate-pen' || activeTool === 'annotate-highlight') && currentPath.length > 1 && (
            <path
              d={`M ${currentPath.map((p) => `${p.x * page.scale} ${p.y * page.scale}`).join(' L ')}`}
              stroke={activeTool === 'annotate-highlight' ? annotateSettings.highlightColor : annotateSettings.penColor}
              strokeWidth={
                (activeTool === 'annotate-highlight' ? annotateSettings.highlightWidth : annotateSettings.penWidth) *
                page.scale
              }
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={activeTool === 'annotate-highlight' ? 0.35 : 1}
            />
          )}

          {dragStart &&
            currentPath.length > 0 &&
            (activeTool.startsWith('shape-') || activeTool === 'link' || activeTool === 'whiteout') &&
            (() => {
              const startX = dragStart.x * page.scale;
              const startY = dragStart.y * page.scale;
              const endPt = currentPath[currentPath.length - 1];
              const currentX = endPt.x * page.scale;
              const currentY = endPt.y * page.scale;
              const x = Math.min(startX, currentX);
              const y = Math.min(startY, currentY);
              const w = Math.abs(currentX - startX);
              const h = Math.abs(currentY - startY);

              if (activeTool === 'shape-line') {
                return (
                  <line
                    x1={startX}
                    y1={startY}
                    x2={currentX}
                    y2={currentY}
                    stroke={shapeSettings.strokeColor}
                    strokeWidth={shapeSettings.strokeWidth * page.scale}
                  />
                );
              }
              if (activeTool === 'shape-arrow' || activeTool === 'shape-double-arrow') {
                const strokePx = shapeSettings.strokeWidth * page.scale;
                const geom = buildArrowGeometry(
                  { x: startX, y: startY },
                  { x: currentX, y: currentY },
                  strokePx,
                  activeTool === 'shape-double-arrow'
                );
                return (
                  <g>
                    <line
                      x1={geom.lineStart.x}
                      y1={geom.lineStart.y}
                      x2={geom.lineEnd.x}
                      y2={geom.lineEnd.y}
                      stroke={shapeSettings.strokeColor}
                      strokeWidth={strokePx}
                      strokeLinecap="round"
                    />
                    {geom.headPaths.map((hp, i) => (
                      <path key={i} d={hp} fill={shapeSettings.strokeColor} />
                    ))}
                  </g>
                );
              }
              if (activeTool === 'shape-circle') {
                return (
                  <ellipse
                    cx={x + w / 2}
                    cy={y + h / 2}
                    rx={w / 2}
                    ry={h / 2}
                    stroke={shapeSettings.strokeColor}
                    strokeWidth={shapeSettings.strokeWidth * page.scale}
                    fill={shapeSettings.fillColor !== 'transparent' ? shapeSettings.fillColor : 'none'}
                  />
                );
              }
              if (activeTool === 'shape-rect') {
                return (
                  <rect
                    x={x}
                    y={y}
                    width={w}
                    height={h}
                    stroke={shapeSettings.strokeColor}
                    strokeWidth={shapeSettings.strokeWidth * page.scale}
                    fill={shapeSettings.fillColor !== 'transparent' ? shapeSettings.fillColor : 'none'}
                  />
                );
              }
              if (activeTool.startsWith('shape-')) {
                const shapeKind = activeTool.replace('shape-', '') as BoxShapeType;
                const strokePx = shapeSettings.strokeWidth * page.scale;
                const pathLocal = buildBoxShapeSvgPath(shapeKind, Math.max(2, w), Math.max(2, h), strokePx / 2);
                return (
                  <g transform={`translate(${x}, ${y})`}>
                    <path
                      d={pathLocal}
                      stroke={shapeSettings.strokeColor}
                      strokeWidth={strokePx}
                      strokeLinejoin="round"
                      fill={shapeSettings.fillColor !== 'transparent' ? shapeSettings.fillColor : 'none'}
                    />
                  </g>
                );
              }
              if (activeTool === 'whiteout') {
                return (
                  <rect
                    x={x}
                    y={y}
                    width={w}
                    height={h}
                    fill={whiteoutColor}
                  />
                );
              }
              if (activeTool === 'link') {
                return (
                  <rect
                    x={x}
                    y={y}
                    width={w}
                    height={h}
                    stroke="#0284c7"
                    strokeWidth={1.5}
                    fill="rgba(14,165,233,0.14)"
                    strokeDasharray="4"
                  />
                );
              }
              return null;
            })()}
        </svg>
      )}
    </div>
  );
};

// --- MAIN PDF EDITOR ---

const PdfEditor: React.FC = () => {
  const { t } = useLanguage();

  const [file, setFile] = useState<File | null>(null);
  const [step, setStep] = useState<'upload' | 'editor' | 'success'>('upload');
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [pages, setPages] = useState<PageState[]>([]);
  const [history, setHistory] = useState<PageState[][]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [activeTool, setActiveTool] = useState<ToolType>('text');
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);

  const [textSettings, setTextSettings] = useState({
    fontSize: 14,
    fontFamily: 'Helvetica',
    color: '#000000',
    fontWeight: 'normal' as 'normal' | 'bold',
    fontStyle: 'normal' as 'normal' | 'italic',
  });

  const [shapeSettings, setShapeSettings] = useState({
    strokeColor: '#000000',
    fillColor: 'transparent',
    strokeWidth: 2,
  });
  const lastFilledShapeColorRef = useRef<string>('#bae6fd');

  const [annotateSettings, setAnnotateSettings] = useState({
    penColor: '#2563eb',
    penWidth: 2,
    highlightColor: '#facc15',
    highlightWidth: 14,
  });

  const [whiteoutColor, setWhiteoutColor] = useState('#ffffff');

  // Alignment grid & smart snapping state
  const [showTextGrid, setShowTextGrid] = useState(true);
  const [gridOpacity, setGridOpacity] = useState(55);
  const [snapToGrid, setSnapToGrid] = useState(true);
  const [snapToLines, setSnapToLines] = useState(true);
  const [gridSpacing, setGridSpacing] = useState(12);

  // Signature workflow state
  const [isSignModalOpen, setIsSignModalOpen] = useState(false);
  const [savedSignatures, setSavedSignatures] = useState<SavedSignature[]>([]);
  const [pendingSignature, setPendingSignature] = useState<{ dataUrl: string; width: number; height: number } | null>(null);

  // Search state
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [findText, setFindText] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [searchResults, setSearchResults] = useState<SearchMatch[]>([]);
  const [currentMatchIndex, setCurrentMatchIndex] = useState(0);
  const [searchLoading, setSearchLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [matchCase, setMatchCase] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const [highlightMatchColor, setHighlightMatchColor] = useState('#facc15');
  const [highlightAllNotice, setHighlightAllNotice] = useState<string | null>(null);
  const [showReplaceControls, setShowReplaceControls] = useState(false);

  const [selectedPageIdx, setSelectedPageIdx] = useState<number | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [processing, setProcessing] = useState(false);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState({ x: 0, y: 0, scrollLeft: 0, scrollTop: 0 });
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (historyIndex > 0) {
      emitDocumentDirty();
    }
  }, [historyIndex]);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchResultsRef = useRef<SearchMatch[]>(searchResults);
  searchResultsRef.current = searchResults;

  const [isDrawing, setIsDrawing] = useState(false);
  const [currentPath, setCurrentPath] = useState<{ x: number; y: number }[]>([]);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);

  const pagesRef = useRef<PageState[]>(pages);
  pagesRef.current = pages;
  const historyIndexRef = useRef<number>(historyIndex);
  historyIndexRef.current = historyIndex;
  const lastDragEndTimeRef = useRef<number>(0);

  const updatePages = useCallback(
    (updater: PageState[] | ((prev: PageState[]) => PageState[]), addToHistoryStack = true) => {
      const nextPages = typeof updater === 'function' ? updater(pagesRef.current) : updater;
      pagesRef.current = nextPages;
      setPages(nextPages);
      if (addToHistoryStack) {
        const baseIdx = historyIndexRef.current;
        setHistory((prevHist) => {
          const sliced = prevHist.slice(0, baseIdx + 1);
          const pushed = [...sliced, JSON.parse(JSON.stringify(nextPages))];
          historyIndexRef.current = pushed.length - 1;
          setHistoryIndex(pushed.length - 1);
          return pushed;
        });
      }
    },
    []
  );

  const undo = useCallback(() => {
    if (historyIndex > 0) {
      const nextIdx = historyIndex - 1;
      const snapshot = JSON.parse(JSON.stringify(history[nextIdx]));
      historyIndexRef.current = nextIdx;
      pagesRef.current = snapshot;
      setHistoryIndex(nextIdx);
      setPages(snapshot);
      setSelectedId(null);
    }
  }, [historyIndex, history]);

  const redo = useCallback(() => {
    if (historyIndex < history.length - 1) {
      const nextIdx = historyIndex + 1;
      const snapshot = JSON.parse(JSON.stringify(history[nextIdx]));
      historyIndexRef.current = nextIdx;
      pagesRef.current = snapshot;
      setHistoryIndex(nextIdx);
      setPages(snapshot);
      setSelectedId(null);
    }
  }, [historyIndex, history]);

  const selectedElement = useMemo(() => {
    if (!selectedId) return null;
    for (let pIdx = 0; pIdx < pages.length; pIdx++) {
      const p = pages[pIdx];
      const chg = p.textChanges[selectedId];
      if (chg && chg.newText !== '') {
        return { pageIdx: pIdx, kind: 'textChange' as const, item: chg };
      }
      const ann = p.annotations.find((a) => a.id === selectedId);
      if (ann) {
        return { pageIdx: pIdx, kind: 'annotation' as const, item: ann };
      }
    }
    return null;
  }, [selectedId, pages]);

  const reorderElement = useCallback(
    (pageIdx: number, id: string, direction: 'front' | 'back') => {
      const currentPages = pagesRef.current;
      const targetPage = currentPages[pageIdx];
      if (!targetPage) return;
      const { page: updatedPage, changed } = reorderPageElement(targetPage, id, direction);
      if (!changed) return;
      const nextPages = [...currentPages];
      nextPages[pageIdx] = updatedPage;
      updatePages(nextPages, true);
    },
    [updatePages]
  );

  const duplicateElement = useCallback(
    (pageIdx: number, id: string) => {
      const currentPages = pagesRef.current;
      const targetPage = currentPages[pageIdx];
      if (!targetPage) return;
      const nextZ = getNextPageZOrder(targetPage);
      const offset = 16;

      const chg = targetPage.textChanges[id];
      if (chg && chg.newText !== '') {
        const newAnn: Annotation = {
          id: uid(),
          type: 'text',
          x: Math.round((chg.viewportX + offset) * 10) / 10,
          y: Math.round(Math.max(0, chg.viewportY - chg.fontSize + offset) * 10) / 10,
          content: chg.newText,
          fontSize: chg.fontSize,
          fontFamily: chg.fontFamily,
          color: chg.color || '#000000',
          fontWeight: chg.fontWeight,
          fontStyle: chg.fontStyle,
          textDecoration: chg.textDecoration,
          textAlign: chg.textAlign,
          boxWidth: chg.boxWidth,
          zOrder: nextZ,
          isNew: false,
        };
        const nextPages = [...currentPages];
        nextPages[pageIdx] = {
          ...targetPage,
          annotations: [...targetPage.annotations, newAnn],
        };
        updatePages(nextPages, true);
        setSelectedPageIdx(pageIdx);
        setSelectedId(newAnn.id);
        return;
      }

      const targetAnn = targetPage.annotations.find((a) => a.id === id);
      if (!targetAnn) return;
      const copy: Annotation = {
        ...targetAnn,
        id: uid(),
        x: Math.round((targetAnn.x + offset) * 10) / 10,
        y: Math.round((targetAnn.y + offset) * 10) / 10,
        points: targetAnn.points
          ? targetAnn.points.map((pt) => ({
              x: Math.round((pt.x + offset) * 10) / 10,
              y: Math.round((pt.y + offset) * 10) / 10,
            }))
          : undefined,
        zOrder: nextZ,
        isNew: false,
      };
      const nextPages = [...currentPages];
      nextPages[pageIdx] = {
        ...targetPage,
        annotations: [...targetPage.annotations, copy],
      };
      updatePages(nextPages, true);
      setSelectedPageIdx(pageIdx);
      setSelectedId(copy.id);
    },
    [updatePages]
  );

  const bringSelectedToFront = useCallback(() => {
    if (!selectedElement) return;
    window.dispatchEvent(new Event('toolazon:commit-text-edit'));
    reorderElement(selectedElement.pageIdx, selectedElement.item.id, 'front');
  }, [selectedElement, reorderElement]);

  const sendSelectedToBack = useCallback(() => {
    if (!selectedElement) return;
    window.dispatchEvent(new Event('toolazon:commit-text-edit'));
    reorderElement(selectedElement.pageIdx, selectedElement.item.id, 'back');
  }, [selectedElement, reorderElement]);

  const duplicateSelected = useCallback(() => {
    if (!selectedElement) return;
    window.dispatchEvent(new Event('toolazon:commit-text-edit'));
    duplicateElement(selectedElement.pageIdx, selectedElement.item.id);
  }, [selectedElement, duplicateElement]);

  const deleteSelected = useCallback(() => {
    if (selectedPageIdx === null || !selectedId) return;
    const newPages = [...pages];
    const page = { ...newPages[selectedPageIdx] };
    if (page.textChanges[selectedId]) {
      page.textChanges = {
        ...page.textChanges,
        [selectedId]: { ...page.textChanges[selectedId], newText: '', isNew: false },
      };
    } else {
      page.annotations = page.annotations.filter((a) => a.id !== selectedId);
    }
    newPages[selectedPageIdx] = page;
    updatePages(newPages, true);
    setSelectedId(null);
  }, [selectedPageIdx, selectedId, pages, updatePages]);

  // Global keyboard shortcuts (Ctrl+F, Ctrl+D, Undo, Redo, Delete, Escape) & dropdown close
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const activeTag = document.activeElement?.tagName;
      const inInput = activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT';

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f' && step === 'editor') {
        e.preventDefault();
        setIsSearchOpen(true);
        setOpenDropdown(null);
        setTimeout(() => {
          searchInputRef.current?.focus();
          searchInputRef.current?.select();
        }, 20);
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd' && !inInput && selectedElement) {
        e.preventDefault();
        duplicateSelected();
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !inInput) {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y' && !inInput) {
        e.preventDefault();
        redo();
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && !inInput && selectedId) {
        e.preventDefault();
        deleteSelected();
        return;
      }
      if (
        (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowRight') &&
        !inInput &&
        selectedId &&
        selectedPageIdx !== null
      ) {
        const page = pagesRef.current[selectedPageIdx];
        if (page) {
          const delta = e.shiftKey ? gridSpacing : 1;
          const dx = e.key === 'ArrowRight' ? delta : e.key === 'ArrowLeft' ? -delta : 0;
          const dy = e.key === 'ArrowDown' ? delta : e.key === 'ArrowUp' ? -delta : 0;
          const ann = page.annotations.find((a) => a.id === selectedId);
          const chg = page.textChanges[selectedId];
          if (ann) {
            e.preventDefault();
            updatePages((prev) => {
              const next = [...prev];
              if (!next[selectedPageIdx]) return prev;
              next[selectedPageIdx] = {
                ...next[selectedPageIdx],
                annotations: next[selectedPageIdx].annotations.map((a) =>
                  a.id === selectedId
                    ? { ...a, x: Math.max(0, Math.round((a.x + dx) * 10) / 10), y: Math.max(0, Math.round((a.y + dy) * 10) / 10) }
                    : a
                ),
              };
              return next;
            }, true);
            return;
          }
          if (chg) {
            e.preventDefault();
            const normRot = ((page.rotation % 360) + 360) % 360;
            let pdfDx = dx;
            let pdfDy = -dy;
            if (normRot === 90) {
              pdfDx = -dy;
              pdfDy = -dx;
            } else if (normRot === 180) {
              pdfDx = -dx;
              pdfDy = dy;
            } else if (normRot === 270) {
              pdfDx = dy;
              pdfDy = dx;
            }
            updatePages((prev) => {
              const next = [...prev];
              if (!next[selectedPageIdx] || !next[selectedPageIdx].textChanges[selectedId]) return prev;
              const cur = next[selectedPageIdx].textChanges[selectedId];
              next[selectedPageIdx] = {
                ...next[selectedPageIdx],
                textChanges: {
                  ...next[selectedPageIdx].textChanges,
                  [selectedId]: {
                    ...cur,
                    viewportX: Math.max(0, cur.viewportX + dx),
                    viewportY: Math.max(0, cur.viewportY + dy),
                    x: cur.x + pdfDx,
                    y: cur.y + pdfDy,
                  },
                },
              };
              return next;
            }, true);
            return;
          }
        }
      }
      if (e.key === 'Escape') {
        setOpenDropdown(null);
        if (isSearchOpen && document.activeElement === searchInputRef.current) {
          setIsSearchOpen(false);
          return;
        }
        if (!inInput) {
          setSelectedId(null);
          setPendingSignature(null);
        }
      }
    };

    const onWindowClick = () => setOpenDropdown(null);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('click', onWindowClick);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('click', onWindowClick);
    };
  }, [undo, redo, deleteSelected, duplicateSelected, selectedElement, selectedId, step, isSearchOpen]);

  const jumpToMatch = useCallback((idx: number, resultsList?: SearchMatch[]) => {
    const list = resultsList ?? searchResultsRef.current;
    if (list.length === 0) return;
    const wrapped = ((idx % list.length) + list.length) % list.length;
    setCurrentMatchIndex(wrapped);
    const match = list[wrapped];
    if (!match) return;
    setSelectedPageIdx(match.pageIndex);
    setTimeout(() => {
      const matchEl = document.getElementById(`search-match-${match.id}`);
      if (matchEl) {
        matchEl.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
      } else {
        document.getElementById(`page-${match.pageIndex}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 20);
  }, []);

  const clearSearch = useCallback(() => {
    setFindText('');
    setSearchResults([]);
    setCurrentMatchIndex(0);
    setHasSearched(false);
    setHighlightAllNotice(null);
  }, []);

  const performSearch = useCallback(
    async (scrollOnFirst = true) => {
      if (!file || !findText) {
        setSearchResults([]);
        setHasSearched(false);
        return;
      }
      setSearchLoading(true);
      setHighlightAllNotice(null);
      setErrorBanner(null);

      try {
        const arrayBuffer = await file.arrayBuffer();
        const pdf = await pdfjs.getDocument({ data: arrayBuffer }).promise;
        const matches: SearchMatch[] = [];

        const pattern = wholeWord ? `\\b${escapeRegExp(findText)}\\b` : escapeRegExp(findText);
        const regex = new RegExp(pattern, matchCase ? 'g' : 'gi');
        const activePages = pagesRef.current;

        const buildContextSnippet = (text: string, idx: number, len: number) => {
          const start = Math.max(0, idx - 18);
          const end = Math.min(text.length, idx + len + 18);
          const prefix = start > 0 ? '...' : '';
          const suffix = end < text.length ? '...' : '';
          return `${prefix}${text.slice(start, end).replace(/\s+/g, ' ').trim()}${suffix}`;
        };

        for (let pageIdx = 0; pageIdx < activePages.length; pageIdx++) {
          const pState = activePages[pageIdx];
          const editedRegions = Object.values(pState.textChanges || {}) as TextChange[];

          // 1. Original PDF text layer (respecting page rotation and masked/edited items)
          if (!pState.isInserted && pState.index >= 0 && pState.index < pdf.numPages) {
            const page = await pdf.getPage(pState.index + 1);
            const vp = page.getViewport({ scale: 1, rotation: pState.rotation || 0 });
            const textContent = await page.getTextContent();

            (textContent.items as any[]).forEach((item) => {
              if (!item || typeof item.str !== 'string' || !item.str.length) return;
              const tx = pdfjs.Util.transform(vp.transform, item.transform);
              const fontSize = Math.hypot(tx[2], tx[3]) || Math.hypot(tx[0], tx[1]) || 12;
              const baseX = tx[4];
              const baseY = tx[5];

              // Skip original PDF text run if replaced or removed in page.textChanges
              const isOverridden = editedRegions.some(
                (tc) =>
                  !tc.isNew &&
                  Math.abs(tc.origViewportX - baseX) < 12 &&
                  Math.abs(tc.origViewportY - baseY) < 12
              );
              if (isOverridden) return;

              const text = item.str;
              regex.lastIndex = 0;
              let match: RegExpExecArray | null;
              const styleEntry = textContent.styles?.[item.fontName];
              const fontInfo = detectPdfFontStyle(item.fontName || '', styleEntry, page.commonObjs);

              while ((match = regex.exec(text)) !== null) {
                const charWidth = text.length > 0 ? (item.width || text.length * fontSize * 0.5) / text.length : fontSize * 0.5;
                const matchX = baseX + match.index * charWidth;
                const actualMatchWidth = Math.max(4, charWidth * match[0].length);
                const appY = baseY - fontSize * 0.92;

                matches.push({
                  id: uid(),
                  pageIndex: pageIdx,
                  text: match[0],
                  x: matchX,
                  y: appY,
                  width: actualMatchWidth,
                  height: Math.max(8, fontSize * 1.15),
                  fontSize,
                  color: '#000000',
                  bgColor: '#ffffff',
                  fontFamily: fontInfo.fontFamily,
                  fontWeight: fontInfo.fontWeight,
                  fontStyle: fontInfo.fontStyle,
                  context: buildContextSnippet(text, match.index, match[0].length),
                  source: 'pdf',
                });
              }
            });
          }

          // 2. Edited or newly typed PDF text blocks
          editedRegions.forEach((tc) => {
            if (!tc.newText) return;
            const lines = tc.newText.split('\n');
            const lineH = tc.fontSize * 1.18;
            lines.forEach((line, lineIdx) => {
              regex.lastIndex = 0;
              let match: RegExpExecArray | null;
              while ((match = regex.exec(line)) !== null) {
                const charW = tc.fontSize * 0.52;
                const matchX = tc.viewportX + match.index * charW;
                const matchY = tc.viewportY - tc.fontSize * 0.92 + lineIdx * lineH;
                matches.push({
                  id: uid(),
                  pageIndex: pageIdx,
                  text: match[0],
                  x: matchX,
                  y: matchY,
                  width: Math.max(6, match[0].length * charW),
                  height: Math.max(8, tc.fontSize * 1.15),
                  fontSize: tc.fontSize,
                  color: tc.color || '#000000',
                  bgColor: tc.bgColor || '#ffffff',
                  fontFamily: tc.fontFamily || 'Helvetica',
                  fontWeight: tc.fontWeight || 'normal',
                  fontStyle: tc.fontStyle || 'normal',
                  context: buildContextSnippet(line, match.index, match[0].length),
                  source: 'edited',
                  sourceId: tc.id,
                });
              }
            });
          });

          // 3. Text annotations added via Text tool
          (pState.annotations || []).forEach((ann) => {
            if (ann.type !== 'text' || !ann.content) return;
            const size = ann.fontSize || 16;
            const lines = ann.content.split('\n');
            const lineH = size * 1.25;
            lines.forEach((line, lineIdx) => {
              regex.lastIndex = 0;
              let match: RegExpExecArray | null;
              while ((match = regex.exec(line)) !== null) {
                const charW = size * 0.52;
                matches.push({
                  id: uid(),
                  pageIndex: pageIdx,
                  text: match[0],
                  x: ann.x + match.index * charW,
                  y: ann.y + lineIdx * lineH,
                  width: Math.max(6, match[0].length * charW),
                  height: Math.max(8, size * 1.18),
                  fontSize: size,
                  color: ann.color || '#000000',
                  bgColor: '#ffffff',
                  fontFamily: ann.fontFamily || 'Helvetica',
                  fontWeight: ann.fontWeight || 'normal',
                  fontStyle: ann.fontStyle || 'normal',
                  context: buildContextSnippet(line, match.index, match[0].length),
                  source: 'annotation',
                  sourceId: ann.id,
                });
              }
            });
          });
        }

        setSearchResults(matches);
        setHasSearched(true);
        setCurrentMatchIndex(0);
        if (matches.length > 0 && scrollOnFirst) {
          jumpToMatch(0, matches);
        }
      } catch (e) {
        console.error(e);
        setErrorBanner('Search failed on this document.');
      } finally {
        setSearchLoading(false);
      }
    },
    [file, findText, wholeWord, matchCase, jumpToMatch]
  );

  // Live search as user types or toggles Match Case / Whole Words while panel is open
  useEffect(() => {
    if (!isSearchOpen || step !== 'editor') return;
    if (!findText) {
      setSearchResults([]);
      setHasSearched(false);
      setCurrentMatchIndex(0);
      setHighlightAllNotice(null);
      return;
    }
    const timer = setTimeout(() => {
      performSearch(false);
    }, 180);
    return () => clearTimeout(timer);
  }, [findText, matchCase, wholeWord, isSearchOpen, step, performSearch]);

  const highlightAllMatches = () => {
    if (searchResults.length === 0) return;
    const newPages: PageState[] = JSON.parse(JSON.stringify(pagesRef.current));
    let addedCount = 0;

    searchResults.forEach((m) => {
      const targetPage = newPages[m.pageIndex];
      if (!targetPage) return;
      const hx = Math.max(0, m.x - 1);
      const hy = Math.max(0, m.y - 1);
      const hw = m.width + 2;
      const hh = Math.max(8, m.height);

      const alreadyHighlighted = targetPage.annotations.some(
        (ann) =>
          ann.type === 'highlight' &&
          !ann.points &&
          Math.abs(ann.x - hx) < 2 &&
          Math.abs(ann.y - hy) < 2 &&
          Math.abs((ann.width || 0) - hw) < 3
      );
      if (alreadyHighlighted) return;

      targetPage.annotations.push({
        id: uid(),
        type: 'highlight',
        x: hx,
        y: hy,
        width: hw,
        height: hh,
        color: highlightMatchColor,
        zOrder: getNextPageZOrder(targetPage),
      });
      addedCount++;
    });

    if (addedCount > 0) {
      updatePages(newPages, true);
      setHighlightAllNotice(
        `Added ${addedCount} permanent ${addedCount === 1 ? 'highlight' : 'highlights'} to the PDF.`
      );
    } else {
      setHighlightAllNotice('All found occurrences are already highlighted.');
    }
  };

  const replaceMatch = (match: SearchMatch, targetPages: PageState[]) => {
    const targetPage = targetPages[match.pageIndex];
    if (!targetPage) return;

    if (match.source === 'edited' && match.sourceId && targetPage.textChanges[match.sourceId]) {
      const tc = targetPage.textChanges[match.sourceId];
      targetPage.textChanges[match.sourceId] = {
        ...tc,
        newText: tc.newText.replace(match.text, replaceText),
      };
      return;
    }

    if (match.source === 'annotation' && match.sourceId) {
      const annIdx = targetPage.annotations.findIndex((a) => a.id === match.sourceId);
      if (annIdx >= 0 && targetPage.annotations[annIdx].content) {
        targetPage.annotations[annIdx] = {
          ...targetPage.annotations[annIdx],
          content: targetPage.annotations[annIdx].content!.replace(match.text, replaceText),
        };
      }
      return;
    }

    const baseZ = getNextPageZOrder(targetPage);
    const whiteoutAnn: Annotation = {
      id: uid(),
      type: 'whiteout',
      x: match.x - 1,
      y: match.y - 1,
      width: match.width + 2,
      height: match.height * 1.15,
      color: match.bgColor || '#ffffff',
      zOrder: baseZ,
    };
    const textAnn: Annotation = {
      id: uid(),
      type: 'text',
      x: match.x,
      y: match.y,
      content: replaceText,
      fontSize: match.fontSize,
      color: match.color || '#000000',
      fontFamily: match.fontFamily || 'Helvetica',
      fontWeight: match.fontWeight || 'normal',
      fontStyle: match.fontStyle || 'normal',
      zOrder: baseZ + 1,
    };
    targetPage.annotations.push(whiteoutAnn, textAnn);
  };

  const performReplace = () => {
    if (searchResults.length === 0) return;
    const match = searchResults[currentMatchIndex];
    const newPages = JSON.parse(JSON.stringify(pages));
    replaceMatch(match, newPages);
    updatePages(newPages);

    const newResults = [...searchResults];
    newResults.splice(currentMatchIndex, 1);
    setSearchResults(newResults);
    if (currentMatchIndex >= newResults.length) {
      setCurrentMatchIndex(Math.max(0, newResults.length - 1));
    }
  };

  const performReplaceAll = () => {
    if (searchResults.length === 0) return;
    const newPages = JSON.parse(JSON.stringify(pages));
    searchResults.forEach((m) => replaceMatch(m, newPages));
    updatePages(newPages);
    setSearchResults([]);
    setCurrentMatchIndex(0);
    setHasSearched(false);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const selectedFile = e.target.files[0];
      setFile(selectedFile);
      await loadPdf(selectedFile);
    }
  };

  const loadPdf = async (pdfFile: File) => {
    setLoading(true);
    setErrorBanner(null);
    clearSearch();
    setStep('editor');
    try {
      const arrayBuffer = await pdfFile.arrayBuffer();
      const pdf = await pdfjs.getDocument({ data: arrayBuffer }).promise;
      const newPages: PageState[] = [];
      const limit = Math.min(pdf.numPages, 50);

      for (let i = 1; i <= limit; i++) {
        newPages.push({
          index: i - 1,
          rotation: 0,
          scale: 1.4,
          annotations: [],
          textChanges: {},
        });
      }
      const initialHistory = [JSON.parse(JSON.stringify(newPages))];
      setHistory(initialHistory);
      setHistoryIndex(0);
      setPages(newPages);
      setActiveTool('text');
    } catch (err: any) {
      console.error(err);
      setErrorBanner(
        err?.name === 'PasswordException'
          ? 'This file is password protected. Please unlock it first.'
          : 'Failed to load PDF file.'
      );
      setStep('upload');
    } finally {
      setLoading(false);
    }
  };

  const insertPage = (index: number) => {
    const newPages = [...pages];
    newPages.splice(index, 0, {
      index: -1,
      rotation: 0,
      scale: 1.4,
      annotations: [],
      textChanges: {},
      isInserted: true,
    });
    updatePages(newPages);
  };

  const rotatePage = (index: number, direction: 'cw' | 'ccw') => {
    const newPages = [...pages];
    const delta = direction === 'cw' ? 90 : -90;
    newPages[index] = { ...newPages[index], rotation: (newPages[index].rotation + delta + 360) % 360 };
    updatePages(newPages);
  };

  const zoomPage = (index: number, delta: number) => {
    const newPages = [...pages];
    const newScale = Math.max(0.3, Math.min(4.0, Math.round((newPages[index].scale + delta) * 100) / 100));
    newPages[index] = { ...newPages[index], scale: newScale };
    setPages(newPages);
  };

  const deletePage = (index: number) => {
    if (pages.length <= 1) {
      setErrorBanner('Cannot delete the only page in the document.');
      return;
    }
    const newPages = [...pages];
    newPages.splice(index, 1);
    updatePages(newPages);
  };

  const updateSelectedAnnotation = (updates: Partial<Annotation>, recordHistory = true) => {
    const targetPageIdx = selectedElement?.kind === 'annotation' ? selectedElement.pageIdx : selectedPageIdx;
    if (targetPageIdx === null || !selectedId) return;
    const currentPages = pagesRef.current;
    const targetPage = currentPages[targetPageIdx];
    if (!targetPage) return;
    const idx = targetPage.annotations.findIndex((a) => a.id === selectedId);
    if (idx !== -1) {
      const updated = [...targetPage.annotations];
      updated[idx] = { ...updated[idx], ...updates };
      const newPages = [...currentPages];
      newPages[targetPageIdx] = { ...targetPage, annotations: updated };
      updatePages(newPages, recordHistory);
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const imgFile = e.target.files?.[0];
    if (!imgFile) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      if (!dataUrl) return;
      const img = new Image();
      img.onload = () => {
        const targetPageIdx = selectedPageIdx !== null ? selectedPageIdx : 0;
        const maxW = 240;
        const ratio = img.naturalWidth > 0 ? img.naturalHeight / img.naturalWidth : 0.75;
        const w = Math.min(maxW, Math.max(80, img.naturalWidth));
        const h = Math.round(w * ratio);

        const newAnn: Annotation = {
          id: uid(),
          type: 'image',
          x: 60,
          y: 60,
          width: w,
          height: h,
          rotation: 0,
          dataUrl,
          zOrder: getNextPageZOrder(pagesRef.current[targetPageIdx]),
        };
        const newPages = [...pagesRef.current];
        newPages[targetPageIdx] = {
          ...newPages[targetPageIdx],
          annotations: [...newPages[targetPageIdx].annotations, newAnn],
        };
        updatePages(newPages);
        setSelectedId(newAnn.id);
        setSelectedPageIdx(targetPageIdx);
        setActiveTool('cursor');
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(imgFile);
    e.target.value = '';
  };

  const handleSignatureSaved = (sig: { dataUrl: string; width: number; height: number; label: string }) => {
    const newSig: SavedSignature = { id: uid(), dataUrl: sig.dataUrl, label: sig.label };
    setSavedSignatures((prev) => [newSig, ...prev]);
    setPendingSignature({ dataUrl: sig.dataUrl, width: sig.width, height: sig.height });
    setActiveTool('sign');
  };

  const handleGlobalMouseDown = (e: React.MouseEvent) => {
    if (activeTool === 'hand' && scrollContainerRef.current) {
      setIsPanning(true);
      setPanStart({
        x: e.clientX,
        y: e.clientY,
        scrollLeft: scrollContainerRef.current.scrollLeft,
        scrollTop: scrollContainerRef.current.scrollTop,
      });
      e.preventDefault();
    }
  };

  const handleGlobalMouseMove = (e: React.MouseEvent) => {
    if (isPanning && scrollContainerRef.current) {
      scrollContainerRef.current.scrollLeft = panStart.scrollLeft - (e.clientX - panStart.x);
      scrollContainerRef.current.scrollTop = panStart.scrollTop - (e.clientY - panStart.y);
    }
  };

  const handleGlobalMouseUp = () => setIsPanning(false);

  const handleWheel = (e: React.WheelEvent) => {
    if (e.ctrlKey) {
      e.preventDefault();
      const zoomChange = -e.deltaY * 0.002;
      setPages((prev) =>
        prev.map((p) => ({ ...p, scale: Math.max(0.3, Math.min(4.0, p.scale * (1 + zoomChange))) }))
      );
    }
  };

  const handlePageClick = (
    e: React.MouseEvent,
    pageIndex: number,
    snappedPoint?: { x: number; y: number }
  ) => {
    if (activeTool === 'hand') return;
    if (Date.now() - lastDragEndTimeRef.current < 150) return;

    const rect = (e.currentTarget as HTMLDivElement).getBoundingClientRect();
    const scale = pages[pageIndex].scale;
    const x = (e.clientX - rect.left) / scale;
    const y = (e.clientY - rect.top) / scale;

    setSelectedPageIdx(pageIndex);

    if (activeTool === 'cursor') {
      setSelectedId(null);
      return;
    }

    if (activeTool === 'text') {
      const topOffset = measureBaselineOffset(
        textSettings.fontSize,
        cssFontFamily(textSettings.fontFamily),
        textSettings.fontWeight,
        textSettings.fontStyle,
        1.2
      );
      const placeX = snappedPoint ? snappedPoint.x : Math.round(x);
      const placeY = snappedPoint ? snappedPoint.y : Math.round(Math.max(0, y - topOffset * 0.65));
      const newAnn: Annotation = {
        id: uid(),
        type: 'text',
        x: Math.round(placeX * 10) / 10,
        y: Math.round(placeY * 10) / 10,
        content: '',
        isNew: true,
        fontSize: textSettings.fontSize,
        fontFamily: textSettings.fontFamily,
        color: textSettings.color,
        fontWeight: textSettings.fontWeight,
        fontStyle: textSettings.fontStyle,
        textDecoration: 'none',
        zOrder: getNextPageZOrder(pages[pageIndex]),
      };
      const newPages = [...pages];
      newPages[pageIndex] = {
        ...newPages[pageIndex],
        annotations: [...newPages[pageIndex].annotations, newAnn],
      };
      updatePages(newPages);
      setSelectedId(newAnn.id);
      return;
    }

    if (activeTool === 'sign') {
      if (pendingSignature) {
        const w = pendingSignature.width;
        const h = pendingSignature.height;
        const rawPos = snapPointToGrid(
          Math.max(0, x - w / 2),
          Math.max(0, y - h / 2),
          gridSpacing,
          snapToGrid && !e.shiftKey
        );
        const newAnn: Annotation = {
          id: uid(),
          type: 'image',
          x: Math.max(0, Math.round(rawPos.x)),
          y: Math.max(0, Math.round(rawPos.y)),
          width: w,
          height: h,
          dataUrl: pendingSignature.dataUrl,
          zOrder: getNextPageZOrder(pages[pageIndex]),
        };
        const newPages = [...pages];
        newPages[pageIndex] = {
          ...newPages[pageIndex],
          annotations: [...newPages[pageIndex].annotations, newAnn],
        };
        updatePages(newPages);
        setSelectedId(newAnn.id);
        setPendingSignature(null);
        setActiveTool('cursor');
      } else {
        setIsSignModalOpen(true);
      }
      return;
    }

    if (activeTool === 'form-check' || activeTool === 'form-cross' || activeTool === 'form-dot') {
      const snappedForm = snapPointToGrid(
        Math.max(0, x - 10),
        Math.max(0, y - 10),
        gridSpacing,
        snapToGrid && !e.shiftKey
      );
      const newAnn: Annotation = {
        id: uid(),
        type: activeTool,
        x: Math.max(0, snappedForm.x),
        y: Math.max(0, snappedForm.y),
        width: 20,
        height: 20,
        color: '#0f172a',
        zOrder: getNextPageZOrder(pages[pageIndex]),
      };
      const newPages = [...pages];
      newPages[pageIndex] = {
        ...newPages[pageIndex],
        annotations: [...newPages[pageIndex].annotations, newAnn],
      };
      updatePages(newPages);
      setSelectedId(newAnn.id);
    }
  };

  const handleMouseDown = (e: React.MouseEvent, pageIndex: number) => {
    if (activeTool === 'hand') return;

    const rect = (e.currentTarget as HTMLDivElement).getBoundingClientRect();
    const scale = pages[pageIndex].scale;
    const rawX = (e.clientX - rect.left) / scale;
    const rawY = (e.clientY - rect.top) / scale;

    setSelectedPageIdx(pageIndex);

    if (activeTool === 'annotate-pen' || activeTool === 'annotate-highlight') {
      setIsDrawing(true);
      setCurrentPath([{ x: rawX, y: rawY }]);
      return;
    }

    if (activeTool.startsWith('shape-') || activeTool === 'link' || activeTool === 'whiteout') {
      const snapped = snapPointToGrid(rawX, rawY, gridSpacing, snapToGrid && !e.shiftKey);
      setIsDrawing(true);
      setDragStart({ x: snapped.x, y: snapped.y });
      setCurrentPath([{ x: snapped.x, y: snapped.y }]);
    }
  };

  const handleMouseMove = (e: React.MouseEvent, pageIndex: number) => {
    if (activeTool === 'hand' || !isDrawing) return;
    const rect = (e.currentTarget as HTMLDivElement).getBoundingClientRect();
    const scale = pages[pageIndex].scale;
    const rawX = (e.clientX - rect.left) / scale;
    const rawY = (e.clientY - rect.top) / scale;

    if (activeTool === 'annotate-pen' || activeTool === 'annotate-highlight') {
      setCurrentPath((prev) => [...prev, { x: rawX, y: rawY }]);
    } else if (
      dragStart &&
      (activeTool.startsWith('shape-') || activeTool === 'link' || activeTool === 'whiteout')
    ) {
      const snapped = snapPointToGrid(rawX, rawY, gridSpacing, snapToGrid && !e.shiftKey);
      setCurrentPath([dragStart, { x: snapped.x, y: snapped.y }]);
    }
  };

  const handleMouseUp = (pageIndex: number) => {
    if (activeTool === 'hand' || !isDrawing) return;
    setIsDrawing(false);
    const newPages = [...pages];
    const page = { ...newPages[pageIndex], annotations: [...newPages[pageIndex].annotations] };

    if ((activeTool === 'annotate-pen' || activeTool === 'annotate-highlight') && currentPath.length > 1) {
      const newAnn: Annotation = {
        id: uid(),
        type: activeTool === 'annotate-highlight' ? 'highlight' : 'path',
        x: 0,
        y: 0,
        points: currentPath,
        color:
          activeTool === 'annotate-highlight' ? annotateSettings.highlightColor : annotateSettings.penColor,
        strokeWidth:
          activeTool === 'annotate-highlight' ? annotateSettings.highlightWidth : annotateSettings.penWidth,
        zOrder: getNextPageZOrder(page),
      };
      page.annotations.push(newAnn);
      newPages[pageIndex] = page;
      updatePages(newPages);
      setSelectedId(newAnn.id);
    } else if (dragStart) {
      const endPoint = currentPath[currentPath.length - 1] || dragStart;
      const rawW = Math.abs(endPoint.x - dragStart.x);
      const rawH = Math.abs(endPoint.y - dragStart.y);

      if (activeTool === 'whiteout') {
        const w = rawW > 6 ? rawW : 110;
        const h = rawH > 6 ? rawH : 24;
        const x = rawW > 6 ? Math.min(dragStart.x, endPoint.x) : dragStart.x - w / 2;
        const y = rawH > 6 ? Math.min(dragStart.y, endPoint.y) : dragStart.y - h / 2;
        const newAnn: Annotation = {
          id: uid(),
          type: 'whiteout',
          x: Math.max(0, x),
          y: Math.max(0, y),
          width: w,
          height: h,
          color: whiteoutColor,
          zOrder: getNextPageZOrder(page),
        };
        page.annotations.push(newAnn);
        newPages[pageIndex] = page;
        updatePages(newPages);
        setSelectedId(newAnn.id);
      } else if (rawW > 5 || rawH > 5) {
        const x = Math.min(dragStart.x, endPoint.x);
        const y = Math.min(dragStart.y, endPoint.y);
        const isPointShape =
          activeTool === 'shape-line' || activeTool === 'shape-arrow' || activeTool === 'shape-double-arrow';
        const annType: Annotation['type'] =
          activeTool === 'link'
            ? 'link'
            : (activeTool.replace('shape-', '') as Annotation['type']);
        const newAnn: Annotation = {
          id: uid(),
          type: annType,
          x: isPointShape ? dragStart.x : x,
          y: isPointShape ? dragStart.y : y,
          width: isPointShape ? 0 : Math.max(8, rawW),
          height: isPointShape ? 0 : Math.max(8, rawH),
          color: activeTool === 'link' ? '#0284c7' : shapeSettings.strokeColor,
          fillColor: activeTool === 'link' || isPointShape ? undefined : shapeSettings.fillColor,
          strokeWidth: shapeSettings.strokeWidth,
          points: isPointShape ? [dragStart, endPoint] : undefined,
          url: activeTool === 'link' ? 'https://' : undefined,
          zOrder: getNextPageZOrder(page),
        };
        page.annotations.push(newAnn);
        newPages[pageIndex] = page;
        updatePages(newPages);
        setSelectedId(newAnn.id);
        if (activeTool === 'link' || activeTool.startsWith('shape-')) {
          setActiveTool('cursor');
        }
      }
    }

    setCurrentPath([]);
    setDragStart(null);
  };

  // --- SAVE PDF USING ALL HELPER MODULES ---

  const savePdf = async () => {
    if (!file) return;
    setProcessing(true);
    setErrorBanner(null);

    try {
      const arrayBuffer = await file.arrayBuffer();
      const pdfDoc = await PDFDocument.load(arrayBuffer, { ignoreEncryption: true });
      const newPdf = await PDFDocument.create();
      const resolveFont = await createFontResolver(newPdf);

      for (let i = 0; i < pages.length; i++) {
        const pageState = pages[i];
        let pdfPage: any;
        let height = 792;

        if (pageState.isInserted) {
          pdfPage = newPdf.addPage([612, 792]);
        } else {
          const [copiedPage] = await newPdf.copyPages(pdfDoc, [pageState.index]);
          pdfPage = newPdf.addPage(copiedPage);
          height = pdfPage.getSize().height;
        }

        const currentRotation = pdfPage.getRotation().angle;
        pdfPage.setRotation(degrees(currentRotation + pageState.rotation));

        // 1. Mask original PDF text glyphs first & collect modified text entries
        const modifiedChanges: TextChange[] = [];
        Object.values(pageState.textChanges).forEach((change: TextChange) => {
          const changed =
            change.newText !== change.originalText ||
            change.fontWeight !== change.origFontWeight ||
            change.fontStyle !== change.origFontStyle ||
            change.color !== change.origColor ||
            Math.abs(change.fontSize - change.origFontSize) > 0.2 ||
            change.fontFamily !== change.origFontFamily ||
            change.textDecoration !== 'none' ||
            (change.textAlign && change.textAlign !== 'left') ||
            change.boxWidth !== undefined ||
            Math.abs(change.x - change.origX) > 0.5 ||
            Math.abs(change.y - change.origY) > 0.5 ||
            change.zOrder !== undefined;

          if (!changed) return;

          // Cover original PDF glyph run tightly with detected background color (preserving nearby cell borders)
          pdfPage.drawRectangle({
            x: change.origX - 0.5,
            y: change.origY - change.origHeight * 0.22,
            width: Math.max(8, change.origWidth + 2),
            height: change.origHeight * 1.24,
            color: hexToRgb(change.bgColor || '#ffffff'),
          });

          if (change.newText && change.newText.trim() !== '') {
            modifiedChanges.push(change);
          }
        });

        // 2. Sort all foreground elements (edited PDF text + annotations) by unified layer order
        type DrawableEntry =
          | { kind: 'textChange'; z: number; seq: number; change: TextChange }
          | { kind: 'annotation'; z: number; seq: number; ann: Annotation };

        const drawableQueue: DrawableEntry[] = [];
        modifiedChanges.forEach((change, idx) => {
          drawableQueue.push({
            kind: 'textChange',
            z: change.zOrder ?? 0,
            seq: idx,
            change,
          });
        });
        pageState.annotations.forEach((ann, idx) => {
          drawableQueue.push({
            kind: 'annotation',
            z: ann.zOrder ?? idx + 1,
            seq: 10000 + idx,
            ann,
          });
        });
        drawableQueue.sort((a, b) => a.z - b.z || a.seq - b.seq);

        for (const entry of drawableQueue) {
          if (entry.kind === 'textChange') {
            const change = entry.change;
            const font = resolveFont(change.fontFamily, change.fontWeight, change.fontStyle);
            const drawColor = hexToRgb(change.color || '#000000');
            const pageW = pdfPage.getSize().width;
            const wrapMaxW =
              change.boxWidth ||
              (pageState.rotation % 180 === 0 ? Math.max(40, pageW - change.x - 8) : undefined);
            const lines = wrapTextLinesForPdf(font, change.newText, change.fontSize, wrapMaxW);
            const lineHeight = change.fontSize * 1.18;
            const align = change.textAlign || 'left';
            const alignContainerW = Math.max(
              change.boxWidth || 0,
              change.width || 0,
              ...lines.map((l) => (l ? font.widthOfTextAtSize(l, change.fontSize) : 0))
            );

            lines.forEach((line, lineIdx) => {
              if (!line) return;
              const textW = font.widthOfTextAtSize(line, change.fontSize);
              let drawX = change.x;
              if (align === 'center') drawX = change.x + (alignContainerW - textW) / 2;
              else if (align === 'right') drawX = change.x + (alignContainerW - textW);

              const lineY = change.y - lineIdx * lineHeight;
              pdfPage.drawText(line, {
                x: drawX,
                y: lineY,
                size: change.fontSize,
                font,
                color: drawColor,
              });
              if (change.textDecoration === 'underline') {
                pdfPage.drawLine({
                  start: { x: drawX, y: lineY - Math.max(1.5, change.fontSize * 0.1) },
                  end: { x: drawX + textW, y: lineY - Math.max(1.5, change.fontSize * 0.1) },
                  thickness: Math.max(0.8, change.fontSize * 0.06),
                  color: drawColor,
                });
              }
            });
            continue;
          }

          const ann = entry.ann;
          const annColor = hexToRgb(ann.color || '#000000');

          if (ann.type === 'text' && ann.content && ann.content.trim() !== '') {
            const font = resolveFont(ann.fontFamily, ann.fontWeight, ann.fontStyle);
            const size = ann.fontSize || 14;
            const pageW = pdfPage.getSize().width;
            const wrapMaxW = ann.boxWidth || Math.max(40, pageW - ann.x - 8);
            const lines = wrapTextLinesForPdf(font, ann.content, size, wrapMaxW);
            const lineHeight = size * 1.2;
            const align = ann.textAlign || 'left';
            const alignContainerW = Math.max(
              ann.boxWidth || 0,
              ...lines.map((l) => (l ? font.widthOfTextAtSize(l, size) : 0))
            );

            lines.forEach((line, lineIdx) => {
              if (!line) return;
              const textW = font.widthOfTextAtSize(line, size);
              let drawX = ann.x;
              if (align === 'center') drawX = ann.x + (alignContainerW - textW) / 2;
              else if (align === 'right') drawX = ann.x + (alignContainerW - textW);

              const lineY = height - ann.y - size - lineIdx * lineHeight;
              pdfPage.drawText(line, {
                x: drawX,
                y: lineY,
                size,
                font,
                color: annColor,
              });
              if (ann.textDecoration === 'underline') {
                pdfPage.drawLine({
                  start: { x: drawX, y: lineY - Math.max(1.5, size * 0.1) },
                  end: { x: drawX + textW, y: lineY - Math.max(1.5, size * 0.1) },
                  thickness: Math.max(0.8, size * 0.06),
                  color: annColor,
                });
              }
            });
          } else if (ann.type === 'link' && ann.url && ann.url.trim()) {
            const w = ann.width || 60;
            const h = ann.height || 20;
            addPdfLinkAnnotation(
              newPdf,
              pdfPage,
              [ann.x, height - ann.y - h, ann.x + w, height - ann.y],
              ann.url.trim()
            );
          } else if (ann.type === 'whiteout') {
            pdfPage.drawRectangle({
              x: ann.x,
              y: height - ann.y - (ann.height || 20),
              width: ann.width || 100,
              height: ann.height || 20,
              color: hexToRgb(ann.color || '#ffffff'),
            });
          } else if (ann.type === 'image' && ann.dataUrl) {
            const normalized = await normalizeImageForPdf(ann.dataUrl);
            const image =
              normalized.format === 'png'
                ? await newPdf.embedPng(normalized.bytes)
                : await newPdf.embedJpg(normalized.bytes);
            const dims = image.scale(1);
            const w = ann.width || dims.width;
            const h = ann.height || dims.height;
            pdfPage.drawImage(image, {
              x: ann.x,
              y: height - ann.y - h,
              width: w,
              height: h,
              rotate: degrees(ann.rotation || 0),
            });
          } else if (ann.type === 'highlight' && !ann.points) {
            pdfPage.drawRectangle({
              x: ann.x,
              y: height - ann.y - (ann.height || 14),
              width: ann.width || 40,
              height: ann.height || 14,
              color: annColor,
              opacity: 0.35,
            });
          } else if ((ann.type === 'path' || ann.type === 'highlight') && ann.points && ann.points.length > 1) {
            for (let j = 0; j < ann.points.length - 1; j++) {
              pdfPage.drawLine({
                start: { x: ann.points[j].x, y: height - ann.points[j].y },
                end: { x: ann.points[j + 1].x, y: height - ann.points[j + 1].y },
                thickness: ann.strokeWidth || 2,
                color: annColor,
                opacity: ann.type === 'highlight' ? 0.35 : 1,
              });
            }
          } else if (ann.type === 'line' && ann.points && ann.points.length > 1) {
            pdfPage.drawLine({
              start: { x: ann.points[0].x, y: height - ann.points[0].y },
              end: { x: ann.points[1].x, y: height - ann.points[1].y },
              thickness: ann.strokeWidth || 2,
              color: annColor,
            });
          } else if ((ann.type === 'arrow' || ann.type === 'double-arrow') && ann.points && ann.points.length > 1) {
            const strokeW = ann.strokeWidth || 2;
            const geom = buildArrowGeometry(
              ann.points[0],
              ann.points[1],
              strokeW,
              ann.type === 'double-arrow'
            );
            pdfPage.drawLine({
              start: { x: geom.lineStart.x, y: height - geom.lineStart.y },
              end: { x: geom.lineEnd.x, y: height - geom.lineEnd.y },
              thickness: strokeW,
              color: annColor,
            });
            geom.headPaths.forEach((hp) => {
              pdfPage.drawSvgPath(hp, {
                x: 0,
                y: height,
                color: annColor,
              });
            });
          } else if (ann.type === 'rect') {
            pdfPage.drawRectangle({
              x: ann.x,
              y: height - ann.y - (ann.height || 0),
              width: ann.width || 0,
              height: ann.height || 0,
              borderColor: annColor,
              borderWidth: ann.strokeWidth || 2,
              color: ann.fillColor && ann.fillColor !== 'transparent' ? hexToRgb(ann.fillColor) : undefined,
            });
          } else if (ann.type === 'circle') {
            const rx = (ann.width || 0) / 2;
            const ry = (ann.height || 0) / 2;
            pdfPage.drawEllipse({
              x: ann.x + rx,
              y: height - (ann.y + ry),
              xScale: rx,
              yScale: ry,
              borderColor: annColor,
              borderWidth: ann.strokeWidth || 2,
              color: ann.fillColor && ann.fillColor !== 'transparent' ? hexToRgb(ann.fillColor) : undefined,
            });
          } else if (
            ann.type === 'rounded-rect' ||
            ann.type === 'triangle' ||
            ann.type === 'diamond' ||
            ann.type === 'pentagon' ||
            ann.type === 'hexagon' ||
            ann.type === 'star' ||
            ann.type === 'callout'
          ) {
            const bw = ann.strokeWidth || 2;
            const svgPath = buildBoxShapeSvgPath(ann.type, ann.width || 24, ann.height || 24, bw / 2);
            pdfPage.drawSvgPath(svgPath, {
              x: ann.x,
              y: height - ann.y,
              borderColor: annColor,
              borderWidth: bw,
              color: ann.fillColor && ann.fillColor !== 'transparent' ? hexToRgb(ann.fillColor) : undefined,
            });
          } else if (ann.type === 'form-check') {
            const w = ann.width || 20;
            const h = ann.height || 20;
            const yBot = height - ann.y - h;
            const stroke = Math.max(1.5, Math.min(w, h) * 0.12);
            pdfPage.drawLine({
              start: { x: ann.x + w * 0.17, y: yBot + h * 0.45 },
              end: { x: ann.x + w * 0.38, y: yBot + h * 0.25 },
              thickness: stroke,
              color: annColor,
            });
            pdfPage.drawLine({
              start: { x: ann.x + w * 0.38, y: yBot + h * 0.25 },
              end: { x: ann.x + w * 0.84, y: yBot + h * 0.75 },
              thickness: stroke,
              color: annColor,
            });
          } else if (ann.type === 'form-cross') {
            const w = ann.width || 20;
            const h = ann.height || 20;
            const yBot = height - ann.y - h;
            const stroke = Math.max(1.5, Math.min(w, h) * 0.12);
            pdfPage.drawLine({
              start: { x: ann.x + w * 0.2, y: yBot + h * 0.2 },
              end: { x: ann.x + w * 0.8, y: yBot + h * 0.8 },
              thickness: stroke,
              color: annColor,
            });
            pdfPage.drawLine({
              start: { x: ann.x + w * 0.8, y: yBot + h * 0.2 },
              end: { x: ann.x + w * 0.2, y: yBot + h * 0.8 },
              thickness: stroke,
              color: annColor,
            });
          } else if (ann.type === 'form-dot') {
            const rx = (ann.width || 20) * 0.3;
            const ry = (ann.height || 20) * 0.3;
            pdfPage.drawEllipse({
              x: ann.x + (ann.width || 20) / 2,
              y: height - ann.y - (ann.height || 20) / 2,
              xScale: rx,
              yScale: ry,
              color: annColor,
            });
          }
        }
      }

      const pdfBytes = await newPdf.save();
      const blob = new Blob([pdfBytes], { type: 'application/pdf' });
      if (resultUrl) URL.revokeObjectURL(resultUrl);
      setResultUrl(URL.createObjectURL(blob));
      setStep('success');
      emitDocumentDirty();
    } catch (err: any) {
      console.error('Save PDF error:', err);
      setErrorBanner(
        err?.message?.includes('encrypted') || err?.message?.includes('password')
          ? 'This file is encrypted or password protected.'
          : `Failed to save PDF: ${err?.message || err}`
      );
    } finally {
      setProcessing(false);
    }
  };

  const reset = () => {
    if (resultUrl) URL.revokeObjectURL(resultUrl);
    setFile(null);
    setPages([]);
    setHistory([]);
    setHistoryIndex(-1);
    setStep('upload');
    setResultUrl(null);
    setErrorBanner(null);
    setSelectedId(null);
    emitDocumentCleared();
  };

  const ToolbarButton = ({
    active,
    onClick,
    icon: Icon,
    label,
    dropdown,
    tooltip,
    dataTour,
  }: {
    active?: boolean;
    onClick: (e: React.MouseEvent) => void;
    icon: any;
    label: string;
    dropdown?: boolean;
    tooltip?: string;
    dataTour?: string;
  }) => (
    <button
      type="button"
      data-tour={dataTour}
      onClick={(e) => {
        e.stopPropagation();
        onClick(e);
      }}
      title={tooltip}
      className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold transition-all border whitespace-nowrap ${
        active
          ? 'bg-brand-100 text-brand-700 border-brand-300 dark:bg-brand-900 dark:text-brand-200 dark:border-brand-700 shadow-xs'
          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-transparent hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-brand-600 dark:hover:text-brand-400'
      }`}
    >
      <Icon className={`w-4 h-4 flex-shrink-0 ${active ? 'text-brand-600 dark:text-brand-400' : 'text-slate-500 dark:text-slate-400'}`} />
      <span>{label}</span>
      {dropdown && <ChevronDown className="w-3.5 h-3.5 opacity-60" />}
    </button>
  );

  const renderSejdaToolbar = () => (
    <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shadow-xs py-2">
      <div className="max-w-[1440px] mx-auto px-4 flex items-center gap-1.5 flex-wrap min-h-[44px]">
        <div className="flex bg-slate-100 dark:bg-slate-800 rounded-lg p-0.5 items-center gap-0.5">
          <ToolbarButton
            icon={MousePointer2}
            label="Select"
            active={activeTool === 'cursor'}
            onClick={() => { setActiveTool('cursor'); setOpenDropdown(null); }}
            tooltip="Select, move, and resize elements"
          />
          <ToolbarButton
            icon={Hand}
            label="Pan"
            active={activeTool === 'hand'}
            onClick={() => { setActiveTool('hand'); setOpenDropdown(null); }}
            tooltip="Drag to scroll canvas"
          />
        </div>

        <div className="hidden sm:block h-6 w-px bg-slate-200 dark:bg-slate-700 mx-1" />

        <ToolbarButton
          dataTour="pdf-editor-text"
          icon={Type}
          label="Text"
          active={activeTool === 'text'}
          onClick={() => { setActiveTool('text'); setOpenDropdown(null); }}
          tooltip="Click existing text to edit or click anywhere on the page to add text"
        />
        <ToolbarButton
          icon={LinkIcon}
          label="Links"
          active={activeTool === 'link'}
          onClick={() => { setActiveTool(activeTool === 'link' ? 'cursor' : 'link'); setOpenDropdown(null); }}
          tooltip="Drag a rectangle to create a clickable hyperlink"
        />

        {/* Images dropdown */}
        <div className="relative">
          <ToolbarButton
            icon={ImageIcon}
            label="Images"
            dropdown
            active={activeTool === 'image' || openDropdown === 'image'}
            onClick={() => setOpenDropdown((p) => (p === 'image' ? null : 'image'))}
            tooltip="Upload and insert an image"
          />
          {openDropdown === 'image' && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute top-full left-0 mt-1.5 bg-white dark:bg-slate-900 shadow-2xl border border-slate-200 dark:border-slate-700 rounded-xl p-1.5 min-w-[180px] z-[70]"
            >
              <button
                type="button"
                onClick={() => {
                  setOpenDropdown(null);
                  imageInputRef.current?.click();
                }}
                className="flex items-center gap-2.5 w-full text-left px-3 py-2 hover:bg-brand-50 dark:hover:bg-slate-800 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                <FileUp className="w-4 h-4 text-brand-500" /> Upload Image
              </button>
            </div>
          )}
        </div>

        {/* Hidden image upload input */}
        <input
          type="file"
          ref={imageInputRef}
          onChange={handleImageUpload}
          accept="image/*"
          className="hidden"
        />

        {/* Sign dropdown */}
        <div className="relative" data-tour="pdf-editor-sign">
          <ToolbarButton
            icon={PenTool}
            label="Sign"
            dropdown
            active={activeTool === 'sign' || openDropdown === 'sign'}
            onClick={() => setOpenDropdown((p) => (p === 'sign' ? null : 'sign'))}
            tooltip="Sign document"
          />
          {openDropdown === 'sign' && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute top-full left-0 mt-1.5 bg-white dark:bg-slate-900 shadow-2xl border border-slate-200 dark:border-slate-700 rounded-xl p-2 min-w-[210px] z-[70] space-y-1"
            >
              <button
                type="button"
                onClick={() => {
                  setOpenDropdown(null);
                  setIsSignModalOpen(true);
                }}
                className="flex items-center gap-2.5 w-full text-left px-3 py-2 bg-brand-50 hover:bg-brand-100 dark:bg-brand-950 dark:hover:bg-brand-900 rounded-lg text-sm font-semibold text-brand-700 dark:text-brand-200"
              >
                <Plus className="w-4 h-4" /> New Signature...
              </button>
              {savedSignatures.length > 0 && (
                <div className="pt-1 border-t border-slate-100 dark:border-slate-800 space-y-1 max-h-48 overflow-y-auto">
                  {savedSignatures.map((sig) => (
                    <button
                      key={sig.id}
                      type="button"
                      onClick={() => {
                        const img = new Image();
                        img.onload = () => {
                          const w = Math.min(180, Math.max(100, img.naturalWidth * 0.5));
                          const h = Math.round((img.naturalHeight / Math.max(1, img.naturalWidth)) * w);
                          setPendingSignature({ dataUrl: sig.dataUrl, width: w, height: h });
                          setActiveTool('sign');
                          setOpenDropdown(null);
                        };
                        img.src = sig.dataUrl;
                      }}
                      className="w-full p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center bg-white border border-slate-100"
                    >
                      <img src={sig.dataUrl} alt={sig.label} className="max-h-10 object-contain" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Forms dropdown */}
        <div className="relative">
          <ToolbarButton
            icon={CheckSquare}
            label="Forms"
            dropdown
            active={activeTool.startsWith('form') || openDropdown === 'forms'}
            onClick={() => setOpenDropdown((p) => (p === 'forms' ? null : 'forms'))}
            tooltip="Insert form symbols"
          />
          {openDropdown === 'forms' && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute top-full left-0 mt-1.5 bg-white dark:bg-slate-900 shadow-2xl border border-slate-200 dark:border-slate-700 rounded-xl p-1.5 min-w-[170px] z-[70] space-y-0.5"
            >
              <button
                type="button"
                onClick={() => { setActiveTool('form-check'); setOpenDropdown(null); }}
                className="flex items-center gap-2.5 w-full text-left px-3 py-2 hover:bg-brand-50 dark:hover:bg-slate-800 rounded-lg text-sm text-slate-700 dark:text-slate-200"
              >
                <Check className="w-4 h-4 text-brand-600 dark:text-brand-400" /> Checkmark ✓
              </button>
              <button
                type="button"
                onClick={() => { setActiveTool('form-cross'); setOpenDropdown(null); }}
                className="flex items-center gap-2.5 w-full text-left px-3 py-2 hover:bg-brand-50 dark:hover:bg-slate-800 rounded-lg text-sm text-slate-700 dark:text-slate-200"
              >
                <X className="w-4 h-4 text-red-600" /> Cross ✕
              </button>
              <button
                type="button"
                onClick={() => { setActiveTool('form-dot'); setOpenDropdown(null); }}
                className="flex items-center gap-2.5 w-full text-left px-3 py-2 hover:bg-brand-50 dark:hover:bg-slate-800 rounded-lg text-sm text-slate-700 dark:text-slate-200"
              >
                <Circle className="w-4 h-4 fill-slate-700 text-slate-700 dark:fill-slate-300 dark:text-slate-300" /> Bullet / Dot
              </button>
            </div>
          )}
        </div>

        <div data-tour="pdf-editor-annotate" className="flex items-center gap-1.5">
        <ToolbarButton
          icon={Eraser}
          label="Whiteout"
          active={activeTool === 'whiteout'}
          onClick={() => { setActiveTool(activeTool === 'whiteout' ? 'cursor' : 'whiteout'); setOpenDropdown(null); }}
          tooltip="Hide sensitive content with a whiteout box"
        />

        {/* Annotate dropdown */}
        <div className="relative">
          <ToolbarButton
            icon={Highlighter}
            label="Annotate"
            dropdown
            active={activeTool.startsWith('annotate') || openDropdown === 'annotate'}
            onClick={() => setOpenDropdown((p) => (p === 'annotate' ? null : 'annotate'))}
            tooltip="Highlight or draw freehand"
          />
          {openDropdown === 'annotate' && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute top-full left-0 mt-1.5 bg-white dark:bg-slate-900 shadow-2xl border border-slate-200 dark:border-slate-700 rounded-xl p-1.5 min-w-[165px] z-[70] space-y-0.5"
            >
              <button
                type="button"
                onClick={() => { setActiveTool('annotate-highlight'); setOpenDropdown(null); }}
                className="flex items-center gap-2.5 w-full text-left px-3 py-2 hover:bg-brand-50 dark:hover:bg-slate-800 rounded-lg text-sm text-slate-700 dark:text-slate-200"
              >
                <Highlighter className="w-4 h-4 text-amber-500" /> Highlight
              </button>
              <button
                type="button"
                onClick={() => { setActiveTool('annotate-pen'); setOpenDropdown(null); }}
                className="flex items-center gap-2.5 w-full text-left px-3 py-2 hover:bg-brand-50 dark:hover:bg-slate-800 rounded-lg text-sm text-slate-700 dark:text-slate-200"
              >
                <PenTool className="w-4 h-4 text-brand-600 dark:text-brand-400" /> Freehand Draw
              </button>
            </div>
          )}
        </div>
        </div>

        {/* Shapes dropdown */}
        <div className="relative">
          <ToolbarButton
            icon={Square}
            label="Shapes"
            dropdown
            active={activeTool.startsWith('shape') || openDropdown === 'shapes'}
            onClick={() => setOpenDropdown((p) => (p === 'shapes' ? null : 'shapes'))}
            tooltip="Insert shapes"
          />
          {openDropdown === 'shapes' && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute top-full left-0 mt-1.5 bg-white dark:bg-slate-900 shadow-2xl border border-slate-200 dark:border-slate-700 rounded-xl p-2 min-w-[300px] z-[70] grid grid-cols-2 gap-1"
            >
              <button
                type="button"
                onClick={() => { setActiveTool('shape-rect'); setOpenDropdown(null); }}
                className="flex items-center gap-2.5 w-full text-left px-3 py-2 hover:bg-brand-50 dark:hover:bg-slate-800 rounded-lg text-sm text-slate-700 dark:text-slate-200 whitespace-nowrap"
              >
                <Square className="w-4 h-4 text-brand-600 dark:text-brand-400 shrink-0" /> Rectangle
              </button>
              <button
                type="button"
                onClick={() => { setActiveTool('shape-rounded-rect'); setOpenDropdown(null); }}
                className="flex items-center gap-2.5 w-full text-left px-3 py-2 hover:bg-brand-50 dark:hover:bg-slate-800 rounded-lg text-sm text-slate-700 dark:text-slate-200 whitespace-nowrap"
              >
                <Square className="w-4 h-4 rounded text-brand-600 dark:text-brand-400 shrink-0" /> Rounded Rect
              </button>
              <button
                type="button"
                onClick={() => { setActiveTool('shape-circle'); setOpenDropdown(null); }}
                className="flex items-center gap-2.5 w-full text-left px-3 py-2 hover:bg-brand-50 dark:hover:bg-slate-800 rounded-lg text-sm text-slate-700 dark:text-slate-200 whitespace-nowrap"
              >
                <Circle className="w-4 h-4 text-brand-600 dark:text-brand-400 shrink-0" /> Ellipse
              </button>
              <button
                type="button"
                onClick={() => { setActiveTool('shape-triangle'); setOpenDropdown(null); }}
                className="flex items-center gap-2.5 w-full text-left px-3 py-2 hover:bg-brand-50 dark:hover:bg-slate-800 rounded-lg text-sm text-slate-700 dark:text-slate-200 whitespace-nowrap"
              >
                <Triangle className="w-4 h-4 text-brand-600 dark:text-brand-400 shrink-0" /> Triangle
              </button>
              <button
                type="button"
                onClick={() => { setActiveTool('shape-diamond'); setOpenDropdown(null); }}
                className="flex items-center gap-2.5 w-full text-left px-3 py-2 hover:bg-brand-50 dark:hover:bg-slate-800 rounded-lg text-sm text-slate-700 dark:text-slate-200 whitespace-nowrap"
              >
                <Diamond className="w-4 h-4 text-brand-600 dark:text-brand-400 shrink-0" /> Diamond
              </button>
              <button
                type="button"
                onClick={() => { setActiveTool('shape-pentagon'); setOpenDropdown(null); }}
                className="flex items-center gap-2.5 w-full text-left px-3 py-2 hover:bg-brand-50 dark:hover:bg-slate-800 rounded-lg text-sm text-slate-700 dark:text-slate-200 whitespace-nowrap"
              >
                <Pentagon className="w-4 h-4 text-brand-600 dark:text-brand-400 shrink-0" /> Pentagon
              </button>
              <button
                type="button"
                onClick={() => { setActiveTool('shape-hexagon'); setOpenDropdown(null); }}
                className="flex items-center gap-2.5 w-full text-left px-3 py-2 hover:bg-brand-50 dark:hover:bg-slate-800 rounded-lg text-sm text-slate-700 dark:text-slate-200 whitespace-nowrap"
              >
                <Hexagon className="w-4 h-4 text-brand-600 dark:text-brand-400 shrink-0" /> Hexagon
              </button>
              <button
                type="button"
                onClick={() => { setActiveTool('shape-star'); setOpenDropdown(null); }}
                className="flex items-center gap-2.5 w-full text-left px-3 py-2 hover:bg-brand-50 dark:hover:bg-slate-800 rounded-lg text-sm text-slate-700 dark:text-slate-200 whitespace-nowrap"
              >
                <Star className="w-4 h-4 text-brand-600 dark:text-brand-400 shrink-0" /> Star
              </button>
              <button
                type="button"
                onClick={() => { setActiveTool('shape-callout'); setOpenDropdown(null); }}
                className="flex items-center gap-2.5 w-full text-left px-3 py-2 hover:bg-brand-50 dark:hover:bg-slate-800 rounded-lg text-sm text-slate-700 dark:text-slate-200 whitespace-nowrap"
              >
                <MessageSquare className="w-4 h-4 text-brand-600 dark:text-brand-400 shrink-0" /> Callout
              </button>
              <button
                type="button"
                onClick={() => { setActiveTool('shape-line'); setOpenDropdown(null); }}
                className="flex items-center gap-2.5 w-full text-left px-3 py-2 hover:bg-brand-50 dark:hover:bg-slate-800 rounded-lg text-sm text-slate-700 dark:text-slate-200 whitespace-nowrap"
              >
                <Minus className="w-4 h-4 text-brand-600 dark:text-brand-400 shrink-0" /> Line
              </button>
              <button
                type="button"
                onClick={() => { setActiveTool('shape-arrow'); setOpenDropdown(null); }}
                className="flex items-center gap-2.5 w-full text-left px-3 py-2 hover:bg-brand-50 dark:hover:bg-slate-800 rounded-lg text-sm text-slate-700 dark:text-slate-200 whitespace-nowrap"
              >
                <ArrowUpRight className="w-4 h-4 text-brand-600 dark:text-brand-400 shrink-0" /> Arrow
              </button>
              <button
                type="button"
                onClick={() => { setActiveTool('shape-double-arrow'); setOpenDropdown(null); }}
                className="flex items-center gap-2.5 w-full text-left px-3 py-2 hover:bg-brand-50 dark:hover:bg-slate-800 rounded-lg text-sm text-slate-700 dark:text-slate-200 whitespace-nowrap"
              >
                <MoveHorizontal className="w-4 h-4 text-brand-600 dark:text-brand-400 shrink-0" /> Double Arrow
              </button>
            </div>
          )}
        </div>

        <ToolbarButton
          dataTour="pdf-editor-search"
          icon={Search}
          label="Search"
          active={isSearchOpen}
          onClick={() => {
            setIsSearchOpen((prev) => {
              const next = !prev;
              if (next) {
                setTimeout(() => {
                  searchInputRef.current?.focus();
                  searchInputRef.current?.select();
                }, 20);
              }
              return next;
            });
            setOpenDropdown(null);
          }}
          tooltip="Search and highlight text (Ctrl+F)"
        />

        <div className="flex-1 min-w-[16px]" />

        <div className="flex items-center gap-1.5">
          {/* Quick 1-click Snap to Grid toggle */}
          <button
            type="button"
            onClick={() => setSnapToGrid((prev) => !prev)}
            className={`flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-sm font-semibold border transition-colors whitespace-nowrap shrink-0 ${
              snapToGrid
                ? 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800'
                : 'text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
            title="Toggle Snap to Grid when dragging or drawing shapes & text (hold Shift to bypass)"
          >
            <Magnet className="w-4 h-4" />
            <span className="hidden sm:inline">Snap</span>
          </button>

          {/* Alignment Grid & Snap Settings Popover */}
          <div className="relative">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setOpenDropdown((p) => (p === 'grid' ? null : 'grid'));
              }}
              className={`flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-sm font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                showTextGrid && gridOpacity > 0
                  ? 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800'
                  : 'text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
              title="Alignment grid visibility, opacity, cell size & snap settings"
            >
              <Grid3X3 className="w-4 h-4" />
              <span className="hidden sm:inline">Grid</span>
              <ChevronDown className="w-3.5 h-3.5 opacity-60" />
            </button>

            {openDropdown === 'grid' && (
              <div
                onClick={(e) => e.stopPropagation()}
                onMouseDown={(e) => e.stopPropagation()}
                className="absolute top-full right-0 mt-1.5 w-72 bg-white dark:bg-slate-900 shadow-2xl border border-slate-200 dark:border-slate-700 rounded-2xl p-4 z-[80] space-y-4"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Grid3X3 className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                    <span className="text-sm font-bold text-slate-800 dark:text-slate-100">Alignment Grid</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (showTextGrid) {
                        setShowTextGrid(false);
                      } else {
                        setShowTextGrid(true);
                        if (gridOpacity === 0) setGridOpacity(55);
                      }
                    }}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors ${
                      showTextGrid && gridOpacity > 0
                        ? 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800'
                        : 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700'
                    }`}
                  >
                    {showTextGrid && gridOpacity > 0 ? (
                      <>
                        <Eye className="w-3.5 h-3.5" /> Visible
                      </>
                    ) : (
                      <>
                        <EyeOff className="w-3.5 h-3.5" /> Hidden
                      </>
                    )}
                  </button>
                </div>

                {/* Opacity slider */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300">
                    <span>Grid Opacity</span>
                    <span className="font-mono text-sky-600 dark:text-sky-400">
                      {!showTextGrid || gridOpacity === 0 ? 'Hidden' : `${gridOpacity}%`}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={showTextGrid ? gridOpacity : 0}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setGridOpacity(val);
                      setShowTextGrid(val > 0);
                    }}
                    className="w-full accent-sky-600 cursor-pointer"
                  />
                </div>

                {/* Cell Size selector */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-300">
                    <span>Cell Size</span>
                    <span className="font-mono text-sky-600 dark:text-sky-400">{gridSpacing}pt</span>
                  </div>
                  <div className="grid grid-cols-5 gap-1">
                    {[8, 12, 16, 24, 32].map((sizePt) => (
                      <button
                        key={sizePt}
                        type="button"
                        onClick={() => setGridSpacing(sizePt)}
                        className={`py-1 rounded-lg text-xs font-bold border transition-colors ${
                          gridSpacing === sizePt
                            ? 'bg-sky-600 text-white border-sky-600'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                        }`}
                      >
                        {sizePt}pt
                      </button>
                    ))}
                  </div>
                  <input
                    type="range"
                    min={6}
                    max={48}
                    step={2}
                    value={gridSpacing}
                    onChange={(e) => setGridSpacing(Number(e.target.value) || 12)}
                    className="w-full accent-sky-600 cursor-pointer"
                  />
                </div>

                {/* Magnetic snapping toggles */}
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                  <button
                    type="button"
                    onClick={() => setSnapToGrid((prev) => !prev)}
                    className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors text-left"
                  >
                    <div>
                      <div className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                        <Magnet className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                        Snap to Grid
                      </div>
                      <div className="text-[11px] text-slate-400">Align to vertical &amp; horizontal grid lines</div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                        snapToGrid
                          ? 'bg-sky-600 text-white'
                          : 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {snapToGrid ? 'On' : 'Off'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSnapToLines((prev) => !prev)}
                    className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors text-left"
                  >
                    <div>
                      <div className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                        <Magnet className="w-3.5 h-3.5 text-pink-600 dark:text-pink-400" />
                        Alignment Guides
                      </div>
                      <div className="text-[11px] text-slate-400">Snap to shape edges, centers &amp; PDF text lines</div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                        snapToLines
                          ? 'bg-pink-600 text-white'
                          : 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {snapToLines ? 'On' : 'Off'}
                    </span>
                  </button>
                  <p className="text-[10px] text-slate-400 text-center">Hold Shift while dragging to bypass snap</p>
                </div>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={undo}
            disabled={historyIndex <= 0}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold text-brand-600 dark:text-brand-400 hover:bg-brand-50 dark:hover:bg-slate-800 disabled:opacity-35 border border-slate-200 dark:border-slate-700 transition-colors"
            title="Undo (Ctrl+Z)"
          >
            <Undo className="w-4 h-4" /> Undo
          </button>
          <button
            type="button"
            onClick={redo}
            disabled={historyIndex >= history.length - 1}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold text-brand-600 dark:text-brand-400 hover:bg-brand-50 dark:hover:bg-slate-800 disabled:opacity-35 border border-slate-200 dark:border-slate-700 transition-colors"
            title="Redo (Ctrl+Y)"
          >
            <Redo className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  const renderToolProperties = () => {
    const showTextProps = activeTool === 'text';
    const showSelectionBar = Boolean(selectedElement);
    const showShapeProps = activeTool.startsWith('shape-');
    const showAlignmentBar = showTextProps || showShapeProps || showSelectionBar;
    const showAnnotateProps = activeTool === 'annotate-pen' || activeTool === 'annotate-highlight';
    const showWhiteoutProps = activeTool === 'whiteout';
    const showSignBanner = activeTool === 'sign' && pendingSignature;

    if (
      !showAlignmentBar &&
      !showSelectionBar &&
      !showShapeProps &&
      !showAnnotateProps &&
      !showWhiteoutProps &&
      !showSignBanner
    ) {
      return null;
    }

    const selectedAnn = selectedElement?.kind === 'annotation' ? selectedElement.item : null;
    const selectedIsShape = Boolean(
      selectedAnn &&
        (FILLABLE_SHAPE_TYPES.has(selectedAnn.type) ||
          ['line', 'arrow', 'double-arrow'].includes(selectedAnn.type))
    );
    const selectedIsFillableShape = Boolean(selectedAnn && FILLABLE_SHAPE_TYPES.has(selectedAnn.type));
    const selectedFillIsNone = !selectedAnn?.fillColor || selectedAnn.fillColor === 'transparent';

    const selectedLabel = selectedElement
      ? selectedElement.kind === 'textChange' || selectedElement.item.type === 'text'
        ? 'Selected Text'
        : selectedIsShape
        ? 'Selected Shape'
        : 'Selected Element'
      : '';

    return (
      <div className="bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-xs border-b border-slate-200 dark:border-slate-800 py-2 px-4 flex justify-center shadow-xs">
        <div className="flex items-center gap-3 flex-wrap justify-center">
          {showSelectionBar && (
            <div className="flex items-center gap-1.5 pr-2 border-r border-slate-200 dark:border-slate-700 flex-wrap justify-center">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1 hidden sm:inline">
                {selectedLabel}
              </span>
              {selectedIsShape && selectedAnn && (
                <div className="flex items-center gap-2 pr-2 mr-1 border-r border-slate-200 dark:border-slate-700 flex-wrap">
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                    <span>Stroke:</span>
                    <input
                      type="color"
                      value={selectedAnn.color || '#0f172a'}
                      onChange={(e) => updateSelectedAnnotation({ color: e.target.value }, true)}
                      title="Shape stroke color"
                      className="w-7 h-7 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer bg-white dark:bg-slate-800 p-0.5"
                    />
                  </label>
                  {selectedIsFillableShape && (
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Fill:</span>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          if (!selectedFillIsNone && selectedAnn.fillColor) {
                            lastFilledShapeColorRef.current = selectedAnn.fillColor;
                          }
                          updateSelectedAnnotation({ fillColor: 'transparent' }, true);
                        }}
                        className={`h-8 px-2.5 rounded-lg text-xs font-semibold border flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 ${
                          selectedFillIsNone
                            ? 'bg-brand-50 text-brand-700 border-brand-300 dark:bg-brand-950 dark:text-brand-200 dark:border-brand-700'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                        }`}
                        title="No Fill (transparent background)"
                      >
                        <Ban className="w-3.5 h-3.5 text-red-500" />
                        <span>No Fill</span>
                      </button>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() =>
                          updateSelectedAnnotation(
                            {
                              fillColor: selectedFillIsNone
                                ? lastFilledShapeColorRef.current
                                : selectedAnn.fillColor,
                            },
                            true
                          )
                        }
                        className={`h-8 px-2.5 rounded-lg text-xs font-semibold border flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 ${
                          !selectedFillIsNone
                            ? 'bg-brand-50 text-brand-700 border-brand-300 dark:bg-brand-950 dark:text-brand-200 dark:border-brand-700'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                        }`}
                        title="Fill shape with color"
                      >
                        <PaintBucket className="w-3.5 h-3.5" />
                        <span>Fill Color</span>
                      </button>
                      <input
                        type="color"
                        value={
                          !selectedFillIsNone && selectedAnn.fillColor?.startsWith('#') && selectedAnn.fillColor.length === 7
                            ? selectedAnn.fillColor
                            : lastFilledShapeColorRef.current
                        }
                        onChange={(e) => {
                          lastFilledShapeColorRef.current = e.target.value;
                          updateSelectedAnnotation({ fillColor: e.target.value }, true);
                        }}
                        title="Choose fill color"
                        className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer bg-white dark:bg-slate-800 p-0.5"
                      />
                    </div>
                  )}
                  <div className="flex items-center border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 h-8 px-1">
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() =>
                        updateSelectedAnnotation({ strokeWidth: Math.max(1, (selectedAnn.strokeWidth || 2) - 1) }, true)
                      }
                      className="p-1 text-slate-500 hover:text-slate-800 dark:hover:text-white"
                      title="Decrease stroke width"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="text-xs font-bold px-1.5 text-slate-700 dark:text-slate-200">
                      {selectedAnn.strokeWidth || 2}px
                    </span>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() =>
                        updateSelectedAnnotation({ strokeWidth: Math.min(20, (selectedAnn.strokeWidth || 2) + 1) }, true)
                      }
                      className="p-1 text-slate-500 hover:text-slate-800 dark:hover:text-white"
                      title="Increase stroke width"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              )}
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={bringSelectedToFront}
                className="h-9 px-2.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-brand-50 hover:text-brand-700 hover:border-brand-300 dark:hover:bg-slate-700 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                title="Bring selected element to front"
              >
                <BringToFront className="w-3.5 h-3.5" />
                <span>Bring to Front</span>
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={sendSelectedToBack}
                className="h-9 px-2.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-brand-50 hover:text-brand-700 hover:border-brand-300 dark:hover:bg-slate-700 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                title="Send selected element to back"
              >
                <SendToBack className="w-3.5 h-3.5" />
                <span>Send to Back</span>
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={duplicateSelected}
                className="h-9 px-2.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-brand-50 hover:text-brand-700 hover:border-brand-300 dark:hover:bg-slate-700 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                title="Duplicate selected element (Ctrl+D)"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Duplicate</span>
              </button>
            </div>
          )}
          {showSignBanner && (
            <div className="flex items-center gap-3 text-sm font-semibold text-brand-700 dark:text-brand-200 bg-brand-50 dark:bg-brand-950 border border-brand-200 dark:border-brand-800 px-4 py-1.5 rounded-xl">
              <span>Click anywhere on a page to place your signature</span>
              <button
                type="button"
                onClick={() => { setPendingSignature(null); setActiveTool('cursor'); }}
                className="text-xs underline hover:text-brand-900 dark:hover:text-brand-100"
              >
                Cancel
              </button>
            </div>
          )}

          {showTextProps && (
            <>
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">New Text</span>
              <select
                value={textSettings.fontFamily}
                onChange={(e) => setTextSettings({ ...textSettings, fontFamily: e.target.value })}
                data-no-translate="true"
                className="h-9 text-xs font-semibold border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200"
              >
                <option value="Helvetica">Helvetica</option>
                <option value="Times New Roman">Times New Roman</option>
                <option value="Courier New">Courier New</option>
              </select>
              <div className="flex items-center border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 h-9 px-1">
                <button
                  type="button"
                  onClick={() => setTextSettings((s) => ({ ...s, fontSize: Math.max(6, s.fontSize - 1) }))}
                  className="p-1 text-slate-500 hover:text-slate-900"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <input
                  type="number"
                  value={textSettings.fontSize}
                  onChange={(e) => setTextSettings({ ...textSettings, fontSize: Number(e.target.value) || 12 })}
                  className="w-10 text-xs font-bold text-center bg-transparent border-none focus:ring-0 text-slate-800 dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={() => setTextSettings((s) => ({ ...s, fontSize: Math.min(144, s.fontSize + 1) }))}
                  className="p-1 text-slate-500 hover:text-slate-900"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
              <input
                type="color"
                value={textSettings.color}
                onChange={(e) => setTextSettings({ ...textSettings, color: e.target.value })}
                className="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer bg-white dark:bg-slate-800 p-0.5"
                title="Text Color"
              />
              <div className="flex border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden h-9 bg-white dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() =>
                    setTextSettings((s) => ({ ...s, fontWeight: s.fontWeight === 'bold' ? 'normal' : 'bold' }))
                  }
                  className={`px-3 flex items-center justify-center ${
                    textSettings.fontWeight === 'bold' ? 'bg-brand-100 text-brand-700 dark:bg-brand-900 dark:text-brand-200' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <Bold className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setTextSettings((s) => ({ ...s, fontStyle: s.fontStyle === 'italic' ? 'normal' : 'italic' }))
                  }
                  className={`px-3 flex items-center justify-center ${
                    textSettings.fontStyle === 'italic' ? 'bg-brand-100 text-brand-700 dark:bg-brand-900 dark:text-brand-200' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <Italic className="w-4 h-4" />
                </button>
              </div>
            </>
          )}

          {showAlignmentBar && (
            <div className="flex items-center gap-2 pl-2 border-l border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => {
                  if (showTextGrid && gridOpacity > 0) {
                    setShowTextGrid(false);
                  } else {
                    setShowTextGrid(true);
                    if (gridOpacity === 0) setGridOpacity(55);
                  }
                }}
                className={`h-9 px-2.5 rounded-lg text-xs font-semibold border flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                  showTextGrid && gridOpacity > 0
                    ? 'bg-sky-50 text-sky-700 border-sky-300 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-700'
                    : 'bg-white text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                }`}
                title="Show or hide alignment grid overlay"
              >
                {showTextGrid && gridOpacity > 0 ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                <span>{showTextGrid && gridOpacity > 0 ? 'Grid On' : 'Grid Off'}</span>
              </button>
              <select
                value={gridSpacing}
                onChange={(e) => setGridSpacing(Number(e.target.value) || 12)}
                data-no-translate="true"
                title="Grid cell size"
                className="h-9 text-xs font-semibold border border-slate-200 dark:border-slate-700 rounded-lg px-2 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200"
              >
                <option value={8}>8pt</option>
                <option value={12}>12pt</option>
                <option value={16}>16pt</option>
                <option value={24}>24pt</option>
                <option value={32}>32pt</option>
              </select>
              <button
                type="button"
                onClick={() => setSnapToGrid((prev) => !prev)}
                className={`h-9 px-2.5 rounded-lg text-xs font-semibold border flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                  snapToGrid
                    ? 'bg-sky-50 text-sky-700 border-sky-300 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-700'
                    : 'bg-white text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                }`}
                title="Magnetically snap shapes & text to grid lines (hold Shift to bypass)"
              >
                <Magnet className="w-3.5 h-3.5" /> Snap Grid
              </button>
              <button
                type="button"
                onClick={() => setSnapToLines((prev) => !prev)}
                className={`h-9 px-2.5 rounded-lg text-xs font-semibold border flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                  snapToLines
                    ? 'bg-pink-50 text-pink-700 border-pink-300 dark:bg-pink-950/60 dark:text-pink-300 dark:border-pink-700'
                    : 'bg-white text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                }`}
                title="Show smart alignment guides for shape edges, centers & PDF lines (hold Shift to bypass)"
              >
                <Magnet className="w-3.5 h-3.5" /> Snap Guides
              </button>
            </div>
          )}

          {showShapeProps && (
            <>
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Shape</span>
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                Stroke:
                <input
                  type="color"
                  value={shapeSettings.strokeColor}
                  onChange={(e) => setShapeSettings({ ...shapeSettings, strokeColor: e.target.value })}
                  className="w-8 h-8 rounded-lg border border-slate-200 cursor-pointer"
                />
              </label>
              {activeTool !== 'shape-line' &&
                activeTool !== 'shape-arrow' &&
                activeTool !== 'shape-double-arrow' && (
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Fill:</span>
                  <button
                    type="button"
                    onClick={() => {
                      if (shapeSettings.fillColor !== 'transparent') {
                        lastFilledShapeColorRef.current = shapeSettings.fillColor;
                      }
                      setShapeSettings((s) => ({
                        ...s,
                        fillColor: 'transparent',
                      }));
                    }}
                    className={`h-8 px-2.5 rounded-lg border text-xs font-semibold flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 ${
                      shapeSettings.fillColor === 'transparent'
                        ? 'border-brand-400 bg-brand-50 dark:bg-brand-950 text-brand-700 dark:text-brand-200'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100'
                    }`}
                    title="No Fill (transparent background)"
                  >
                    <Ban className="w-3.5 h-3.5 text-red-500" />
                    <span>No Fill</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setShapeSettings((s) => ({
                        ...s,
                        fillColor:
                          s.fillColor === 'transparent'
                            ? lastFilledShapeColorRef.current
                            : s.fillColor,
                      }))
                    }
                    className={`h-8 px-2.5 rounded-lg border text-xs font-semibold flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 ${
                      shapeSettings.fillColor !== 'transparent'
                        ? 'border-brand-400 bg-brand-50 dark:bg-brand-950 text-brand-700 dark:text-brand-200'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100'
                    }`}
                    title="Fill shape with color"
                  >
                    <PaintBucket className="w-3.5 h-3.5" />
                    <span>Fill Color</span>
                  </button>
                  <input
                    type="color"
                    value={
                      shapeSettings.fillColor !== 'transparent'
                        ? shapeSettings.fillColor
                        : lastFilledShapeColorRef.current
                    }
                    onChange={(e) => {
                      lastFilledShapeColorRef.current = e.target.value;
                      setShapeSettings({ ...shapeSettings, fillColor: e.target.value });
                    }}
                    title="Choose fill color"
                    className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer bg-white dark:bg-slate-800 p-0.5"
                  />
                </div>
              )}
              <div className="flex items-center border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 h-8 px-1">
                <button
                  type="button"
                  onClick={() => setShapeSettings((s) => ({ ...s, strokeWidth: Math.max(1, s.strokeWidth - 1) }))}
                  className="p-1 text-slate-500"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <span className="text-xs font-bold px-2 text-slate-700 dark:text-slate-200">{shapeSettings.strokeWidth}px</span>
                <button
                  type="button"
                  onClick={() => setShapeSettings((s) => ({ ...s, strokeWidth: Math.min(20, s.strokeWidth + 1) }))}
                  className="p-1 text-slate-500"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>
            </>
          )}

          {showAnnotateProps && (
            <>
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                {activeTool === 'annotate-highlight' ? 'Highlighter' : 'Freehand Pen'}
              </span>
              <input
                type="color"
                value={activeTool === 'annotate-highlight' ? annotateSettings.highlightColor : annotateSettings.penColor}
                onChange={(e) =>
                  activeTool === 'annotate-highlight'
                    ? setAnnotateSettings({ ...annotateSettings, highlightColor: e.target.value })
                    : setAnnotateSettings({ ...annotateSettings, penColor: e.target.value })
                }
                className="w-8 h-8 rounded-lg border border-slate-200 cursor-pointer"
              />
              <div className="flex items-center border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 h-8 px-1">
                <button
                  type="button"
                  onClick={() =>
                    activeTool === 'annotate-highlight'
                      ? setAnnotateSettings((s) => ({ ...s, highlightWidth: Math.max(4, s.highlightWidth - 2) }))
                      : setAnnotateSettings((s) => ({ ...s, penWidth: Math.max(1, s.penWidth - 1) }))
                  }
                  className="p-1 text-slate-500"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <span className="text-xs font-bold px-2 text-slate-700 dark:text-slate-200">
                  {activeTool === 'annotate-highlight' ? annotateSettings.highlightWidth : annotateSettings.penWidth}px
                </span>
                <button
                  type="button"
                  onClick={() =>
                    activeTool === 'annotate-highlight'
                      ? setAnnotateSettings((s) => ({ ...s, highlightWidth: Math.min(40, s.highlightWidth + 2) }))
                      : setAnnotateSettings((s) => ({ ...s, penWidth: Math.min(16, s.penWidth + 1) }))
                  }
                  className="p-1 text-slate-500"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>
            </>
          )}

          {showWhiteoutProps && (
            <>
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Whiteout Fill</span>
              {['#ffffff', '#f8fafc', '#fefce8', '#000000'].map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setWhiteoutColor(c)}
                  className={`w-6 h-6 rounded-full border-2 ${whiteoutColor === c ? 'border-brand-500 scale-110' : 'border-slate-300 dark:border-slate-600'}`}
                  style={{ backgroundColor: c }}
                />
              ))}
              <input
                type="color"
                value={whiteoutColor}
                onChange={(e) => setWhiteoutColor(e.target.value)}
                className="w-7 h-7 rounded border border-slate-200 dark:border-slate-700 cursor-pointer"
              />
              <span className="text-xs text-slate-500 dark:text-slate-400">Click or drag over content to cover</span>
            </>
          )}
        </div>
      </div>
    );
  };

  const renderSearchPanel = () => {
    if (!isSearchOpen) return null;
    const matchedPageCount = new Set(searchResults.map((m) => m.pageIndex)).size;
    const highlightSwatches = ['#facc15', '#4ade80', '#38bdf8', '#f472b6'];

    return (
      <div className="fixed top-[135px] right-4 sm:right-6 z-50 bg-white dark:bg-slate-900 shadow-2xl border border-slate-200 dark:border-slate-700 rounded-2xl p-4 w-[calc(100vw-2rem)] max-w-sm animate-in slide-in-from-top-2">
        <div className="flex justify-between items-center mb-3">
          <div className="flex items-center gap-2 min-w-0">
            <Search className="w-4 h-4 text-brand-500 shrink-0" />
            <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm truncate">
              Search &amp; Highlight
            </h3>
            {hasSearched && (
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                · {searchResults.length}{' '}
                {searchResults.length === 1 ? 'match' : 'matches'}
                {matchedPageCount > 0 ? ` (${matchedPageCount}p)` : ''}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setIsSearchOpen(false)}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
            aria-label="Close search"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3">
          {/* Keyword Input + Match Navigation */}
          <div className="flex items-center gap-1.5">
            <div className="relative flex-1">
              <input
                ref={searchInputRef}
                type="text"
                placeholder="Search keyword in PDF..."
                className="w-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-xl pl-3.5 pr-8 py-2 text-sm focus:border-brand-500 outline-none"
                value={findText}
                onChange={(e) => setFindText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (searchResults.length > 0) {
                      jumpToMatch(e.shiftKey ? currentMatchIndex - 1 : currentMatchIndex + 1);
                    } else {
                      performSearch(true);
                    }
                  }
                }}
              />
              {findText && (
                <button
                  type="button"
                  onClick={clearSearch}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5"
                  title="Clear search"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => performSearch(true)}
              disabled={searchLoading || !findText}
              className="bg-brand-500 hover:bg-brand-600 text-white px-3.5 py-2 rounded-xl text-xs font-bold disabled:opacity-45 flex items-center shrink-0 whitespace-nowrap"
            >
              {searchLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Find'}
            </button>
          </div>

          {/* Search Options + Stepper */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={matchCase}
                  onChange={(e) => setMatchCase(e.target.checked)}
                  className="rounded text-brand-600"
                />
                <span>Match case</span>
              </label>
              <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={wholeWord}
                  onChange={(e) => setWholeWord(e.target.checked)}
                  className="rounded text-brand-600"
                />
                <span>Whole word</span>
              </label>
            </div>

            {searchResults.length > 0 && (
              <div className="flex items-center gap-1 text-xs font-bold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded-lg tabular-nums shrink-0">
                <button
                  type="button"
                  onClick={() => jumpToMatch(currentMatchIndex - 1)}
                  className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700"
                  title="Previous occurrence (Shift+Enter)"
                  aria-label="Previous occurrence"
                >
                  <ChevronUp className="w-3.5 h-3.5" />
                </button>
                <span className="px-1">
                  {currentMatchIndex + 1} / {searchResults.length}
                </span>
                <button
                  type="button"
                  onClick={() => jumpToMatch(currentMatchIndex + 1)}
                  className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700"
                  title="Next occurrence (Enter)"
                  aria-label="Next occurrence"
                >
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Empty search result message */}
          {hasSearched && !searchLoading && findText && searchResults.length === 0 && (
            <div className="text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2.5 text-center">
              No occurrences of &ldquo;{findText}&rdquo; found in this PDF.
            </div>
          )}

          {/* Highlight All Occurrences in PDF */}
          {searchResults.length > 0 && (
            <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Color:
                  </span>
                  {highlightSwatches.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setHighlightMatchColor(c)}
                      className={`w-5 h-5 rounded-full border-2 transition-transform ${
                        highlightMatchColor === c
                          ? 'border-slate-900 dark:border-white scale-110'
                          : 'border-slate-300 dark:border-slate-600'
                      }`}
                      style={{ backgroundColor: c }}
                      title={`Highlight color ${c}`}
                      aria-label={`Highlight color ${c}`}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  onClick={highlightAllMatches}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-100 dark:bg-amber-950/70 hover:bg-amber-200 dark:hover:bg-amber-900/70 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs font-bold transition-colors whitespace-nowrap shrink-0"
                  title="Add permanent highlighter annotations to every found occurrence"
                >
                  <Highlighter className="w-3.5 h-3.5" />
                  <span>Highlight All ({searchResults.length})</span>
                </button>
              </div>

              {highlightAllNotice && (
                <div className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 rounded-lg px-2.5 py-1.5 flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 shrink-0" />
                  <span>{highlightAllNotice}</span>
                </div>
              )}

              {/* Clickable Match List */}
              <div className="max-h-40 overflow-y-auto border border-slate-200 dark:border-slate-700 rounded-xl divide-y divide-slate-100 dark:divide-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
                {searchResults.map((match, idx) => {
                  const isActive = idx === currentMatchIndex;
                  return (
                    <button
                      key={match.id}
                      type="button"
                      onClick={() => jumpToMatch(idx)}
                      className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between gap-2 transition-colors ${
                        isActive
                          ? 'bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300 font-semibold'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800'
                      }`}
                    >
                      <span className="truncate flex-1" data-no-translate="true">
                        {match.context || match.text}
                      </span>
                      <span className="text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500 shrink-0">
                        p.{match.pageIndex + 1}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Optional Replace Controls */}
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setShowReplaceControls((p) => !p)}
              className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 flex items-center gap-1"
            >
              {showReplaceControls ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
              <span>Find &amp; Replace options</span>
            </button>

            {showReplaceControls && (
              <div className="mt-2.5 space-y-2">
                <input
                  type="text"
                  placeholder="Replace with..."
                  className="w-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-xl px-3 py-1.5 text-xs focus:border-brand-500 outline-none"
                  value={replaceText}
                  onChange={(e) => setReplaceText(e.target.value)}
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={performReplace}
                    disabled={searchResults.length === 0}
                    className="flex-1 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 px-3 py-1.5 rounded-lg text-xs font-bold disabled:opacity-40"
                  >
                    Replace
                  </button>
                  <button
                    type="button"
                    onClick={performReplaceAll}
                    disabled={searchResults.length === 0}
                    className="flex-1 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 px-3 py-1.5 rounded-lg text-xs font-bold disabled:opacity-40"
                  >
                    Replace All
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  if (step === 'upload') {
    return (
      <div className="min-h-[80vh] flex flex-col items-center justify-center bg-transparent py-16 px-4 font-sans">
        <h1 className="text-4xl font-black text-slate-900 dark:text-white mb-3 text-center tracking-tight">
          Online PDF Editor
        </h1>
        <p className="text-slate-500 dark:text-slate-400 text-lg mb-8 text-center font-medium">
          Edit PDF text preserving fonts and colors, add signatures, links, images, and forms.
        </p>
        {errorBanner && (
          <div className="max-w-xl w-full mb-5 flex items-center justify-between bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 px-4 py-3 rounded-xl text-sm">
            <span className="flex items-center gap-2"><AlertCircle className="w-4 h-4 flex-shrink-0" /> {errorBanner}</span>
            <button onClick={() => setErrorBanner(null)}><X className="w-4 h-4" /></button>
          </div>
        )}
        <div className="w-full max-w-xl">
          <button
            data-tour="pdf-editor-upload"
            onClick={() => fileInputRef.current?.click()}
            className="w-full bg-brand-500 hover:bg-brand-600 text-white font-black py-7 rounded-2xl shadow-xl flex items-center justify-center gap-4 text-2xl transition-all hover:-translate-y-0.5"
          >
            <FileUp className="w-8 h-8" />
            Upload PDF file
          </button>
          <input type="file" ref={fileInputRef} onChange={handleFileChange} accept=".pdf" className="hidden" />
        </div>
        <div className="mt-16 max-w-3xl grid md:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
            <h3 className="font-bold text-slate-900 dark:text-white mb-2 flex items-center gap-2">
              <Type className="w-5 h-5 text-brand-500" /> Edit Text Inline
            </h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
              Click any existing text in your PDF to edit words inline while preserving bold, italic, font family, and exact color.
            </p>
          </div>
          <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
            <h3 className="font-bold text-slate-900 dark:text-white mb-2 flex items-center gap-2">
              <PenTool className="w-5 h-5 text-brand-500" /> Fill, Sign & Annotate
            </h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
              Create typed, drawn, or uploaded signatures, insert links, whiteout blocks, shapes, and form checkmarks.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (step === 'success' && resultUrl) {
    return (
      <div className="min-h-[80vh] bg-transparent flex flex-col items-center pt-12 px-4 font-sans">
        <h2 className="text-3xl font-black text-slate-900 dark:text-white mb-8 tracking-tight">Your document is ready</h2>
        <div className="bg-white dark:bg-slate-900 p-10 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 max-w-xl w-full text-center">
          <div className="w-20 h-20 bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-6">
            <Check className="w-10 h-10" />
          </div>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <a
              href={resultUrl}
              download={`edited_${file?.name || 'document.pdf'}`}
              className="bg-brand-500 hover:bg-brand-600 text-white font-bold py-4 px-9 rounded-2xl shadow-lg flex items-center justify-center gap-2.5 text-lg transition-all"
            >
              <Download className="w-5 h-5" /> Download PDF
            </a>
            <button
              onClick={reset}
              className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold py-4 px-7 rounded-2xl hover:bg-slate-50 dark:hover:bg-slate-700 flex items-center justify-center gap-2"
            >
              <RefreshCw className="w-5 h-5" /> Start Over
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-transparent flex flex-col font-sans relative">
      <div className="sticky top-[60px] z-40">
        {renderSejdaToolbar()}
        {renderToolProperties()}
      </div>
      {renderSearchPanel()}

      {errorBanner && (
        <div className="max-w-2xl mx-auto mt-3 px-4 w-full">
          <div className="flex items-center justify-between bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 px-4 py-2.5 rounded-xl text-sm">
            <span className="flex items-center gap-2"><AlertCircle className="w-4 h-4 flex-shrink-0" /> {errorBanner}</span>
            <button onClick={() => setErrorBanner(null)}><X className="w-4 h-4" /></button>
          </div>
        </div>
      )}

      <div
        ref={scrollContainerRef}
        className={`flex-1 flex justify-center py-10 px-4 overflow-y-auto ${activeTool === 'hand' ? 'cursor-grab active:cursor-grabbing' : ''}`}
        onClick={() => {
          if (Date.now() - lastDragEndTimeRef.current < 150) return;
          setSelectedId(null);
        }}
        onMouseDown={handleGlobalMouseDown}
        onMouseMove={handleGlobalMouseMove}
        onMouseUp={handleGlobalMouseUp}
        onMouseLeave={handleGlobalMouseUp}
        onWheel={handleWheel}
      >
        <div className="flex flex-col items-center w-full">
          {loading ? (
            <div className="flex flex-col items-center mt-28">
              <Loader2 className="w-12 h-12 text-brand-500 animate-spin mb-5" />
              <p className="text-slate-700 dark:text-slate-300 font-bold text-xl">Preparing your document...</p>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-10 pb-24">
              {pages.map((page, idx) => (
                <div key={`${page.index}-${idx}`} id={`page-${idx}`} className="flex flex-col items-center group/page">
                  <div className="flex items-center gap-3 mb-3 transition-opacity opacity-60 group-hover/page:opacity-100">
                    <span className="text-2xl text-slate-400 font-black">{idx + 1}</span>
                    <div className="flex items-center border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 shadow-xs">
                      <button onClick={() => deletePage(idx)} className="p-2 hover:bg-red-50 hover:text-red-500 border-r border-slate-100 dark:border-slate-800" title="Delete Page">
                        <Trash2 className="w-4 h-4" />
                      </button>
                      <button onClick={() => zoomPage(idx, 0.15)} className="p-2 hover:bg-slate-50 dark:hover:bg-slate-800 border-r border-slate-100 dark:border-slate-800" title="Zoom In">
                        <ZoomIn className="w-4 h-4" />
                      </button>
                      <button onClick={() => zoomPage(idx, -0.15)} className="p-2 hover:bg-slate-50 dark:hover:bg-slate-800 border-r border-slate-100 dark:border-slate-800" title="Zoom Out">
                        <ZoomOut className="w-4 h-4" />
                      </button>
                      <button onClick={() => rotatePage(idx, 'ccw')} className="p-2 hover:bg-slate-50 dark:hover:bg-slate-800 border-r border-slate-100 dark:border-slate-800" title="Rotate Left">
                        <RotateCcw className="w-4 h-4" />
                      </button>
                      <button onClick={() => rotatePage(idx, 'cw')} className="p-2 hover:bg-slate-50 dark:hover:bg-slate-800" title="Rotate Right">
                        <RotateCw className="w-4 h-4" />
                      </button>
                    </div>
                    <button
                      onClick={() => insertPage(idx)}
                      className="flex items-center gap-1.5 text-xs font-bold text-brand-600 dark:text-brand-400 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2 bg-white dark:bg-slate-900 hover:bg-brand-50 dark:hover:bg-slate-800 shadow-xs"
                    >
                      <PlusCircle className="w-4 h-4" /> Insert Page
                    </button>
                  </div>

                  <div className="shadow-2xl rounded-sm" data-no-translate="true" dir="ltr">
                    <PdfPageRenderer
                      page={page}
                      index={idx}
                      file={file}
                      activeTool={activeTool}
                      selectedId={selectedId}
                      isDrawing={isDrawing && selectedPageIdx === idx}
                      currentPath={currentPath}
                      dragStart={dragStart}
                      shapeSettings={shapeSettings}
                      annotateSettings={annotateSettings}
                      whiteoutColor={whiteoutColor}
                      textSettings={textSettings}
                      showTextGrid={showTextGrid}
                      gridOpacity={gridOpacity}
                      isGridSettingsOpen={openDropdown === 'grid'}
                      snapToGrid={snapToGrid}
                      snapToLines={snapToLines}
                      gridSpacing={gridSpacing}
                      searchResults={searchResults}
                      currentMatchId={searchResults[currentMatchIndex]?.id || null}
                      onSelect={(id) => {
                        setSelectedId(id);
                        setSelectedPageIdx(idx);
                      }}
                      onMouseDown={(e) => handleMouseDown(e, idx)}
                      onMouseMove={(e) => handleMouseMove(e, idx)}
                      onMouseUp={() => handleMouseUp(idx)}
                      onPageClick={(e, snappedPoint) => handlePageClick(e, idx, snappedPoint)}
                      onEdit={(change, recordHistory = true) => {
                        updatePages((prevPages) => {
                          const newPages = [...prevPages];
                          if (!newPages[idx]) return prevPages;
                          newPages[idx] = {
                            ...newPages[idx],
                            textChanges: { ...newPages[idx].textChanges, [change.id]: change },
                          };
                          return newPages;
                        }, recordHistory);
                      }}
                      onEditChange={(id, updates, fallbackChange, recordHistory = true) => {
                        updatePages((prevPages) => {
                          const newPages = [...prevPages];
                          const targetPage = newPages[idx];
                          if (!targetPage) return prevPages;
                          const base = targetPage.textChanges[id] || fallbackChange;
                          newPages[idx] = {
                            ...targetPage,
                            textChanges: {
                              ...targetPage.textChanges,
                              [id]: { ...base, ...updates },
                            },
                          };
                          return newPages;
                        }, recordHistory);
                      }}
                      onRemoveChange={(id) => {
                        updatePages((prevPages) => {
                          const newPages = [...prevPages];
                          if (!newPages[idx]) return prevPages;
                          const nextChanges = { ...newPages[idx].textChanges };
                          delete nextChanges[id];
                          newPages[idx] = { ...newPages[idx], textChanges: nextChanges };
                          return newPages;
                        }, false);
                      }}
                      onDuplicate={(change) => duplicateElement(idx, change.id)}
                      onUpdateAnnotation={(id, updates, recordHistory = true) => {
                        updatePages((prevPages) => {
                          const newPages = [...prevPages];
                          const targetPage = newPages[idx];
                          if (!targetPage) return prevPages;
                          const list = [...targetPage.annotations];
                          const annIndex = list.findIndex((a) => a.id === id);
                          if (annIndex === -1) return prevPages;
                          list[annIndex] = { ...list[annIndex], ...updates };
                          newPages[idx] = { ...targetPage, annotations: list };
                          return newPages;
                        }, recordHistory);
                      }}
                      onDragComplete={() => {
                        lastDragEndTimeRef.current = Date.now();
                      }}
                      onDeleteAnnotation={(id) => {
                        const newPages = [...pages];
                        newPages[idx] = {
                          ...newPages[idx],
                          annotations: newPages[idx].annotations.filter((a) => a.id !== id),
                        };
                        updatePages(newPages, true);
                        setSelectedId(null);
                      }}
                      onDuplicateAnnotation={(id) => duplicateElement(idx, id)}
                      onBringToFront={(id) => reorderElement(idx, id, 'front')}
                      onSendToBack={(id) => reorderElement(idx, id, 'back')}
                    />
                  </div>
                </div>
              ))}

              <button
                onClick={() => insertPage(pages.length)}
                className="flex flex-col items-center justify-center gap-2 p-8 border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-2xl text-slate-500 dark:text-slate-400 hover:text-brand-600 dark:hover:text-brand-400 hover:border-brand-400 hover:bg-white dark:hover:bg-slate-900 transition-all w-[260px]"
              >
                <PlusCircle className="w-10 h-10" />
                <span className="font-bold uppercase tracking-wider text-xs">Add New Page</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Apply Bar */}
      <div className="bg-amber-50 dark:bg-slate-900 border-t border-amber-200/70 dark:border-slate-800 p-4 sticky bottom-0 z-40 flex justify-center shadow-[0_-4px_20px_rgba(0,0,0,0.06)]">
        <div className="max-w-sm w-full">
          <button
            data-tour="pdf-editor-apply"
            onClick={savePdf}
            disabled={processing || loading}
            className="w-full bg-brand-500 hover:bg-brand-600 disabled:opacity-60 text-white font-black py-3.5 rounded-2xl shadow-lg flex items-center justify-center gap-2.5 text-lg transition-all"
          >
            {processing ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
            {t('apply_changes') === 'apply_changes' ? 'Apply changes' : t('apply_changes')}
          </button>
        </div>
      </div>

      <SignatureModal
        isOpen={isSignModalOpen}
        onClose={() => setIsSignModalOpen(false)}
        onSave={handleSignatureSaved}
      />
    </div>
  );
};

export default PdfEditor;