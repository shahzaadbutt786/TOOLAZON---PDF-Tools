import { View } from '../types';

export type CdnLibKey =
  | 'pdfjs'
  | 'pdflib'
  | 'jszip'
  | 'xlsx'
  | 'jspdf'
  | 'jspdf-autotable'
  | 'qrcode'
  | 'html2canvas'
  | 'tesseract'
  | 'pdf-encrypt'
  | 'pdf-decrypt';

export const PDFJS_WORKER_URL =
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
export const PDFJS_CMAP_URL =
  'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/cmaps/';
export const PDFJS_STANDARD_FONT_URL =
  'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/standard_fonts/';

const CDN_MIRRORS: Record<CdnLibKey, string[]> = {
  pdfjs: [
    'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',
    'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js',
    'https://unpkg.com/pdfjs-dist@3.11.174/build/pdf.min.js',
  ],
  pdflib: [
    'https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js',
    'https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js',
    'https://unpkg.com/pdf-lib@1.17.1/dist/pdf-lib.min.js',
  ],
  jszip: [
    'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js',
    'https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js',
  ],
  xlsx: [
    'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js',
    'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js',
  ],
  jspdf: [
    'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
    'https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js',
  ],
  'jspdf-autotable': [
    'https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js',
    'https://cdn.jsdelivr.net/npm/jspdf-autotable@3.8.2/dist/jspdf.plugin.autotable.min.js',
  ],
  qrcode: [
    'https://cdn.jsdelivr.net/npm/qrcode@1.5.1/build/qrcode.min.js',
    'https://unpkg.com/qrcode@1.5.1/build/qrcode.min.js',
  ],
  html2canvas: [
    'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js',
    'https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js',
  ],
  tesseract: [
    'https://cdn.jsdelivr.net/npm/tesseract.js@5.0.5/dist/tesseract.min.js',
    'https://unpkg.com/tesseract.js@5.0.5/dist/tesseract.min.js',
  ],
  'pdf-encrypt': [
    'https://cdn.jsdelivr.net/npm/@pdfsmaller/pdf-encrypt@1.2.0/+esm',
    'https://esm.sh/@pdfsmaller/pdf-encrypt@1.2.0',
  ],
  'pdf-decrypt': [
    'https://cdn.jsdelivr.net/npm/@pdfsmaller/pdf-decrypt@1.0.1/+esm',
    'https://esm.sh/@pdfsmaller/pdf-decrypt@1.0.1',
  ],
};

const VIEW_LIB_MAP: Partial<Record<View, CdnLibKey[]>> = {
  'extract-pages': ['pdfjs', 'pdflib', 'jszip'],
  'compress-pdf': ['pdflib', 'jszip'],
  'merge-pdf': ['pdfjs', 'pdflib', 'jszip'],
  'alternate-mix': ['pdfjs', 'pdflib'],
  'delete-pages': ['pdfjs', 'pdflib', 'jszip'],
  'crop-pdf': ['pdfjs', 'pdflib', 'jszip'],
  'pdf-editor': ['pdfjs', 'pdflib'],
  'pdf-to-word': ['pdfjs', 'jszip'],
  'split-pdf': ['pdfjs', 'pdflib', 'jszip', 'tesseract'],
  'edit-metadata': ['pdfjs', 'pdflib', 'jszip'],
  'organize-pdf': ['pdfjs', 'pdflib', 'jszip'],
  'header-footer': ['pdfjs', 'pdflib', 'jszip'],
  'excel-to-pdf': ['xlsx', 'jspdf', 'jspdf-autotable'],
  'pdf-to-jpg': ['pdfjs', 'jszip'],
  'pdf-to-excel': ['pdfjs', 'xlsx', 'jszip'],
  'ocr-pdf': ['pdfjs', 'jszip', 'tesseract'],
  'image-to-text': ['tesseract'],
  'create-forms': ['pdfjs', 'pdflib'],
  'unlock-pdf': ['pdfjs', 'pdflib', 'jszip', 'pdf-decrypt'],
  'protect-pdf': ['pdfjs', 'pdflib', 'jszip', 'pdf-encrypt'],
  'certificate-sign': ['pdfjs', 'pdflib'],
  'watermark-pdf': ['pdfjs', 'pdflib', 'jszip'],
  'grayscale-pdf': ['pdfjs', 'jspdf', 'jszip'],
  'flatten-pdf': ['pdflib', 'jszip'],
  'resize-pdf': ['pdfjs', 'pdflib', 'jszip'],
  'bates-numbering': ['pdfjs', 'pdflib', 'jszip'],
  'batch-rename': ['jszip'],
  'generate-qr-code': ['qrcode'],
  'flip-pdf': ['pdfjs', 'pdflib', 'jszip'],
  'deskew-pdf': ['pdfjs', 'jspdf', 'jszip'],
  'jpg-to-pdf': ['jspdf'],
  'html-to-pdf': ['jspdf', 'html2canvas'],
  'rotate-pdf': ['pdfjs', 'pdflib', 'jszip'],
  'nup-pdf': ['pdfjs', 'pdflib'],
  'extract-images': ['pdfjs', 'jszip'],
  'compare-pdf': ['pdfjs', 'jspdf'],
  'redact-pdf': ['pdfjs', 'pdflib'],
  'invert-pdf': ['pdfjs', 'pdflib', 'jszip'],
  'insert-pages': ['pdfjs', 'pdflib'],
  'split-half': ['pdfjs', 'pdflib', 'jszip'],
  'split-size': ['pdfjs', 'pdflib', 'jszip'],
  'split-bookmarks': ['pdfjs', 'pdflib', 'jszip'],
  'pdf-text': ['pdfjs', 'jszip'],
  'repair-pdf': ['pdfjs', 'pdflib'],
  'word-pdf': ['jspdf', 'html2canvas', 'jszip'],
  'pdf-ppt': ['pdfjs', 'jszip'],
  'ppt-pdf': ['jspdf', 'html2canvas', 'jszip'],
  'barcode-generator': ['jspdf'],
  'markdown-to-pdf': ['jspdf', 'html2canvas'],
  'pdf-inspector': ['pdfjs'],
};

const inFlightLoads = new Map<CdnLibKey, Promise<void>>();

function normalizeGlobalAliases(key: CdnLibKey): void {
  if (typeof window === 'undefined') return;
  const w = window as unknown as Record<string, any>;
  if (key === 'pdfjs') {
    const candidate =
      (w.pdfjsLib && typeof w.pdfjsLib.getDocument === 'function' && w.pdfjsLib) ||
      (w['pdfjs-dist/build/pdf'] &&
        typeof w['pdfjs-dist/build/pdf'].getDocument === 'function' &&
        w['pdfjs-dist/build/pdf']) ||
      (w.pdfjs && typeof w.pdfjs.getDocument === 'function' && w.pdfjs);
    if (candidate) {
      w.pdfjsLib = candidate;
      w.pdfjs = candidate;
      if (candidate.GlobalWorkerOptions && !candidate.GlobalWorkerOptions.workerSrc) {
        candidate.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_URL;
      }
    }
  } else if (key === 'jszip') {
    if (!w.__tzHadSetImmediate && typeof w.setImmediate === 'function') {
      try {
        delete w.setImmediate;
      } catch {
        try {
          w.setImmediate = undefined;
        } catch {}
      }
      try {
        delete w.clearImmediate;
      } catch {
        try {
          w.clearImmediate = undefined;
        } catch {}
      }
    }
  }
}

function isGlobalReady(key: CdnLibKey): boolean {
  if (typeof window === 'undefined') return true;
  normalizeGlobalAliases(key);
  const w = window as unknown as Record<string, any>;
  switch (key) {
    case 'pdfjs':
      return Boolean(w.pdfjsLib && typeof w.pdfjsLib.getDocument === 'function');
    case 'pdflib':
      return Boolean(w.PDFLib && typeof w.PDFLib.PDFDocument === 'function');
    case 'jszip':
      return typeof w.JSZip === 'function';
    case 'xlsx':
      return Boolean(w.XLSX && typeof w.XLSX.read === 'function');
    case 'jspdf':
      return Boolean((w.jspdf && typeof w.jspdf.jsPDF === 'function') || typeof w.jsPDF === 'function');
    case 'jspdf-autotable':
      return Boolean(
        w.jspdf?.jsPDF?.API?.autoTable ||
          typeof w.applyPlugin === 'function' ||
          typeof w.jspdf?.autoTable === 'function'
      );
    case 'qrcode':
      return Boolean(w.QRCode && typeof w.QRCode.create === 'function');
    case 'html2canvas':
      return typeof w.html2canvas === 'function';
    case 'tesseract':
      return Boolean(w.Tesseract && typeof w.Tesseract.recognize === 'function');
    case 'pdf-encrypt':
      return Boolean(w.ToolazonPdfEncrypt && typeof w.ToolazonPdfEncrypt.encryptPDF === 'function');
    case 'pdf-decrypt':
      return Boolean(w.ToolazonPdfDecrypt && typeof w.ToolazonPdfDecrypt.decryptPDF === 'function');
  }
}

function loadClassicScriptUrl(src: string, key: CdnLibKey): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const existingScript = document.querySelector<HTMLScriptElement>(`script[src="${src}"]`);
    if (existingScript) {
      if (isGlobalReady(key)) {
        resolve();
        return;
      }
      if (existingScript.dataset.tzFailed === '1') {
        existingScript.remove();
      } else {
        const timeoutId = window.setTimeout(() => {
          if (isGlobalReady(key)) resolve();
          else reject(new Error(`Timed out waiting for ${key}`));
        }, 12000);
        existingScript.addEventListener(
          'load',
          () => {
            window.clearTimeout(timeoutId);
            if (isGlobalReady(key)) resolve();
            else reject(new Error(`Loaded ${key} script but global was unavailable`));
          },
          { once: true }
        );
        existingScript.addEventListener(
          'error',
          () => {
            window.clearTimeout(timeoutId);
            existingScript.dataset.tzFailed = '1';
            reject(new Error(`Failed to load ${key} script`));
          },
          { once: true }
        );
        return;
      }
    }

    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.crossOrigin = 'anonymous';
    const timeoutId = window.setTimeout(() => {
      if (isGlobalReady(key)) resolve();
      else {
        script.dataset.tzFailed = '1';
        reject(new Error(`Timed out loading ${src}`));
      }
    }, 15000);

    script.onload = () => {
      window.clearTimeout(timeoutId);
      if (isGlobalReady(key)) {
        resolve();
      } else {
        script.dataset.tzFailed = '1';
        reject(new Error(`Global for ${key} missing after loading ${src}`));
      }
    };
    script.onerror = () => {
      window.clearTimeout(timeoutId);
      script.dataset.tzFailed = '1';
      reject(new Error(`Failed to load ${src}`));
    };
    (document.head || document.documentElement).appendChild(script);
  });
}

async function loadSingleCdnLib(key: CdnLibKey): Promise<void> {
  if (typeof document === 'undefined' || isGlobalReady(key)) {
    return;
  }

  const existing = inFlightLoads.get(key);
  if (existing) return existing;

  const promise = (async () => {
    try {
      const mirrors = CDN_MIRRORS[key];
      if (key === 'pdf-encrypt' || key === 'pdf-decrypt') {
        let lastErr: unknown = null;
        for (const url of mirrors) {
          try {
            const mod = await import(/* @vite-ignore */ url);
            if (typeof window !== 'undefined') {
              const w = window as unknown as Record<string, any>;
              if (key === 'pdf-encrypt') w.ToolazonPdfEncrypt = mod;
              else w.ToolazonPdfDecrypt = mod;
            }
            if (isGlobalReady(key)) return;
          } catch (err) {
            lastErr = err;
          }
        }
        throw lastErr || new Error(`Failed to load ${key}`);
      }

      if (key === 'jspdf-autotable') {
        await loadSingleCdnLib('jspdf');
        if (isGlobalReady('jspdf-autotable')) return;
      }

      let lastErr: unknown = null;
      for (const src of mirrors) {
        try {
          await loadClassicScriptUrl(src, key);
          if (isGlobalReady(key)) return;
        } catch (err) {
          lastErr = err;
        }
      }
      throw lastErr || new Error(`Failed to load ${key} from all mirrors`);
    } catch (err) {
      inFlightLoads.delete(key);
      throw err;
    }
  })();

  inFlightLoads.set(key, promise);
  return promise;
}

export function getCdnLibsForView(view: View): CdnLibKey[] {
  return VIEW_LIB_MAP[view] || [];
}

export async function ensureCdnLibsForView(view: View): Promise<void> {
  const libs = getCdnLibsForView(view);
  if (libs.length === 0) return;
  await Promise.all(libs.map((lib) => loadSingleCdnLib(lib)));
}

export function preloadCdnLibsForView(view: View): void {
  const libs = getCdnLibsForView(view);
  for (const lib of libs) {
    loadSingleCdnLib(lib).catch(() => {});
  }
}

function toClonedUint8Array(rawData: ArrayBuffer | Uint8Array): Uint8Array {
  if (rawData instanceof Uint8Array) {
    return new Uint8Array(rawData);
  }
  return new Uint8Array(rawData.slice(0));
}

/**
 * Safely opens a PDF with pdf.js across dev, dist, and Blogger standalone environments.
 * - Ensures CDN pdfjsLib + workerSrc are initialized
 * - Passes a cloned Uint8Array so retries never suffer detached-ArrayBuffer errors
 * - Automatically retries with disableWorker: true if the worker fails to initialize
 */
export async function openPdfWithFallback(
  pdfjsModule: any,
  rawData: ArrayBuffer | Uint8Array,
  extraOptions: Record<string, any> = {}
): Promise<any> {
  if (typeof document !== 'undefined' && (!pdfjsModule || typeof pdfjsModule.getDocument !== 'function')) {
    await loadSingleCdnLib('pdfjs');
  }
  const resolved =
    (pdfjsModule && typeof pdfjsModule.getDocument === 'function' && pdfjsModule) ||
    (typeof window !== 'undefined' && (window as any).pdfjsLib) ||
    pdfjsModule;

  if (!resolved || typeof resolved.getDocument !== 'function') {
    throw new Error('PDF rendering library failed to initialize.');
  }

  if (resolved.GlobalWorkerOptions && !resolved.GlobalWorkerOptions.workerSrc) {
    resolved.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_URL;
  }

  const baseOptions = {
    cMapUrl: PDFJS_CMAP_URL,
    cMapPacked: true,
    standardFontDataUrl: PDFJS_STANDARD_FONT_URL,
    ...extraOptions,
  };

  try {
    const task = resolved.getDocument({
      ...baseOptions,
      data: toClonedUint8Array(rawData),
    });
    return await task.promise;
  } catch (err: any) {
    if (err?.name === 'PasswordException') {
      throw err;
    }
    const fallbackTask = resolved.getDocument({
      ...baseOptions,
      data: toClonedUint8Array(rawData),
      disableWorker: true,
    });
    return await fallbackTask.promise;
  }
}
