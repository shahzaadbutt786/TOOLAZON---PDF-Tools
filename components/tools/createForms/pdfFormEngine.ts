import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import type {
  FormField,
  FormPage,
  FormProjectJson,
  PagePresetKey,
  PreviewSignatureValue,
  PreviewValuesMap,
} from './types';

const getPdfJs = () => {
  const lib: any = (pdfjsLib as any)?.default || pdfjsLib || (typeof window !== 'undefined' ? (window as any).pdfjsLib : null);
  if (lib?.GlobalWorkerOptions && !lib.GlobalWorkerOptions.workerSrc) {
    lib.GlobalWorkerOptions.workerSrc =
      'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  }
  return lib;
};

export const MAX_PDF_UPLOAD_BYTES = 50 * 1024 * 1024; // 50 MB

export const validatePdfFile = (file: File): string | null => {
  if (!file) return 'No file selected.';
  const isPdfType =
    file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  if (!isPdfType) {
    return 'Please select a valid PDF document (.pdf).';
  }
  if (file.size === 0) {
    return 'The selected PDF file is empty (0 bytes).';
  }
  if (file.size > MAX_PDF_UPLOAD_BYTES) {
    return 'PDF exceeds the 50 MB client-side processing limit.';
  }
  return null;
};

export const hexToPdfRgb = (hex?: string) => {
  const raw = (hex || '#000000').replace('#', '').trim();
  const full =
    raw.length === 3
      ? raw
          .split('')
          .map((c) => c + c)
          .join('')
      : raw.padEnd(6, '0').slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return rgb(
    Number.isFinite(r) ? r / 255 : 0,
    Number.isFinite(g) ? g / 255 : 0,
    Number.isFinite(b) ? b / 255 : 0
  );
};

export interface LoadedPdfResult {
  bytes: Uint8Array;
  pages: FormPage[];
  pageCount: number;
}

export const loadUploadedPdf = async (
  file: File,
  onProgress?: (percent: number, stage: string) => void
): Promise<LoadedPdfResult> => {
  const validationErr = validatePdfFile(file);
  if (validationErr) {
    throw new Error(validationErr);
  }

  onProgress?.(10, 'Reading PDF file...');
  const arrayBuffer = await file.arrayBuffer();
  const masterBytes = new Uint8Array(arrayBuffer);

  // Validate header
  const header = String.fromCharCode(...masterBytes.slice(0, 5));
  if (!header.startsWith('%PDF')) {
    throw new Error('This file does not appear to be a valid PDF document.');
  }

  onProgress?.(25, 'Validating document structure...');
  try {
    await PDFDocument.load(masterBytes.slice(), { ignoreEncryption: false });
  } catch (err: any) {
    const msg = String(err?.message || err || '');
    if (/encrypt|password/i.test(msg)) {
      throw new Error(
        'This PDF is password-protected or encrypted. Please unlock it first using Unlock PDF before importing.'
      );
    }
    throw new Error(
      'Unable to parse this PDF file. It may be corrupted or use an unsupported format.'
    );
  }

  const pdfjs = getPdfJs();
  if (!pdfjs || typeof pdfjs.getDocument !== 'function') {
    throw new Error('PDF rendering engine failed to initialize. Please reload and try again.');
  }

  let pdfDocProxy: any;
  try {
    const loadingTask = pdfjs.getDocument({ data: masterBytes.slice() });
    pdfDocProxy = await loadingTask.promise;
  } catch (err: any) {
    if (err?.name === 'PasswordException') {
      throw new Error(
        'This PDF requires a password to open. Please unlock it first before importing.'
      );
    }
    throw new Error('Could not render PDF pages. The document may be damaged.');
  }

  const numPages: number = pdfDocProxy.numPages;
  if (!numPages || numPages < 1) {
    throw new Error('This PDF contains zero pages.');
  }

  const loadedPages: FormPage[] = [];
  for (let i = 1; i <= numPages; i++) {
    const pct = 30 + Math.round((i / numPages) * 65);
    onProgress?.(pct, `Rendering page ${i} of ${numPages}...`);

    const page = await pdfDocProxy.getPage(i);
    const viewport1x = page.getViewport({ scale: 1 });
    const renderScale = Math.min(2.2, Math.max(1.5, 1100 / Math.max(viewport1x.width, 1)));
    const renderViewport = page.getViewport({ scale: renderScale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(renderViewport.width);
    canvas.height = Math.round(renderViewport.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context is unavailable in this browser.');
    }

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({ canvasContext: ctx, viewport: renderViewport }).promise;
    const previewDataUrl = canvas.toDataURL('image/png');

    loadedPages.push({
      id: `pdf-page-${i}-${Math.random().toString(36).slice(2, 6)}`,
      width: Math.round(viewport1x.width * 100) / 100,
      height: Math.round(viewport1x.height * 100) / 100,
      sourceType: 'pdf',
      sourcePageIndex: i - 1,
      previewDataUrl,
    });
  }

  onProgress?.(100, 'PDF loaded.');
  return {
    bytes: masterBytes,
    pages: loadedPages,
    pageCount: numPages,
  };
};

// Maps UI visual top-left box onto unrotated PDF page coordinate space
const mapVisualBoxToPdf = (
  x: number,
  y: number,
  width: number,
  height: number,
  visualWidth: number,
  visualHeight: number,
  pageRotationDeg: number
) => {
  const rot = ((pageRotationDeg % 360) + 360) % 360;
  if (rot === 90) {
    return {
      x: visualHeight - y - height,
      y: x,
      width: height,
      height: width,
    };
  }
  if (rot === 180) {
    return {
      x: visualWidth - x - width,
      y: y,
      width,
      height,
    };
  }
  if (rot === 270) {
    return {
      x: y,
      y: visualWidth - x - width,
      width: height,
      height: width,
    };
  }
  return {
    x,
    y: visualHeight - y - height,
    width,
    height,
  };
};

const sanitizeForStandardPdfEncoding = (value: string): string => {
  // Standard PDF Helvetica / WinAnsi fallback replaces unsupported control chars safely
  return value.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, ' ').replace(/[^\x20-\xFF]/g, '?');
};

const rasterizeImageDataUrl = (
  dataUrl: string,
  targetAspect?: number,
  mode: 'contain' | 'cover' = 'contain'
): Promise<string> => {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    img.onload = () => {
      const srcW = Math.max(1, img.naturalWidth || img.width || 1);
      const srcH = Math.max(1, img.naturalHeight || img.height || 1);
      const canvas = document.createElement('canvas');

      if (mode === 'cover' && targetAspect && targetAspect > 0) {
        const outW = targetAspect >= 1 ? 800 : Math.max(200, Math.round(800 * targetAspect));
        const outH = targetAspect >= 1 ? Math.max(200, Math.round(800 / targetAspect)) : 800;
        canvas.width = outW;
        canvas.height = outH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }
        const srcAspect = srcW / srcH;
        let sx = 0;
        let sy = 0;
        let sw = srcW;
        let sh = srcH;
        if (srcAspect > targetAspect) {
          sw = srcH * targetAspect;
          sx = (srcW - sw) / 2;
        } else if (srcAspect < targetAspect) {
          sh = srcW / targetAspect;
          sy = (srcH - sh) / 2;
        }
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);
      } else {
        const maxDim = 1600;
        const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
        canvas.width = Math.max(1, Math.round(srcW * scale));
        canvas.height = Math.max(1, Math.round(srcH * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      }

      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => reject(new Error('Could not decode uploaded image'));
    img.src = dataUrl;
  });
};

const embedFlexibleImage = async (
  pdfDoc: PDFDocument,
  dataUrl: string,
  targetAspect?: number,
  fit: 'contain' | 'cover' = 'contain'
) => {
  if (fit === 'cover' && targetAspect && targetAspect > 0) {
    const croppedPng = await rasterizeImageDataUrl(dataUrl, targetAspect, 'cover');
    return pdfDoc.embedPng(croppedPng);
  }
  const lower = dataUrl.slice(0, 40).toLowerCase();
  if (lower.startsWith('data:image/png')) {
    try {
      return await pdfDoc.embedPng(dataUrl);
    } catch {
      const pngUrl = await rasterizeImageDataUrl(dataUrl);
      return pdfDoc.embedPng(pngUrl);
    }
  }
  if (lower.startsWith('data:image/jpeg') || lower.startsWith('data:image/jpg')) {
    try {
      return await pdfDoc.embedJpg(dataUrl);
    } catch {
      const pngUrl = await rasterizeImageDataUrl(dataUrl);
      return pdfDoc.embedPng(pngUrl);
    }
  }
  const pngUrl = await rasterizeImageDataUrl(dataUrl);
  return pdfDoc.embedPng(pngUrl);
};

export interface ExportPdfOptions {
  pages: FormPage[];
  fields: FormField[];
  uploadedPdfBytes?: Uint8Array | null;
  previewValues?: PreviewValuesMap;
  embedPreviewValues?: boolean;
  onProgress?: (percent: number, stage: string) => void;
}

export interface ExportPdfResult {
  bytes: Uint8Array;
  fieldCount: number;
  pageCount: number;
}

export const exportInteractivePdf = async ({
  pages,
  fields,
  uploadedPdfBytes,
  previewValues,
  embedPreviewValues = false,
  onProgress,
}: ExportPdfOptions): Promise<ExportPdfResult> => {
  if (!pages.length) {
    throw new Error('Cannot export an empty document with zero pages.');
  }

  onProgress?.(10, 'Initializing PDF document...');

  let pdfDoc: PDFDocument;
  const pageMap = new Map<string, PDFPage>();

  if (uploadedPdfBytes && uploadedPdfBytes.length > 0) {
    const sourceDoc = await PDFDocument.load(uploadedPdfBytes.slice(), {
      ignoreEncryption: false,
    });

    // Check if pages order/count matches source pages cleanly or rebuild from pages list
    const hasOnlyMatchingSourcePages =
      pages.every((p) => p.sourceType === 'pdf' && typeof p.sourcePageIndex === 'number') &&
      pages.length === sourceDoc.getPageCount() &&
      pages.every((p, idx) => p.sourcePageIndex === idx);

    if (hasOnlyMatchingSourcePages) {
      pdfDoc = sourceDoc;
      const docPages = pdfDoc.getPages();
      pages.forEach((p, idx) => {
        if (docPages[idx]) pageMap.set(p.id, docPages[idx]);
      });
    } else {
      pdfDoc = await PDFDocument.create();
      for (let i = 0; i < pages.length; i++) {
        const p = pages[i];
        if (p.sourceType === 'pdf' && typeof p.sourcePageIndex === 'number') {
          const [copied] = await pdfDoc.copyPages(sourceDoc, [p.sourcePageIndex]);
          const added = pdfDoc.addPage(copied);
          pageMap.set(p.id, added);
        } else {
          const added = pdfDoc.addPage([p.width, p.height]);
          pageMap.set(p.id, added);
        }
      }
    }
  } else {
    pdfDoc = await PDFDocument.create();
    for (const p of pages) {
      const added = pdfDoc.addPage([p.width, p.height]);
      pageMap.set(p.id, added);
    }
  }

  onProgress?.(30, 'Embedding fonts...');
  const form = pdfDoc.getForm();
  const helvetica = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const helveticaBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const times = await pdfDoc.embedFont(StandardFonts.TimesRoman);
  const courier = await pdfDoc.embedFont(StandardFonts.Courier);

  const getFont = (family?: string): PDFFont => {
    if (family === 'Times Roman') return times;
    if (family === 'Courier') return courier;
    return helvetica;
  };

  // Track existing AcroForm field names so newly added non-radio fields never collide
  const usedFieldNames = new Set<string>();
  try {
    for (const existing of form.getFields()) {
      usedFieldNames.add(existing.getName());
    }
  } catch {
    // Ignore if form has no fields yet
  }

  const allocateUniqueName = (desired: string): string => {
    let candidate = (desired || 'field').trim().replace(/\s+/g, '_');
    if (!usedFieldNames.has(candidate)) {
      usedFieldNames.add(candidate);
      return candidate;
    }
    let counter = 2;
    while (usedFieldNames.has(`${candidate}_${counter}`)) {
      counter += 1;
    }
    const resolved = `${candidate}_${counter}`;
    usedFieldNames.add(resolved);
    return resolved;
  };

  const totalFields = fields.length || 1;
  let processedFields = 0;
  let exportedInteractiveCount = 0;

  for (const pageMeta of pages) {
    const pdfPage = pageMap.get(pageMeta.id);
    if (!pdfPage) continue;

    let pageRot = 0;
    try {
      pageRot = pdfPage.getRotation()?.angle || 0;
    } catch {
      pageRot = 0;
    }

    const pageFields = fields.filter((f) => f.pageId === pageMeta.id);

    for (const field of pageFields) {
      processedFields += 1;
      const pct = 35 + Math.round((processedFields / totalFields) * 50);
      onProgress?.(pct, `Building AcroForm fields (${processedFields}/${fields.length})...`);

      const font = getFont(field.fontFamily);
      const textColor = hexToPdfRgb(field.color || '#0f172a');
      const bgColor = field.transparentBg ? undefined : hexToPdfRgb(field.bgColor || '#ffffff');
      const borderColor =
        field.borderWidth > 0 ? hexToPdfRgb(field.borderColor || '#94a3b8') : undefined;
      const borderWidth = Math.max(0, Number(field.borderWidth) || 0);
      const fontSize = Math.max(6, Math.min(48, Number(field.fontSize) || 11));

      const rect = mapVisualBoxToPdf(
        Number(field.x) || 0,
        Number(field.y) || 0,
        Math.max(8, Number(field.width) || 20),
        Math.max(8, Number(field.height) || 20),
        pageMeta.width,
        pageMeta.height,
        pageRot
      );

      // Draw optional static label above/beside field if enabled
      if (field.type !== 'label' && field.type !== 'submit' && field.showLabel && field.label?.trim()) {
        const labelFontSize = Math.max(8, Math.min(14, fontSize));
        const labelX = field.type === 'checkbox' || field.type === 'radio'
          ? field.x + field.width + 6
          : field.x;
        const labelY = field.type === 'checkbox' || field.type === 'radio'
          ? field.y + Math.max(2, (field.height - labelFontSize) / 2)
          : Math.max(4, field.y - labelFontSize - 4);

        const labelPdfPos = mapVisualBoxToPdf(
          labelX,
          labelY,
          Math.max(40, field.width),
          labelFontSize + 2,
          pageMeta.width,
          pageMeta.height,
          pageRot
        );

        pdfPage.drawText(sanitizeForStandardPdfEncoding(field.label.trim()), {
          x: labelPdfPos.x,
          y: labelPdfPos.y + 2,
          size: labelFontSize,
          font: helveticaBold,
          color: rgb(0.12, 0.16, 0.24),
        });
      }

      if (field.type === 'label') {
        const text = sanitizeForStandardPdfEncoding(field.label || 'Label');
        pdfPage.drawText(text, {
          x: rect.x,
          y: rect.y + Math.max(2, (rect.height - fontSize) / 2),
          size: fontSize,
          font,
          color: textColor,
        });
        continue;
      }

      if (field.type === 'image') {
        pdfPage.drawRectangle({
          x: rect.x,
          y: rect.y,
          width: rect.width,
          height: rect.height,
          ...(bgColor ? { color: bgColor } : {}),
          ...(borderColor && borderWidth > 0 ? { borderColor, borderWidth } : {}),
        });

        const previewImgEntry = embedPreviewValues ? previewValues?.[field.id] : undefined;
        const resolvedImageDataUrl =
          previewImgEntry && typeof previewImgEntry === 'object'
            ? previewImgEntry.dataUrl
            : field.imageDataUrl;

        if (resolvedImageDataUrl) {
          try {
            const pad = Math.min(
              borderWidth > 0 ? borderWidth + 1 : 0,
              Math.min(rect.width, rect.height) * 0.1
            );
            const innerW = Math.max(2, rect.width - pad * 2);
            const innerH = Math.max(2, rect.height - pad * 2);
            const fitMode = field.imageFit === 'cover' ? 'cover' : 'contain';
            const embeddedImg = await embedFlexibleImage(
              pdfDoc,
              resolvedImageDataUrl,
              innerW / innerH,
              fitMode
            );
            const dims = embeddedImg.scale(1);
            if (fitMode === 'cover') {
              pdfPage.drawImage(embeddedImg, {
                x: rect.x + pad,
                y: rect.y + pad,
                width: innerW,
                height: innerH,
              });
            } else {
              const fitRatio = Math.min(innerW / dims.width, innerH / dims.height);
              const drawW = dims.width * fitRatio;
              const drawH = dims.height * fitRatio;
              pdfPage.drawImage(embeddedImg, {
                x: rect.x + pad + (innerW - drawW) / 2,
                y: rect.y + pad + (innerH - drawH) / 2,
                width: drawW,
                height: drawH,
              });
            }
          } catch {
            // Ignore malformed image data URL cleanly
          }
        }
        continue;
      }

      const appearanceBase: any = {
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
        font,
        textColor,
      };
      if (bgColor) appearanceBase.backgroundColor = bgColor;
      if (borderColor && borderWidth > 0) {
        appearanceBase.borderColor = borderColor;
        appearanceBase.borderWidth = borderWidth;
      } else {
        appearanceBase.borderWidth = 0;
      }

      if (field.type === 'radio') {
        const groupName = (field.name || 'radio_group').trim().replace(/\s+/g, '_');
        let radioGroup;
        try {
          radioGroup = form.getRadioGroup(groupName);
        } catch {
          radioGroup = form.createRadioGroup(groupName);
          usedFieldNames.add(groupName);
        }
        const optValue = (field.value || `option_${processedFields}`).trim() || `option_${processedFields}`;
        radioGroup.addOptionToPage(optValue, pdfPage, appearanceBase);

        const previewSelected = embedPreviewValues ? previewValues?.[groupName] : undefined;
        if (previewSelected === optValue || (!embedPreviewValues && field.defaultChecked)) {
          try {
            radioGroup.select(optValue);
          } catch {
            // ignore duplicate option errors
          }
        }
        if (field.required) radioGroup.enableRequired();
        if (field.readOnly) radioGroup.enableReadOnly();
        exportedInteractiveCount += 1;
        continue;
      }

      const uniqueName = allocateUniqueName(field.name || `${field.type}_${processedFields}`);

      if (
        field.type === 'text' ||
        field.type === 'textarea' ||
        field.type === 'date' ||
        field.type === 'number' ||
        field.type === 'email'
      ) {
        const textField = form.createTextField(uniqueName);
        if (field.type === 'textarea') {
          textField.enableMultiline();
        }
        textField.addToPage(pdfPage, appearanceBase);

        const previewVal =
          embedPreviewValues && typeof previewValues?.[field.id] === 'string'
            ? (previewValues[field.id] as string)
            : undefined;
        const initialText =
          previewVal !== undefined ? previewVal : field.defaultValue || '';
        if (initialText) {
          textField.setText(sanitizeForStandardPdfEncoding(initialText));
        }

        try {
          textField.setFontSize(fontSize);
        } catch {
          // Safe guard if /DA missing
        }
        if (field.required) textField.enableRequired();
        if (field.readOnly) textField.enableReadOnly();
        exportedInteractiveCount += 1;
        continue;
      }

      if (field.type === 'checkbox') {
        const checkBox = form.createCheckBox(uniqueName);
        checkBox.addToPage(pdfPage, appearanceBase);
        const shouldCheck = embedPreviewValues
          ? Boolean(previewValues?.[field.id] ?? field.defaultChecked)
          : Boolean(field.defaultChecked);
        if (shouldCheck) {
          checkBox.check();
        }
        if (field.required) checkBox.enableRequired();
        if (field.readOnly) checkBox.enableReadOnly();
        exportedInteractiveCount += 1;
        continue;
      }

      if (field.type === 'dropdown') {
        const dropdown = form.createDropdown(uniqueName);
        dropdown.addToPage(pdfPage, appearanceBase);
        const cleanOptions = (field.options || [])
          .map((o) => sanitizeForStandardPdfEncoding(o.trim()))
          .filter((o) => o.length > 0);
        const finalOptions = cleanOptions.length > 0 ? cleanOptions : ['Option 1', 'Option 2'];
        dropdown.setOptions(finalOptions);

        const previewVal =
          embedPreviewValues && typeof previewValues?.[field.id] === 'string'
            ? (previewValues[field.id] as string)
            : undefined;
        const selectedOpt = previewVal || field.defaultValue;
        if (selectedOpt && finalOptions.includes(selectedOpt)) {
          dropdown.select(selectedOpt);
        }

        try {
          dropdown.setFontSize(fontSize);
        } catch {
          // Safe guard
        }
        if (field.required) dropdown.enableRequired();
        if (field.readOnly) dropdown.enableReadOnly();
        exportedInteractiveCount += 1;
        continue;
      }

      if (field.type === 'signature' || field.type === 'initials') {
        const sigBtn = form.createButton(uniqueName);
        const caption =
          field.type === 'initials'
            ? field.label || 'Initials'
            : field.label || 'Sign Here';
        sigBtn.addToPage(sanitizeForStandardPdfEncoding(caption), pdfPage, {
          ...appearanceBase,
          textColor: hexToPdfRgb(field.color || '#475569'),
        });
        try {
          sigBtn.setFontSize(Math.min(11, fontSize));
        } catch {
          // Safe guard
        }
        if (field.required) sigBtn.enableRequired();
        if (field.readOnly) sigBtn.enableReadOnly();

        // If user drew/typed a visual signature in Preview mode and chose to embed preview entries
        if (embedPreviewValues && previewValues?.[field.id]) {
          const sigVal = previewValues[field.id] as PreviewSignatureValue;
          if (sigVal && typeof sigVal === 'object' && sigVal.dataUrl) {
            try {
              const pngImage = await pdfDoc.embedPng(sigVal.dataUrl);
              const imgDims = pngImage.scale(1);
              const pad = 4;
              const maxW = Math.max(4, rect.width - pad * 2);
              const maxH = Math.max(4, rect.height - pad * 2);
              const fitRatio = Math.min(maxW / imgDims.width, maxH / imgDims.height);
              const drawW = imgDims.width * fitRatio;
              const drawH = imgDims.height * fitRatio;
              pdfPage.drawImage(pngImage, {
                x: rect.x + (rect.width - drawW) / 2,
                y: rect.y + (rect.height - drawH) / 2,
                width: drawW,
                height: drawH,
              });
            } catch {
              // Ignore invalid signature data URL
            }
          }
        }
        exportedInteractiveCount += 1;
        continue;
      }

      if (field.type === 'submit') {
        const submitBtn = form.createButton(uniqueName);
        submitBtn.addToPage(
          sanitizeForStandardPdfEncoding(field.label || 'Submit Form'),
          pdfPage,
          {
            ...appearanceBase,
            font: helveticaBold,
            textColor: hexToPdfRgb(field.color || '#ffffff'),
            backgroundColor: field.transparentBg
              ? undefined
              : hexToPdfRgb(field.bgColor || '#4f46e5'),
          }
        );
        try {
          submitBtn.setFontSize(fontSize);
        } catch {
          // Safe guard
        }
        if (field.readOnly) submitBtn.enableReadOnly();
        exportedInteractiveCount += 1;
      }
    }
  }

  onProgress?.(90, 'Finalizing interactive appearances...');
  try {
    form.updateFieldAppearances(helvetica);
  } catch {
    // Some PDF readers regenerate appearances automatically via NeedAppearances
  }

  onProgress?.(96, 'Saving PDF bytes...');
  const bytes = await pdfDoc.save();
  onProgress?.(100, 'Ready for download');

  return {
    bytes,
    fieldCount: exportedInteractiveCount,
    pageCount: pdfDoc.getPageCount(),
  };
};

export const serializeProjectJson = (
  documentTitle: string,
  pagePreset: PagePresetKey,
  pages: FormPage[],
  fields: FormField[]
): string => {
  const payload: FormProjectJson = {
    version: 2,
    app: 'Toolazon Create PDF Form',
    createdAt: new Date().toISOString(),
    documentTitle,
    pagePreset,
    pages: pages.map((p) => ({
      id: p.id,
      width: p.width,
      height: p.height,
      sourceType: p.sourceType,
      sourcePageIndex: p.sourcePageIndex,
    })),
    fields,
  };
  return JSON.stringify(payload, null, 2);
};

export const parseProjectJson = (jsonText: string): FormProjectJson => {
  let parsed: any;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('The uploaded file is not valid JSON.');
  }

  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.pages) || !Array.isArray(parsed.fields)) {
    throw new Error('Invalid Toolazon Form project JSON structure.');
  }
  if (parsed.pages.length === 0) {
    throw new Error('Project file contains no pages.');
  }

  return parsed as FormProjectJson;
};
