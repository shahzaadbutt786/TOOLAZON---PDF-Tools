import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const distDir = path.join(rootDir, 'dist');
const bloggerBuildDir = path.join(rootDir, '.blogger-build');
const jsFile = fs.existsSync(path.join(bloggerBuildDir, 'assets', 'index.js'))
  ? path.join(bloggerBuildDir, 'assets', 'index.js')
  : path.join(distDir, 'assets', 'index.js');

const resolveCssFile = () => {
  const candidates = [
    path.join(bloggerBuildDir, 'assets', 'style.css'),
    path.join(bloggerBuildDir, 'assets', 'index.css'),
    path.join(distDir, 'assets', 'style.css'),
    path.join(distDir, 'assets', 'index.css'),
  ];
  return candidates.find((p) => fs.existsSync(p)) || candidates[0];
};
const cssFile = resolveCssFile();

if (!fs.existsSync(jsFile)) {
  console.error('Built assets/index.js does not exist in .blogger-build or dist. Please run npm run build first.');
  process.exit(1);
}

let jsContent = fs.readFileSync(jsFile, 'utf8');
jsContent = jsContent.replace(
  /https:\/\/unpkg\.com\/pdfjs-dist@3\.11\.174\/build\/pdf\.worker\.min\.js/g,
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js'
);
const cssContent = fs.existsSync(cssFile) ? fs.readFileSync(cssFile, 'utf8') : '';

// 1. In XML 1.0 specifications, raw ASCII control characters 0x00-0x1F (except 0x09 \t, 0x0A \n, 0x0D \r)
// are strictly prohibited anywhere in an XML document. In JavaScript strings, escaping them to \u00XX
// is 100% semantically equivalent and perfectly valid XML.
const escapeXmlControlChars = (str) => {
  return str.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, (char) => {
    return '\\u' + char.charCodeAt(0).toString(16).padStart(4, '0');
  });
};

// 2. In XML CDATA sections, literal "]]>" terminates the CDATA block.
const makeJsSafeForXml = (code) => {
  let safe = escapeXmlControlChars(code);
  safe = safe.replace(/"\]\]>"/g, '"\\x5D\\x5D\\x3E"');
  safe = safe.replace(/'\]\]>'/g, "'\\x5D\\x5D\\x3E'");
  safe = safe.replace(/\/\]\]\>/g, '/\\]\\]\\x3e/');
  safe = safe.replace(/\]\]>/g, ']] >');
  return safe;
};

const safeJsContent = makeJsSafeForXml(jsContent);
const safeHtmlJsContent = jsContent.replace(/<\/script/gi, '<\\/script');
const safeCssContent = escapeXmlControlChars(cssContent).replace(/\]\]>/g, ']] >');

// Prepend DOM safety polyfills & ensure external globals exist before IIFE executes
const domPolyfill = `
if (typeof window !== 'undefined') {
  // Safe storage polyfill for opaque origins (file://, sandbox iframes)
  try {
    const testKey = '__toolazon_test__';
    window.localStorage.setItem(testKey, testKey);
    window.localStorage.removeItem(testKey);
  } catch (e) {
    try {
      const memStore = {};
      Object.defineProperty(window, 'localStorage', {
        value: {
          getItem: function(k) { return memStore[k] || null; },
          setItem: function(k, v) { memStore[k] = String(v); },
          removeItem: function(k) { delete memStore[k]; },
          clear: function() { for (var k in memStore) delete memStore[k]; },
          get length() { return Object.keys(memStore).length; },
          key: function(i) { return Object.keys(memStore)[i] || null; }
        },
        configurable: true,
        writable: true
      });
    } catch (err) {}
  }
}
if (typeof document !== 'undefined') {
  if (!document.head) {
    document.head = document.getElementsByTagName('head')[0] || document.documentElement;
  }
  // Dynamic canonical URL update for current domain
  try {
    const canonicalLink = document.querySelector("link[rel='canonical']");
    if (canonicalLink && typeof window !== 'undefined' && window.location) {
      canonicalLink.href = window.location.origin + window.location.pathname;
    }
  } catch (e) {}

  // Check for custom Google Search Console verification in URL query (?gsc=...)
  try {
    if (typeof window !== 'undefined' && window.location && window.location.search) {
      const params = new URLSearchParams(window.location.search);
      const gscCode = params.get('gsc');
      if (gscCode) {
        let gscMeta = document.querySelector("meta[name='google-site-verification']");
        if (!gscMeta) {
          gscMeta = document.createElement('meta');
          gscMeta.name = 'google-site-verification';
          document.head.appendChild(gscMeta);
        }
        gscMeta.content = gscCode;
        try { window.localStorage.setItem('toolazon_gsc_code', gscCode); } catch(err){}
      }
    }
    const savedGsc = window.localStorage ? window.localStorage.getItem('toolazon_gsc_code') : null;
    if (savedGsc) {
      let gscMeta = document.querySelector("meta[name='google-site-verification']");
      if (gscMeta && gscMeta.content.includes('YOUR_GOOGLE_SEARCH_CONSOLE')) {
        gscMeta.content = savedGsc;
      }
    }
  } catch (e) {}
}
if (typeof window !== 'undefined') {
  window.process = window.process || { env: { NODE_ENV: 'production' } };
}
`;

const needsFirebaseCdn = jsContent.includes('ToolazonFirebase');
const firebaseCdnModuleHeader = needsFirebaseCdn
  ? `import * as _ToolazonFbApp from 'https://www.gstatic.com/firebasejs/13.3.0/firebase-app.js';
import * as _ToolazonFbAuth from 'https://www.gstatic.com/firebasejs/13.3.0/firebase-auth.js';
import * as _ToolazonFbFirestore from 'https://www.gstatic.com/firebasejs/13.3.0/firebase-firestore.js';
if (typeof window !== 'undefined') {
  window.ToolazonFirebaseApp = _ToolazonFbApp;
  window.ToolazonFirebaseAuth = _ToolazonFbAuth;
  window.ToolazonFirebaseFirestore = _ToolazonFbFirestore;
}
`
  : '';

const buildBootWrappedJs = (coreCode) => {
  const bootPrefix = `
(function() {
  var _tzBooted = false;
  function _tzEnsureCdnGlobalsAndBoot() {
    if (_tzBooted) return;
    _tzBooted = true;
    var w = typeof window !== 'undefined' ? window : globalThis;
    // JSZip 3.10.1 leaks a postMessage-based window.setImmediate shim that breaks React 19 Scheduler on file:///opaque origins
    if (w && !w.__tzHadSetImmediate && typeof w.setImmediate === 'function') {
      try { delete w.setImmediate; } catch (e) { try { w.setImmediate = undefined; } catch (err) {} }
      try { delete w.clearImmediate; } catch (e) { try { w.clearImmediate = undefined; } catch (err) {} }
    }
    var libs = [
      { key: 'pdfjsLib', altKey: 'pdfjs', urls: ['https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js', 'https://unpkg.com/pdfjs-dist@3.11.174/build/pdf.min.js'] },
      { key: 'PDFLib', urls: ['https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js', 'https://unpkg.com/pdf-lib@1.17.1/dist/pdf-lib.min.js'] },
      { key: 'JSZip', urls: ['https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js'] },
      { key: 'XLSX', urls: ['https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'] },
      { key: 'jspdf', urls: ['https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js'] },
      { key: 'html2canvas', urls: ['https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js'] },
      { key: 'Tesseract', urls: ['https://unpkg.com/tesseract.js@5.0.5/dist/tesseract.min.js'] }
    ];
    function hasLib(item) {
      if (w[item.key] && typeof w[item.key] === 'object' && Object.keys(w[item.key]).length > 0) return true;
      if (typeof w[item.key] === 'function') return true;
      if (item.altKey && w[item.altKey]) {
        w[item.key] = w[item.altKey];
        return true;
      }
      return false;
    }
    function loadFallbackScript(urls, idx) {
      return new Promise(function(resolve) {
        if (!urls || idx >= urls.length || typeof document === 'undefined') return resolve();
        var s = document.createElement('script');
        s.src = urls[idx];
        s.async = true;
        var done = false;
        var finish = function(ok) {
          if (done) return;
          done = true;
          resolve(ok);
        };
        s.onload = function() { finish(true); };
        s.onerror = function() {
          loadFallbackScript(urls, idx + 1).then(function() { finish(false); });
        };
        setTimeout(function() { finish(false); }, 3500);
        (document.head || document.documentElement).appendChild(s);
      });
    }
    var missing = libs.filter(function(item) { return !hasLib(item); });
    var readyPromise = missing.length > 0
      ? Promise.all(missing.map(function(item) { return loadFallbackScript(item.urls, 0); }))
      : Promise.resolve();
    readyPromise.then(function() {
      if (w && !w.__tzHadSetImmediate && typeof w.setImmediate === 'function') {
        try { delete w.setImmediate; } catch (e) { try { w.setImmediate = undefined; } catch (err) {} }
        try { delete w.clearImmediate; } catch (e) { try { w.clearImmediate = undefined; } catch (err) {} }
      }
      if (w) {
        w.pdfjsLib = w.pdfjsLib || w.pdfjs || {};
        w.PDFLib = w.PDFLib || {};
        w.JSZip = w.JSZip || {};
        w.Tesseract = w.Tesseract || {};
        w.XLSX = w.XLSX || {};
        w.jspdf = w.jspdf || {};
        w.html2canvas = w.html2canvas || {};
        if (w.pdfjsLib && w.pdfjsLib.GlobalWorkerOptions) {
          w.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
        }
      }
      _tzRunCoreApp();
    });
  }
  function _tzRunCoreApp() {
`;
  const bootSuffix = `
  }
  if (typeof document !== 'undefined' && document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', _tzEnsureCdnGlobalsAndBoot);
  } else {
    _tzEnsureCdnGlobalsAndBoot();
  }
})();
`;
  return bootPrefix + '\n' + coreCode + '\n' + bootSuffix;
};

const finalXmlJs =
  (firebaseCdnModuleHeader ? firebaseCdnModuleHeader + '\n' : '') +
  domPolyfill +
  '\n' +
  buildBootWrappedJs(safeJsContent);

const finalHtmlJs =
  (firebaseCdnModuleHeader ? firebaseCdnModuleHeader + '\n' : '') +
  domPolyfill +
  '\n' +
  buildBootWrappedJs(safeHtmlJsContent);

// Schema.org Structured Data
const schemaJsonLd = JSON.stringify([
  {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    "name": "Toolazon PDF Tools",
    "url": "https://toolazon.com/",
    "applicationCategory": "UtilitiesApplication, BusinessApplication",
    "operatingSystem": "All (Web, Windows, macOS, Linux, iOS, Android)",
    "description": "Free all-in-one browser-based PDF suite for merging, splitting, compressing, editing, converting, and securing documents with 100% privacy.",
    "offers": {
      "@type": "Offer",
      "price": "0",
      "priceCurrency": "USD"
    },
    "featureList": [
      "Merge PDF files in custom order",
      "Split PDF pages into separate documents",
      "Compress and reduce PDF file size",
      "Interactive PDF Editor with annotations and drawing",
      "Convert PDF to Word and Excel",
      "Convert Excel to PDF",
      "Optical Character Recognition (OCR)",
      "Add Watermark and Bates Numbering",
      "Protect PDF with password and encryption",
      "Unlock password-protected PDF",
      "Crop, Resize, and Rotate PDF pages",
      "Deskew scanned documents",
      "Flatten fillable form fields",
      "Flip PDF pages horizontally and vertically with live preview",
      "Batch rename multiple PDF files with prefix, suffix, and sequential numbering",
      "N-Up & Booklet imposition, Split In Half, Split By Size, and Split By Bookmarks",
      "Redact PDFs permanently, Compare two PDFs visually, and Repair damaged PDFs",
      "Convert Word (.docx), PowerPoint (.pptx), and Markdown to/from PDF",
      "Extract embedded PDF images, invert colors for dark mode, generate barcodes, and count words",
      "Intelligent Image To Text detection and verbatim OCR extraction"
    ]
  },
  {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "mainEntity": [
      {
        "@type": "Question",
        "name": "Are my PDF files private and safe on Toolazon?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Yes. All PDF editing, merging, splitting, compression, OCR, and conversion tools run 100% locally inside your web browser. Your files never leave your device or get uploaded to external servers."
        }
      },
      {
        "@type": "Question",
        "name": "How do I merge multiple PDF files online for free?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Open the Merge PDF tool on Toolazon, select or drag-and-drop two or more PDFs or images, drag cards to set your preferred page order, and click Merge PDF to download one unified document."
        }
      },
      {
        "@type": "Question",
        "name": "How can I reduce a PDF file size without losing clarity?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Use the Compress PDF tool to pick your preferred image resolution and compression strength. Toolazon optimizes embedded assets locally in your browser so text stays sharp while file size shrinks."
        }
      },
      {
        "@type": "Question",
        "name": "Can I edit text, add signatures, or fill forms inside a PDF?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Yes. Open the PDF Editor to click and edit existing text, insert images and vector shapes, highlight passages, add clickable links, fill form fields, or draw and type signatures directly on any page."
        }
      },
      {
        "@type": "Question",
        "name": "How do I split a PDF or extract only specific pages?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Open Split PDF to break every page into separate files or custom ranges, or choose Extract Pages to preview visual thumbnails and save only the pages you select as a new PDF."
        }
      },
      {
        "@type": "Question",
        "name": "Can Toolazon convert PDFs to Word, Excel, or JPG images?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Yes. Toolazon converts PDFs to editable Word (.docx), Excel (.xlsx / CSV) spreadsheets, plain text, PowerPoint, and high-resolution JPG, PNG, or TIFF images directly in your browser."
        }
      },
      {
        "@type": "Question",
        "name": "How do I password-protect or permanently redact a PDF?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Use Protect PDF to lock a document with a password and print/copy restrictions, or open Redact PDF to permanently black out sensitive text and visual regions before sharing."
        }
      }
    ]
  }
]);

const staticEditorialHtml = `<div style="max-width:960px;margin:0 auto;padding:24px 20px 48px;font-family:Inter,-apple-system,BlinkMacSystemFont,sans-serif;color:#1e293b;line-height:1.65;background:#f7f9fc;">
<header style="padding-bottom:20px;border-bottom:1px solid #e2e8f0;margin-bottom:24px;">
<div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;">
<a href="?tool=home" style="font-size:22px;font-weight:700;color:#0f172a;text-decoration:none;">Toolazon PDF Tools</a>
<nav aria-label="Primary Navigation" style="display:flex;flex-wrap:wrap;gap:12px;font-size:14px;font-weight:600;">
<a href="?tool=pdf-editor" style="color:#475569;text-decoration:none;">PDF Editor</a>
<a href="?tool=merge-pdf" style="color:#475569;text-decoration:none;">Merge PDF</a>
<a href="?tool=split-pdf" style="color:#475569;text-decoration:none;">Split PDF</a>
<a href="?tool=compress-pdf" style="color:#475569;text-decoration:none;">Compress PDF</a>
<a href="?tool=image-to-text" style="color:#475569;text-decoration:none;">Image To Text</a>
<a href="?tool=ocr-pdf" style="color:#475569;text-decoration:none;">OCR PDF</a>
<a href="?tool=guides" style="color:#7e22ce;text-decoration:none;">PDF Guides</a>
<a href="?tool=about" style="color:#475569;text-decoration:none;">About</a>
<a href="?tool=disclaimer" style="color:#475569;text-decoration:none;">Disclaimer</a>
<a href="?tool=contact" style="color:#475569;text-decoration:none;">Contact</a>
</nav>
</div>
<h1 id="toolazon-static-h1" style="font-size:30px;font-weight:700;color:#0f172a;line-height:1.25;margin:18px 0 10px;">Toolazon – Free Online PDF Tools, Document Editor &amp; File Converters</h1>
<p id="toolazon-static-desc" style="font-size:15px;color:#475569;margin:0;">Merge, split, compress, edit, redact, OCR, extract text from images, and convert PDF documents inside your browser. Built since 2013 following <a href="https://pdfa.org/" target="_blank" rel="noopener noreferrer" style="color:#7e22ce;font-weight:600;">ISO 32000 PDF standards</a> and <a href="https://developer.mozilla.org/en-US/docs/WebAssembly" target="_blank" rel="noopener noreferrer" style="color:#7e22ce;font-weight:600;">WebAssembly browser architecture</a>, keeping files private on your device.</p>
</header>
<main>
<section style="margin-bottom:24px;">
<h2 style="font-size:20px;font-weight:700;color:#0f172a;margin:0 0 10px;">Complete Browser-Based PDF &amp; Document Suite</h2>
<ul style="padding-left:20px;margin:0;color:#334155;">
<li><a href="?tool=pdf-editor" style="color:#7e22ce;font-weight:600;">PDF Editor</a> – Edit text, place rotatable images, add shapes, highlights, links, and signatures.</li>
<li><a href="?tool=merge-pdf" style="color:#7e22ce;font-weight:600;">Merge PDF</a>, <a href="?tool=split-pdf" style="color:#7e22ce;font-weight:600;">Split PDF</a> &amp; <a href="?tool=extract-pages" style="color:#7e22ce;font-weight:600;">Extract Pages</a> – Combine files, reorder sheets, and split by ranges, bookmarks, or file size.</li>
<li><a href="?tool=compress-pdf" style="color:#7e22ce;font-weight:600;">Compress PDF</a>, <a href="?tool=deskew-pdf" style="color:#7e22ce;font-weight:600;">Deskew PDF</a>, <a href="?tool=ocr-pdf" style="color:#7e22ce;font-weight:600;">OCR PDF</a> &amp; <a href="?tool=image-to-text" style="color:#7e22ce;font-weight:600;">Image To Text</a> – Optimize file sizes, straighten scans, detect whether an image contains text, and extract exact text cleanly.</li>
<li><a href="?tool=pdf-to-word" style="color:#7e22ce;font-weight:600;">PDF To Word</a>, <a href="?tool=pdf-to-excel" style="color:#7e22ce;font-weight:600;">PDF To Excel</a>, <a href="?tool=pdf-to-jpg" style="color:#7e22ce;font-weight:600;">PDF To JPG</a> &amp; <a href="?tool=jpg-to-pdf" style="color:#7e22ce;font-weight:600;">JPG To PDF</a> – Convert files locally across PDF, Office formats, Markdown, HTML, and images.</li>
<li><a href="?tool=protect-pdf" style="color:#7e22ce;font-weight:600;">Protect PDF</a>, <a href="?tool=unlock-pdf" style="color:#7e22ce;font-weight:600;">Unlock PDF</a>, <a href="?tool=redact-pdf" style="color:#7e22ce;font-weight:600;">Redact PDF</a> &amp; <a href="?tool=flatten-pdf" style="color:#7e22ce;font-weight:600;">Flatten PDF</a> – Encrypt confidential packets, scrub sensitive text permanently, and flatten forms.</li>
</ul>
</section>
<section style="background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;padding:20px;margin-bottom:24px;">
<h2 style="font-size:18px;font-weight:700;color:#0f172a;margin:0 0 10px;">Privacy-First Processing &amp; Frequently Asked Questions</h2>
<p style="margin:0 0 10px;"><strong>Are my documents private?</strong> Yes. All PDF editing, merging, splitting, compression, redaction, and OCR run locally inside your browser without uploading files.</p>
<p style="margin:0 0 10px;"><strong>Does Image To Text check for blank or non-text images?</strong> Yes. <a href="?tool=image-to-text" style="color:#7e22ce;font-weight:600;">Image To Text</a> verifies whether readable text exists before extracting exact characters and layout.</p>
<p style="margin:0;"><strong>Policies &amp; Support:</strong> Review our <a href="https://policies.google.com/technologies/ads" target="_blank" rel="noopener noreferrer" style="color:#7e22ce;font-weight:600;">Google Advertising Disclosures</a>, <a href="?tool=about" style="color:#7e22ce;font-weight:600;">About</a>, <a href="?tool=contact" style="color:#7e22ce;font-weight:600;">Contact</a> (toolazon@gmail.com), <a href="?tool=privacy" style="color:#7e22ce;font-weight:600;">Privacy Policy</a>, <a href="?tool=terms" style="color:#7e22ce;font-weight:600;">Terms</a>, <a href="?tool=cookies" style="color:#7e22ce;font-weight:600;">Cookies</a>, and <a href="?tool=disclaimer" style="color:#7e22ce;font-weight:600;">Disclaimer</a>.</p>
</section>
</main>
<footer style="padding-top:16px;border-top:1px solid #e2e8f0;display:flex;flex-wrap:wrap;justify-content:space-between;gap:10px;font-size:13px;color:#64748b;">
<span>© 2013–2026 Toolazon · Fast, private PDF tools in your browser</span>
<nav aria-label="Footer Links" style="display:flex;flex-wrap:wrap;gap:12px;">
<a href="?tool=guides" style="color:#475569;text-decoration:none;">PDF Guides</a>
<a href="?tool=about" style="color:#475569;text-decoration:none;">About</a>
<a href="?tool=contact" style="color:#475569;text-decoration:none;">Contact</a>
<a href="?tool=privacy" style="color:#475569;text-decoration:none;">Privacy Policy</a>
<a href="?tool=terms" style="color:#475569;text-decoration:none;">Terms</a>
<a href="?tool=cookies" style="color:#475569;text-decoration:none;">Cookies</a>
<a href="?tool=disclaimer" style="color:#475569;text-decoration:none;">Disclaimer</a>
</nav>
</footer>
</div>`;

const bloggerXml = `<?xml version="1.0" encoding="UTF-8" ?>
<!DOCTYPE html>
<!-- Toolazon PDF Tools - Copyright (c) 2013-2026 Toolazon (https://toolazon.blogspot.com/). All Rights Reserved. Unauthorized copying, editing, or redistribution is prohibited. -->
<html b:version='2' class='v2' expr:dir='data:blog.languageDirection' xmlns='http://www.w3.org/1999/xhtml' xmlns:b='http://www.google.com/2005/gml/b' xmlns:data='http://www.google.com/2005/gml/data' xmlns:expr='http://www.google.com/2005/gml/expr'>
  <head>
    <meta content='width=device-width, initial-scale=1, maximum-scale=1' name='viewport'/>
    <meta content='text/html; charset=UTF-8' http-equiv='Content-Type'/>
    <meta content='max-age=31536000; includeSubDomains; preload' http-equiv='Strict-Transport-Security'/>
    <meta content="default-src 'self'; base-uri 'self'; object-src 'none'; form-action 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' blob: https://cdn.tailwindcss.com https://cdnjs.cloudflare.com https://unpkg.com https://cdn.jsdelivr.net https://pagead2.googlesyndication.com https://partner.googleadservices.com https://tpc.googlesyndication.com https://www.googletagmanager.com https://www.google-analytics.com https://ssl.google-analytics.com https://www.gstatic.com https://apis.google.com https://aistudiocdn.com https://esm.sh https://ep2.adtrafficquality.google https://googleads.g.doubleclick.net https://adservice.google.com https://fundingchoicesmessages.google.com https://www.google.com https://*.blogger.com https://*.blogspot.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.tailwindcss.com https://www.gstatic.com https://*.blogger.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob: https:; media-src 'self' data: blob:; connect-src 'self' data: blob: https://cdnjs.cloudflare.com https://unpkg.com https://cdn.jsdelivr.net https://tessdata.projectnaptha.com https://raw.githubusercontent.com https://esm.sh https://aistudiocdn.com https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com https://*.googlesyndication.com https://*.doubleclick.net https://*.adtrafficquality.google https://*.googleadservices.com https://adservice.google.com https://fundingchoicesmessages.google.com https://translate.googleapis.com https://script.google.com https://script.googleusercontent.com https://*.googleapis.com https://*.gstatic.com https://*.blogger.com https://*.blogspot.com wss://*.firebaseio.com; worker-src 'self' blob: https://cdnjs.cloudflare.com https://unpkg.com https://cdn.jsdelivr.net; child-src 'self' blob: https://googleads.g.doubleclick.net https://tpc.googlesyndication.com https://ep2.adtrafficquality.google https://fundingchoicesmessages.google.com; frame-src 'self' blob: https://googleads.g.doubleclick.net https://*.safeframe.googlesyndication.com https://tpc.googlesyndication.com https://www.google.com https://ep2.adtrafficquality.google https://accounts.google.com https://fundingchoicesmessages.google.com https://*.blogger.com https://*.blogspot.com; upgrade-insecure-requests;" http-equiv='Content-Security-Policy'/>
    <meta content='nosniff' http-equiv='X-Content-Type-Options'/>
    <meta content='strict-origin-when-cross-origin' name='referrer'/>
    <link href='https://fonts.googleapis.com' rel='preconnect'/>
    <link crossorigin='anonymous' href='https://fonts.gstatic.com' rel='preconnect'/>
    <link crossorigin='anonymous' href='https://cdn.tailwindcss.com' rel='preconnect'/>
    <link href='https://cdnjs.cloudflare.com' rel='dns-prefetch'/>
    <link href='https://unpkg.com' rel='dns-prefetch'/>
    <link href='https://cdn.jsdelivr.net' rel='dns-prefetch'/>
    <script>
    //<![CDATA[
      (function () {
        try {
          window.__tzHadSetImmediate = typeof window.setImmediate === 'function';
          if (window.self !== window.top) return;
          var l = window.location;
          if (!l || l.protocol !== 'http:' || !l.hostname) return;
          var h = l.hostname.toLowerCase();
          if (/^(localhost|127\.\d+\.\d+\.\d+|0\.0\.0\.0|\[::1\]|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)$/i.test(h) || /\.local$/i.test(h)) return;
          var target = 'https://' + l.host + l.pathname + l.search + l.hash;
          var key = '__tz_https_upgrade_v1';
          if (window.sessionStorage) {
            if (window.sessionStorage.getItem(key) === target) return;
            window.sessionStorage.setItem(key, target);
          }
          l.replace(target);
        } catch (e) {}
      })();
    //]]>
    </script>
    <title><data:blog.pageTitle/></title>

    <!-- Google Search Console Verification -->
    <meta content='YOUR_GOOGLE_SEARCH_CONSOLE_VERIFICATION_CODE' name='google-site-verification'/>

    <!-- Google Consent Mode v2 (Must execute before AdSense script) -->
    <script>
    //<![CDATA[
      (function () {
        window.dataLayer = window.dataLayer || [];
        window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
        var adState = 'denied';
        var analyticsState = 'denied';
        try {
          var saved = window.localStorage && window.localStorage.getItem('toolazon_cookie_consent_v1');
          if (saved) {
            var parsed = JSON.parse(saved);
            if (parsed && typeof parsed.advertising === 'boolean') {
              adState = parsed.advertising ? 'granted' : 'denied';
            }
            if (parsed && typeof parsed.analytics === 'boolean') {
              analyticsState = parsed.analytics ? 'granted' : 'denied';
            }
          }
        } catch (e) {}
        window.gtag('consent', 'default', {
          ad_storage: adState,
          ad_user_data: adState,
          ad_personalization: adState,
          analytics_storage: analyticsState,
          functionality_storage: 'granted',
          personalization_storage: 'granted',
          security_storage: 'granted',
          wait_for_update: 500
        });
        window.gtag('set', 'ads_data_redaction', adState !== 'granted');
        window.adsbygoogle = window.adsbygoogle || [];
        window.adsbygoogle.requestNonPersonalizedAds = adState === 'granted' ? 0 : 1;
      })();
    //]]>
    </script>

    <!-- Google AdSense Auto Ads &amp; Verification (Replace ca-pub-XXXXXXXXXXXXXXXX with your AdSense Publisher ID) -->
    <meta content='ca-pub-XXXXXXXXXXXXXXXX' name='google-adsense-account'/>
    <script async='async' crossorigin='anonymous' src='https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-XXXXXXXXXXXXXXXX'></script>

    <!-- Search Engine Indexing Directives -->
    <meta content='index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1' name='robots'/>
    <meta content='index, follow, max-snippet:-1, max-image-preview:large' name='googlebot'/>
    <meta content='Free all-in-one PDF tools to merge, split, compress, edit, convert, and sign PDF files directly in your browser. 100% private, instant, and secure.' name='description'/>
    <meta content='pdf tools, merge pdf, split pdf, compress pdf, edit pdf, pdf to word, excel to pdf, pdf to excel, crop pdf, watermark pdf, protect pdf, unlock pdf, ocr pdf, free pdf converter' name='keywords'/>
    <meta content='Toolazon' name='author'/>
    <meta content='Copyright (c) Toolazon (https://toolazon.blogspot.com/). All Rights Reserved.' name='copyright'/>
    <meta content='#9333ea' name='theme-color'/>
    
    <!-- OpenGraph Social Metadata -->
    <meta content='website' property='og:type'/>
    <meta content='Toolazon' property='og:site_name'/>
    <meta content='Toolazon – Free All-In-One Online PDF Tools &amp; Editor' property='og:title'/>
    <meta content='Merge, split, compress, edit, convert, and sign PDF documents online for free. Fast, client-side, and 100% private.' property='og:description'/>
    <meta content='en_US' property='og:locale'/>

    <!-- Twitter / X Card Metadata -->
    <meta content='summary_large_image' name='twitter:card'/>
    <meta content='Toolazon – Free All-In-One Online PDF Tools &amp; Editor' name='twitter:title'/>
    <meta content='Merge, split, compress, edit, convert, and sign PDF documents online for free. Fast, client-side, and 100% private.' name='twitter:description'/>

    <!-- Schema.org Structured Data (JSON-LD) -->
    <script type='application/ld+json'>
    //<![CDATA[
${schemaJsonLd}
    //]]>
    </script>
    
    <!-- Google Fonts (Non-Render-Blocking) -->
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&amp;display=swap" id="toolazon-inter-font" media="print" rel="stylesheet" />
    <noscript><link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&amp;display=swap" rel="stylesheet" /></noscript>

    <!-- Core PDF & Converter Libraries via Fast Global CDNs (Deferred for fast above-the-fold LCP; keeps theme size well under Blogger's 2MB limit) -->
    <script defer='defer' src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"></script>
    <script defer='defer' src="https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js"></script>
    <script defer='defer' src="https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js"></script>
    <script defer='defer' src="https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js"></script>
    <script defer='defer' src="https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js"></script>
    <script defer='defer' src="https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js"></script>
    <script defer='defer' src="https://cdn.jsdelivr.net/npm/tesseract.js@5.0.5/dist/tesseract.min.js"></script>

    <!-- Tailwind CSS (Deferred CDN for responsive UI & non-blocking FCP/LCP) -->
    <script defer='defer' id="toolazon-tailwind-cdn" src="https://cdn.tailwindcss.com"></script>
    <script>
    //<![CDATA[
      (function () {
        var f = document.getElementById('toolazon-inter-font');
        if (f) f.addEventListener('load', function () { f.media = 'all'; });
        function applyTw() {
          if (!window.tailwind) return;
          window.tailwind.config = {
            darkMode: 'class',
            theme: {
              extend: {
                colors: {
                  brand: {
                    50: 'var(--brand-50, #faf5ff)',
                    100: 'var(--brand-100, #f3e8ff)',
                    200: 'var(--brand-200, #e9d5ff)',
                    300: 'var(--brand-300, #d8b4fe)',
                    400: 'var(--brand-400, #c084fc)',
                    500: 'var(--brand-500, #9333ea)',
                    600: 'var(--brand-600, #7e22ce)',
                    700: 'var(--brand-700, #6b21a8)',
                    800: 'var(--brand-800, #581c87)',
                    900: 'var(--brand-900, #3b0764)',
                    950: 'var(--brand-950, #2e1065)',
                  }
                }
              }
            }
          };
        }
        var tw = document.getElementById('toolazon-tailwind-cdn');
        if (tw) tw.addEventListener('load', applyTw);
        applyTw();
      })();
    //]]>
    </script>

    <!-- Blogger Skin & Styles -->
    <b:skin><![CDATA[
      #navbar-iframe { display: none !important; }
      .section, .widget { margin: 0; padding: 0; }
      .toolazon-ad-slot { display: block; margin: 20px auto; text-align: center; max-width: 100%; overflow: hidden; }
      ${safeCssContent}
    ]]></b:skin>
  </head>

  <body>
    <!-- Blogger Section (Required for valid Blogger Theme save, hidden) -->
    <b:section id='main' showaddelement='no'>
      <b:widget id='Blog1' locked='true' title='Blog Posts' type='Blog' visible='false'/>
    </b:section>

    <!-- REACT ROOT MOUNT POINT (Includes semantic static content for crawlers before JS hydration) -->
    <div id="root">
${staticEditorialHtml}
    </div>

    <!-- Crawler Fallback for Search Engine Bots without JS execution -->
    <noscript>
      <div style="max-width:800px; margin:40px auto; padding:20px; font-family:sans-serif; line-height:1.6; color:#334155;">
        <h2>Toolazon - Free Online PDF Tools Suite</h2>
        <p>Toolazon is a comprehensive, client-side PDF tool suite designed to manipulate and convert documents safely and privately inside your web browser.</p>
        <h3>Available PDF Utilities:</h3>
        <ul>
          <li><strong>Merge PDF</strong>: Combine multiple PDF files into a single unified document.</li>
          <li><strong>Split PDF</strong>: Extract specific page ranges or split each page into separate files.</li>
          <li><strong>Compress PDF</strong>: Reduce document file size for easy sharing via email.</li>
          <li><strong>PDF Editor</strong>: Add text annotations, shapes, drawings, and highlights to PDF files.</li>
          <li><strong>Convert PDF</strong>: Convert PDF to Word, Excel, and JPG images, or convert Excel to PDF.</li>
          <li><strong>OCR PDF</strong>: Optical character recognition to extract text from scanned documents.</li>
          <li><strong>Protect &amp; Unlock PDF</strong>: Secure files with passwords and permissions, or remove restrictions.</li>
          <li><strong>Organize &amp; Clean</strong>: Rotate, delete, crop, flip, deskew, insert blank pages, and bates number pages.</li>
          <li><strong>Security &amp; Inspection</strong>: Redact PDFs permanently, compare revisions visually, repair damaged PDFs, and inspect word counts.</li>
          <li><strong>Utilities</strong>: N-Up &amp; Booklet imposition, Markdown to PDF, Barcode Generator, and Batch Rename PDF.</li>
        </ul>
        <p>All operations are 100% private. Files never leave your local device.</p>
      </div>
    </noscript>

    <!-- COMPLETE SELF-CONTAINED APPLICATION SCRIPT -->
    <script id="toolazon-app-script"${needsFirebaseCdn ? ' type="module"' : ''}>
    //<![CDATA[
${finalXmlJs}
    //]]>
    </script>
  </body>
</html>
`;

// Also generate standalone HTML with complete SEO, AdSense, and Google Search Console tags
const standaloneHtml = `<!DOCTYPE html>
<!-- Toolazon PDF Tools - All-in-one privacy-first browser PDF suite -->
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <!-- HTTP Strict Transport Security (HSTS) & HTTPS Enforcement -->
    <meta http-equiv="Strict-Transport-Security" content="max-age=31536000; includeSubDomains; preload" />
    <meta http-equiv="Content-Security-Policy" content="default-src 'self'; base-uri 'self'; object-src 'none'; form-action 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' blob: https://cdn.tailwindcss.com https://cdnjs.cloudflare.com https://unpkg.com https://cdn.jsdelivr.net https://pagead2.googlesyndication.com https://partner.googleadservices.com https://tpc.googlesyndication.com https://www.googletagmanager.com https://www.google-analytics.com https://ssl.google-analytics.com https://www.gstatic.com https://apis.google.com https://aistudiocdn.com https://esm.sh https://ep2.adtrafficquality.google https://googleads.g.doubleclick.net https://adservice.google.com https://fundingchoicesmessages.google.com https://www.google.com https://*.blogger.com https://*.blogspot.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.tailwindcss.com https://www.gstatic.com https://*.blogger.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob: https:; media-src 'self' data: blob:; connect-src 'self' data: blob: https://cdnjs.cloudflare.com https://unpkg.com https://cdn.jsdelivr.net https://tessdata.projectnaptha.com https://raw.githubusercontent.com https://esm.sh https://aistudiocdn.com https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com https://*.googlesyndication.com https://*.doubleclick.net https://*.adtrafficquality.google https://*.googleadservices.com https://adservice.google.com https://fundingchoicesmessages.google.com https://translate.googleapis.com https://script.google.com https://script.googleusercontent.com https://*.googleapis.com https://*.gstatic.com https://*.blogger.com https://*.blogspot.com wss://*.firebaseio.com; worker-src 'self' blob: https://cdnjs.cloudflare.com https://unpkg.com https://cdn.jsdelivr.net; child-src 'self' blob: https://googleads.g.doubleclick.net https://tpc.googlesyndication.com https://ep2.adtrafficquality.google https://fundingchoicesmessages.google.com; frame-src 'self' blob: https://googleads.g.doubleclick.net https://*.safeframe.googlesyndication.com https://tpc.googlesyndication.com https://www.google.com https://ep2.adtrafficquality.google https://accounts.google.com https://fundingchoicesmessages.google.com https://*.blogger.com https://*.blogspot.com; upgrade-insecure-requests;" />
    <meta http-equiv="X-Content-Type-Options" content="nosniff" />
    <meta name="referrer" content="strict-origin-when-cross-origin" />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link rel="preconnect" href="https://cdn.tailwindcss.com" crossorigin />
    <link rel="dns-prefetch" href="https://cdnjs.cloudflare.com" />
    <link rel="dns-prefetch" href="https://unpkg.com" />
    <link rel="dns-prefetch" href="https://cdn.jsdelivr.net" />
    <script>
      (function () {
        try {
          window.__tzHadSetImmediate = typeof window.setImmediate === 'function';
          if (window.self !== window.top) return;
          var l = window.location;
          if (!l || l.protocol !== 'http:' || !l.hostname) return;
          var h = l.hostname.toLowerCase();
          if (/^(localhost|127\.\d+\.\d+\.\d+|0\.0\.0\.0|\[::1\]|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)$/i.test(h) || /\.local$/i.test(h)) return;
          var target = 'https://' + l.host + l.pathname + l.search + l.hash;
          var key = '__tz_https_upgrade_v1';
          if (window.sessionStorage) {
            if (window.sessionStorage.getItem(key) === target) return;
            window.sessionStorage.setItem(key, target);
          }
          l.replace(target);
        } catch (e) {}
      })();
    </script>
    <title>Toolazon – Free All-In-One Online PDF Tools &amp; Editor</title>

    <!-- Google Search Console Verification (Replace YOUR_GOOGLE_SEARCH_CONSOLE_VERIFICATION_CODE or pass ?gsc=CODE in URL) -->
    <meta name="google-site-verification" content="YOUR_GOOGLE_SEARCH_CONSOLE_VERIFICATION_CODE" />

    <!-- Google Consent Mode v2 (Must execute before AdSense script) -->
    <script>
      (function () {
        window.dataLayer = window.dataLayer || [];
        window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
        var adState = 'denied';
        var analyticsState = 'denied';
        try {
          var saved = window.localStorage && window.localStorage.getItem('toolazon_cookie_consent_v1');
          if (saved) {
            var parsed = JSON.parse(saved);
            if (parsed && typeof parsed.advertising === 'boolean') {
              adState = parsed.advertising ? 'granted' : 'denied';
            }
            if (parsed && typeof parsed.analytics === 'boolean') {
              analyticsState = parsed.analytics ? 'granted' : 'denied';
            }
          }
        } catch (e) {}
        window.gtag('consent', 'default', {
          ad_storage: adState,
          ad_user_data: adState,
          ad_personalization: adState,
          analytics_storage: analyticsState,
          functionality_storage: 'granted',
          personalization_storage: 'granted',
          security_storage: 'granted',
          wait_for_update: 500
        });
        window.gtag('set', 'ads_data_redaction', adState !== 'granted');
        window.adsbygoogle = window.adsbygoogle || [];
        window.adsbygoogle.requestNonPersonalizedAds = adState === 'granted' ? 0 : 1;
      })();
    </script>

    <!-- Google AdSense Auto Ads & Verification (Replace ca-pub-XXXXXXXXXXXXXXXX with your AdSense Publisher ID) -->
    <meta name="google-adsense-account" content="ca-pub-XXXXXXXXXXXXXXXX" />
    <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-XXXXXXXXXXXXXXXX" crossorigin="anonymous"></script>

    <!-- Search Engine Indexing & Robots Directives -->
    <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1" />
    <meta name="googlebot" content="index, follow, max-snippet:-1, max-image-preview:large" />
    <link rel="canonical" href="https://toolazon.blogspot.com/" />

    <!-- SEO Meta Tags -->
    <meta name="description" content="Free online PDF tools to merge, split, compress, edit, convert, and sign PDF files directly in your browser. 100% private, instant, and secure." />
    <meta name="keywords" content="pdf tools, merge pdf, split pdf, compress pdf, edit pdf, pdf to word, excel to pdf, pdf to excel, crop pdf, watermark pdf, protect pdf, unlock pdf, ocr pdf, free pdf converter" />
    <meta name="author" content="Toolazon" />
    <meta name="copyright" content="Copyright (c) Toolazon (https://toolazon.blogspot.com/). All Rights Reserved." />
    <meta name="application-name" content="Toolazon PDF Tools" />
    <meta name="theme-color" content="#9333ea" />
    <meta name="mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-status-bar-style" content="default" />
    <meta name="apple-mobile-web-app-title" content="Toolazon" />

    <!-- OpenGraph Social Metadata -->
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Toolazon" />
    <meta property="og:title" content="Toolazon – Free All-In-One Online PDF Tools &amp; Editor" />
    <meta property="og:description" content="Merge, split, compress, edit, convert, and sign PDF documents online for free. Fast, client-side, and 100% private." />
    <meta property="og:locale" content="en_US" />

    <!-- Twitter / X Card Metadata -->
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="Toolazon – Free All-In-One Online PDF Tools &amp; Editor" />
    <meta name="twitter:description" content="Merge, split, compress, edit, convert, and sign PDF documents online for free. Fast, client-side, and 100% private." />

    <!-- Schema.org Structured Data (JSON-LD) -->
    <script type="application/ld+json">
${schemaJsonLd}
    </script>

    <!-- Google Fonts (Non-Render-Blocking) -->
    <link id="toolazon-inter-font" href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap" rel="stylesheet" media="print" />
    <noscript><link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap" rel="stylesheet" /></noscript>
    
    <!-- Core PDF & Converter Libraries via Fast Global CDNs (Deferred for fast LCP) -->
    <script defer src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"></script>
    <script defer src="https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js"></script>
    <script defer src="https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js"></script>
    <script defer src="https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js"></script>
    <script defer src="https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js"></script>
    <script defer src="https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js"></script>
    <script defer src="https://cdn.jsdelivr.net/npm/tesseract.js@5.0.5/dist/tesseract.min.js"></script>

    <!-- Tailwind CSS (Deferred CDN for responsive UI & non-blocking FCP/LCP) -->
    <script id="toolazon-tailwind-cdn" defer src="https://cdn.tailwindcss.com"></script>
    <script>
      (function () {
        var f = document.getElementById('toolazon-inter-font');
        if (f) f.addEventListener('load', function () { f.media = 'all'; });
        function applyTw() {
          if (!window.tailwind) return;
          window.tailwind.config = {
            darkMode: 'class',
            theme: {
              extend: {
                colors: {
                  brand: {
                    50: 'var(--brand-50, #faf5ff)',
                    100: 'var(--brand-100, #f3e8ff)',
                    200: 'var(--brand-200, #e9d5ff)',
                    300: 'var(--brand-300, #d8b4fe)',
                    400: 'var(--brand-400, #c084fc)',
                    500: 'var(--brand-500, #9333ea)',
                    600: 'var(--brand-600, #7e22ce)',
                    700: 'var(--brand-700, #6b21a8)',
                    800: 'var(--brand-800, #581c87)',
                    900: 'var(--brand-900, #3b0764)',
                    950: 'var(--brand-950, #2e1065)',
                  }
                }
              }
            }
          };
        }
        var tw = document.getElementById('toolazon-tailwind-cdn');
        if (tw) tw.addEventListener('load', applyTw);
        applyTw();
      })();
    </script>
    <style>
      .toolazon-ad-slot { display: block; margin: 20px auto; text-align: center; max-width: 100%; overflow: hidden; }
      ${safeCssContent}
    </style>
  </head>
  <body>
    <!-- REACT ROOT MOUNT POINT (Includes semantic static content for crawlers before JS hydration) -->
    <div id="root">
${staticEditorialHtml}
    </div>

    <!-- Crawler Fallback for Search Engine Bots without JS execution -->
    <noscript>
      <div style="max-width:800px; margin:40px auto; padding:20px; font-family:sans-serif; line-height:1.6; color:#334155;">
        <h2>Toolazon - Free Online PDF Tools Suite</h2>
        <p>Toolazon is a comprehensive, client-side PDF tool suite designed to manipulate and convert documents safely and privately inside your web browser.</p>
        <h3>Available PDF Utilities:</h3>
        <ul>
          <li><strong>Merge PDF</strong>: Combine multiple PDF files into a single unified document.</li>
          <li><strong>Split PDF</strong>: Extract specific page ranges or split each page into separate files.</li>
          <li><strong>Compress PDF</strong>: Reduce document file size for easy sharing via email.</li>
          <li><strong>PDF Editor</strong>: Add text annotations, shapes, drawings, and highlights to PDF files.</li>
          <li><strong>Convert PDF</strong>: Convert PDF to Word, Excel, and JPG images, or convert Excel to PDF.</li>
          <li><strong>OCR PDF</strong>: Optical character recognition to extract text from scanned documents.</li>
          <li><strong>Protect &amp; Unlock PDF</strong>: Secure files with passwords and permissions, or remove restrictions.</li>
          <li><strong>Organize &amp; Clean</strong>: Rotate, delete, crop, flip, deskew, and bates number pages.</li>
          <li><strong>Batch Rename PDF</strong>: Rename multiple PDF files with prefixes, suffixes, and sequential numbering.</li>
        </ul>
        <p>All operations are 100% private. Files never leave your local device.</p>
      </div>
    </noscript>

    <script id="toolazon-app-script"${needsFirebaseCdn ? ' type="module"' : ''}>
${finalHtmlJs}
    </script>
  </body>
</html>
`;

// Write to blogger-template.xml
const targetXml = path.join(rootDir, 'blogger-template.xml');
fs.writeFileSync(targetXml, bloggerXml, 'utf8');

// Also save to public/ directory so the app itself can provide a download link
const publicDir = path.join(rootDir, 'public');
if (!fs.existsSync(publicDir)) {
  fs.mkdirSync(publicDir, { recursive: true });
}
fs.writeFileSync(path.join(publicDir, 'toolazon-blogger-theme.xml'), bloggerXml, 'utf8');
fs.writeFileSync(path.join(publicDir, 'toolazon-standalone.html'), standaloneHtml, 'utf8');
fs.writeFileSync(path.join(rootDir, 'toolazon-standalone.html'), standaloneHtml, 'utf8');
fs.writeFileSync(path.join(publicDir, 'toolazon-blogger.html'), standaloneHtml, 'utf8');
fs.writeFileSync(path.join(rootDir, 'toolazon-blogger.html'), standaloneHtml, 'utf8');

// Generate sitemap.xml synced with all tool views from utils/toolSeo.ts
try {
  const toolSeoPath = path.join(rootDir, 'utils', 'toolSeo.ts');
  if (fs.existsSync(toolSeoPath)) {
    const toolSeoSrc = fs.readFileSync(toolSeoPath, 'utf8');
    const mapSectionMatch = toolSeoSrc.match(/export const VIEW_SEO_MAP[\s\S]*?\n\};\n/);
    if (mapSectionMatch) {
      const slugMatches = [...mapSectionMatch[0].matchAll(/view:\s*'([a-z0-9-]+)'/g)].map((m) => m[1]);
      const uniqueSlugs = Array.from(new Set(slugMatches));
      const today = new Date().toISOString().slice(0, 10);
      const infoSlugs = new Set(['about', 'contact', 'privacy', 'terms', 'cookies', 'disclaimer']);
      const baseBloggerOrigin = 'https://toolazon.blogspot.com';
      const urlEntries = uniqueSlugs.map((slug) => {
        const loc = slug === 'home' ? `${baseBloggerOrigin}/` : `${baseBloggerOrigin}/?tool=${encodeURIComponent(slug)}`;
        const isHome = slug === 'home';
        const isInfo = infoSlugs.has(slug);
        const isGuide = slug === 'guides';
        const freq = isHome ? 'daily' : (isInfo && !isGuide) ? 'monthly' : 'weekly';
        const prio = isHome ? '1.0' : isGuide ? '0.8' : isInfo ? '0.6' : '0.9';
        return `  <url>\n    <loc>${loc}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>${freq}</changefreq>\n    <priority>${prio}</priority>\n  </url>`;
      });
      const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urlEntries.join('\n')}\n</urlset>\n`;
      fs.writeFileSync(path.join(publicDir, 'sitemap.xml'), sitemapXml, 'utf8');
      if (fs.existsSync(distDir)) {
        fs.writeFileSync(path.join(distDir, 'sitemap.xml'), sitemapXml, 'utf8');
      }
    }
  }
} catch (sitemapErr) {
  console.warn('Skipped static sitemap.xml generation:', sitemapErr);
}

if (fs.existsSync(distDir)) {
  fs.writeFileSync(path.join(distDir, 'toolazon-blogger-theme.xml'), bloggerXml, 'utf8');
  fs.writeFileSync(path.join(distDir, 'toolazon-standalone.html'), standaloneHtml, 'utf8');
  fs.writeFileSync(path.join(distDir, 'toolazon-blogger.html'), standaloneHtml, 'utf8');
}

// Also ensure dist/index.html (served when running NODE_ENV=production node server.ts)
// loads external PDF & Firebase CDN globals before executing ./assets/index.js
const distHtmlPath = path.join(distDir, 'index.html');
if (fs.existsSync(distHtmlPath)) {
  let distHtml = fs.readFileSync(distHtmlPath, 'utf8');
  const cdnScriptBlock = `
    <script>
      window.__tzHadSetImmediate = typeof window.setImmediate === 'function';
      window.process = window.process || { env: { NODE_ENV: 'production' } };
    </script>
    <script defer src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"></script>
    <script defer src="https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js"></script>
    <script defer src="https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js"></script>
    <script defer src="https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js"></script>
    <script defer src="https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js"></script>
    <script defer src="https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js"></script>
    <script defer src="https://cdn.jsdelivr.net/npm/tesseract.js@5.0.5/dist/tesseract.min.js"></script>
    <script>
      document.addEventListener('DOMContentLoaded', function () {
        if (!window.__tzHadSetImmediate && typeof window.setImmediate === 'function') {
          try { delete window.setImmediate; } catch (e) { window.setImmediate = undefined; }
          try { delete window.clearImmediate; } catch (e) { window.clearImmediate = undefined; }
        }
        if (window.pdfjsLib && window.pdfjsLib.GlobalWorkerOptions) {
          window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
        }
      });
    </script>`;
  if (!distHtml.includes('pdf-lib')) {
    const entryScriptRegex = /<script[^>]*src="\.\/assets\/index\.js"[^>]*><\/script>/i;
    if (entryScriptRegex.test(distHtml)) {
      distHtml = distHtml.replace(entryScriptRegex, (match) => `${cdnScriptBlock}\n    ${match}`);
    } else {
      distHtml = distHtml.replace('</head>', `${cdnScriptBlock}\n  </head>`);
    }
  }
  if (needsFirebaseCdn) {
    distHtml = distHtml.replace(
      /<script[^>]*src="\.\/assets\/index\.js"[^>]*><\/script>/i,
      `<script type="module">
        import * as _ToolazonFbApp from 'https://www.gstatic.com/firebasejs/13.3.0/firebase-app.js';
        import * as _ToolazonFbAuth from 'https://www.gstatic.com/firebasejs/13.3.0/firebase-auth.js';
        import * as _ToolazonFbFirestore from 'https://www.gstatic.com/firebasejs/13.3.0/firebase-firestore.js';
        window.ToolazonFirebaseApp = _ToolazonFbApp;
        window.ToolazonFirebaseAuth = _ToolazonFbAuth;
        window.ToolazonFirebaseFirestore = _ToolazonFbFirestore;
        await import('./assets/index.js');
      </script>`
    );
  }
  fs.writeFileSync(distHtmlPath, distHtml, 'utf8');
}

const xmlByteSize = Buffer.byteLength(bloggerXml, 'utf8');
const htmlByteSize = Buffer.byteLength(standaloneHtml, 'utf8');
const maxAllowed = 2000000;
console.log('Successfully generated blogger-template.xml: ' + xmlByteSize + ' bytes (' + (xmlByteSize / 1024 / 1024).toFixed(2) + ' MB)');
console.log('Blogger 2,000,000 byte limit check: ' + (xmlByteSize <= maxAllowed ? 'PASSED! (Under limit by ' + (maxAllowed - xmlByteSize) + ' bytes)' : 'FAILED: Exceeds limit'));
console.log('Successfully generated toolazon-blogger.html / toolazon-standalone.html: ' + htmlByteSize + ' bytes (' + (htmlByteSize / 1024 / 1024).toFixed(2) + ' MB)');

