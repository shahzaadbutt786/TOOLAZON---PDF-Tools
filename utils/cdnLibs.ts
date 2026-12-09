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

const CDN_URLS: Record<CdnLibKey, string> = {
  pdfjs: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',
  pdflib: 'https://unpkg.com/pdf-lib@1.17.1/dist/pdf-lib.min.js',
  jszip: 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js',
  xlsx: 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js',
  jspdf: 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
  'jspdf-autotable': 'https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js',
  qrcode: 'https://cdn.jsdelivr.net/npm/qrcode@1.5.1/build/qrcode.min.js',
  html2canvas: 'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js',
  tesseract: 'https://cdn.jsdelivr.net/npm/tesseract.js@5.0.5/dist/tesseract.min.js',
  'pdf-encrypt': 'https://cdn.jsdelivr.net/npm/@pdfsmaller/pdf-encrypt@1.2.0/+esm',
  'pdf-decrypt': 'https://cdn.jsdelivr.net/npm/@pdfsmaller/pdf-decrypt@1.0.1/+esm',
};

const PDFJS_WORKER_URL = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

const VIEW_LIB_MAP: Partial<Record<View, CdnLibKey[]>> = {
  'extract-pages': ['pdfjs', 'pdflib', 'jszip'],
  'compress-pdf': ['pdflib', 'jszip'],
  'merge-pdf': ['pdfjs', 'pdflib'],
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
  'watermark-pdf': ['pdfjs', 'pdflib', 'jszip'],
  'grayscale-pdf': ['pdfjs', 'jspdf', 'jszip'],
  'flatten-pdf': ['pdflib', 'jszip'],
  'resize-pdf': ['pdfjs', 'pdflib', 'jszip'],
  'bates-numbering': ['pdfjs', 'pdflib', 'jszip'],
  'batch-rename': ['jszip'],
  'flip-pdf': ['pdfjs', 'pdflib', 'jszip'],
  'deskew-pdf': ['pdfjs', 'jspdf', 'jszip'],
  'jpg-to-pdf': ['jspdf'],
  'html-to-pdf': ['jspdf', 'html2canvas'],
  'rotate-pdf': ['pdfjs', 'pdflib', 'jszip'],
  'nup-pdf': ['pdfjs', 'pdflib'],
  'extract-images': ['pdfjs', 'jszip'],
  'compare-pdf': ['pdfjs', 'jspdf'],
  'redact-pdf': ['pdfjs', 'pdflib'],
  'invert-pdf': ['pdfjs', 'pdflib'],
  'insert-pages': ['pdfjs', 'pdflib'],
  'split-half': ['pdfjs', 'pdflib', 'jszip'],
  'split-size': ['pdfjs', 'pdflib'],
  'split-bookmarks': ['pdfjs', 'pdflib', 'jszip'],
  'pdf-text': ['pdfjs', 'jszip'],
  'repair-pdf': ['pdfjs', 'pdflib'],
  'word-pdf': ['jspdf', 'html2canvas', 'jszip'],
  'pdf-ppt': ['pdfjs', 'jszip'],
  'ppt-pdf': ['jspdf', 'html2canvas', 'jszip'],
  'barcode-generator': ['jspdf'],
  'generate-qr-code': ['qrcode'],
  'markdown-to-pdf': ['jspdf', 'html2canvas'],
  'pdf-inspector': ['pdfjs'],
};

const inFlightLoads = new Map<CdnLibKey, Promise<void>>();

function isGlobalReady(key: CdnLibKey): boolean {
  if (typeof window === 'undefined') return true;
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
      return Boolean(w.jspdf?.jsPDF?.API?.autoTable || typeof w.applyPlugin === 'function');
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

async function loadSingleCdnLib(key: CdnLibKey): Promise<void> {
  if (typeof document === 'undefined' || isGlobalReady(key)) {
    if (key === 'pdfjs' && typeof window !== 'undefined') {
      const pdfjs = (window as unknown as Record<string, any>).pdfjsLib;
      if (pdfjs?.GlobalWorkerOptions && !pdfjs.GlobalWorkerOptions.workerSrc) {
        pdfjs.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_URL;
      }
    }
    return;
  }

  const existing = inFlightLoads.get(key);
  if (existing) return existing;

  const promise = (async () => {
    if (key === 'pdf-encrypt' || key === 'pdf-decrypt') {
      const mod = await import(/* @vite-ignore */ CDN_URLS[key]);
      if (typeof window !== 'undefined') {
        const w = window as unknown as Record<string, any>;
        if (key === 'pdf-encrypt') w.ToolazonPdfEncrypt = mod;
        else w.ToolazonPdfDecrypt = mod;
      }
      return;
    }

    if (key === 'jspdf-autotable') {
      await loadSingleCdnLib('jspdf');
      if (isGlobalReady('jspdf-autotable')) return;
    }

    await new Promise<void>((resolve, reject) => {
      const src = CDN_URLS[key];
      const existingScript = document.querySelector<HTMLScriptElement>(`script[src="${src}"]`);
      if (existingScript) {
        if (isGlobalReady(key)) {
          resolve();
          return;
        }
        existingScript.addEventListener('load', () => resolve(), { once: true });
        existingScript.addEventListener('error', () => reject(new Error(`Failed to load ${key} script`)), { once: true });
        return;
      }

      const script = document.createElement('script');
      script.src = src;
      script.async = true;
      script.crossOrigin = 'anonymous';
      script.onload = () => {
        if (key === 'pdfjs') {
          const pdfjs = (window as unknown as Record<string, any>).pdfjsLib;
          if (pdfjs?.GlobalWorkerOptions) {
            pdfjs.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_URL;
          }
        }
        resolve();
      };
      script.onerror = () => {
        inFlightLoads.delete(key);
        reject(new Error(`Failed to load ${src}`));
      };
      document.head.appendChild(script);
    });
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
