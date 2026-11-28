import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import JavaScriptObfuscator from 'javascript-obfuscator';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const distDir = path.join(rootDir, 'dist');
const jsFile = path.join(distDir, 'assets', 'index.js');
const cssFile = path.join(distDir, 'assets', 'index.css');

if (!fs.existsSync(jsFile)) {
  console.error('dist/assets/index.js does not exist. Please run npm run build first.');
  process.exit(1);
}

let jsContent = fs.readFileSync(jsFile, 'utf8');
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
// Transform safely in JS:
// - string literal "]]>" -> "\x5D\x5D\x3E"
// - comparisons/indexing "arr[i]]>x" -> "arr[i]] > x"
// - bitshifts "arr[i]]>>x" -> "arr[i]] >> x"
const makeJsSafeForXml = (code) => {
  let safe = escapeXmlControlChars(code);
  safe = safe.replace(/"\]\]>"/g, '"\\x5D\\x5D\\x3E"');
  safe = safe.replace(/'\]\]>'/g, "'\\x5D\\x5D\\x3E'");
  safe = safe.replace(/\/\]\]\>/g, '/\\]\\]\\x3e/');
  safe = safe.replace(/\]\]>/g, ']] >');
  return safe;
};

const safeJsContent = makeJsSafeForXml(jsContent);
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
  // Ensure external library globals are safely initialized
  window.pdfjsLib = window.pdfjsLib || window.pdfjs || {};
  window.PDFLib = window.PDFLib || {};
  window.JSZip = window.JSZip || {};
  window.Tesseract = window.Tesseract || {};
  window.XLSX = window.XLSX || {};
  window.jspdf = window.jspdf || {};
  window.html2canvas = window.html2canvas || {};
  if (window.pdfjsLib && window.pdfjsLib.GlobalWorkerOptions && !window.pdfjsLib.GlobalWorkerOptions.workerSrc) {
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  }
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

// --- Toolazon Copyright, Domain Lock (toolazon.blogspot.*), & Anti-Tamper Protection ---
const runtimeToken = 'TZ_' + crypto.randomBytes(10).toString('hex');

const innerGateRaw = `
window.__tz_gate_fn = function() {
  try {
    var w = window, d = document;
    var h = (w.location && w.location.hostname ? String(w.location.hostname) : '').toLowerCase();
    var okHost = /^([a-z0-9-]+\\.)?toolazon\\.blogspot(\\.[a-z]{2,3}){1,2}$/i.test(h) ||
      h === 'www.blogger.com' || h === 'draft.blogger.com' || h === 'blogger.com' ||
      (/\\.googleusercontent\\.com$/i.test(h) && /blogger\\.com|toolazon\\.blogspot/i.test(d.referrer || ''));
    var mA = d.querySelector('meta[name="author"]');
    var mC = d.querySelector('meta[name="copyright"]');
    var okMeta = !!(mA && /toolazon/i.test(mA.content || '') && mC && /toolazon/i.test(mC.content || ''));
    if (!okHost || !okMeta) return false;
    var tok = w.__TZ_AUTH__;
    if (!tok || typeof tok !== 'string' || tok !== '${runtimeToken}') return false;
    return true;
  } catch (e) {
    return false;
  }
};
`;

const obfuscateGuard = (src) => {
  const result = JavaScriptObfuscator.obfuscate(src, {
    compact: true,
    controlFlowFlattening: true,
    controlFlowFlatteningThreshold: 0.75,
    deadCodeInjection: false,
    disableConsoleOutput: false,
    identifierNamesGenerator: 'hexadecimal',
    renameGlobals: false,
    selfDefending: true,
    splitStrings: true,
    splitStringsChunkLength: 6,
    stringArray: true,
    stringArrayEncoding: ['rc4'],
    stringArrayIndexShift: true,
    stringArrayRotate: true,
    stringArrayShuffle: true,
    stringArrayWrappersCount: 2,
    stringArrayWrappersType: 'function',
    stringArrayThreshold: 1,
    transformObjectKeys: true,
    unicodeEscapeSequence: false
  });
  return makeJsSafeForXml(result.getObfuscatedCode());
};

const obfuscatedInnerGate = obfuscateGuard(innerGateRaw);

const guardedCoreJs = makeJsSafeForXml(
`(function(){${obfuscatedInnerGate}if(!window.__tz_gate_fn||!window.__tz_gate_fn()){var _r=document.getElementById('root');if(_r&&!_r.dataset.tzLocked){_r.dataset.tzLocked='1';_r.innerHTML='<div style="display:flex;justify-content:center;align-items:center;min-height:100vh;padding:24px;background:#f8fafc;font-family:Inter,system-ui,sans-serif;"><div style="max-width:480px;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;padding:32px;text-align:center;box-shadow:0 12px 32px rgba(15,23,42,0.08);"><h2 style="margin:0 0 10px;font-size:20px;font-weight:700;color:#0f172a;">Copyright Protected</h2><p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#475569;">This Toolazon web application is protected by copyright and licensed exclusively for toolazon.blogspot.com.</p><a href="https://toolazon.blogspot.com/" style="display:inline-block;padding:10px 20px;border-radius:10px;background:#9333ea;color:#ffffff;font-size:14px;font-weight:600;text-decoration:none;">Visit Official Toolazon Site</a></div></div>';}return;}try{delete window.__tz_gate_fn;delete window.__TZ_AUTH__;}catch(_e){}\n${safeJsContent}\n})();`
);

const computeCoreDigests = (str) => {
  const norm = str.replace(/\s+/g, '');
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < norm.length; i++) {
    const c = norm.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 = (h2 + ((c << 5) ^ (c >>> 3)) + (i & 255)) >>> 0;
    h2 = Math.imul(h2 ^ (h1 >>> 16), 0x85ebca6b) >>> 0;
  }
  return {
    h1: h1.toString(16).padStart(8, '0'),
    h2: h2.toString(16).padStart(8, '0')
  };
};

const { h1: coreDigest1, h2: coreDigest2 } = computeCoreDigests(guardedCoreJs);

const outerGuardRaw = `
(function() {
  var w = window, d = document;
  var lockTriggered = false;
  var lockNoticeHtml = '<div style="display:flex;justify-content:center;align-items:center;min-height:100vh;padding:24px;background:#f8fafc;font-family:Inter,system-ui,sans-serif;"><div style="max-width:480px;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;padding:32px;text-align:center;box-shadow:0 12px 32px rgba(15,23,42,0.08);"><div style="width:48px;height:48px;margin:0 auto 14px;border-radius:12px;background:#faf5ff;color:#9333ea;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:20px;">T</div><h2 style="margin:0 0 10px;font-size:20px;font-weight:700;color:#0f172a;">Unauthorized Copy Detected</h2><p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#475569;">This source code is copyright protected by <strong>Toolazon</strong> and authorized exclusively to operate on <strong>toolazon.blogspot.com</strong>. Editing or cloning is not permitted.</p><a href="https://toolazon.blogspot.com/" style="display:inline-block;padding:10px 20px;border-radius:10px;background:#9333ea;color:#ffffff;font-size:14px;font-weight:600;text-decoration:none;">Open Official Toolazon</a></div></div>';

  function neutralizeApis() {
    var libs = ['PDFLib', 'pdfjsLib', 'JSZip', 'XLSX', 'jspdf', 'html2canvas', 'Tesseract'];
    for (var i = 0; i < libs.length; i++) {
      try {
        Object.defineProperty(w, libs[i], {
          value: Object.freeze({}),
          writable: false,
          configurable: false
        });
      } catch (e) {
        try { w[libs[i]] = {}; } catch (err) {}
      }
    }
  }

  function lockDown() {
    if (lockTriggered) return;
    lockTriggered = true;
    try { w.__TZ_LOCKED__ = true; } catch (e) {}
    try { delete w.__TZ_AUTH__; } catch (e) {}
    neutralizeApis();
    var applyLockUi = function() {
      var r = d.getElementById('root');
      if (r) {
        r.dataset.tzLocked = '1';
        r.innerHTML = lockNoticeHtml;
      }
    };
    applyLockUi();
    if (d.readyState === 'loading') {
      d.addEventListener('DOMContentLoaded', applyLockUi);
    }
    setTimeout(applyLockUi, 120);
  }

  function isHostAllowed() {
    try {
      var h = (w.location && w.location.hostname ? String(w.location.hostname) : '').toLowerCase();
      if (!h) return false;
      if (/^([a-z0-9-]+\\.)?toolazon\\.blogspot(\\.[a-z]{2,3}){1,2}$/i.test(h)) return true;
      if (h === 'www.blogger.com' || h === 'draft.blogger.com' || h === 'blogger.com') return true;
      if (/\\.googleusercontent\\.com$/i.test(h) && /blogger\\.com|toolazon\\.blogspot/i.test(d.referrer || '')) return true;
      return false;
    } catch (e) {
      return false;
    }
  }

  function isMetaIntact() {
    try {
      var mAuthor = d.querySelector('meta[name="author"]');
      var mCopy = d.querySelector('meta[name="copyright"]');
      if (!mAuthor || !/toolazon/i.test(mAuthor.content || '')) return false;
      if (!mCopy || !/toolazon/i.test(mCopy.content || '') || !/toolazon\\.blogspot\\.com/i.test(mCopy.content || '')) return false;
      return true;
    } catch (e) {
      return false;
    }
  }

  function isPayloadIntact() {
    try {
      var el = d.getElementById('toolazon-app-script');
      if (!el) return false;
      var txt = el.textContent || el.innerHTML || '';
      var sIdx = txt.indexOf('/*__TZ_P_START__*/');
      var eIdx = txt.lastIndexOf('/*__TZ_P_END__*/');
      if (sIdx === -1 || eIdx === -1 || eIdx <= sIdx) return false;
      var payload = txt.slice(sIdx + 18, eIdx).replace(/\\s+/g, '');
      var a = 0x811c9dc5, b = 0x9e3779b9;
      for (var i = 0; i < payload.length; i++) {
        var c = payload.charCodeAt(i);
        a ^= c;
        a = Math.imul(a, 0x01000193) >>> 0;
        b = (b + ((c << 5) ^ (c >>> 3)) + (i & 255)) >>> 0;
        b = Math.imul(b ^ (a >>> 16), 0x85ebca6b) >>> 0;
      }
      return (a.toString(16).padStart(8, '0') === '${coreDigest1}') &&
             (b.toString(16).padStart(8, '0') === '${coreDigest2}');
    } catch (e) {
      return false;
    }
  }

  if (!isHostAllowed() || !isMetaIntact() || !isPayloadIntact()) {
    lockDown();
    return;
  }

  try {
    w.__TZ_AUTH__ = '${runtimeToken}';
  } catch (e) {
    lockDown();
    return;
  }

  function checkFooterIntegrity() {
    if (lockTriggered) return;
    if (!isHostAllowed() || !isMetaIntact()) {
      lockDown();
      return;
    }
    var footer = d.querySelector('footer');
    if (footer) {
      var fTxt = footer.textContent || '';
      if (!/toolazon/i.test(fTxt) || fTxt.indexOf('2013') === -1) {
        lockDown();
      }
    }
  }

  if (typeof MutationObserver !== 'undefined') {
    var attachObserver = function() {
      var rootEl = d.getElementById('root');
      if (!rootEl) return;
      var obs = new MutationObserver(function() {
        checkFooterIntegrity();
      });
      obs.observe(rootEl, { childList: true, subtree: true, characterData: true });
    };
    if (d.readyState === 'loading') {
      d.addEventListener('DOMContentLoaded', attachObserver);
    } else {
      attachObserver();
    }
  }
  setInterval(checkFooterIntegrity, 3000);
})();
`;

const obfuscatedOuterGuard = obfuscateGuard(outerGuardRaw);

const finalJs =
  (firebaseCdnModuleHeader ? firebaseCdnModuleHeader + '\n' : '') +
  domPolyfill +
  '\n' +
  obfuscatedOuterGuard +
  '\n/*__TZ_P_START__*/' +
  guardedCoreJs +
  '/*__TZ_P_END__*/';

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
      "Extract embedded PDF images, invert colors for dark mode, generate barcodes, and count words"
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
], null, 2);

const bloggerXml = `<?xml version="1.0" encoding="UTF-8" ?>
<!DOCTYPE html>
<!-- Toolazon PDF Tools - Copyright (c) 2013-2026 Toolazon (https://toolazon.blogspot.com/). All Rights Reserved. Unauthorized copying, editing, or redistribution is prohibited. -->
<html b:version='2' class='v2' expr:dir='data:blog.languageDirection' xmlns='http://www.w3.org/1999/xhtml' xmlns:b='http://www.google.com/2005/gml/b' xmlns:data='http://www.google.com/2005/gml/data' xmlns:expr='http://www.google.com/2005/gml/expr'>
  <head>
    <meta content='width=device-width, initial-scale=1, maximum-scale=1' name='viewport'/>
    <meta content='text/html; charset=UTF-8' http-equiv='Content-Type'/>
    <title><data:blog.pageTitle/></title>

    <!-- Google Search Console Verification -->
    <meta content='YOUR_GOOGLE_SEARCH_CONSOLE_VERIFICATION_CODE' name='google-site-verification'/>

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
    
    <!-- Google Fonts -->
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&amp;display=swap" rel="stylesheet" />

    <!-- Core PDF & Converter Libraries via Fast Global CDNs (Keeps theme size well under Blogger's 2MB limit) -->
    <script src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"></script>
    <script src="https://unpkg.com/pdf-lib@1.17.1/dist/pdf-lib.min.js"></script>
    <script src="https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js"></script>
    <script src="https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js"></script>
    <script src="https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js"></script>
    <script src="https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js"></script>
    <script src="https://cdn.jsdelivr.net/npm/tesseract.js@5.0.5/dist/tesseract.min.js"></script>

    <!-- Tailwind CSS (CDN for responsive UI & utilities) -->
    <script src="https://cdn.tailwindcss.com"></script>
    <script>
    //<![CDATA[
      window.tailwind = window.tailwind || {};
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
    //]]>
    </script>

    <!-- Blogger Skin & Styles -->
    <b:skin><![CDATA[
      /* BLOGGER RESET & FULLSCREEN CANVAS */
      html, body {
        margin: 0;
        padding: 0;
        min-height: 100vh;
        font-family: 'Inter', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        background-color: #f7f9fc;
        color: #1e293b;
      }
      html.dark, html.dark body {
        background-color: #080d1a;
        color: #f8fafc;
      }
      .app-canvas {
        background-color: #f7f9fc;
        background-image:
          radial-gradient(ellipse 85% 440px at 50% -40px, color-mix(in srgb, var(--brand-100, #f3e8ff) 58%, transparent), transparent 72%),
          radial-gradient(circle 520px at 10% 24%, rgba(224, 242, 254, 0.45), transparent 70%),
          radial-gradient(circle 520px at 90% 78%, color-mix(in srgb, var(--brand-50, #faf5ff) 70%, transparent), transparent 70%);
      }
      html.dark .app-canvas {
        background-color: #080d1a;
        background-image:
          radial-gradient(ellipse 85% 440px at 50% -40px, color-mix(in srgb, var(--brand-950, #2e1065) 85%, transparent), transparent 72%),
          radial-gradient(circle 540px at 12% 26%, rgba(30, 58, 138, 0.16), transparent 72%),
          radial-gradient(circle 540px at 88% 78%, color-mix(in srgb, var(--brand-900, #3b0764) 22%, transparent), transparent 72%);
      }
      .hero-warm-bg {
        background-color: #fffaf0;
        background-image:
          radial-gradient(ellipse 80% 380px at 18% 12%, rgba(254, 240, 138, 0.58), transparent 65%),
          radial-gradient(ellipse 75% 360px at 84% 18%, rgba(254, 215, 170, 0.58), transparent 65%),
          linear-gradient(180deg, #fffdf5 0%, #fff7e0 55%, #ffedd5 100%);
      }
      html.dark .hero-warm-bg {
        background-color: #111625;
        background-image:
          radial-gradient(ellipse 80% 380px at 18% 12%, rgba(245, 158, 11, 0.14), transparent 65%),
          radial-gradient(ellipse 75% 360px at 84% 18%, rgba(249, 115, 22, 0.12), transparent 65%),
          linear-gradient(180deg, #0f172a 0%, #161b2e 55%, #1c1927 100%);
      }
      .hero-dots {
        background-image: radial-gradient(circle, rgba(161, 115, 58, 0.36) 1.5px, transparent 1.5px);
        background-size: 22px 22px;
        background-position: center top;
        -webkit-mask-image: linear-gradient(to bottom, rgba(0, 0, 0, 1) 0%, rgba(0, 0, 0, 0.94) 76%, rgba(0, 0, 0, 0) 100%);
        mask-image: linear-gradient(to bottom, rgba(0, 0, 0, 1) 0%, rgba(0, 0, 0, 0.94) 76%, rgba(0, 0, 0, 0) 100%);
      }
      html.dark .hero-dots {
        background-image: radial-gradient(circle, rgba(253, 230, 138, 0.3) 1.5px, transparent 1.5px);
        background-size: 22px 22px;
        background-position: center top;
      }
      #navbar-iframe { display: none !important; }
      .section, .widget { margin: 0; padding: 0; }
      
      /* Wavy bottom decoration */
      .wavy-bottom {
        position: relative;
        overflow: hidden;
      }
      .wavy-bottom::after {
        content: "";
        position: absolute;
        bottom: -20px;
        left: 0;
        width: 100%;
        height: 50px;
        background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1440 320'%3E%3Cpath fill='%23ffffff' fill-opacity='1' d='M0,224L60,213.3C120,203,240,181,360,186.7C480,192,600,224,720,218.7C840,213,960,171,1080,160C1200,149,1320,171,1380,181.3L1440,192L1440,320L1380,320C1320,320,1200,320,1080,320C960,320,840,320,720,320C600,320,480,320,360,320C240,320,120,320,60,320L0,320Z'%3E%3C/path%3E%3C/svg%3E");
        background-size: cover;
        background-repeat: no-repeat;
      }

      /* Custom scrollbars */
      ::-webkit-scrollbar {
        width: 8px;
        height: 8px;
      }
      ::-webkit-scrollbar-track {
        background: #f1f5f9;
      }
      ::-webkit-scrollbar-thumb {
        background: #cbd5e1;
        border-radius: 4px;
      }
      ::-webkit-scrollbar-thumb:hover {
        background: #94a3b8;
      }

      /* Native color picker custom styling */
      input[type="color"] {
        -webkit-appearance: none;
        border: none;
        width: 24px;
        height: 24px;
        padding: 0;
        overflow: hidden;
        border-radius: 50%;
        cursor: pointer;
      }
      input[type="color"]::-webkit-color-swatch-wrapper {
        padding: 0;
      }
      input[type="color"]::-webkit-color-swatch {
        border: none;
        border-radius: 50%;
        border: 1px solid #e2e8f0;
      }

      /* AdSense Container Helper */
      .toolazon-ad-slot {
        display: block;
        margin: 20px auto;
        text-align: center;
        max-width: 100%;
        overflow: hidden;
      }

      /* Brand T swirl zoom-in on hover, swirl zoom-out on hover out */
      .toolazon-brand-t {
        display: inline-block;
        transform-origin: center center;
        transform: scale(1) rotate(0deg);
        will-change: transform;
        transition: transform 0.6s cubic-bezier(0.22, 1, 0.36, 1);
      }
      .group:hover .toolazon-brand-t {
        transform: scale(1.7) rotate(360deg);
      }
      @keyframes toolazonFooterLightSweep {
        0% { transform: translate3d(-220%, 0, 0); }
        85%, 100% { transform: translate3d(380%, 0, 0); }
      }
      .toolazon-footer-light-track {
        position: absolute;
        top: -15%;
        bottom: -15%;
        left: 0;
        width: 38%;
        pointer-events: none;
        will-change: transform;
        animation: toolazonFooterLightSweep 8s cubic-bezier(0.37, 0, 0.63, 1) infinite;
      }
      .toolazon-footer-light-beam {
        width: 100%;
        height: 100%;
        transform: skewX(-45deg);
        background: linear-gradient(
          90deg,
          transparent 0%,
          color-mix(in srgb, var(--brand-400, #a855f7) 10%, rgba(255, 255, 255, 0.22)) 24%,
          color-mix(in srgb, var(--brand-300, #d8b4fe) 26%, rgba(255, 255, 255, 0.88)) 50%,
          color-mix(in srgb, var(--brand-400, #a855f7) 10%, rgba(255, 255, 255, 0.22)) 76%,
          transparent 100%
        );
      }
      html.dark .toolazon-footer-light-beam {
        background: linear-gradient(
          90deg,
          transparent 0%,
          color-mix(in srgb, var(--brand-500, #9333ea) 12%, rgba(255, 255, 255, 0.03)) 24%,
          color-mix(in srgb, var(--brand-400, #c084fc) 24%, rgba(255, 255, 255, 0.16)) 50%,
          color-mix(in srgb, var(--brand-500, #9333ea) 12%, rgba(255, 255, 255, 0.03)) 76%,
          transparent 100%
        );
      }
      @keyframes toolazonLoaderSheetLeft {
        0%, 100% { transform: translate3d(-54px, 6px, 0) rotate(-12deg) scale(0.92); opacity: 0.72; }
        50% { transform: translate3d(-34px, -2px, 0) rotate(-6deg) scale(0.97); opacity: 0.96; }
      }
      @keyframes toolazonLoaderSheetRight {
        0%, 100% { transform: translate3d(54px, 8px, 0) rotate(12deg) scale(0.92); opacity: 0.72; }
        50% { transform: translate3d(34px, -2px, 0) rotate(6deg) scale(0.97); opacity: 0.96; }
      }
      @keyframes toolazonLoaderSheetCenter {
        0%, 100% { transform: translate3d(0, 0, 0) scale(1); }
        50% { transform: translate3d(0, -4px, 0) scale(1.02); }
      }
      @keyframes toolazonLoaderScan {
        0% { transform: translate3d(0, -40px, 0); opacity: 0; }
        15%, 85% { opacity: 0.95; }
        100% { transform: translate3d(0, 160px, 0); opacity: 0; }
      }
      @keyframes toolazonLoaderSignatureDraw {
        0%, 10% { stroke-dasharray: 120; stroke-dashoffset: 120; }
        55%, 85% { stroke-dasharray: 120; stroke-dashoffset: 0; }
        100% { stroke-dasharray: 120; stroke-dashoffset: 120; }
      }
      .toolazon-loader-sheet-left { will-change: transform, opacity; animation: toolazonLoaderSheetLeft 2.4s cubic-bezier(0.37, 0, 0.63, 1) infinite; }
      .toolazon-loader-sheet-right { will-change: transform, opacity; animation: toolazonLoaderSheetRight 2.4s cubic-bezier(0.37, 0, 0.63, 1) infinite; }
      .toolazon-loader-sheet-center { will-change: transform; animation: toolazonLoaderSheetCenter 2.4s cubic-bezier(0.37, 0, 0.63, 1) infinite; }
      .toolazon-loader-scan-beam { top: 0; will-change: transform, opacity; animation: toolazonLoaderScan 2.1s cubic-bezier(0.4, 0, 0.2, 1) infinite; }
      .toolazon-loader-signature-path { stroke-dasharray: 120; animation: toolazonLoaderSignatureDraw 2.5s ease-in-out infinite; }
      @media (prefers-reduced-motion: reduce) {
        .toolazon-footer-light-track {
          animation: none;
          opacity: 0.35;
          transform: translate3d(70%, 0, 0);
        }
        .toolazon-loader-sheet-left { animation: none; transform: translate3d(-44px, 4px, 0) rotate(-9deg) scale(0.95); opacity: 0.9; }
        .toolazon-loader-sheet-right { animation: none; transform: translate3d(44px, 4px, 0) rotate(9deg) scale(0.95); opacity: 0.9; }
        .toolazon-loader-sheet-center, .toolazon-loader-scan-beam, .toolazon-loader-signature-path { animation: none; }
        .toolazon-loader-scan-beam { opacity: 0.35; transform: translate3d(0, 65px, 0); }
        .toolazon-loader-signature-path { stroke-dashoffset: 0; }
      }

      ${safeCssContent}
    ]]></b:skin>
  </head>

  <body>
    <!-- Blogger Section (Required for valid Blogger Theme save, hidden) -->
    <b:section id='main' showaddelement='no'>
      <b:widget id='Blog1' locked='true' title='Blog Posts' type='Blog' visible='false'/>
    </b:section>

    <!-- REACT ROOT MOUNT POINT -->
    <div id="root">
      <div style="display:flex; justify-content:center; align-items:center; min-height:100vh; padding:20px; background:#f7f9fc;">
        <div class="toolazon-loader-sheet-center" style="width:88px; height:112px; border-radius:14px; background:#ffffff; border:1px solid #e2e8f0; box-shadow:0 18px 36px rgba(15,23,42,0.1); padding:12px; display:flex; flex-direction:column; justify-content:space-between; position:relative; overflow:hidden;">
          <span style="align-self:flex-start; width:22px; height:8px; border-radius:3px; background:#9333ea;"></span>
          <div style="display:flex; flex-direction:column; gap:6px;">
            <span style="display:block; height:5px; width:100%; border-radius:3px; background:#e2e8f0;"></span>
            <span style="display:block; height:5px; width:82%; border-radius:3px; background:#e2e8f0;"></span>
            <span style="display:block; height:5px; width:64%; border-radius:3px; background:#e2e8f0;"></span>
          </div>
          <span style="display:block; height:2px; width:100%; border-radius:2px; background:#9333ea;"></span>
        </div>
      </div>
    </div>

    <!-- Crawler Fallback for Search Engine Bots without JS execution -->
    <noscript>
      <div style="max-width:800px; margin:40px auto; padding:20px; font-family:sans-serif; line-height:1.6; color:#334155;">
        <h1>Toolazon - Free Online PDF Tools Suite</h1>
        <p>Toolazon is a comprehensive, client-side PDF tool suite designed to manipulate and convert documents safely and privately inside your web browser.</p>
        <h2>Available PDF Utilities:</h2>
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
    <script id="toolazon-app-script" type="module">
    //<![CDATA[
${finalJs}
    //]]>
    </script>
  </body>
</html>
`;

// Also generate standalone HTML with complete SEO, AdSense, and Google Search Console tags
const standaloneHtml = `<!DOCTYPE html>
<!-- Toolazon PDF Tools - Copyright (c) 2013-2026 Toolazon (https://toolazon.blogspot.com/). All Rights Reserved. Unauthorized copying, editing, or redistribution is prohibited. -->
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Toolazon – Free All-In-One Online PDF Tools &amp; Editor</title>

    <!-- Google Search Console Verification (Replace YOUR_GOOGLE_SEARCH_CONSOLE_VERIFICATION_CODE or pass ?gsc=CODE in URL) -->
    <meta name="google-site-verification" content="YOUR_GOOGLE_SEARCH_CONSOLE_VERIFICATION_CODE" />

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

    <!-- Google Fonts -->
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap" rel="stylesheet" />
    
    <!-- Core PDF & Converter Libraries via Fast Global CDNs -->
    <script src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"></script>
    <script src="https://unpkg.com/pdf-lib@1.17.1/dist/pdf-lib.min.js"></script>
    <script src="https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js"></script>
    <script src="https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js"></script>
    <script src="https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js"></script>
    <script src="https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js"></script>
    <script src="https://cdn.jsdelivr.net/npm/tesseract.js@5.0.5/dist/tesseract.min.js"></script>

    <!-- Tailwind CSS (CDN for responsive UI & utilities) -->
    <script src="https://cdn.tailwindcss.com"></script>
    <script>
      window.tailwind = window.tailwind || {};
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
    </script>
    <style>
      body { margin: 0; padding: 0; font-family: 'Inter', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #f7f9fc; color: #1e293b; }
      html.dark body { background: #080d1a; color: #f8fafc; }
      .app-canvas {
        background-color: #f7f9fc;
        background-image:
          radial-gradient(ellipse 85% 440px at 50% -40px, color-mix(in srgb, var(--brand-100, #f3e8ff) 58%, transparent), transparent 72%),
          radial-gradient(circle 520px at 10% 24%, rgba(224, 242, 254, 0.45), transparent 70%),
          radial-gradient(circle 520px at 90% 78%, color-mix(in srgb, var(--brand-50, #faf5ff) 70%, transparent), transparent 70%);
      }
      html.dark .app-canvas {
        background-color: #080d1a;
        background-image:
          radial-gradient(ellipse 85% 440px at 50% -40px, color-mix(in srgb, var(--brand-950, #2e1065) 85%, transparent), transparent 72%),
          radial-gradient(circle 540px at 12% 26%, rgba(30, 58, 138, 0.16), transparent 72%),
          radial-gradient(circle 540px at 88% 78%, color-mix(in srgb, var(--brand-900, #3b0764) 22%, transparent), transparent 72%);
      }
      .hero-warm-bg {
        background-color: #fffaf0;
        background-image:
          radial-gradient(ellipse 80% 380px at 18% 12%, rgba(254, 240, 138, 0.58), transparent 65%),
          radial-gradient(ellipse 75% 360px at 84% 18%, rgba(254, 215, 170, 0.58), transparent 65%),
          linear-gradient(180deg, #fffdf5 0%, #fff7e0 55%, #ffedd5 100%);
      }
      html.dark .hero-warm-bg {
        background-color: #111625;
        background-image:
          radial-gradient(ellipse 80% 380px at 18% 12%, rgba(245, 158, 11, 0.14), transparent 65%),
          radial-gradient(ellipse 75% 360px at 84% 18%, rgba(249, 115, 22, 0.12), transparent 65%),
          linear-gradient(180deg, #0f172a 0%, #161b2e 55%, #1c1927 100%);
      }
      .hero-dots {
        background-image: radial-gradient(circle, rgba(161, 115, 58, 0.36) 1.5px, transparent 1.5px);
        background-size: 22px 22px;
        background-position: center top;
        -webkit-mask-image: linear-gradient(to bottom, rgba(0, 0, 0, 1) 0%, rgba(0, 0, 0, 0.94) 76%, rgba(0, 0, 0, 0) 100%);
        mask-image: linear-gradient(to bottom, rgba(0, 0, 0, 1) 0%, rgba(0, 0, 0, 0.94) 76%, rgba(0, 0, 0, 0) 100%);
      }
      html.dark .hero-dots {
        background-image: radial-gradient(circle, rgba(253, 230, 138, 0.3) 1.5px, transparent 1.5px);
        background-size: 22px 22px;
        background-position: center top;
      }
      .wavy-bottom { position: relative; overflow: hidden; }
      .wavy-bottom::after {
        content: ""; position: absolute; bottom: -20px; left: 0; width: 100%; height: 50px;
        background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1440 320'%3E%3Cpath fill='%23ffffff' fill-opacity='1' d='M0,224L60,213.3C120,203,240,181,360,186.7C480,192,600,224,720,218.7C840,213,960,171,1080,160C1200,149,1320,171,1380,181.3L1440,192L1440,320L1380,320C1320,320,1200,320,1080,320C960,320,840,320,720,320C600,320,480,320,360,320C240,320,120,320,60,320L0,320Z'%3E%3C/path%3E%3C/svg%3E");
        background-size: cover; background-repeat: no-repeat;
      }
      ::-webkit-scrollbar { width: 8px; height: 8px; }
      ::-webkit-scrollbar-track { background: #f1f5f9; }
      ::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 4px; }
      .toolazon-ad-slot {
        display: block;
        margin: 20px auto;
        text-align: center;
        max-width: 100%;
        overflow: hidden;
      }
      /* Brand T swirl zoom-in on hover, swirl zoom-out on hover out */
      .toolazon-brand-t {
        display: inline-block;
        transform-origin: center center;
        transform: scale(1) rotate(0deg);
        will-change: transform;
        transition: transform 0.6s cubic-bezier(0.22, 1, 0.36, 1);
      }
      .group:hover .toolazon-brand-t {
        transform: scale(1.7) rotate(360deg);
      }
      @keyframes toolazonFooterLightSweep {
        0% { transform: translate3d(-220%, 0, 0); }
        85%, 100% { transform: translate3d(380%, 0, 0); }
      }
      .toolazon-footer-light-track {
        position: absolute;
        top: -15%;
        bottom: -15%;
        left: 0;
        width: 38%;
        pointer-events: none;
        will-change: transform;
        animation: toolazonFooterLightSweep 8s cubic-bezier(0.37, 0, 0.63, 1) infinite;
      }
      .toolazon-footer-light-beam {
        width: 100%;
        height: 100%;
        transform: skewX(-45deg);
        background: linear-gradient(
          90deg,
          transparent 0%,
          color-mix(in srgb, var(--brand-400, #a855f7) 10%, rgba(255, 255, 255, 0.22)) 24%,
          color-mix(in srgb, var(--brand-300, #d8b4fe) 26%, rgba(255, 255, 255, 0.88)) 50%,
          color-mix(in srgb, var(--brand-400, #a855f7) 10%, rgba(255, 255, 255, 0.22)) 76%,
          transparent 100%
        );
      }
      html.dark .toolazon-footer-light-beam {
        background: linear-gradient(
          90deg,
          transparent 0%,
          color-mix(in srgb, var(--brand-500, #9333ea) 12%, rgba(255, 255, 255, 0.03)) 24%,
          color-mix(in srgb, var(--brand-400, #c084fc) 24%, rgba(255, 255, 255, 0.16)) 50%,
          color-mix(in srgb, var(--brand-500, #9333ea) 12%, rgba(255, 255, 255, 0.03)) 76%,
          transparent 100%
        );
      }
      @keyframes toolazonLoaderSheetLeft {
        0%, 100% { transform: translate3d(-54px, 6px, 0) rotate(-12deg) scale(0.92); opacity: 0.72; }
        50% { transform: translate3d(-34px, -2px, 0) rotate(-6deg) scale(0.97); opacity: 0.96; }
      }
      @keyframes toolazonLoaderSheetRight {
        0%, 100% { transform: translate3d(54px, 8px, 0) rotate(12deg) scale(0.92); opacity: 0.72; }
        50% { transform: translate3d(34px, -2px, 0) rotate(6deg) scale(0.97); opacity: 0.96; }
      }
      @keyframes toolazonLoaderSheetCenter {
        0%, 100% { transform: translate3d(0, 0, 0) scale(1); }
        50% { transform: translate3d(0, -4px, 0) scale(1.02); }
      }
      @keyframes toolazonLoaderScan {
        0% { transform: translate3d(0, -40px, 0); opacity: 0; }
        15%, 85% { opacity: 0.95; }
        100% { transform: translate3d(0, 160px, 0); opacity: 0; }
      }
      @keyframes toolazonLoaderSignatureDraw {
        0%, 10% { stroke-dasharray: 120; stroke-dashoffset: 120; }
        55%, 85% { stroke-dasharray: 120; stroke-dashoffset: 0; }
        100% { stroke-dasharray: 120; stroke-dashoffset: 120; }
      }
      .toolazon-loader-sheet-left { will-change: transform, opacity; animation: toolazonLoaderSheetLeft 2.4s cubic-bezier(0.37, 0, 0.63, 1) infinite; }
      .toolazon-loader-sheet-right { will-change: transform, opacity; animation: toolazonLoaderSheetRight 2.4s cubic-bezier(0.37, 0, 0.63, 1) infinite; }
      .toolazon-loader-sheet-center { will-change: transform; animation: toolazonLoaderSheetCenter 2.4s cubic-bezier(0.37, 0, 0.63, 1) infinite; }
      .toolazon-loader-scan-beam { top: 0; will-change: transform, opacity; animation: toolazonLoaderScan 2.1s cubic-bezier(0.4, 0, 0.2, 1) infinite; }
      .toolazon-loader-signature-path { stroke-dasharray: 120; animation: toolazonLoaderSignatureDraw 2.5s ease-in-out infinite; }
      @media (prefers-reduced-motion: reduce) {
        .toolazon-footer-light-track {
          animation: none;
          opacity: 0.35;
          transform: translate3d(70%, 0, 0);
        }
        .toolazon-loader-sheet-left { animation: none; transform: translate3d(-44px, 4px, 0) rotate(-9deg) scale(0.95); opacity: 0.9; }
        .toolazon-loader-sheet-right { animation: none; transform: translate3d(44px, 4px, 0) rotate(9deg) scale(0.95); opacity: 0.9; }
        .toolazon-loader-sheet-center, .toolazon-loader-scan-beam, .toolazon-loader-signature-path { animation: none; }
        .toolazon-loader-scan-beam { opacity: 0.35; transform: translate3d(0, 65px, 0); }
        .toolazon-loader-signature-path { stroke-dashoffset: 0; }
      }
      ${safeCssContent}
    </style>
  </head>
  <body>
    <!-- REACT ROOT MOUNT POINT -->
    <div id="root">
      <div style="display:flex; justify-content:center; align-items:center; min-height:100vh; padding:20px; background:#f7f9fc;">
        <div class="toolazon-loader-sheet-center" style="width:88px; height:112px; border-radius:14px; background:#ffffff; border:1px solid #e2e8f0; box-shadow:0 18px 36px rgba(15,23,42,0.1); padding:12px; display:flex; flex-direction:column; justify-content:space-between; position:relative; overflow:hidden;">
          <span style="align-self:flex-start; width:22px; height:8px; border-radius:3px; background:#9333ea;"></span>
          <div style="display:flex; flex-direction:column; gap:6px;">
            <span style="display:block; height:5px; width:100%; border-radius:3px; background:#e2e8f0;"></span>
            <span style="display:block; height:5px; width:82%; border-radius:3px; background:#e2e8f0;"></span>
            <span style="display:block; height:5px; width:64%; border-radius:3px; background:#e2e8f0;"></span>
          </div>
          <span style="display:block; height:2px; width:100%; border-radius:2px; background:#9333ea;"></span>
        </div>
      </div>
    </div>

    <!-- Crawler Fallback for Search Engine Bots without JS execution -->
    <noscript>
      <div style="max-width:800px; margin:40px auto; padding:20px; font-family:sans-serif; line-height:1.6; color:#334155;">
        <h1>Toolazon - Free Online PDF Tools Suite</h1>
        <p>Toolazon is a comprehensive, client-side PDF tool suite designed to manipulate and convert documents safely and privately inside your web browser.</p>
        <h2>Available PDF Utilities:</h2>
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

    <script id="toolazon-app-script" type="module">
${finalJs}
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
      const infoSlugs = new Set(['about', 'contact', 'privacy', 'terms', 'cookies']);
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
    <script src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"></script>
    <script src="https://unpkg.com/pdf-lib@1.17.1/dist/pdf-lib.min.js"></script>
    <script src="https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js"></script>
    <script src="https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js"></script>
    <script src="https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js"></script>
    <script src="https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js"></script>
    <script src="https://cdn.jsdelivr.net/npm/tesseract.js@5.0.5/dist/tesseract.min.js"></script>
    <script>
      window.process = window.process || { env: { NODE_ENV: 'production' } };
      if (window.pdfjsLib && window.pdfjsLib.GlobalWorkerOptions && !window.pdfjsLib.GlobalWorkerOptions.workerSrc) {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
      }
    </script>`;
  if (!distHtml.includes('pdf-lib@1.17.1')) {
    distHtml = distHtml.replace('</head>', `${cdnScriptBlock}\n  </head>`);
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

