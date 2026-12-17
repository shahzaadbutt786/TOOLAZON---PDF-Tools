import {
  PDFDocument,
  PDFName,
  PDFString,
  PDFArray,
  PDFDict,
  PDFNumber,
  PDFRawStream,
  PDFRef,
  PDFStream,
  StandardFonts,
  PDFFont,
  rgb,
  decodePDFRawStream,
} from 'pdf-lib';

export type ToolType =
  | 'cursor'
  | 'lasso'
  | 'hand'
  | 'text'
  | 'link'
  | 'image'
  | 'image-edit'
  | 'whiteout'
  | 'annotate-pen'
  | 'annotate-highlight'
  | 'shape-rect'
  | 'shape-rounded-rect'
  | 'shape-circle'
  | 'shape-triangle'
  | 'shape-diamond'
  | 'shape-pentagon'
  | 'shape-hexagon'
  | 'shape-star'
  | 'shape-callout'
  | 'shape-line'
  | 'shape-arrow'
  | 'shape-double-arrow'
  | 'form-check'
  | 'form-cross'
  | 'form-dot'
  | 'sign'
  | 'search';

export interface Annotation {
  id: string;
  type:
    | 'text'
    | 'image'
    | 'whiteout'
    | 'path'
    | 'highlight'
    | 'link'
    | 'rect'
    | 'rounded-rect'
    | 'circle'
    | 'triangle'
    | 'diamond'
    | 'pentagon'
    | 'hexagon'
    | 'star'
    | 'callout'
    | 'line'
    | 'arrow'
    | 'double-arrow'
    | 'form-check'
    | 'form-cross'
    | 'form-dot';
  x: number;
  y: number;
  width?: number;
  height?: number;
  rotation?: number;
  flipX?: boolean;
  flipY?: boolean;
  content?: string;
  url?: string;
  dataUrl?: string;
  points?: { x: number; y: number }[];
  color?: string;
  fillColor?: string;
  fontSize?: number;
  fontFamily?: string;
  fontWeight?: 'normal' | 'bold';
  fontStyle?: 'normal' | 'italic';
  textDecoration?: 'none' | 'underline';
  textAlign?: 'left' | 'center' | 'right';
  boxWidth?: number;
  strokeWidth?: number;
  zOrder?: number;
  groupId?: string;
  isNew?: boolean;
  sourcePdfImageId?: string;
  bgRemoved?: boolean;
  origDataUrl?: string;
  opacity?: number;
  filterGrayscale?: boolean;
  filterSepia?: boolean;
  filterInvert?: boolean;
  shadowEnabled?: boolean;
  shadowColor?: string;
  shadowBlur?: number;
  shadowOffsetX?: number;
  shadowOffsetY?: number;
  shadowOpacity?: number;
}

export interface TextChange {
  id: string;
  originalText: string;
  newText: string;
  // Original PDF stream coords (for masking the old text)
  origX: number;
  origY: number;
  origWidth: number;
  origHeight: number;
  // Current PDF coords (same as orig unless dragged)
  x: number;
  y: number;
  width: number;
  height: number;
  // Viewport coords in unscaled page points (top-left origin)
  viewportX: number;
  viewportY: number; // baseline Y in unscaled top-left coords
  origViewportX: number;
  origViewportY: number;
  // Styling (live)
  fontSize: number;
  fontFamily: string;
  fontWeight: 'normal' | 'bold';
  fontStyle: 'normal' | 'italic';
  color: string;
  bgColor: string;
  textDecoration: 'none' | 'underline';
  textAlign?: 'left' | 'center' | 'right';
  boxWidth?: number;
  rotation?: number;
  // Original detected styling (for change comparison)
  origFontSize: number;
  origFontFamily: string;
  origFontWeight: 'normal' | 'bold';
  origFontStyle: 'normal' | 'italic';
  origColor: string;
  transform: number[];
  zOrder?: number;
  groupId?: string;
  isNew?: boolean;
}

export interface OriginalImageMask {
  id: string;
  pdfX: number;
  pdfY: number;
  pdfWidth: number;
  pdfHeight: number;
  viewportX: number;
  viewportY: number;
  viewportWidth: number;
  viewportHeight: number;
  bgColor: string;
}

export interface PageState {
  index: number;
  rotation: number;
  scale: number;
  annotations: Annotation[];
  textChanges: Record<string, TextChange>;
  maskedOriginalImages?: Record<string, OriginalImageMask>;
  isInserted?: boolean;
}

export interface SearchMatch {
  id: string;
  pageIndex: number;
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fontSize: number;
  color: string;
  bgColor: string;
  fontFamily: string;
  fontWeight: 'normal' | 'bold';
  fontStyle: 'normal' | 'italic';
  context?: string;
  source?: 'pdf' | 'edited' | 'annotation';
  sourceId?: string;
}

export interface PdfTextItem {
  id: string;
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
  viewportX: number;
  viewportY: number;
  fontName: string;
  fontFamily: string;
  fontWeight: 'normal' | 'bold';
  fontStyle: 'normal' | 'italic';
  color: string;
  bgColor: string;
  transform: number[];
}

export interface PdfImageItem {
  id: string;
  pdfX: number;
  pdfY: number;
  pdfWidth: number;
  pdfHeight: number;
  viewportX: number;
  viewportY: number;
  viewportWidth: number;
  viewportHeight: number;
  dataUrl: string;
  bgColor: string;
  naturalWidth: number;
  naturalHeight: number;
}

export interface SavedSignature {
  id: string;
  dataUrl: string;
  label: string;
}

export const hexToRgb = (hex?: string) => {
  if (!hex || hex === 'transparent') return rgb(0, 0, 0);
  const clean = hex.replace('#', '');
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16) / 255;
    const g = parseInt(clean[1] + clean[1], 16) / 255;
    const b = parseInt(clean[2] + clean[2], 16) / 255;
    return rgb(r, g, b);
  }
  if (clean.length < 6) return rgb(0, 0, 0);
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return rgb(
    Number.isNaN(r) ? 0 : r,
    Number.isNaN(g) ? 0 : g,
    Number.isNaN(b) ? 0 : b
  );
};

export const escapeRegExp = (str: string) => {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
};

const toHexByte = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
export const rgbToHex = (r: number, g: number, b: number) => `#${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}`;

/**
 * Inspect PDF.js style + fontObj metadata to detect Font Family, Bold weight, and Italic style.
 */
export function detectPdfFontStyle(
  fontName: string,
  styleEntry: any,
  commonObjs: any
): { fontFamily: string; fontWeight: 'normal' | 'bold'; fontStyle: 'normal' | 'italic' } {
  let fontFamily = 'Helvetica';
  let fontWeight: 'normal' | 'bold' = 'normal';
  let fontStyle: 'normal' | 'italic' = 'normal';

  const rawStyleFamily = (styleEntry?.fontFamily || '').toLowerCase();
  let fontObjName = '';

  try {
    if (commonObjs && typeof commonObjs.has === 'function' && commonObjs.has(fontName)) {
      const fObj = commonObjs.get(fontName);
      fontObjName = [fObj?.name, fObj?.loadedName, fObj?.fallbackName].filter(Boolean).join(' ').toLowerCase();
      if (fObj?.bold || fObj?.black) fontWeight = 'bold';
      if (fObj?.italic) fontStyle = 'italic';
    }
  } catch {
    // ignore unresolved font lookup
  }

  const combined = `${fontObjName} ${fontName.toLowerCase()}`;
  if (/bold|black|heavy|demi|semibold|extrabold|ultrabold|medium|-bd\b|_bd\b|-b\b/i.test(combined)) {
    fontWeight = 'bold';
  }
  if (/italic|oblique|slant|-it\b|_it\b|-i\b/i.test(combined)) {
    fontStyle = 'italic';
  }

  if (
    rawStyleFamily.includes('mono') ||
    /courier|consolas|monaco|menlo|mono|fixed|inconsolata/i.test(fontObjName)
  ) {
    fontFamily = 'Courier New';
  } else if (
    (rawStyleFamily.includes('serif') && !rawStyleFamily.includes('sans')) ||
    (/times|georgia|garamond|palatino|cambria|serif|baskerville/i.test(fontObjName) && !/sans/i.test(fontObjName))
  ) {
    fontFamily = 'Times New Roman';
  } else {
    fontFamily = 'Helvetica';
  }

  return { fontFamily, fontWeight, fontStyle };
}

/**
 * Sample the foreground text color and local background color directly from the rendered PDF canvas.
 * Uses outer top/bottom margin rows for local background and core high-contrast stroke pixels for ink color.
 */
export function sampleCanvasColors(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  vx: number,
  vyTop: number,
  vw: number,
  vh: number
): { color: string; bgColor: string } {
  const defaultRes = { color: '#000000', bgColor: '#ffffff' };
  const x0 = Math.max(0, Math.floor(vx));
  const y0 = Math.max(0, Math.floor(vyTop));
  const x1 = Math.min(canvasWidth, Math.ceil(vx + Math.max(vw, 6)));
  const y1 = Math.min(canvasHeight, Math.ceil(vyTop + Math.max(vh, 6)));
  const w = x1 - x0;
  const h = y1 - y0;

  if (w <= 2 || h <= 2) return defaultRes;

  try {
    const imgData = ctx.getImageData(x0, y0, w, h).data;

    // 1. Estimate local background from top & bottom margin rows (median luminance)
    const bgSamples: [number, number, number][] = [];
    const colStep = Math.max(1, Math.floor(w / 14));
    for (let px = 0; px < w; px += colStep) {
      const topIdx = px * 4;
      const botIdx = ((h - 1) * w + px) * 4;
      bgSamples.push([imgData[topIdx], imgData[topIdx + 1], imgData[topIdx + 2]]);
      bgSamples.push([imgData[botIdx], imgData[botIdx + 1], imgData[botIdx + 2]]);
    }
    bgSamples.sort((a, b) => (a[0] + a[1] + a[2]) - (b[0] + b[1] + b[2]));
    const bgMid = bgSamples[Math.floor(bgSamples.length * 0.5)] || [255, 255, 255];
    const [bgR, bgG, bgB] = bgMid;
    const isNearWhiteBg = bgR > 242 && bgG > 242 && bgB > 242;
    const bgColor = isNearWhiteBg ? '#ffffff' : rgbToHex(bgR, bgG, bgB);

    // 2. Collect interior glyph pixels sorted by distance from background color
    const candidates: { dist: number; r: number; g: number; b: number }[] = [];
    const step = w * h > 5000 ? 2 : 1;
    const yStart = h > 4 ? 1 : 0;
    const yEnd = h > 4 ? h - 1 : h;
    for (let y = yStart; y < yEnd; y += step) {
      for (let x = 0; x < w; x += step) {
        const idx = (y * w + x) * 4;
        const r = imgData[idx];
        const g = imgData[idx + 1];
        const b = imgData[idx + 2];
        const dist = Math.hypot(r - bgR, g - bgG, b - bgB);
        if (dist > 34) {
          candidates.push({ dist, r, g, b });
        }
      }
    }

    if (candidates.length === 0) return { color: '#000000', bgColor };

    candidates.sort((a, b) => b.dist - a.dist);
    const takeCount = Math.max(1, Math.min(48, Math.ceil(candidates.length * 0.25)));
    let sumR = 0, sumG = 0, sumB = 0;
    for (let i = 0; i < takeCount; i++) {
      sumR += candidates[i].r;
      sumG += candidates[i].g;
      sumB += candidates[i].b;
    }
    const fgR = Math.round(sumR / takeCount);
    const fgG = Math.round(sumG / takeCount);
    const fgB = Math.round(sumB / takeCount);

    if (fgR < 24 && fgG < 24 && fgB < 24) return { color: '#000000', bgColor };
    if (fgR > 240 && fgG > 240 && fgB > 240) return { color: '#ffffff', bgColor };
    return { color: rgbToHex(fgR, fgG, fgB), bgColor };
  } catch {
    return defaultRes;
  }
}

let measureCtx: CanvasRenderingContext2D | null = null;

/**
 * Measure exact CSS baseline offset (top edge of line-box to baseline) so HTML edited text
 * aligns pixel-for-pixel with PDF canvas text without jumping or vertical doubling.
 */
export function measureBaselineOffset(
  fontSizePx: number,
  cssFont: string,
  fontWeight: string,
  fontStyle: string,
  lineHeightRatio = 1.18
): number {
  if (typeof document === 'undefined') return fontSizePx * 0.91;
  try {
    if (!measureCtx) {
      const c = document.createElement('canvas');
      measureCtx = c.getContext('2d');
    }
    if (!measureCtx) return fontSizePx * 0.91;
    measureCtx.font = `${fontStyle} ${fontWeight} ${fontSizePx}px ${cssFont}`;
    const m = measureCtx.measureText('Hg');
    if (typeof m.fontBoundingBoxAscent === 'number' && typeof m.fontBoundingBoxDescent === 'number') {
      const emBoxH = m.fontBoundingBoxAscent + m.fontBoundingBoxDescent;
      const halfLeading = (fontSizePx * lineHeightRatio - emBoxH) / 2;
      return m.fontBoundingBoxAscent + halfLeading;
    }
  } catch {
    // fallback
  }
  return fontSizePx * 0.91;
}

/**
 * Measure the widest explicit line in a multi-line string so auto-expanding text boxes
 * match live textarea width identically with committed preview text.
 */
export function measureMaxTextLineWidth(
  text: string,
  fontSizePx: number,
  cssFont: string,
  fontWeight: string,
  fontStyle: string
): number {
  if (typeof document === 'undefined' || !text) return 0;
  try {
    if (!measureCtx) {
      const c = document.createElement('canvas');
      measureCtx = c.getContext('2d');
    }
    if (!measureCtx) return 0;
    measureCtx.font = `${fontStyle} ${fontWeight} ${fontSizePx}px ${cssFont}`;
    const lines = text.split('\n');
    let maxW = 0;
    for (const line of lines) {
      const w = measureCtx.measureText(line || ' ').width;
      if (w > maxW) maxW = w;
    }
    return maxW;
  } catch {
    return 0;
  }
}

function parseHexRgb(hex: string): [number, number, number] | null {
  if (!hex || !hex.startsWith('#')) return null;
  const clean = hex.slice(1);
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
    ];
  }
  if (clean.length >= 6) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  return null;
}

/**
 * Detect whether a vertical table border line or cell background color transition exists
 * between two text items on the same baseline so table cells are never merged into 1 line.
 */
export function hasVisualSeparatorInGap(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  prevRightPx: number,
  currLeftPx: number,
  baselinePx: number,
  fontHeightPx: number,
  prevBgHex: string,
  currBgHex: string
): boolean {
  const prevBg = parseHexRgb(prevBgHex);
  const currBg = parseHexRgb(currBgHex);
  if (prevBg && currBg) {
    const bgDiff = Math.hypot(prevBg[0] - currBg[0], prevBg[1] - currBg[1], prevBg[2] - currBg[2]);
    if (bgDiff > 26) return true;
  }

  const gapWidth = currLeftPx - prevRightPx;
  if (gapWidth < 1.2) return false;

  const x0 = Math.max(0, Math.floor(prevRightPx + 0.5));
  const x1 = Math.min(canvasWidth, Math.ceil(currLeftPx - 0.5));
  const y0 = Math.max(0, Math.floor(baselinePx - fontHeightPx * 0.85));
  const y1 = Math.min(canvasHeight, Math.ceil(baselinePx + fontHeightPx * 0.25));
  const w = x1 - x0;
  const h = y1 - y0;
  if (w < 1 || h < 4) return false;

  try {
    const data = ctx.getImageData(x0, y0, w, h).data;
    const baseR = prevBg ? prevBg[0] : 255;
    const baseG = prevBg ? prevBg[1] : 255;
    const baseB = prevBg ? prevBg[2] : 255;

    for (let px = 0; px < w; px++) {
      let linePixels = 0;
      for (let py = 0; py < h; py++) {
        const idx = (py * w + px) * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        const dist = Math.hypot(r - baseR, g - baseG, b - baseB);
        if (dist > 30) linePixels++;
      }
      if (linePixels / h >= 0.6) {
        return true;
      }
    }
  } catch {
    // ignore canvas read errors
  }
  return false;
}

/**
 * Split a single PDF text run that embeds tabular spacing (\t or multiple consecutive spaces)
 * into separate cell-level segments with accurate viewport and PDF coordinates.
 */
export function splitWidePdfTextRun(params: {
  str: string;
  width: number;
  fontSize: number;
  cssFont: string;
  fontWeight: 'normal' | 'bold';
  fontStyle: 'normal' | 'italic';
  viewportX: number;
  viewportY: number;
  endViewportX: number;
  endViewportY: number;
  pdfX: number;
  pdfY: number;
  transform: number[];
}): Array<{
  str: string;
  width: number;
  viewportX: number;
  viewportY: number;
  x: number;
  y: number;
}> {
  const {
    str,
    width,
    fontSize,
    cssFont,
    fontWeight,
    fontStyle,
    viewportX,
    viewportY,
    endViewportX,
    endViewportY,
    pdfX,
    pdfY,
    transform,
  } = params;

  if (!/\t| {2,}/.test(str) || str.trim().length === 0) {
    return [{ str, width, viewportX, viewportY, x: pdfX, y: pdfY }];
  }

  if (typeof document === 'undefined') {
    return [{ str, width, viewportX, viewportY, x: pdfX, y: pdfY }];
  }

  try {
    if (!measureCtx) {
      const c = document.createElement('canvas');
      measureCtx = c.getContext('2d');
    }
    if (!measureCtx) {
      return [{ str, width, viewportX, viewportY, x: pdfX, y: pdfY }];
    }

    const normalized = str.replace(/\t/g, '    ');
    measureCtx.font = `${fontStyle} ${fontWeight} ${fontSize}px ${cssFont}`;
    const totalCssW = measureCtx.measureText(normalized).width;
    if (totalCssW <= 0) {
      return [{ str, width, viewportX, viewportY, x: pdfX, y: pdfY }];
    }

    const scaleRatio = width > 0 ? width / totalCssW : 1;
    const splitRanges: Array<{ start: number; end: number }> = [];
    const regex = /\t| {2,}/g;
    let lastEnd = 0;
    let match: RegExpExecArray | null;

    while ((match = regex.exec(str)) !== null) {
      const gapRaw = match[0];
      const gapNorm = gapRaw.replace(/\t/g, '    ');
      const gapPx = measureCtx.measureText(gapNorm).width * scaleRatio;
      const prevChar = match.index > 0 ? str[match.index - 1] : '';
      const isSentenceGap = gapRaw.length === 2 && /[.?!]/.test(prevChar);
      const shouldSplit =
        gapRaw.includes('\t') ||
        gapRaw.length >= 3 ||
        (!isSentenceGap && gapPx >= fontSize * 0.45);

      if (shouldSplit) {
        if (match.index > lastEnd) {
          splitRanges.push({ start: lastEnd, end: match.index });
        }
        lastEnd = match.index + gapRaw.length;
      }
    }

    if (splitRanges.length === 0) {
      return [{ str, width, viewportX, viewportY, x: pdfX, y: pdfY }];
    }
    if (lastEnd < str.length) {
      splitRanges.push({ start: lastEnd, end: str.length });
    }

    const tLen = Math.hypot(transform[0], transform[1]) || 1;
    const pdfUx = transform[0] / tLen;
    const pdfUy = transform[1] / tLen;
    const vpDx = endViewportX - viewportX;
    const vpDy = endViewportY - viewportY;

    const segments: Array<{
      str: string;
      width: number;
      viewportX: number;
      viewportY: number;
      x: number;
      y: number;
    }> = [];

    // Precompute normalized index mapping because \t expands to 4 chars in normalized string
    const origToNormIdx: number[] = [0];
    for (let i = 0; i < str.length; i++) {
      origToNormIdx.push(origToNormIdx[i] + (str[i] === '\t' ? 4 : 1));
    }

    for (const r of splitRanges) {
      const rawSlice = str.slice(r.start, r.end);
      const leadTrim = rawSlice.length - rawSlice.trimStart().length;
      const trailTrim = rawSlice.length - rawSlice.trimEnd().length;
      const trimStartIdx = r.start + leadTrim;
      const trimEndIdx = r.end - trailTrim;
      if (trimEndIdx <= trimStartIdx) continue;

      const textPart = str.slice(trimStartIdx, trimEndIdx);
      const normPrefix = normalized.slice(0, origToNormIdx[trimStartIdx]);
      const normPart = normalized.slice(origToNormIdx[trimStartIdx], origToNormIdx[trimEndIdx]);

      const offsetDist = measureCtx.measureText(normPrefix).width * scaleRatio;
      const partWidth = Math.max(2, measureCtx.measureText(normPart).width * scaleRatio);
      const frac = width > 0 ? offsetDist / width : 0;

      segments.push({
        str: textPart,
        width: partWidth,
        viewportX: viewportX + vpDx * frac,
        viewportY: viewportY + vpDy * frac,
        x: pdfX + pdfUx * offsetDist,
        y: pdfY + pdfUy * offsetDist,
      });
    }

    return segments.length > 0
      ? segments
      : [{ str, width, viewportX, viewportY, x: pdfX, y: pdfY }];
  } catch {
    return [{ str, width, viewportX, viewportY, x: pdfX, y: pdfY }];
  }
}

export function hexToRgbaString(hex: string, alpha = 1): string {
  const clean = (hex || '#000000').replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16) || 0;
  const g = parseInt(full.slice(2, 4), 16) || 0;
  const b = parseInt(full.slice(4, 6), 16) || 0;
  const a = Math.max(0, Math.min(1, alpha));
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

export interface ImagePdfExportEffects {
  filterGrayscale?: boolean;
  filterSepia?: boolean;
  filterInvert?: boolean;
  shadowEnabled?: boolean;
  shadowColor?: string;
  shadowBlur?: number;
  shadowOffsetX?: number;
  shadowOffsetY?: number;
  shadowOpacity?: number;
  targetWidth?: number;
  targetHeight?: number;
}

/**
 * Read EXIF orientation tag (1..8) from raw JPEG bytes so phone/camera photos
 * keep their visual orientation when embedded in PDF without browser CSS.
 */
function getJpegExifOrientation(bytes: Uint8Array): number {
  if (bytes.length < 12 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return 1;
  let pos = 2;
  while (pos + 3 < bytes.length) {
    if (bytes[pos] !== 0xff) break;
    const marker = bytes[pos + 1];
    // Standalone markers without length
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd9)) {
      if (marker === 0xd9) break; // EOI
      pos += 2;
      continue;
    }
    if (marker === 0xda) break; // SOS: image data begins
    const segLen = (bytes[pos + 2] << 8) | bytes[pos + 3];
    if (segLen < 2 || pos + 2 + segLen > bytes.length) break;

    // APP1 ("Exif\0\0")
    if (
      marker === 0xe1 &&
      segLen >= 14 &&
      bytes[pos + 4] === 0x45 &&
      bytes[pos + 5] === 0x78 &&
      bytes[pos + 6] === 0x69 &&
      bytes[pos + 7] === 0x66 &&
      bytes[pos + 8] === 0x00 &&
      bytes[pos + 9] === 0x00
    ) {
      const tiffStart = pos + 10;
      if (tiffStart + 8 > bytes.length) return 1;
      const littleEndian = bytes[tiffStart] === 0x49 && bytes[tiffStart + 1] === 0x49;
      const bigEndian = bytes[tiffStart] === 0x4d && bytes[tiffStart + 1] === 0x4d;
      if (!littleEndian && !bigEndian) return 1;

      const read16 = (off: number) =>
        off + 2 > bytes.length
          ? 0
          : littleEndian
          ? bytes[off] | (bytes[off + 1] << 8)
          : (bytes[off] << 8) | bytes[off + 1];
      const read32 = (off: number) =>
        off + 4 > bytes.length
          ? 0
          : littleEndian
          ? (bytes[off] | (bytes[off + 1] << 8) | (bytes[off + 2] << 16) | (bytes[off + 3] << 24)) >>> 0
          : ((bytes[off] << 24) | (bytes[off + 1] << 16) | (bytes[off + 2] << 8) | bytes[off + 3]) >>> 0;

      const ifd0Offset = read32(tiffStart + 4);
      const ifd0Start = tiffStart + ifd0Offset;
      if (ifd0Start + 2 > bytes.length) return 1;
      const entries = read16(ifd0Start);
      for (let i = 0; i < entries; i++) {
        const entryOff = ifd0Start + 2 + i * 12;
        if (entryOff + 12 > bytes.length) break;
        if (read16(entryOff) === 0x0112) {
          const orient = read16(entryOff + 8);
          return orient >= 1 && orient <= 8 ? orient : 1;
        }
      }
      return 1;
    }
    pos += 2 + segLen;
  }
  return 1;
}

/**
 * Convert non-PNG/JPG image dataUrls (e.g. WebP, SVG) cleanly to PNG bytes for pdf-lib embedding,
 * bake JPEG EXIF orientation when present, and bake optional flips, filters, and drop-shadow
 * while preserving the image's exact aspect ratio.
 */
export async function normalizeImageForPdf(
  dataUrl: string,
  flipX = false,
  flipY = false,
  effects?: ImagePdfExportEffects
): Promise<{ bytes: ArrayBuffer; format: 'png' | 'jpg'; padPt: number; fittedWidth?: number; fittedHeight?: number }> {
  const hasFilters = Boolean(
    effects?.filterGrayscale || effects?.filterSepia || effects?.filterInvert
  );
  const hasShadow = Boolean(effects?.shadowEnabled);
  const isJpegDataUrl = dataUrl.startsWith('data:image/jpeg') || dataUrl.startsWith('data:image/jpg');
  const isPngDataUrl = dataUrl.startsWith('data:image/png');

  if (!flipX && !flipY && !hasFilters && !hasShadow) {
    if (isJpegDataUrl) {
      const bytes = await fetch(dataUrl).then((r) => r.arrayBuffer());
      if (getJpegExifOrientation(new Uint8Array(bytes)) === 1) {
        return { bytes, format: 'jpg', padPt: 0 };
      }
      // Non-1 EXIF orientation falls through to canvas baking below so PDF matches browser preview
    } else if (isPngDataUrl) {
      const bytes = await fetch(dataUrl).then((r) => r.arrayBuffer());
      return { bytes, format: 'png', padPt: 0 };
    }
  }

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const natW = Math.max(1, img.naturalWidth || 200);
      const natH = Math.max(1, img.naturalHeight || 200);
      const workCanvas = document.createElement('canvas');
      workCanvas.width = natW;
      workCanvas.height = natH;
      const workCtx = workCanvas.getContext('2d');
      if (!workCtx) {
        reject(new Error('Canvas context unavailable'));
        return;
      }

      workCtx.save();
      if (flipX || flipY) {
        workCtx.translate(flipX ? natW : 0, flipY ? natH : 0);
        workCtx.scale(flipX ? -1 : 1, flipY ? -1 : 1);
      }
      workCtx.drawImage(img, 0, 0, natW, natH);
      workCtx.restore();

      if (hasFilters) {
        const imgData = workCtx.getImageData(0, 0, natW, natH);
        const px = imgData.data;
        const useGray = Boolean(effects?.filterGrayscale);
        const useSepia = Boolean(effects?.filterSepia);
        const useInvert = Boolean(effects?.filterInvert);

        for (let i = 0; i < px.length; i += 4) {
          if (px[i + 3] === 0) continue;
          let r = px[i];
          let g = px[i + 1];
          let b = px[i + 2];

          if (useGray) {
            const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
            r = lum;
            g = lum;
            b = lum;
          }
          if (useSepia) {
            const sr = Math.min(255, r * 0.393 + g * 0.769 + b * 0.189);
            const sg = Math.min(255, r * 0.349 + g * 0.686 + b * 0.168);
            const sb = Math.min(255, r * 0.272 + g * 0.534 + b * 0.131);
            r = sr;
            g = sg;
            b = sb;
          }
          if (useInvert) {
            r = 255 - r;
            g = 255 - g;
            b = 255 - b;
          }

          px[i] = Math.round(Math.max(0, Math.min(255, r)));
          px[i + 1] = Math.round(Math.max(0, Math.min(255, g)));
          px[i + 2] = Math.round(Math.max(0, Math.min(255, b)));
        }
        workCtx.putImageData(imgData, 0, 0);
      }

      let finalCanvas = workCanvas;
      let padPt = 0;
      const boxW = Math.max(1, effects?.targetWidth || natW);
      const boxH = Math.max(1, effects?.targetHeight || natH);
      const containScale = Math.min(boxW / natW, boxH / natH);
      const fittedW = natW * containScale;
      const fittedH = natH * containScale;

      if (hasShadow) {
        const blurPt = Math.max(0, effects?.shadowBlur ?? 10);
        const offXPt = effects?.shadowOffsetX ?? 4;
        const offYPt = effects?.shadowOffsetY ?? 6;
        const shadowAlpha = Math.max(0, Math.min(1, effects?.shadowOpacity ?? 0.35));
        const shadowHex = effects?.shadowColor || '#000000';
        const reqPadPt = Math.ceil(blurPt * 2 + Math.max(Math.abs(offXPt), Math.abs(offYPt)) + 4);

        const rawPxPerPt = natW / Math.max(0.01, fittedW);
        const rawPadPx = reqPadPt * rawPxPerPt;
        const maxTotalDim = 2400;
        const rawTotalMax = Math.max(natW, natH) + rawPadPx * 2;
        const downRatio = rawTotalMax > maxTotalDim ? maxTotalDim / rawTotalMax : 1;

        const drawW = Math.max(1, Math.round(natW * downRatio));
        const drawH = Math.max(1, Math.round(natH * downRatio));
        const effPxPerPt = drawW / Math.max(0.01, fittedW);
        const padPx = Math.max(1, Math.round(reqPadPt * effPxPerPt));
        padPt = padPx / effPxPerPt;

        const outCanvas = document.createElement('canvas');
        outCanvas.width = drawW + padPx * 2;
        outCanvas.height = drawH + padPx * 2;
        const outCtx = outCanvas.getContext('2d');
        if (outCtx) {
          outCtx.save();
          outCtx.shadowColor = hexToRgbaString(shadowHex, shadowAlpha);
          outCtx.shadowBlur = blurPt * effPxPerPt;
          outCtx.shadowOffsetX = offXPt * effPxPerPt;
          outCtx.shadowOffsetY = offYPt * effPxPerPt;
          outCtx.drawImage(workCanvas, padPx, padPx, drawW, drawH);
          outCtx.restore();
          finalCanvas = outCanvas;
        }
      }

      const useJpegOut = isJpegDataUrl && !hasShadow;
      const outUrl = useJpegOut
        ? finalCanvas.toDataURL('image/jpeg', 0.95)
        : finalCanvas.toDataURL('image/png');
      fetch(outUrl)
        .then((r) => r.arrayBuffer())
        .then((bytes) =>
          resolve({
            bytes,
            format: useJpegOut ? 'jpg' : 'png',
            padPt,
            fittedWidth: fittedW,
            fittedHeight: fittedH,
          })
        )
        .catch(reject);
    };
    img.onerror = () => reject(new Error('Failed to decode image'));
    img.src = dataUrl;
  });
}

/**
 * Ensure string is 100% encodable in WinAnsi by the given pdf-lib PDFFont without throwing.
 */
export function safePdfText(font: PDFFont, rawText: string): string {
  const preCleaned = rawText
    .replace(/[\u2018\u2019\u201A\u201B]/g, "'")
    .replace(/[\u201C\u201D\u201E\u201F]/g, '"')
    .replace(/[\u2013\u2014\u2015]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/[\u00A0\u2002\u2003\u2009]/g, ' ')
    .replace(/[\u2022\u2023\u25E6]/g, '*')
    .replace(/\u2713|\u2714/g, 'v')
    .replace(/\u2715|\u2716|\u2717/g, 'x');

  try {
    font.widthOfTextAtSize(preCleaned, 12);
    return preCleaned;
  } catch {
    let safe = '';
    for (const ch of preCleaned) {
      try {
        font.widthOfTextAtSize(ch, 12);
        safe += ch;
      } catch {
        safe += ' ';
      }
    }
    return safe;
  }
}

/**
 * Wrap text lines against an optional unscaled boxWidth so saved PDFs preserve visual wrapping.
 */
export function wrapTextLinesForPdf(
  font: PDFFont,
  rawText: string,
  fontSize: number,
  maxWidth?: number
): string[] {
  const paragraphs = rawText.split('\n');
  if (!maxWidth || maxWidth <= 0) {
    return paragraphs.map((p) => safePdfText(font, p));
  }
  const result: string[] = [];
  for (const para of paragraphs) {
    const safePara = safePdfText(font, para);
    if (!safePara) {
      result.push('');
      continue;
    }
    if (font.widthOfTextAtSize(safePara, fontSize) <= maxWidth) {
      result.push(safePara);
      continue;
    }
    const tokens = safePara.split(/(\s+)/);
    let current = '';
    for (const token of tokens) {
      if (!token) continue;
      const candidate = current + token;
      if (!current || font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
        current = candidate;
      } else {
        const trimmedCurrent = current.replace(/\s+$/, '');
        if (trimmedCurrent) result.push(trimmedCurrent);
        const trimmedToken = token.replace(/^\s+/, '');
        if (!trimmedToken) {
          current = '';
        } else if (font.widthOfTextAtSize(trimmedToken, fontSize) <= maxWidth) {
          current = trimmedToken;
        } else {
          let chunk = '';
          for (const ch of trimmedToken) {
            if (!chunk || font.widthOfTextAtSize(chunk + ch, fontSize) <= maxWidth) {
              chunk += ch;
            } else {
              result.push(chunk);
              chunk = ch;
            }
          }
          current = chunk;
        }
      }
    }
    if (current.length > 0) {
      result.push(current.replace(/\s+$/, ''));
    }
  }
  return result;
}

/**
 * Embed all 12 StandardFonts variants (Helvetica, Times Roman, Courier × Normal, Bold, Italic, BoldItalic)
 */
export async function createFontResolver(pdfDoc: PDFDocument) {
  const fonts = {
    helvetica: await pdfDoc.embedFont(StandardFonts.Helvetica),
    helveticaBold: await pdfDoc.embedFont(StandardFonts.HelveticaBold),
    helveticaOblique: await pdfDoc.embedFont(StandardFonts.HelveticaOblique),
    helveticaBoldOblique: await pdfDoc.embedFont(StandardFonts.HelveticaBoldOblique),
    times: await pdfDoc.embedFont(StandardFonts.TimesRoman),
    timesBold: await pdfDoc.embedFont(StandardFonts.TimesRomanBold),
    timesItalic: await pdfDoc.embedFont(StandardFonts.TimesRomanItalic),
    timesBoldItalic: await pdfDoc.embedFont(StandardFonts.TimesRomanBoldItalic),
    courier: await pdfDoc.embedFont(StandardFonts.Courier),
    courierBold: await pdfDoc.embedFont(StandardFonts.CourierBold),
    courierOblique: await pdfDoc.embedFont(StandardFonts.CourierOblique),
    courierBoldOblique: await pdfDoc.embedFont(StandardFonts.CourierBoldOblique),
  };

  return (family = 'Helvetica', weight = 'normal', style = 'normal'): PDFFont => {
    const isBold = weight === 'bold';
    const isItalic = style === 'italic';

    if (family.includes('Times')) {
      if (isBold && isItalic) return fonts.timesBoldItalic;
      if (isBold) return fonts.timesBold;
      if (isItalic) return fonts.timesItalic;
      return fonts.times;
    }
    if (family.includes('Courier')) {
      if (isBold && isItalic) return fonts.courierBoldOblique;
      if (isBold) return fonts.courierBold;
      if (isItalic) return fonts.courierOblique;
      return fonts.courier;
    }
    if (isBold && isItalic) return fonts.helveticaBoldOblique;
    if (isBold) return fonts.helveticaBold;
    if (isItalic) return fonts.helveticaOblique;
    return fonts.helvetica;
  };
}

/**
 * Add a real clickable URI Link annotation rectangle onto a pdf-lib page.
 */
export function addPdfLinkAnnotation(
  pdfDoc: PDFDocument,
  pdfPage: any,
  rect: [number, number, number, number],
  url: string
) {
  const normalizedUrl = /^https?:\/\//i.test(url) ? url : `https://${url}`;
  const linkAnnot = pdfDoc.context.obj({
    Type: 'Annot',
    Subtype: 'Link',
    Rect: rect,
    Border: [0, 0, 0],
    A: {
      Type: 'Action',
      S: 'URI',
      URI: PDFString.of(normalizedUrl),
    },
  });
  const linkRef = pdfDoc.context.register(linkAnnot);
  const existingAnnots = pdfPage.node.lookup(PDFName.of('Annots'));
  if (existingAnnots && typeof existingAnnots.push === 'function') {
    existingAnnots.push(linkRef);
  } else {
    pdfPage.node.set(PDFName.of('Annots'), pdfDoc.context.obj([linkRef]));
  }
}

export interface AlignmentTarget {
  id: string;
  leftX: number;
  rightX: number;
  baselineY: number;
  height: number;
  str?: string;
}

export interface SnapGuideResult {
  leftX: number;
  baselineY: number;
  matchedH: AlignmentTarget | null;
  matchedV: {
    target: AlignmentTarget;
    kind: 'left' | 'right' | 'inline-after';
    guideX: number;
  } | null;
  snappedToGridX: boolean;
  snappedToGridY: boolean;
}

/**
 * Snap a candidate text position (visual leftX & baselineY in unscaled PDF points)
 * against nearby PDF text lines, other text annotations, and an optional background grid.
 */
export function computeTextAlignment(params: {
  candidateLeftX: number;
  candidateBaselineY: number;
  targets: AlignmentTarget[];
  snapToLines: boolean;
  snapToGrid: boolean;
  gridSpacing: number;
  lineThreshold?: number;
  gridThreshold?: number;
}): SnapGuideResult {
  const {
    candidateLeftX,
    candidateBaselineY,
    targets,
    snapToLines,
    snapToGrid,
    gridSpacing,
    lineThreshold = 6.5,
    gridThreshold,
  } = params;

  const effectiveGridThreshold =
    gridThreshold ?? Math.min(Math.max(5, gridSpacing * 0.46), 16);

  let leftX = candidateLeftX;
  let baselineY = candidateBaselineY;
  let matchedH: AlignmentTarget | null = null;
  let matchedV: SnapGuideResult['matchedV'] = null;
  let snappedToGridX = false;
  let snappedToGridY = false;

  if (snapToLines && targets.length > 0) {
    // 1. Find closest horizontal baseline match across the entire row (in front of / inline with any line)
    let bestBaselineScore = Infinity;
    for (const t of targets) {
      const dy = Math.abs(candidateBaselineY - t.baselineY);
      if (dy <= lineThreshold) {
        // Among targets on virtually the same baseline, prefer the horizontally closest line segment
        const horizDist =
          candidateLeftX < t.leftX
            ? t.leftX - candidateLeftX
            : candidateLeftX > t.rightX
            ? candidateLeftX - t.rightX
            : 0;
        const score = dy * 20 + horizDist * 0.05;
        if (score < bestBaselineScore) {
          bestBaselineScore = score;
          matchedH = t;
        }
      }
    }

    if (matchedH) {
      baselineY = matchedH.baselineY;
    }

    // 2. Find vertical column alignment (left edges, or inline gap after a line on the same baseline)
    let bestDx = 5.5;
    for (const t of targets) {
      const dxLeft = Math.abs(candidateLeftX - t.leftX);
      if (dxLeft <= bestDx) {
        bestDx = dxLeft;
        matchedV = { target: t, kind: 'left', guideX: t.leftX };
      }
      // Subtle inline-after snap when positioned directly after a label on the same row
      if (matchedH && Math.abs(t.baselineY - matchedH.baselineY) <= 2.5) {
        const inlineTargetX = t.rightX + 6;
        const dxInline = Math.abs(candidateLeftX - inlineTargetX);
        if (dxInline <= 3.8 && dxInline < bestDx) {
          bestDx = dxInline;
          matchedV = { target: t, kind: 'inline-after', guideX: inlineTargetX };
        }
      }
    }

    if (matchedV) {
      leftX = matchedV.guideX;
    }
  }

  // 3. Magnetic snap-to-grid on whichever axis did not snap to a text line (or both axes if Snap Lines is off)
  if (snapToGrid && gridSpacing > 0) {
    if (!matchedH) {
      const nearestGridY = Math.round(candidateBaselineY / gridSpacing) * gridSpacing;
      if (Math.abs(candidateBaselineY - nearestGridY) <= effectiveGridThreshold) {
        baselineY = nearestGridY;
        snappedToGridY = true;
      }
    }
    if (!matchedV) {
      const nearestGridX = Math.round(candidateLeftX / gridSpacing) * gridSpacing;
      if (Math.abs(candidateLeftX - nearestGridX) <= effectiveGridThreshold) {
        leftX = nearestGridX;
        snappedToGridX = true;
      }
    }
  }

  return {
    leftX: Math.max(0, leftX),
    baselineY: Math.max(4, baselineY),
    matchedH,
    matchedV,
    snappedToGridX,
    snappedToGridY,
  };
}

export interface BoxAlignmentTarget {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  centerX: number;
  centerY: number;
  right: number;
  bottom: number;
  isPageCenter?: boolean;
}

export interface BoxSnapGuideResult {
  x: number;
  y: number;
  matchedX: {
    guideX: number;
    anchor: 'left' | 'center' | 'right';
    target: BoxAlignmentTarget;
    spanY1: number;
    spanY2: number;
  } | null;
  matchedY: {
    guideY: number;
    anchor: 'top' | 'middle' | 'bottom';
    target: BoxAlignmentTarget;
    spanX1: number;
    spanX2: number;
  } | null;
  snappedToGridX: boolean;
  snappedToGridY: boolean;
  gridGuideX?: number;
  gridGuideY?: number;
}

/**
 * Snap a dragged point (e.g. shape drawing handle or resize corner) to the active grid.
 */
export function snapPointToGrid(
  x: number,
  y: number,
  gridSpacing: number,
  enabled: boolean,
  threshold?: number
): { x: number; y: number; snappedX: boolean; snappedY: boolean } {
  if (!enabled || gridSpacing <= 0) {
    return { x, y, snappedX: false, snappedY: false };
  }
  const tol = threshold ?? Math.min(Math.max(5, gridSpacing * 0.46), 16);
  const gx = Math.round(x / gridSpacing) * gridSpacing;
  const gy = Math.round(y / gridSpacing) * gridSpacing;
  const snappedX = Math.abs(x - gx) <= tol;
  const snappedY = Math.abs(y - gy) <= tol;
  return {
    x: Math.max(0, snappedX ? gx : x),
    y: Math.max(0, snappedY ? gy : y),
    snappedX,
    snappedY,
  };
}

/**
 * Compute smart alignment guides (left/center/right, top/middle/bottom, page center)
 * and magnetic grid snapping for dragged shapes, images, forms, and box annotations.
 */
export function computeBoxAlignment(params: {
  candidateX: number;
  candidateY: number;
  width: number;
  height: number;
  pageWidth: number;
  pageHeight: number;
  targets: BoxAlignmentTarget[];
  snapToGuides: boolean;
  snapToGrid: boolean;
  gridSpacing: number;
  guideThreshold?: number;
  gridThreshold?: number;
}): BoxSnapGuideResult {
  const {
    candidateX,
    candidateY,
    width,
    height,
    pageWidth,
    pageHeight,
    targets,
    snapToGuides,
    snapToGrid,
    gridSpacing,
    guideThreshold = 5.5,
    gridThreshold,
  } = params;

  const w = Math.max(1, width);
  const h = Math.max(1, height);
  const effectiveGridThreshold =
    gridThreshold ?? Math.min(Math.max(5, gridSpacing * 0.46), 16);

  let x = candidateX;
  let y = candidateY;
  let matchedX: BoxSnapGuideResult['matchedX'] = null;
  let matchedY: BoxSnapGuideResult['matchedY'] = null;
  let snappedToGridX = false;
  let snappedToGridY = false;
  let gridGuideX: number | undefined;
  let gridGuideY: number | undefined;

  if (snapToGuides && targets.length > 0) {
    const candLeft = candidateX;
    const candCenterX = candidateX + w / 2;
    const candRight = candidateX + w;

    const candTop = candidateY;
    const candMiddleY = candidateY + h / 2;
    const candBottom = candidateY + h;

    let bestScoreX = Infinity;
    for (const t of targets) {
      const checksX: Array<{ anchor: 'left' | 'center' | 'right'; candVal: number; targetVal: number }> = t.isPageCenter
        ? [{ anchor: 'center', candVal: candCenterX, targetVal: t.centerX }]
        : [
            { anchor: 'left', candVal: candLeft, targetVal: t.x },
            { anchor: 'center', candVal: candCenterX, targetVal: t.centerX },
            { anchor: 'right', candVal: candRight, targetVal: t.right },
            { anchor: 'left', candVal: candLeft, targetVal: t.right },
            { anchor: 'right', candVal: candRight, targetVal: t.x },
          ];

      for (const chk of checksX) {
        const dx = Math.abs(chk.candVal - chk.targetVal);
        if (dx <= guideThreshold) {
          const proximityPenalty = t.isPageCenter ? 0.5 : Math.abs(candMiddleY - t.centerY) * 0.002;
          const score = dx + proximityPenalty;
          if (score < bestScoreX) {
            bestScoreX = score;
            matchedX = {
              guideX: chk.targetVal,
              anchor: chk.anchor,
              target: t,
              spanY1: t.isPageCenter ? 0 : Math.max(0, Math.min(candidateY, t.y) - 10),
              spanY2: t.isPageCenter ? pageHeight : Math.min(pageHeight, Math.max(candidateY + h, t.bottom) + 10),
            };
          }
        }
      }
    }

    if (matchedX) {
      if (matchedX.anchor === 'left') x = matchedX.guideX;
      else if (matchedX.anchor === 'center') x = matchedX.guideX - w / 2;
      else x = matchedX.guideX - w;
    }

    let bestScoreY = Infinity;
    for (const t of targets) {
      const checksY: Array<{ anchor: 'top' | 'middle' | 'bottom'; candVal: number; targetVal: number }> = t.isPageCenter
        ? [{ anchor: 'middle', candVal: candMiddleY, targetVal: t.centerY }]
        : [
            { anchor: 'top', candVal: candTop, targetVal: t.y },
            { anchor: 'middle', candVal: candMiddleY, targetVal: t.centerY },
            { anchor: 'bottom', candVal: candBottom, targetVal: t.bottom },
            { anchor: 'top', candVal: candTop, targetVal: t.bottom },
            { anchor: 'bottom', candVal: candBottom, targetVal: t.y },
          ];

      for (const chk of checksY) {
        const dy = Math.abs(chk.candVal - chk.targetVal);
        if (dy <= guideThreshold) {
          const proximityPenalty = t.isPageCenter ? 0.5 : Math.abs(candCenterX - t.centerX) * 0.002;
          const score = dy + proximityPenalty;
          if (score < bestScoreY) {
            bestScoreY = score;
            matchedY = {
              guideY: chk.targetVal,
              anchor: chk.anchor,
              target: t,
              spanX1: t.isPageCenter ? 0 : Math.max(0, Math.min(x, t.x) - 10),
              spanX2: t.isPageCenter ? pageWidth : Math.min(pageWidth, Math.max(x + w, t.right) + 10),
            };
          }
        }
      }
    }

    if (matchedY) {
      if (matchedY.anchor === 'top') y = matchedY.guideY;
      else if (matchedY.anchor === 'middle') y = matchedY.guideY - h / 2;
      else y = matchedY.guideY - h;
    }
  }

  if (snapToGrid && gridSpacing > 0) {
    if (!matchedX) {
      const nearestLeftX = Math.round(candidateX / gridSpacing) * gridSpacing;
      if (Math.abs(candidateX - nearestLeftX) <= effectiveGridThreshold) {
        x = nearestLeftX;
        snappedToGridX = true;
        gridGuideX = nearestLeftX;
      }
    }
    if (!matchedY) {
      const nearestTopY = Math.round(candidateY / gridSpacing) * gridSpacing;
      if (Math.abs(candidateY - nearestTopY) <= effectiveGridThreshold) {
        y = nearestTopY;
        snappedToGridY = true;
        gridGuideY = nearestTopY;
      }
    }
  }

  return {
    x: Math.max(0, Math.round(x * 10) / 10),
    y: Math.max(0, Math.round(y * 10) / 10),
    matchedX,
    matchedY,
    snappedToGridX,
    snappedToGridY,
    gridGuideX,
    gridGuideY,
  };
}

export type BoxShapeType =
  | 'rounded-rect'
  | 'triangle'
  | 'diamond'
  | 'pentagon'
  | 'hexagon'
  | 'star'
  | 'callout';

export function buildBoxShapeSvgPath(
  shapeType: BoxShapeType,
  w: number,
  h: number,
  inset = 0,
  flipX = false,
  flipY = false
): string {
  const x0 = inset;
  const y0 = inset;
  const x1 = Math.max(x0 + 1, w - inset);
  const y1 = Math.max(y0 + 1, h - inset);
  const iw = x1 - x0;
  const ih = y1 - y0;
  const cx = x0 + iw / 2;
  const cy = y0 + ih / 2;

  const fx = (px: number) => (flipX ? w - px : px);
  const fy = (py: number) => (flipY ? h - py : py);
  const pt = (px: number, py: number) => `${fx(px).toFixed(2)} ${fy(py).toFixed(2)}`;

  if (shapeType === 'rounded-rect') {
    const r = Math.min(iw / 2, ih / 2, Math.max(4, Math.min(iw, ih) * 0.2));
    return `M ${pt(x0 + r, y0)} L ${pt(x1 - r, y0)} Q ${pt(x1, y0)} ${pt(x1, y0 + r)} L ${pt(x1, y1 - r)} Q ${pt(x1, y1)} ${pt(x1 - r, y1)} L ${pt(x0 + r, y1)} Q ${pt(x0, y1)} ${pt(x0, y1 - r)} L ${pt(x0, y0 + r)} Q ${pt(x0, y0)} ${pt(x0 + r, y0)} Z`;
  }

  if (shapeType === 'triangle') {
    return `M ${pt(cx, y0)} L ${pt(x1, y1)} L ${pt(x0, y1)} Z`;
  }

  if (shapeType === 'diamond') {
    return `M ${pt(cx, y0)} L ${pt(x1, cy)} L ${pt(cx, y1)} L ${pt(x0, cy)} Z`;
  }

  if (shapeType === 'pentagon') {
    const pts = [
      [cx, y0],
      [x1, y0 + ih * 0.38],
      [x0 + iw * 0.81, y1],
      [x0 + iw * 0.19, y1],
      [x0, y0 + ih * 0.38],
    ];
    return `M ${pts.map(([px, py]) => pt(px, py)).join(' L ')} Z`;
  }

  if (shapeType === 'hexagon') {
    const dx = iw * 0.25;
    const pts = [
      [x0 + dx, y0],
      [x1 - dx, y0],
      [x1, cy],
      [x1 - dx, y1],
      [x0 + dx, y1],
      [x0, cy],
    ];
    return `M ${pts.map(([px, py]) => pt(px, py)).join(' L ')} Z`;
  }

  if (shapeType === 'callout') {
    const r = Math.min(iw / 2, ih * 0.35, 10);
    const bodyBot = y0 + ih * 0.78;
    const tailTipX = x0 + iw * 0.26;
    const tailBaseL = x0 + iw * 0.2;
    const tailBaseR = x0 + iw * 0.38;
    return [
      `M ${pt(x0 + r, y0)}`,
      `L ${pt(x1 - r, y0)}`,
      `Q ${pt(x1, y0)} ${pt(x1, y0 + r)}`,
      `L ${pt(x1, bodyBot - r)}`,
      `Q ${pt(x1, bodyBot)} ${pt(x1 - r, bodyBot)}`,
      `L ${pt(tailBaseR, bodyBot)}`,
      `L ${pt(tailTipX, y1)}`,
      `L ${pt(tailBaseL, bodyBot)}`,
      `L ${pt(x0 + r, bodyBot)}`,
      `Q ${pt(x0, bodyBot)} ${pt(x0, bodyBot - r)}`,
      `L ${pt(x0, y0 + r)}`,
      `Q ${pt(x0, y0)} ${pt(x0 + r, y0)} Z`,
    ].join(' ');
  }

  // 5-point star
  const outerRx = iw / 2;
  const outerRy = ih / 2;
  const innerRx = outerRx * 0.4;
  const innerRy = outerRy * 0.4;
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const rx = i % 2 === 0 ? outerRx : innerRx;
    const ry = i % 2 === 0 ? outerRy : innerRy;
    const px = cx + Math.cos(angle) * rx;
    const py = cy + Math.sin(angle) * ry;
    pts.push(pt(px, py));
  }
  return `M ${pts.join(' L ')} Z`;
}

export function buildArrowGeometry(
  p1: { x: number; y: number },
  p2: { x: number; y: number },
  strokeWidth: number,
  doubleEnded: boolean
): {
  lineStart: { x: number; y: number };
  lineEnd: { x: number; y: number };
  headPaths: string[];
} {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const len = Math.hypot(dx, dy);
  if (len < 1) {
    return { lineStart: p1, lineEnd: p2, headPaths: [] };
  }

  const headLen = Math.min(len * (doubleEnded ? 0.4 : 0.7), Math.max(8, strokeWidth * 3.6 + 4));
  const halfW = headLen * 0.46;
  const ux = dx / len;
  const uy = dy / len;

  const makeHead = (tip: { x: number; y: number }, dirX: number, dirY: number) => {
    const baseX = tip.x - dirX * headLen;
    const baseY = tip.y - dirY * headLen;
    const leftX = baseX - dirY * halfW;
    const leftY = baseY + dirX * halfW;
    const rightX = baseX + dirY * halfW;
    const rightY = baseY - dirX * halfW;
    return `M ${tip.x.toFixed(2)} ${tip.y.toFixed(2)} L ${leftX.toFixed(2)} ${leftY.toFixed(2)} L ${rightX.toFixed(2)} ${rightY.toFixed(2)} Z`;
  };

  const headPaths: string[] = [makeHead(p2, ux, uy)];
  const shorten = headLen * 0.65;
  const lineEnd = { x: p2.x - ux * shorten, y: p2.y - uy * shorten };
  let lineStart = p1;

  if (doubleEnded) {
    headPaths.push(makeHead(p1, -ux, -uy));
    lineStart = { x: p1.x + ux * shorten, y: p1.y + uy * shorten };
  }

  return { lineStart, lineEnd, headPaths };
}

export function getNextPageZOrder(page: PageState): number {
  let maxZ = 0;
  Object.values(page.textChanges).forEach((c) => {
    maxZ = Math.max(maxZ, c.zOrder ?? 0);
  });
  page.annotations.forEach((a, idx) => {
    maxZ = Math.max(maxZ, a.zOrder ?? idx + 1);
  });
  return maxZ + 1;
}

export function getPageLayerRanks(page: PageState): Map<string, number> {
  const entries: { id: string; z: number; seq: number }[] = [];
  Object.values(page.textChanges).forEach((c, idx) => {
    entries.push({ id: c.id, z: c.zOrder ?? 0, seq: idx });
  });
  page.annotations.forEach((a, idx) => {
    entries.push({ id: a.id, z: a.zOrder ?? idx + 1, seq: 10000 + idx });
  });
  entries.sort((a, b) => a.z - b.z || a.seq - b.seq);
  const map = new Map<string, number>();
  entries.forEach((entry, rank) => {
    map.set(entry.id, rank);
  });
  return map;
}

export function reorderPageElement(
  page: PageState,
  id: string,
  direction: 'front' | 'back'
): { page: PageState; changed: boolean } {
  const hasChange = Boolean(page.textChanges[id]);
  const annIndex = page.annotations.findIndex((a) => a.id === id);
  if (!hasChange && annIndex === -1) {
    return { page, changed: false };
  }

  let minZ = Infinity;
  let maxZ = -Infinity;
  let currentZ = 0;

  Object.values(page.textChanges).forEach((c) => {
    const z = c.zOrder ?? 0;
    minZ = Math.min(minZ, z);
    maxZ = Math.max(maxZ, z);
    if (c.id === id) currentZ = z;
  });

  page.annotations.forEach((a, idx) => {
    const z = a.zOrder ?? idx + 1;
    minZ = Math.min(minZ, z);
    maxZ = Math.max(maxZ, z);
    if (a.id === id) currentZ = z;
  });

  if (minZ === Infinity) minZ = 0;
  if (maxZ === -Infinity) maxZ = 0;

  // Check if element is already uniquely at the requested extreme
  let otherCountAtSameOrMore = 0;
  Object.values(page.textChanges).forEach((c) => {
    if (c.id === id) return;
    const z = c.zOrder ?? 0;
    if (direction === 'front' ? z >= currentZ : z <= currentZ) otherCountAtSameOrMore++;
  });
  page.annotations.forEach((a, idx) => {
    if (a.id === id) return;
    const z = a.zOrder ?? idx + 1;
    if (direction === 'front' ? z >= currentZ : z <= currentZ) otherCountAtSameOrMore++;
  });

  const alreadyAtExtreme =
    otherCountAtSameOrMore === 0 &&
    (hasChange ||
      (direction === 'front' ? annIndex === page.annotations.length - 1 : annIndex === 0));

  if (alreadyAtExtreme) {
    return { page, changed: false };
  }

  const nextZ = direction === 'front' ? maxZ + 1 : Math.min(0, minZ) - 1;

  if (hasChange) {
    return {
      page: {
        ...page,
        textChanges: {
          ...page.textChanges,
          [id]: { ...page.textChanges[id], zOrder: nextZ },
        },
      },
      changed: true,
    };
  }

  const targetAnn = { ...page.annotations[annIndex], zOrder: nextZ };
  const others = page.annotations.filter((_, idx) => idx !== annIndex);
  const nextAnnotations = direction === 'front' ? [...others, targetAnn] : [targetAnn, ...others];

  return {
    page: {
      ...page,
      annotations: nextAnnotations,
    },
    changed: true,
  };
}

export type AlignDirection = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom';

export function normalizeRotation(deg?: number): number {
  const n = ((deg || 0) % 360 + 360) % 360;
  return Math.round(n * 100) / 100;
}

function getCssFontForMeasure(family?: string): string {
  if (!family) return 'Helvetica, Arial, sans-serif';
  if (family.includes('Times')) return '"Times New Roman", Times, Georgia, serif';
  if (family.includes('Courier')) return '"Courier New", Courier, monospace';
  return 'Helvetica, Arial, sans-serif';
}

function estimateWrappedLineCount(
  text: string,
  fontSize: number,
  cssFont: string,
  fontWeight: string,
  fontStyle: string,
  boxWidth: number
): number {
  const paragraphs = (text || '').split('\n');
  if (boxWidth <= 0) return Math.max(1, paragraphs.length);
  let totalLines = 0;
  for (const para of paragraphs) {
    if (!para) {
      totalLines += 1;
      continue;
    }
    const lineW = measureMaxTextLineWidth(para, fontSize, cssFont, fontWeight, fontStyle);
    if (lineW <= 0 || lineW <= boxWidth) {
      totalLines += 1;
    } else {
      totalLines += Math.max(1, Math.ceil(lineW / Math.max(12, boxWidth - 4)));
    }
  }
  return Math.max(1, totalLines);
}

export function isPointBasedAnnotation(ann: Annotation): boolean {
  return (
    Boolean(ann.points && ann.points.length >= 2) &&
    (ann.type === 'line' ||
      ann.type === 'arrow' ||
      ann.type === 'double-arrow' ||
      ann.type === 'path' ||
      ann.type === 'highlight')
  );
}

export function getAnnotationRawBox(
  ann: Annotation,
  pageWidth: number
): { x: number; y: number; width: number; height: number; isPointBased: boolean } {
  if (isPointBasedAnnotation(ann) && ann.points) {
    const minX = Math.min(...ann.points.map((p) => p.x));
    const minY = Math.min(...ann.points.map((p) => p.y));
    const maxX = Math.max(...ann.points.map((p) => p.x));
    const maxY = Math.max(...ann.points.map((p) => p.y));
    return {
      x: minX,
      y: minY,
      width: Math.max(4, maxX - minX),
      height: Math.max(4, maxY - minY),
      isPointBased: true,
    };
  }
  if (ann.type === 'text') {
    const size = ann.fontSize || 14;
    const cssFont = getCssFontForMeasure(ann.fontFamily);
    const weight = ann.fontWeight || 'normal';
    const style = ann.fontStyle || 'normal';
    const content = ann.content || '';
    const measuredW = measureMaxTextLineWidth(content || 'Text', size, cssFont, weight, style);
    const maxAllowed = Math.max(40, pageWidth - ann.x - 8);
    const w = ann.boxWidth
      ? Math.max(24, ann.boxWidth)
      : Math.min(maxAllowed, Math.max(80, Math.ceil(measuredW + 18)));
    const lines = estimateWrappedLineCount(content, size, cssFont, weight, style, w - 8);
    const h = Math.max(size * 1.2 + 4, lines * size * 1.2 + 4);
    return { x: ann.x, y: ann.y, width: w, height: h, isPointBased: false };
  }
  return {
    x: ann.x,
    y: ann.y,
    width: Math.max(8, ann.width || 24),
    height: Math.max(8, ann.height || 24),
    isPointBased: false,
  };
}

export function getTextChangeRawBox(
  change: TextChange,
  pageWidth: number
): { x: number; y: number; width: number; height: number } {
  const size = change.fontSize || 12;
  const cssFont = getCssFontForMeasure(change.fontFamily);
  const weight = change.fontWeight || 'normal';
  const style = change.fontStyle || 'normal';
  const baselineOffset = measureBaselineOffset(size, cssFont, weight, style, 1.18);
  const measuredW = measureMaxTextLineWidth(change.newText, size, cssFont, weight, style);
  const maxAllowed = Math.max(40, pageWidth - change.viewportX - 8);
  const w = change.boxWidth
    ? Math.max(24, change.boxWidth)
    : Math.min(maxAllowed, Math.max(Math.max(24, change.width), Math.ceil(measuredW + 4)));
  const lines = estimateWrappedLineCount(change.newText, size, cssFont, weight, style, w);
  const h = Math.max(size * 1.18, lines * size * 1.18);
  return {
    x: change.viewportX,
    y: change.viewportY - baselineOffset,
    width: w,
    height: h,
  };
}

export function getRotatedAABB(
  x: number,
  y: number,
  width: number,
  height: number,
  rotationDeg = 0
): {
  x: number;
  y: number;
  width: number;
  height: number;
  right: number;
  bottom: number;
  centerX: number;
  centerY: number;
} {
  const cx = x + width / 2;
  const cy = y + height / 2;
  const norm = normalizeRotation(rotationDeg);
  if (norm === 0) {
    return { x, y, width, height, right: x + width, bottom: y + height, centerX: cx, centerY: cy };
  }
  const rad = (norm * Math.PI) / 180;
  const c = Math.abs(Math.cos(rad));
  const s = Math.abs(Math.sin(rad));
  const effW = width * c + height * s;
  const effH = width * s + height * c;
  const left = cx - effW / 2;
  const top = cy - effH / 2;
  return {
    x: left,
    y: top,
    width: effW,
    height: effH,
    right: left + effW,
    bottom: top + effH,
    centerX: cx,
    centerY: cy,
  };
}

export function rectIntersects(
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number }
): boolean {
  return (
    a.x <= b.x + b.width &&
    a.x + a.width >= b.x &&
    a.y <= b.y + b.height &&
    a.y + a.height >= b.y
  );
}

export function rotatePointAroundCenter(
  pt: { x: number; y: number },
  cx: number,
  cy: number,
  deltaDeg: number
): { x: number; y: number } {
  const norm = normalizeRotation(deltaDeg);
  if (norm === 90) {
    return {
      x: Math.round((cx - (pt.y - cy)) * 10) / 10,
      y: Math.round((cy + (pt.x - cx)) * 10) / 10,
    };
  }
  if (norm === 270) {
    return {
      x: Math.round((cx + (pt.y - cy)) * 10) / 10,
      y: Math.round((cy - (pt.x - cx)) * 10) / 10,
    };
  }
  if (norm === 180) {
    return {
      x: Math.round((2 * cx - pt.x) * 10) / 10,
      y: Math.round((2 * cy - pt.y) * 10) / 10,
    };
  }
  const rad = (deltaDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = pt.x - cx;
  const dy = pt.y - cy;
  return {
    x: Math.round((cx + dx * cos - dy * sin) * 10) / 10,
    y: Math.round((cy + dx * sin + dy * cos) * 10) / 10,
  };
}

export function rotatePdfPointAroundCenter(
  pt: { x: number; y: number },
  cx: number,
  cy: number,
  pdfAngleDeg: number
): { x: number; y: number } {
  const rad = (pdfAngleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = pt.x - cx;
  const dy = pt.y - cy;
  return {
    x: cx + dx * cos - dy * sin,
    y: cy + dx * sin + dy * cos,
  };
}

export function getPdfRotatedRectOrigin(
  cxPdf: number,
  cyPdf: number,
  width: number,
  height: number,
  cssRotDeg: number
): { x: number; y: number } {
  const rad = ((-cssRotDeg) * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return {
    x: cxPdf - ((width / 2) * cos - (height / 2) * sin),
    y: cyPdf - ((width / 2) * sin + (height / 2) * cos),
  };
}

export function getPdfRotatedSvgOrigin(
  cxPdf: number,
  cyPdf: number,
  width: number,
  height: number,
  cssRotDeg: number
): { x: number; y: number } {
  const rad = ((-cssRotDeg) * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return {
    x: cxPdf - ((width / 2) * cos + (height / 2) * sin),
    y: cyPdf - ((width / 2) * sin - (height / 2) * cos),
  };
}

export function translateAnnotationBy(ann: Annotation, dx: number, dy: number): Annotation {
  if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) return ann;
  return {
    ...ann,
    x: Math.round((ann.x + dx) * 10) / 10,
    y: Math.round((ann.y + dy) * 10) / 10,
    points: ann.points
      ? ann.points.map((pt) => ({
          x: Math.round((pt.x + dx) * 10) / 10,
          y: Math.round((pt.y + dy) * 10) / 10,
        }))
      : undefined,
  };
}

export function translateTextChangeBy(
  change: TextChange,
  dx: number,
  dy: number,
  pageRotation: number
): TextChange {
  if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) return change;
  const normRot = normalizeRotation(pageRotation);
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
  return {
    ...change,
    viewportX: Math.round((change.viewportX + dx) * 10) / 10,
    viewportY: Math.round((change.viewportY + dy) * 10) / 10,
    x: change.x + pdfDx,
    y: change.y + pdfDy,
  };
}

export function expandSelectionWithGroups(page: PageState, seedIds: string[]): string[] {
  const seedSet = new Set(seedIds);
  const groupIds = new Set<string>();
  Object.values(page.textChanges).forEach((chg) => {
    if (chg.newText !== '' && seedSet.has(chg.id) && chg.groupId) {
      groupIds.add(chg.groupId);
    }
  });
  page.annotations.forEach((ann) => {
    if (seedSet.has(ann.id) && ann.groupId) {
      groupIds.add(ann.groupId);
    }
  });
  if (groupIds.size === 0) {
    return Array.from(seedSet);
  }
  const expanded = new Set(seedSet);
  Object.values(page.textChanges).forEach((chg) => {
    if (chg.newText !== '' && chg.groupId && groupIds.has(chg.groupId)) {
      expanded.add(chg.id);
    }
  });
  page.annotations.forEach((ann) => {
    if (ann.groupId && groupIds.has(ann.groupId)) {
      expanded.add(ann.id);
    }
  });
  return Array.from(expanded);
}

export function rotatePageElements(
  page: PageState,
  selectedIds: string[],
  deltaDeg: 90 | -90,
  pageWidth: number
): { page: PageState; changed: boolean } {
  if (selectedIds.length === 0) return { page, changed: false };
  const idSet = new Set(selectedIds);

  type SelectedEntry =
    | { kind: 'textChange'; item: TextChange; raw: { x: number; y: number; width: number; height: number }; aabb: ReturnType<typeof getRotatedAABB> }
    | { kind: 'annotation'; item: Annotation; raw: { x: number; y: number; width: number; height: number; isPointBased: boolean }; aabb: ReturnType<typeof getRotatedAABB> };

  const entries: SelectedEntry[] = [];
  Object.values(page.textChanges).forEach((chg) => {
    if (chg.newText === '' || !idSet.has(chg.id)) return;
    const raw = getTextChangeRawBox(chg, pageWidth);
    const aabb = getRotatedAABB(raw.x, raw.y, raw.width, raw.height, chg.rotation || 0);
    entries.push({ kind: 'textChange', item: chg, raw, aabb });
  });
  page.annotations.forEach((ann) => {
    if (!idSet.has(ann.id)) return;
    const raw = getAnnotationRawBox(ann, pageWidth);
    const aabb = getRotatedAABB(raw.x, raw.y, raw.width, raw.height, raw.isPointBased ? 0 : ann.rotation || 0);
    entries.push({ kind: 'annotation', item: ann, raw, aabb });
  });

  if (entries.length === 0) return { page, changed: false };

  const unionMinX = Math.min(...entries.map((e) => e.aabb.x));
  const unionMinY = Math.min(...entries.map((e) => e.aabb.y));
  const unionMaxX = Math.max(...entries.map((e) => e.aabb.right));
  const unionMaxY = Math.max(...entries.map((e) => e.aabb.bottom));
  const groupCx = (unionMinX + unionMaxX) / 2;
  const groupCy = (unionMinY + unionMaxY) / 2;

  const nextTextChanges = { ...page.textChanges };
  const nextAnnotations = page.annotations.map((ann) => {
    if (!idSet.has(ann.id)) return ann;
    const entry = entries.find((e) => e.kind === 'annotation' && e.item.id === ann.id);
    if (!entry || entry.kind !== 'annotation') return ann;

    if (entry.raw.isPointBased && ann.points && ann.points.length >= 2) {
      const nextPts = ann.points.map((pt) => rotatePointAroundCenter(pt, groupCx, groupCy, deltaDeg));
      const minX = Math.min(...nextPts.map((p) => p.x));
      const minY = Math.min(...nextPts.map((p) => p.y));
      return {
        ...ann,
        x: Math.round(minX * 10) / 10,
        y: Math.round(minY * 10) / 10,
        points: nextPts,
      };
    }

    const oldCenter = { x: entry.aabb.centerX, y: entry.aabb.centerY };
    const newCenter =
      entries.length > 1
        ? rotatePointAroundCenter(oldCenter, groupCx, groupCy, deltaDeg)
        : oldCenter;
    const dx = newCenter.x - oldCenter.x;
    const dy = newCenter.y - oldCenter.y;
    const nextRot = normalizeRotation((ann.rotation || 0) + deltaDeg);
    return {
      ...ann,
      x: Math.round((ann.x + dx) * 10) / 10,
      y: Math.round((ann.y + dy) * 10) / 10,
      rotation: nextRot,
    };
  });

  entries.forEach((entry) => {
    if (entry.kind !== 'textChange') return;
    const chg = entry.item;
    const oldCenter = { x: entry.aabb.centerX, y: entry.aabb.centerY };
    const newCenter =
      entries.length > 1
        ? rotatePointAroundCenter(oldCenter, groupCx, groupCy, deltaDeg)
        : oldCenter;
    const dx = newCenter.x - oldCenter.x;
    const dy = newCenter.y - oldCenter.y;
    const translated = translateTextChangeBy(chg, dx, dy, page.rotation);
    nextTextChanges[chg.id] = {
      ...translated,
      rotation: normalizeRotation((chg.rotation || 0) + deltaDeg),
    };
  });

  return {
    page: {
      ...page,
      textChanges: nextTextChanges,
      annotations: nextAnnotations,
    },
    changed: true,
  };
}

export type FlipAxis = 'horizontal' | 'vertical';

const FLIPPABLE_ANN_TYPES: ReadonlySet<Annotation['type']> = new Set([
  'image',
  'rect',
  'rounded-rect',
  'circle',
  'triangle',
  'diamond',
  'pentagon',
  'hexagon',
  'star',
  'callout',
  'line',
  'arrow',
  'double-arrow',
]);

export function isFlippableAnnotation(ann: Annotation): boolean {
  return FLIPPABLE_ANN_TYPES.has(ann.type);
}

export function flipPageElements(
  page: PageState,
  selectedIds: string[],
  axis: FlipAxis,
  pageWidth: number
): { page: PageState; changed: boolean } {
  if (selectedIds.length === 0) return { page, changed: false };
  const idSet = new Set<string>(selectedIds);

  type SelectedEntry =
    | { kind: 'textChange'; item: TextChange; raw: { x: number; y: number; width: number; height: number }; aabb: ReturnType<typeof getRotatedAABB> }
    | { kind: 'annotation'; item: Annotation; raw: { x: number; y: number; width: number; height: number; isPointBased: boolean }; aabb: ReturnType<typeof getRotatedAABB> };

  const entries: SelectedEntry[] = [];
  (Object.values(page.textChanges) as TextChange[]).forEach((chg: TextChange) => {
    if (chg.newText === '' || !idSet.has(chg.id)) return;
    const raw = getTextChangeRawBox(chg, pageWidth);
    const aabb = getRotatedAABB(raw.x, raw.y, raw.width, raw.height, chg.rotation || 0);
    entries.push({ kind: 'textChange', item: chg, raw, aabb });
  });
  page.annotations.forEach((ann) => {
    if (!idSet.has(ann.id)) return;
    const raw = getAnnotationRawBox(ann, pageWidth);
    const aabb = getRotatedAABB(raw.x, raw.y, raw.width, raw.height, raw.isPointBased ? 0 : ann.rotation || 0);
    entries.push({ kind: 'annotation', item: ann, raw, aabb });
  });

  if (entries.length === 0) return { page, changed: false };

  const hasFlippable = entries.some(
    (e) => e.kind === 'annotation' && isFlippableAnnotation(e.item)
  );
  if (!hasFlippable) return { page, changed: false };

  const unionMinX = Math.min(...entries.map((e) => e.aabb.x));
  const unionMinY = Math.min(...entries.map((e) => e.aabb.y));
  const unionMaxX = Math.max(...entries.map((e) => e.aabb.right));
  const unionMaxY = Math.max(...entries.map((e) => e.aabb.bottom));
  const groupCx = (unionMinX + unionMaxX) / 2;
  const groupCy = (unionMinY + unionMaxY) / 2;

  const nextTextChanges = { ...page.textChanges };
  const nextAnnotations = page.annotations.map((ann) => {
    if (!idSet.has(ann.id)) return ann;
    const entry = entries.find((e) => e.kind === 'annotation' && e.item.id === ann.id);
    if (!entry || entry.kind !== 'annotation') return ann;

    if (entry.raw.isPointBased && ann.points && ann.points.length >= 2) {
      if (isFlippableAnnotation(ann)) {
        const nextPts = ann.points.map((pt) => ({
          x: axis === 'horizontal' ? Math.round((2 * groupCx - pt.x) * 10) / 10 : pt.x,
          y: axis === 'vertical' ? Math.round((2 * groupCy - pt.y) * 10) / 10 : pt.y,
        }));
        const minX = Math.min(...nextPts.map((p) => p.x));
        const minY = Math.min(...nextPts.map((p) => p.y));
        return {
          ...ann,
          x: Math.round(minX * 10) / 10,
          y: Math.round(minY * 10) / 10,
          points: nextPts,
        };
      }
      if (entries.length > 1) {
        const oldCenterX = entry.aabb.centerX;
        const oldCenterY = entry.aabb.centerY;
        const dx = axis === 'horizontal' ? 2 * groupCx - 2 * oldCenterX : 0;
        const dy = axis === 'vertical' ? 2 * groupCy - 2 * oldCenterY : 0;
        return translateAnnotationBy(ann, dx, dy);
      }
      return ann;
    }

    const oldCenterX = entry.aabb.centerX;
    const oldCenterY = entry.aabb.centerY;
    const dx = entries.length > 1 && axis === 'horizontal' ? 2 * groupCx - 2 * oldCenterX : 0;
    const dy = entries.length > 1 && axis === 'vertical' ? 2 * groupCy - 2 * oldCenterY : 0;

    if (!isFlippableAnnotation(ann)) {
      return translateAnnotationBy(ann, dx, dy);
    }

    const curRot = normalizeRotation(ann.rotation || 0);
    return {
      ...ann,
      x: Math.round((ann.x + dx) * 10) / 10,
      y: Math.round((ann.y + dy) * 10) / 10,
      flipX: axis === 'horizontal' ? !ann.flipX : ann.flipX,
      flipY: axis === 'vertical' ? !ann.flipY : ann.flipY,
      rotation: curRot !== 0 ? normalizeRotation(-curRot) : 0,
    };
  });

  if (entries.length > 1) {
    entries.forEach((entry) => {
      if (entry.kind !== 'textChange') return;
      const chg = entry.item;
      const dx = axis === 'horizontal' ? 2 * groupCx - 2 * entry.aabb.centerX : 0;
      const dy = axis === 'vertical' ? 2 * groupCy - 2 * entry.aabb.centerY : 0;
      nextTextChanges[chg.id] = translateTextChangeBy(chg, dx, dy, page.rotation);
    });
  }

  return {
    page: {
      ...page,
      textChanges: nextTextChanges,
      annotations: nextAnnotations,
    },
    changed: true,
  };
}

export function alignPageElements(
  page: PageState,
  selectedIds: string[],
  direction: AlignDirection,
  pageWidth: number,
  pageHeight: number
): { page: PageState; changed: boolean } {
  if (selectedIds.length === 0) return { page, changed: false };
  const idSet = new Set(selectedIds);

  type ItemBox = {
    id: string;
    kind: 'textChange' | 'annotation';
    aabb: ReturnType<typeof getRotatedAABB>;
  };

  const items: ItemBox[] = [];
  Object.values(page.textChanges).forEach((chg) => {
    if (chg.newText === '' || !idSet.has(chg.id)) return;
    const raw = getTextChangeRawBox(chg, pageWidth);
    items.push({
      id: chg.id,
      kind: 'textChange',
      aabb: getRotatedAABB(raw.x, raw.y, raw.width, raw.height, chg.rotation || 0),
    });
  });
  page.annotations.forEach((ann) => {
    if (!idSet.has(ann.id)) return;
    const raw = getAnnotationRawBox(ann, pageWidth);
    items.push({
      id: ann.id,
      kind: 'annotation',
      aabb: getRotatedAABB(raw.x, raw.y, raw.width, raw.height, raw.isPointBased ? 0 : ann.rotation || 0),
    });
  });

  if (items.length === 0) return { page, changed: false };

  const refMinX = items.length > 1 ? Math.min(...items.map((it) => it.aabb.x)) : 0;
  const refMaxX = items.length > 1 ? Math.max(...items.map((it) => it.aabb.right)) : pageWidth;
  const refMinY = items.length > 1 ? Math.min(...items.map((it) => it.aabb.y)) : 0;
  const refMaxY = items.length > 1 ? Math.max(...items.map((it) => it.aabb.bottom)) : pageHeight;
  const refCenterX = (refMinX + refMaxX) / 2;
  const refMiddleY = (refMinY + refMaxY) / 2;

  const deltaById = new Map<string, { dx: number; dy: number }>();
  let anyChanged = false;

  items.forEach((it) => {
    let dx = 0;
    let dy = 0;
    if (direction === 'left') dx = refMinX - it.aabb.x;
    else if (direction === 'center') dx = refCenterX - it.aabb.centerX;
    else if (direction === 'right') dx = refMaxX - it.aabb.right;
    else if (direction === 'top') dy = refMinY - it.aabb.y;
    else if (direction === 'middle') dy = refMiddleY - it.aabb.centerY;
    else if (direction === 'bottom') dy = refMaxY - it.aabb.bottom;

    if (Math.abs(dx) > 0.05 || Math.abs(dy) > 0.05) {
      anyChanged = true;
    }
    deltaById.set(it.id, { dx, dy });
  });

  if (!anyChanged) return { page, changed: false };

  const nextTextChanges = { ...page.textChanges };
  Object.keys(nextTextChanges).forEach((id) => {
    const d = deltaById.get(id);
    if (d) {
      nextTextChanges[id] = translateTextChangeBy(nextTextChanges[id], d.dx, d.dy, page.rotation);
    }
  });

  const nextAnnotations = page.annotations.map((ann) => {
    const d = deltaById.get(ann.id);
    return d ? translateAnnotationBy(ann, d.dx, d.dy) : ann;
  });

  return {
    page: {
      ...page,
      textChanges: nextTextChanges,
      annotations: nextAnnotations,
    },
    changed: true,
  };
}

export function reorderPageElements(
  page: PageState,
  ids: string[],
  direction: 'front' | 'back'
): { page: PageState; changed: boolean } {
  if (ids.length === 0) return { page, changed: false };
  if (ids.length === 1) return reorderPageElement(page, ids[0], direction);

  const idSet = new Set(ids);
  const ranks = getPageLayerRanks(page);
  const selectedIdsSorted = [...idSet].sort((a, b) => (ranks.get(a) ?? 0) - (ranks.get(b) ?? 0));

  let minZ = Infinity;
  let maxZ = -Infinity;
  Object.values(page.textChanges).forEach((c) => {
    const z = c.zOrder ?? 0;
    minZ = Math.min(minZ, z);
    maxZ = Math.max(maxZ, z);
  });
  page.annotations.forEach((a, idx) => {
    const z = a.zOrder ?? idx + 1;
    minZ = Math.min(minZ, z);
    maxZ = Math.max(maxZ, z);
  });
  if (minZ === Infinity) minZ = 0;
  if (maxZ === -Infinity) maxZ = 0;

  const newZMap = new Map<string, number>();
  if (direction === 'front') {
    selectedIdsSorted.forEach((id, idx) => {
      newZMap.set(id, maxZ + 1 + idx);
    });
  } else {
    const startZ = Math.min(0, minZ) - selectedIdsSorted.length;
    selectedIdsSorted.forEach((id, idx) => {
      newZMap.set(id, startZ + idx);
    });
  }

  const nextTextChanges = { ...page.textChanges };
  Object.keys(nextTextChanges).forEach((id) => {
    if (newZMap.has(id)) {
      nextTextChanges[id] = { ...nextTextChanges[id], zOrder: newZMap.get(id) };
    }
  });

  const selectedAnns = page.annotations
    .filter((a) => newZMap.has(a.id))
    .map((a) => ({ ...a, zOrder: newZMap.get(a.id) }));
  const otherAnns = page.annotations.filter((a) => !newZMap.has(a.id));
  const nextAnnotations =
    direction === 'front' ? [...otherAnns, ...selectedAnns] : [...selectedAnns, ...otherAnns];

  return {
    page: {
      ...page,
      textChanges: nextTextChanges,
      annotations: nextAnnotations,
    },
    changed: true,
  };
}

export function isPromotedImageModified(
  ann: Annotation,
  mask: OriginalImageMask
): boolean {
  return (
    Math.abs(ann.x - mask.viewportX) > 0.5 ||
    Math.abs(ann.y - mask.viewportY) > 0.5 ||
    Math.abs((ann.width || 0) - mask.viewportWidth) > 0.5 ||
    Math.abs((ann.height || 0) - mask.viewportHeight) > 0.5 ||
    normalizeRotation(ann.rotation) !== 0 ||
    Boolean(ann.flipX) ||
    Boolean(ann.flipY) ||
    Boolean(ann.bgRemoved) ||
    (ann.opacity !== undefined && ann.opacity < 0.999) ||
    Boolean(ann.filterGrayscale) ||
    Boolean(ann.filterSepia) ||
    Boolean(ann.filterInvert) ||
    Boolean(ann.shadowEnabled)
  );
}

function mulAffineMatrix(m1: number[], m2: number[]): number[] {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}

function applyAffinePoint(m: number[], x: number, y: number): { x: number; y: number } {
  return {
    x: m[0] * x + m[2] * y + m[4],
    y: m[1] * x + m[3] * y + m[5],
  };
}

function pdfImageObjToRawCanvas(imgObj: any): HTMLCanvasElement | null {
  try {
    if (!imgObj || !imgObj.width || !imgObj.height) return null;
    const { width, height } = imgObj;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    if (imgObj.bitmap) {
      ctx.drawImage(imgObj.bitmap, 0, 0);
      return canvas;
    }

    const raw = imgObj.data;
    if (!raw) return null;

    const rgba = new Uint8ClampedArray(width * height * 4);
    const totalPixels = width * height;
    if (raw.length === totalPixels * 4) {
      rgba.set(raw);
    } else if (raw.length === totalPixels * 3) {
      for (let i = 0, j = 0; i < totalPixels; i++, j += 3) {
        rgba[i * 4] = raw[j];
        rgba[i * 4 + 1] = raw[j + 1];
        rgba[i * 4 + 2] = raw[j + 2];
        rgba[i * 4 + 3] = 255;
      }
    } else if (raw.length === totalPixels) {
      for (let i = 0; i < totalPixels; i++) {
        const g = raw[i];
        rgba[i * 4] = g;
        rgba[i * 4 + 1] = g;
        rgba[i * 4 + 2] = g;
        rgba[i * 4 + 3] = 255;
      }
    } else {
      return null;
    }

    ctx.putImageData(new ImageData(rgba, width, height), 0, 0);
    return canvas;
  } catch {
    return null;
  }
}

function renderOrientedImageDataUrl(
  rawCanvas: HTMLCanvasElement,
  vp01: { x: number; y: number },
  vp11: { x: number; y: number },
  vp00: { x: number; y: number },
  vpMinX: number,
  vpMinY: number,
  vpW: number,
  vpH: number
): { dataUrl: string; naturalWidth: number; naturalHeight: number } {
  // Check if already upright axis-aligned (vp01=topLeft, vp11=topRight, vp00=bottomLeft)
  const ux = vp11.x - vp01.x;
  const uy = vp11.y - vp01.y;
  const vx = vp00.x - vp01.x;
  const vy = vp00.y - vp01.y;

  const isUpright =
    ux > 0.5 &&
    Math.abs(uy) < 1 &&
    vy > 0.5 &&
    Math.abs(vx) < 1;

  if (isUpright) {
    return {
      dataUrl: rawCanvas.toDataURL('image/png'),
      naturalWidth: rawCanvas.width,
      naturalHeight: rawCanvas.height,
    };
  }

  // Transform raw canvas pixels through exact viewport orientation so visual appearance matches PDF
  const resScale = Math.max(1, Math.min(3, Math.max(rawCanvas.width / Math.max(1, vpW), rawCanvas.height / Math.max(1, vpH))));
  const outW = Math.max(2, Math.round(vpW * resScale));
  const outH = Math.max(2, Math.round(vpH * resScale));
  const outCanvas = document.createElement('canvas');
  outCanvas.width = outW;
  outCanvas.height = outH;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) {
    return {
      dataUrl: rawCanvas.toDataURL('image/png'),
      naturalWidth: rawCanvas.width,
      naturalHeight: rawCanvas.height,
    };
  }

  // Map rawCanvas (0,0)->(vp01-vpMin)*resScale, (rw,0)->(vp11-vpMin)*resScale, (0,rh)->(vp00-vpMin)*resScale
  const rw = Math.max(1, rawCanvas.width);
  const rh = Math.max(1, rawCanvas.height);
  const a = (ux * resScale) / rw;
  const b = (uy * resScale) / rw;
  const c = (vx * resScale) / rh;
  const d = (vy * resScale) / rh;
  const e = (vp01.x - vpMinX) * resScale;
  const f = (vp01.y - vpMinY) * resScale;

  outCtx.save();
  outCtx.setTransform(a, b, c, d, e, f);
  outCtx.drawImage(rawCanvas, 0, 0);
  outCtx.restore();

  return {
    dataUrl: outCanvas.toDataURL('image/png'),
    naturalWidth: outW,
    naturalHeight: outH,
  };
}

function sampleImagePerimeterBgColor(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  vxPx: number,
  vyPx: number,
  vwPx: number,
  vhPx: number
): string {
  try {
    const samples: [number, number, number][] = [];
    const pad = 2;
    const xStart = Math.max(0, Math.floor(vxPx));
    const xEnd = Math.min(canvasWidth - 1, Math.ceil(vxPx + vwPx));
    const yStart = Math.max(0, Math.floor(vyPx));
    const yEnd = Math.min(canvasHeight - 1, Math.ceil(vyPx + vhPx));

    const sampleRing = (sx: number, sy: number) => {
      if (sx < 0 || sy < 0 || sx >= canvasWidth || sy >= canvasHeight) return;
      const d = ctx.getImageData(sx, sy, 1, 1).data;
      samples.push([d[0], d[1], d[2]]);
    };

    const topY = Math.max(0, yStart - pad);
    const botY = Math.min(canvasHeight - 1, yEnd + pad);
    const leftX = Math.max(0, xStart - pad);
    const rightX = Math.min(canvasWidth - 1, xEnd + pad);

    const stepX = Math.max(1, Math.floor((xEnd - xStart) / 10));
    for (let x = xStart; x <= xEnd; x += stepX) {
      if (yStart >= pad) sampleRing(x, topY);
      if (yEnd + pad < canvasHeight) sampleRing(x, botY);
    }
    const stepY = Math.max(1, Math.floor((yEnd - yStart) / 10));
    for (let y = yStart; y <= yEnd; y += stepY) {
      if (xStart >= pad) sampleRing(leftX, y);
      if (xEnd + pad < canvasWidth) sampleRing(rightX, y);
    }

    if (samples.length === 0) return '#ffffff';
    samples.sort((a, b) => a[0] + a[1] + a[2] - (b[0] + b[1] + b[2]));
    const mid = samples[Math.floor(samples.length * 0.5)] || [255, 255, 255];
    if (mid[0] >= 252 && mid[1] >= 252 && mid[2] >= 252) return '#ffffff';
    return rgbToHex(mid[0], mid[1], mid[2]);
  } catch {
    return '#ffffff';
  }
}

export async function extractPageImagesWithPositions(params: {
  pdfPage: any;
  unscaledViewport: { width: number; height: number; transform: number[] };
  renderCtx: CanvasRenderingContext2D;
  canvasWidth: number;
  canvasHeight: number;
  pdfPageIndex: number;
  pageScale: number;
  OPS: any;
}): Promise<PdfImageItem[]> {
  const {
    pdfPage,
    unscaledViewport,
    renderCtx,
    canvasWidth,
    canvasHeight,
    pdfPageIndex,
    pageScale,
    OPS,
  } = params;

  const opList = await pdfPage.getOperatorList();
  const fnArray: number[] = opList?.fnArray || [];
  const argsArray: any[] = opList?.argsArray || [];

  const results: PdfImageItem[] = [];
  let ctm: number[] = [1, 0, 0, 1, 0, 0];
  const ctmStack: number[][] = [];
  let occIdx = 0;

  const recordImageOccurrence = (imgObj: any, localCtm: number[]) => {
    const rawCanvas = pdfImageObjToRawCanvas(imgObj);
    if (!rawCanvas || rawCanvas.width < 8 || rawCanvas.height < 8) return;

    // PDF image XObject occupies unit square [0,0]..[1,1] in local PDF user space
    const p00 = applyAffinePoint(localCtm, 0, 0);
    const p10 = applyAffinePoint(localCtm, 1, 0);
    const p01 = applyAffinePoint(localCtm, 0, 1);
    const p11 = applyAffinePoint(localCtm, 1, 1);

    const pdfMinX = Math.min(p00.x, p10.x, p01.x, p11.x);
    const pdfMaxX = Math.max(p00.x, p10.x, p01.x, p11.x);
    const pdfMinY = Math.min(p00.y, p10.y, p01.y, p11.y);
    const pdfMaxY = Math.max(p00.y, p10.y, p01.y, p11.y);
    const pdfW = pdfMaxX - pdfMinX;
    const pdfH = pdfMaxY - pdfMinY;

    const vp00 = applyAffinePoint(unscaledViewport.transform, p00.x, p00.y);
    const vp10 = applyAffinePoint(unscaledViewport.transform, p10.x, p10.y);
    const vp01 = applyAffinePoint(unscaledViewport.transform, p01.x, p01.y);
    const vp11 = applyAffinePoint(unscaledViewport.transform, p11.x, p11.y);

    const vpMinX = Math.min(vp00.x, vp10.x, vp01.x, vp11.x);
    const vpMaxX = Math.max(vp00.x, vp10.x, vp01.x, vp11.x);
    const vpMinY = Math.min(vp00.y, vp10.y, vp01.y, vp11.y);
    const vpMaxY = Math.max(vp00.y, vp10.y, vp01.y, vp11.y);
    const vpW = vpMaxX - vpMinX;
    const vpH = vpMaxY - vpMinY;

    if (vpW < 12 || vpH < 12) return;
    if (
      vpMaxX <= 0 ||
      vpMaxY <= 0 ||
      vpMinX >= unscaledViewport.width ||
      vpMinY >= unscaledViewport.height
    ) {
      return;
    }

    // Deduplicate stacked identical paint calls at exact same rectangle
    const duplicate = results.find(
      (r) =>
        Math.abs(r.viewportX - vpMinX) < 1 &&
        Math.abs(r.viewportY - vpMinY) < 1 &&
        Math.abs(r.viewportWidth - vpW) < 1 &&
        Math.abs(r.viewportHeight - vpH) < 1
    );
    if (duplicate) return;

    const oriented = renderOrientedImageDataUrl(
      rawCanvas,
      vp01,
      vp11,
      vp00,
      vpMinX,
      vpMinY,
      vpW,
      vpH
    );

    const bgColor = sampleImagePerimeterBgColor(
      renderCtx,
      canvasWidth,
      canvasHeight,
      vpMinX * pageScale,
      vpMinY * pageScale,
      vpW * pageScale,
      vpH * pageScale
    );

    results.push({
      id: `orig-img-${pdfPageIndex}-${occIdx++}`,
      pdfX: pdfMinX,
      pdfY: pdfMinY,
      pdfWidth: pdfW,
      pdfHeight: pdfH,
      viewportX: Math.round(vpMinX * 10) / 10,
      viewportY: Math.round(vpMinY * 10) / 10,
      viewportWidth: Math.round(vpW * 10) / 10,
      viewportHeight: Math.round(vpH * 10) / 10,
      dataUrl: oriented.dataUrl,
      bgColor,
      naturalWidth: oriented.naturalWidth,
      naturalHeight: oriented.naturalHeight,
    });
  };

  for (let i = 0; i < fnArray.length; i++) {
    const fn = fnArray[i];
    const args = argsArray[i];

    if (fn === OPS.save) {
      ctmStack.push([...ctm]);
    } else if (fn === OPS.restore) {
      const prev = ctmStack.pop();
      if (prev) ctm = prev;
    } else if (fn === OPS.transform && Array.isArray(args) && args.length >= 6) {
      ctm = mulAffineMatrix(ctm, args);
    } else if (fn === OPS.paintFormXObjectBegin) {
      ctmStack.push([...ctm]);
      const mat = args?.[0];
      if (Array.isArray(mat) && mat.length >= 6) {
        ctm = mulAffineMatrix(ctm, mat);
      }
    } else if (fn === OPS.paintFormXObjectEnd) {
      const prev = ctmStack.pop();
      if (prev) ctm = prev;
    } else if (
      fn === OPS.paintImageXObject ||
      (OPS.paintJpegXObject && fn === OPS.paintJpegXObject)
    ) {
      const imgName = args?.[0];
      if (!imgName) continue;
      let imgObj: any = null;
      try {
        imgObj = pdfPage.objs?.has?.(imgName)
          ? pdfPage.objs.get(imgName)
          : pdfPage.commonObjs?.has?.(imgName)
          ? pdfPage.commonObjs.get(imgName)
          : null;
      } catch {
        imgObj = null;
      }
      if (imgObj) recordImageOccurrence(imgObj, ctm);
    } else if (fn === OPS.paintInlineImageXObject) {
      const inlineObj = args?.[0];
      if (inlineObj) recordImageOccurrence(inlineObj, ctm);
    } else if (fn === OPS.paintImageXObjectRepeat) {
      const imgName = args?.[0];
      const scaleX = Number(args?.[1]) || 1;
      const scaleY = Number(args?.[2]) || 1;
      const positions = args?.[3];
      if (!imgName || !Array.isArray(positions)) continue;
      let imgObj: any = null;
      try {
        imgObj = pdfPage.objs?.has?.(imgName)
          ? pdfPage.objs.get(imgName)
          : pdfPage.commonObjs?.has?.(imgName)
          ? pdfPage.commonObjs.get(imgName)
          : null;
      } catch {
        imgObj = null;
      }
      if (imgObj && positions.length <= 60) {
        for (let p = 0; p + 1 < positions.length; p += 2) {
          const repCtm = mulAffineMatrix(ctm, [scaleX, 0, 0, scaleY, positions[p], positions[p + 1]]);
          recordImageOccurrence(imgObj, repCtm);
        }
      }
    }
  }

  return results;
}

// --- FILE BUFFER CACHE & PDF IMAGE CONTENT STREAM STRIPPER ---

const pdfFileBufferCache = new WeakMap<File, Promise<ArrayBuffer>>();

export function getCachedFileArrayBuffer(file: File): Promise<ArrayBuffer> {
  let cached = pdfFileBufferCache.get(file);
  if (!cached) {
    cached = file.arrayBuffer();
    pdfFileBufferCache.set(file, cached);
  }
  return cached.then((buf) => buf.slice(0));
}

const isPdfWhitespace = (b: number) =>
  b === 0x00 || b === 0x09 || b === 0x0a || b === 0x0c || b === 0x0d || b === 0x20;

const isPdfDelimiter = (b: number) =>
  b === 0x28 || // (
  b === 0x29 || // )
  b === 0x3c || // <
  b === 0x3e || // >
  b === 0x5b || // [
  b === 0x5d || // ]
  b === 0x7b || // {
  b === 0x7d || // }
  b === 0x2f || // /
  b === 0x25;   // %

function decodePdfStreamBytes(stream: PDFStream): Uint8Array | null {
  try {
    if (stream instanceof PDFRawStream) {
      return decodePDFRawStream(stream).decode();
    }
    const anyStream = stream as any;
    if (typeof anyStream.getUnencodedContents === 'function') {
      return anyStream.getUnencodedContents();
    }
    return stream.getContents();
  } catch {
    return null;
  }
}

function decodeContentsArrayOrStream(
  context: any,
  contentsObj: any
): Uint8Array | null {
  if (!contentsObj) return null;
  const resolved = context.lookup(contentsObj);
  if (resolved instanceof PDFStream) {
    return decodePdfStreamBytes(resolved);
  }
  if (resolved instanceof PDFArray) {
    const chunks: Uint8Array[] = [];
    let totalLen = 0;
    for (let i = 0; i < resolved.size(); i++) {
      const part = context.lookup(resolved.get(i));
      if (part instanceof PDFStream) {
        const decoded = decodePdfStreamBytes(part);
        if (!decoded) return null;
        chunks.push(decoded);
        totalLen += decoded.length + 1;
      }
    }
    if (chunks.length === 0) return null;
    const combined = new Uint8Array(totalLen);
    let offset = 0;
    for (const chunk of chunks) {
      combined.set(chunk, offset);
      offset += chunk.length;
      combined[offset++] = 0x0a;
    }
    return combined;
  }
  return null;
}

function bytesSliceToLatin1(bytes: Uint8Array, start: number, end: number): string {
  let out = '';
  for (let i = start; i < end; i++) {
    out += String.fromCharCode(bytes[i]);
  }
  return out;
}

function latin1ToBytes(str: string): Uint8Array {
  const out = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) {
    out[i] = str.charCodeAt(i) & 0xff;
  }
  return out;
}

interface ContentToken {
  type: 'name' | 'number' | 'op' | 'other' | 'inline-image';
  start: number;
  end: number;
  text: string;
  numVal?: number;
}

function findInlineImageEnd(bytes: Uint8Array, idTokenEnd: number): number {
  const len = bytes.length;
  let dataStart = idTokenEnd;
  if (dataStart < len) {
    if (bytes[dataStart] === 0x0d && dataStart + 1 < len && bytes[dataStart + 1] === 0x0a) {
      dataStart += 2;
    } else if (isPdfWhitespace(bytes[dataStart])) {
      dataStart += 1;
    }
  }

  for (let p = dataStart; p + 1 < len; p++) {
    if (bytes[p] === 0x45 && bytes[p + 1] === 0x49) {
      // 'EI'
      const prevOk = p === dataStart || isPdfWhitespace(bytes[p - 1]);
      const nextByte = p + 2 < len ? bytes[p + 2] : 0x20;
      const nextOk = p + 2 >= len || isPdfWhitespace(nextByte) || isPdfDelimiter(nextByte);
      if (prevOk && nextOk) {
        // Peek ahead past whitespace to confirm valid PDF stream continuation
        let q = p + 2;
        while (q < len && isPdfWhitespace(bytes[q])) q++;
        if (q >= len) return p + 2;
        const nb = bytes[q];
        const looksLikePdf =
          isPdfDelimiter(nb) ||
          (nb >= 0x30 && nb <= 0x39) ||
          nb === 0x2d || // -
          nb === 0x2b || // +
          nb === 0x2e || // .
          (nb >= 0x41 && nb <= 0x5a) ||
          (nb >= 0x61 && nb <= 0x7a);
        if (looksLikePdf) return p + 2;
      }
    }
  }
  return -1;
}

function tokenizePdfContentStream(bytes: Uint8Array): ContentToken[] {
  const tokens: ContentToken[] = [];
  const len = bytes.length;
  let i = 0;

  while (i < len) {
    const b = bytes[i];
    if (isPdfWhitespace(b)) {
      i++;
      continue;
    }

    // Comment %...\n
    if (b === 0x25) {
      while (i < len && bytes[i] !== 0x0a && bytes[i] !== 0x0d) i++;
      continue;
    }

    // Literal string (...)
    if (b === 0x28) {
      const start = i++;
      let depth = 1;
      while (i < len && depth > 0) {
        const ch = bytes[i];
        if (ch === 0x5c) {
          i += 2;
          continue;
        }
        if (ch === 0x28) depth++;
        else if (ch === 0x29) depth--;
        i++;
      }
      tokens.push({ type: 'other', start, end: i, text: '' });
      continue;
    }

    // Dict << ... >> or Hex String < ... >
    if (b === 0x3c) {
      const start = i;
      if (i + 1 < len && bytes[i + 1] === 0x3c) {
        i += 2;
        let depth = 1;
        while (i < len && depth > 0) {
          if (bytes[i] === 0x28) {
            i++;
            let sDepth = 1;
            while (i < len && sDepth > 0) {
              if (bytes[i] === 0x5c) { i += 2; continue; }
              if (bytes[i] === 0x28) sDepth++;
              else if (bytes[i] === 0x29) sDepth--;
              i++;
            }
            continue;
          }
          if (bytes[i] === 0x3c && i + 1 < len && bytes[i + 1] === 0x3c) {
            depth++;
            i += 2;
            continue;
          }
          if (bytes[i] === 0x3e && i + 1 < len && bytes[i + 1] === 0x3e) {
            depth--;
            i += 2;
            continue;
          }
          i++;
        }
        tokens.push({ type: 'other', start, end: i, text: '' });
      } else {
        i++;
        while (i < len && bytes[i] !== 0x3e) i++;
        if (i < len) i++;
        tokens.push({ type: 'other', start, end: i, text: '' });
      }
      continue;
    }

    // Array [ ... ] -> skip brackets so items inside still tokenize cleanly, or consume as delimiter
    if (b === 0x5b || b === 0x5d || b === 0x7b || b === 0x7d || b === 0x29 || b === 0x3e) {
      tokens.push({ type: 'other', start: i, end: i + 1, text: String.fromCharCode(b) });
      i++;
      continue;
    }

    // Name /Foo
    if (b === 0x2f) {
      const start = i++;
      while (i < len && !isPdfWhitespace(bytes[i]) && !isPdfDelimiter(bytes[i])) i++;
      const text = bytesSliceToLatin1(bytes, start, i);
      tokens.push({ type: 'name', start, end: i, text });
      continue;
    }

    // Number or Keyword/Operator
    const start = i;
    while (i < len && !isPdfWhitespace(bytes[i]) && !isPdfDelimiter(bytes[i])) i++;
    const text = bytesSliceToLatin1(bytes, start, i);

    if (text === 'BI') {
      // Scan ahead until ID operator (outside strings/names)
      let scan = i;
      let eiEnd = -1;
      while (scan < len) {
        while (scan < len && isPdfWhitespace(bytes[scan])) scan++;
        if (scan >= len) break;
        const sb = bytes[scan];
        if (sb === 0x28) {
          scan++;
          let d = 1;
          while (scan < len && d > 0) {
            if (bytes[scan] === 0x5c) { scan += 2; continue; }
            if (bytes[scan] === 0x28) d++;
            else if (bytes[scan] === 0x29) d--;
            scan++;
          }
          continue;
        }
        if (sb === 0x2f) {
          scan++;
          while (scan < len && !isPdfWhitespace(bytes[scan]) && !isPdfDelimiter(bytes[scan])) scan++;
          continue;
        }
        if (sb === 0x5b || sb === 0x3c) {
          scan++;
          continue;
        }
        const kStart = scan;
        while (scan < len && !isPdfWhitespace(bytes[scan]) && !isPdfDelimiter(bytes[scan])) scan++;
        const kWord = bytesSliceToLatin1(bytes, kStart, scan);
        if (kWord === 'ID') {
          eiEnd = findInlineImageEnd(bytes, scan);
          break;
        }
      }
      if (eiEnd !== -1) {
        tokens.push({ type: 'inline-image', start, end: eiEnd, text: 'BI' });
        i = eiEnd;
        continue;
      }
    }

    const numVal = Number(text);
    if (
      text.length > 0 &&
      !Number.isNaN(numVal) &&
      /^[-+]?(\d+(\.\d*)?|\.\d+)$/.test(text)
    ) {
      tokens.push({ type: 'number', start, end: i, text, numVal });
    } else {
      tokens.push({ type: 'op', start, end: i, text });
    }
  }

  return tokens;
}

function computeUnitSquarePdfBounds(ctm: number[]): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  const p00 = applyAffinePoint(ctm, 0, 0);
  const p10 = applyAffinePoint(ctm, 1, 0);
  const p01 = applyAffinePoint(ctm, 0, 1);
  const p11 = applyAffinePoint(ctm, 1, 1);
  const minX = Math.min(p00.x, p10.x, p01.x, p11.x);
  const maxX = Math.max(p00.x, p10.x, p01.x, p11.x);
  const minY = Math.min(p00.y, p10.y, p01.y, p11.y);
  const maxY = Math.max(p00.y, p10.y, p01.y, p11.y);
  return {
    x: minX,
    y: minY,
    width: maxX - minX,
    height: maxY - minY,
  };
}

function findMatchingImageMask(
  bounds: { x: number; y: number; width: number; height: number },
  masks: OriginalImageMask[]
): OriginalImageMask | null {
  let best: OriginalImageMask | null = null;
  let bestErr = Infinity;
  for (const m of masks) {
    const tolX = Math.max(2.5, Math.min(6, m.pdfWidth * 0.04));
    const tolY = Math.max(2.5, Math.min(6, m.pdfHeight * 0.04));
    const dx = Math.abs(bounds.x - m.pdfX);
    const dy = Math.abs(bounds.y - m.pdfY);
    const dw = Math.abs(bounds.width - m.pdfWidth);
    const dh = Math.abs(bounds.height - m.pdfHeight);
    if (dx <= tolX && dy <= tolY && dw <= tolX * 1.5 && dh <= tolY * 1.5) {
      const err = dx + dy + dw + dh;
      if (err < bestErr) {
        bestErr = err;
        best = m;
      }
    }
  }
  return best;
}

function applyByteEdits(
  bytes: Uint8Array,
  edits: Array<{ start: number; end: number; replacement: Uint8Array }>
): Uint8Array {
  if (edits.length === 0) return bytes;
  const sorted = [...edits].sort((a, b) => a.start - b.start);
  let totalDelta = 0;
  for (const e of sorted) {
    totalDelta += e.replacement.length - (e.end - e.start);
  }
  const out = new Uint8Array(bytes.length + totalDelta);
  let srcPos = 0;
  let dstPos = 0;
  for (const e of sorted) {
    if (e.start < srcPos) continue;
    const copyLen = e.start - srcPos;
    if (copyLen > 0) {
      out.set(bytes.subarray(srcPos, e.start), dstPos);
      dstPos += copyLen;
    }
    if (e.replacement.length > 0) {
      out.set(e.replacement, dstPos);
      dstPos += e.replacement.length;
    }
    srcPos = e.end;
  }
  if (srcPos < bytes.length) {
    out.set(bytes.subarray(srcPos), dstPos);
  }
  return out;
}

function decodePdfNameKey(rawName: string): string {
  const clean = rawName.startsWith('/') ? rawName.slice(1) : rawName;
  return clean.replace(/#([0-9A-Fa-f]{2})/g, (_, hex) =>
    String.fromCharCode(parseInt(hex, 16))
  );
}

let stripFormCounter = 1;

function stripImagesFromStreamBytes(params: {
  context: any;
  bytes: Uint8Array;
  resources: PDFDict | undefined;
  initialCtm: number[];
  masks: OriginalImageMask[];
  strippedIds: Set<string>;
  depth: number;
}): {
  modified: boolean;
  bytes: Uint8Array;
  addedXObjects: Array<{ key: string; ref: PDFRef }>;
} {
  const { context, bytes, resources, initialCtm, masks, strippedIds, depth } = params;
  const tokens = tokenizePdfContentStream(bytes);
  const edits: Array<{ start: number; end: number; replacement: Uint8Array }> = [];
  const addedXObjects: Array<{ key: string; ref: PDFRef }> = [];

  let ctm = [...initialCtm];
  const ctmStack: number[][] = [];
  let operandStack: ContentToken[] = [];

  const xobjectDict = resources
    ? context.lookupMaybe(resources.get(PDFName.of('XObject')), PDFDict)
    : undefined;

  for (let idx = 0; idx < tokens.length; idx++) {
    const tok = tokens[idx];

    if (tok.type === 'inline-image') {
      const bounds = computeUnitSquarePdfBounds(ctm);
      const match = findMatchingImageMask(bounds, masks);
      if (match) {
        edits.push({ start: tok.start, end: tok.end, replacement: new Uint8Array([0x20]) });
        strippedIds.add(match.id);
      }
      operandStack = [];
      continue;
    }

    if (tok.type !== 'op') {
      operandStack.push(tok);
      continue;
    }

    const op = tok.text;

    if (op === 'q') {
      ctmStack.push([...ctm]);
      operandStack = [];
      continue;
    }
    if (op === 'Q') {
      const prev = ctmStack.pop();
      if (prev) ctm = prev;
      operandStack = [];
      continue;
    }
    if (op === 'cm' && operandStack.length >= 6) {
      const nTokens = operandStack.slice(-6);
      if (nTokens.every((t) => t.type === 'number' && typeof t.numVal === 'number')) {
        ctm = mulAffineMatrix(
          ctm,
          nTokens.map((t) => t.numVal as number)
        );
      }
      operandStack = [];
      continue;
    }

    if (op === 'Do' && operandStack.length >= 1 && xobjectDict) {
      const nameTok = operandStack[operandStack.length - 1];
      if (nameTok.type === 'name') {
        const keyStr = decodePdfNameKey(nameTok.text);
        const xobjRefOrObj = xobjectDict.get(PDFName.of(keyStr));
        const xobj = context.lookup(xobjRefOrObj);

        if (xobj instanceof PDFStream) {
          const subtype = context.lookupMaybe(xobj.dict.get(PDFName.of('Subtype')), PDFName);
          const subtypeStr = subtype?.asString?.() || '';

          if (subtypeStr === '/Image') {
            const bounds = computeUnitSquarePdfBounds(ctm);
            const match = findMatchingImageMask(bounds, masks);
            if (match) {
              edits.push({
                start: nameTok.start,
                end: tok.end,
                replacement: new Uint8Array([0x20]),
              });
              strippedIds.add(match.id);
            }
          } else if (subtypeStr === '/Form' && depth < 6) {
            const formBytes = decodePdfStreamBytes(xobj);
            if (formBytes) {
              let formMatrix = [1, 0, 0, 1, 0, 0];
              const matArr = context.lookupMaybe(xobj.dict.get(PDFName.of('Matrix')), PDFArray);
              if (matArr && matArr.size() >= 6) {
                const nums: number[] = [];
                for (let m = 0; m < 6; m++) {
                  const numObj = context.lookupMaybe(matArr.get(m), PDFNumber);
                  nums.push(numObj ? numObj.asNumber() : m === 0 || m === 3 ? 1 : 0);
                }
                formMatrix = nums;
              }
              const formRes =
                context.lookupMaybe(xobj.dict.get(PDFName.of('Resources')), PDFDict) || resources;
              const nested = stripImagesFromStreamBytes({
                context,
                bytes: formBytes,
                resources: formRes,
                initialCtm: mulAffineMatrix(ctm, formMatrix),
                masks,
                strippedIds,
                depth: depth + 1,
              });

              if (nested.modified) {
                // Clone Form XObject so any unmasked instances elsewhere stay untouched
                const clonedDict = xobj.dict.clone(context);
                clonedDict.delete(PDFName.of('Filter'));
                clonedDict.delete(PDFName.of('DecodeParms'));
                clonedDict.delete(PDFName.of('Length'));
                if (nested.addedXObjects.length > 0) {
                  let targetRes = context.lookupMaybe(clonedDict.get(PDFName.of('Resources')), PDFDict);
                  if (!targetRes) {
                    targetRes = formRes ? formRes.clone(context) : context.obj({});
                    clonedDict.set(PDFName.of('Resources'), targetRes);
                  } else {
                    targetRes = targetRes.clone(context);
                    clonedDict.set(PDFName.of('Resources'), targetRes);
                  }
                  let targetXObj = context.lookupMaybe(targetRes.get(PDFName.of('XObject')), PDFDict);
                  targetXObj = targetXObj ? targetXObj.clone(context) : context.obj({});
                  targetRes.set(PDFName.of('XObject'), targetXObj);
                  nested.addedXObjects.forEach((ax) => {
                    targetXObj.set(PDFName.of(ax.key), ax.ref);
                  });
                }
                const dictEntries: Record<string, any> = {};
                clonedDict.entries().forEach(([k, v]) => {
                  dictEntries[k.decodeText()] = v;
                });
                const newFormStream = context.flateStream(nested.bytes, dictEntries);
                const newFormRef = context.register(newFormStream);
                const newKey = `__TlznImgForm_${stripFormCounter++}`;
                addedXObjects.push({ key: newKey, ref: newFormRef });
                edits.push({
                  start: nameTok.start,
                  end: nameTok.end,
                  replacement: latin1ToBytes(`/${newKey}`),
                });
              }
            }
          }
        }
      }
      operandStack = [];
      continue;
    }

    // Any other operator consumes the pending operand stack
    operandStack = [];
  }

  if (edits.length === 0) {
    return { modified: false, bytes, addedXObjects };
  }

  return {
    modified: true,
    bytes: applyByteEdits(bytes, edits),
    addedXObjects,
  };
}

/**
 * Remove masked original PDF image paint calls directly from a page's PDF content stream
 * (including nested Form XObjects and inline images) so underlying backgrounds, gradients,
 * borders, watermarks, and vector graphics stay 100% intact with zero white box left behind.
 */
export function stripMaskedImagesFromPdfPage(
  pdfDoc: PDFDocument,
  pdfPage: any,
  masks: OriginalImageMask[]
): Set<string> {
  const strippedIds = new Set<string>();
  if (!masks || masks.length === 0) return strippedIds;

  try {
    const context = pdfDoc.context;
    const rawContents = pdfPage.node.Contents();
    if (!rawContents) return strippedIds;

    const streamBytes = decodeContentsArrayOrStream(context, rawContents);
    if (!streamBytes || streamBytes.length === 0) return strippedIds;

    const pageResObj = pdfPage.node.getInheritableAttribute(PDFName.of('Resources'));
    const resources = context.lookupMaybe(pageResObj, PDFDict);

    const res = stripImagesFromStreamBytes({
      context,
      bytes: streamBytes,
      resources,
      initialCtm: [1, 0, 0, 1, 0, 0],
      masks,
      strippedIds,
      depth: 0,
    });

    if (res.modified) {
      if (res.addedXObjects.length > 0) {
        let pageRes = context.lookupMaybe(pdfPage.node.get(PDFName.of('Resources')), PDFDict);
        if (!pageRes) {
          pageRes = resources ? resources.clone(context) : context.obj({});
          pdfPage.node.set(PDFName.of('Resources'), pageRes);
        }
        let xobjDict = context.lookupMaybe(pageRes.get(PDFName.of('XObject')), PDFDict);
        if (!xobjDict) {
          xobjDict = context.obj({});
          pageRes.set(PDFName.of('XObject'), xobjDict);
        }
        res.addedXObjects.forEach((ax) => {
          xobjDict.set(PDFName.of(ax.key), ax.ref);
        });
      }

      const newStream = context.flateStream(res.bytes);
      const newStreamRef = context.register(newStream);
      pdfPage.node.set(PDFName.of('Contents'), newStreamRef);
    }
  } catch (err) {
    console.warn('Could not strip original PDF image stream cleanly:', err);
  }

  return strippedIds;
}

/**
 * Produce a clean single-page PDF byte buffer with masked original images removed
 * so the live viewer canvas reveals the genuine page background underneath.
 */
export async function buildCleanPdfPageBytesWithoutMaskedImages(
  sourcePdfBytes: ArrayBuffer | Uint8Array,
  pageIndex: number,
  masks: OriginalImageMask[]
): Promise<{ pdfBytes: Uint8Array; strippedIds: Set<string> }> {
  const srcDoc = await PDFDocument.load(sourcePdfBytes, { ignoreEncryption: true });
  const cleanDoc = await PDFDocument.create();
  const [copiedPage] = await cleanDoc.copyPages(srcDoc, [pageIndex]);
  const addedPage = cleanDoc.addPage(copiedPage);
  const strippedIds = stripMaskedImagesFromPdfPage(cleanDoc, addedPage, masks);
  const pdfBytes = await cleanDoc.save();
  return { pdfBytes, strippedIds };
}

/**
 * Remove outer white/near-white background pixels cleanly via edge flood-fill with smooth alpha feathering,
 * preserving interior white highlights inside photos/logos.
 */
export function removeWhiteBackgroundFromDataUrl(dataUrl: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth || 200;
      const h = img.naturalHeight || 200;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas context unavailable'));
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      const imgData = ctx.getImageData(0, 0, w, h);
      const d = imgData.data;
      const total = w * h;
      const visited = new Uint8Array(total);
      const queue = new Int32Array(total);
      let head = 0;
      let tail = 0;

      const isBgCandidate = (idx: number) => {
        const p = idx * 4;
        const a = d[p + 3];
        if (a < 15) return true;
        const r = d[p];
        const g = d[p + 1];
        const b = d[p + 2];
        const minC = Math.min(r, g, b);
        const maxC = Math.max(r, g, b);
        return minC >= 218 && maxC - minC <= 28;
      };

      const enqueue = (idx: number) => {
        if (visited[idx]) return;
        if (!isBgCandidate(idx)) return;
        visited[idx] = 1;
        queue[tail++] = idx;
      };

      for (let x = 0; x < w; x++) {
        enqueue(x);
        enqueue((h - 1) * w + x);
      }
      for (let y = 0; y < h; y++) {
        enqueue(y * w);
        enqueue(y * w + (w - 1));
      }

      while (head < tail) {
        const idx = queue[head++];
        const x = idx % w;
        const y = (idx - x) / w;
        if (x > 0) enqueue(idx - 1);
        if (x + 1 < w) enqueue(idx + 1);
        if (y > 0) enqueue(idx - w);
        if (y + 1 < h) enqueue(idx + w);
      }

      for (let idx = 0; idx < total; idx++) {
        if (!visited[idx]) continue;
        const p = idx * 4;
        const minC = Math.min(d[p], d[p + 1], d[p + 2]);
        if (minC >= 242 || d[p + 3] < 15) {
          d[p + 3] = 0;
        } else {
          // Smooth anti-aliased edge feathering between 218..242
          const t = Math.max(0, Math.min(1, (242 - minC) / 24));
          d[p + 3] = Math.round(d[p + 3] * t * 0.65);
        }
      }

      ctx.putImageData(imgData, 0, 0);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => reject(new Error('Failed to decode image'));
    img.src = dataUrl;
  });
}



