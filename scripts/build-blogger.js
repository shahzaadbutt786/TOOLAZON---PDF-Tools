import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import JavaScriptObfuscator from 'javascript-obfuscator';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const distDir = path.join(rootDir, 'dist');
const bloggerBuildDir = path.join(rootDir, '.blogger-build');
const jsFile = fs.existsSync(path.join(bloggerBuildDir, 'assets', 'index.js'))
  ? path.join(bloggerBuildDir, 'assets', 'index.js')
  : path.join(distDir, 'assets', 'index.js');
const cssFile = fs.existsSync(path.join(bloggerBuildDir, 'assets', 'index.css'))
  ? path.join(bloggerBuildDir, 'assets', 'index.css')
  : path.join(distDir, 'assets', 'index.css');

if (!fs.existsSync(jsFile)) {
  console.error('Built assets/index.js does not exist in .blogger-build or dist. Please run npm run build first.');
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

const staticEditorialHtml = `
      <div style="max-width:960px; margin:0 auto; padding:24px 20px 64px; font-family:Inter, -apple-system, BlinkMacSystemFont, sans-serif; color:#1e293b; line-height:1.75; background:#f7f9fc;">
        <header style="padding-bottom:24px; border-bottom:1px solid #e2e8f0; margin-bottom:32px;">
          <div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:16px;">
            <a href="?tool=home" style="font-size:24px; font-weight:700; color:#0f172a; text-decoration:none;">Toolazon PDF Tools</a>
            <nav aria-label="Primary Navigation" style="display:flex; flex-wrap:wrap; gap:14px; font-size:14px; font-weight:600;">
              <a href="?tool=pdf-editor" style="color:#475569; text-decoration:none;">PDF Editor</a>
              <a href="?tool=merge-pdf" style="color:#475569; text-decoration:none;">Merge PDF</a>
              <a href="?tool=split-pdf" style="color:#475569; text-decoration:none;">Split PDF</a>
              <a href="?tool=compress-pdf" style="color:#475569; text-decoration:none;">Compress PDF</a>
              <a href="?tool=ocr-pdf" style="color:#475569; text-decoration:none;">OCR PDF</a>
              <a href="?tool=guides" style="color:#7e22ce; text-decoration:none;">PDF Guides</a>
              <a href="?tool=about" style="color:#475569; text-decoration:none;">About</a>
              <a href="?tool=disclaimer" style="color:#475569; text-decoration:none;">Disclaimer</a>
              <a href="?tool=contact" style="color:#475569; text-decoration:none;">Contact</a>
            </nav>
          </div>
          <h1 id="toolazon-static-h1" style="font-size:32px; font-weight:700; color:#0f172a; line-height:1.25; margin:24px 0 12px;">
            Toolazon – Free Online PDF Tools, Document Editor &amp; File Converters
          </h1>
          <p id="toolazon-static-desc" style="font-size:16px; color:#475569; margin:0;">
            Merge, split, compress, edit, annotate, redact, OCR, and convert PDF documents directly inside your web browser. Built and maintained since 2013 by our document engineering team following <a href="https://pdfa.org/" target="_blank" rel="noopener noreferrer" style="color:#7e22ce; font-weight:600;">ISO 32000 PDF standards</a> and <a href="https://developer.mozilla.org/en-US/docs/WebAssembly" target="_blank" rel="noopener noreferrer" style="color:#7e22ce; font-weight:600;">WebAssembly browser architecture</a>, Toolazon keeps every file strictly private on your device.
          </p>
        </header>

        <main>
          <section style="margin-bottom:40px;">
            <h2 style="font-size:24px; font-weight:700; color:#0f172a; margin:0 0 12px;">
              Complete Browser-Based PDF Productivity Suite
            </h2>
            <p style="margin:0 0 16px; color:#334155;">
              Toolazon combines more than 35 focused PDF utilities in one fast workspace accessible across desktop, tablet, and mobile browsers. Whether you need to combine scanned tax receipts, trim blank pages from a thesis, edit existing contract wording, convert financial tables into Excel spreadsheets, or protect confidential forms before distribution, every tool runs natively using client-side JavaScript and WebAssembly workers.
            </p>
            <ul style="padding-left:20px; margin:0; color:#334155;">
              <li><a href="?tool=pdf-editor" style="color:#7e22ce; font-weight:600;">PDF Editor</a> – Edit text, place images with opacity, filters, and drop shadows, add shapes, highlight clauses, and apply handwritten or typed signatures.</li>
              <li><a href="?tool=merge-pdf" style="color:#7e22ce; font-weight:600;">Merge PDF</a> &amp; <a href="?tool=alternate-mix" style="color:#7e22ce; font-weight:600;">Alternate &amp; Mix PDF</a> – Combine multiple PDFs or interleave front-and-back ADF scan batches into exact page sequence.</li>
              <li><a href="?tool=split-pdf" style="color:#7e22ce; font-weight:600;">Split PDF</a>, <a href="?tool=extract-pages" style="color:#7e22ce; font-weight:600;">Extract Pages</a>, <a href="?tool=split-half" style="color:#7e22ce; font-weight:600;">Split In Half</a> &amp; <a href="?tool=split-size" style="color:#7e22ce; font-weight:600;">Split By Size</a> – Break large reports into chapters, individual pages, or portal-ready file chunks.</li>
              <li><a href="?tool=compress-pdf" style="color:#7e22ce; font-weight:600;">Compress PDF</a>, <a href="?tool=grayscale-pdf" style="color:#7e22ce; font-weight:600;">Grayscale PDF</a>, <a href="?tool=deskew-pdf" style="color:#7e22ce; font-weight:600;">Deskew PDF</a> &amp; <a href="?tool=ocr-pdf" style="color:#7e22ce; font-weight:600;">OCR PDF</a> – Shrink file sizes, straighten skewed scans, save ink, and recognize searchable text across languages.</li>
              <li><a href="?tool=pdf-to-word" style="color:#7e22ce; font-weight:600;">PDF To Word</a>, <a href="?tool=pdf-to-excel" style="color:#7e22ce; font-weight:600;">PDF To Excel</a>, <a href="?tool=pdf-to-jpg" style="color:#7e22ce; font-weight:600;">PDF To JPG</a> &amp; <a href="?tool=jpg-to-pdf" style="color:#7e22ce; font-weight:600;">JPG To PDF</a> – Convert documents effortlessly between PDF, editable Office formats, Markdown, HTML, and high-DPI images.</li>
              <li><a href="?tool=protect-pdf" style="color:#7e22ce; font-weight:600;">Protect PDF</a>, <a href="?tool=unlock-pdf" style="color:#7e22ce; font-weight:600;">Unlock PDF</a>, <a href="?tool=redact-pdf" style="color:#7e22ce; font-weight:600;">Redact PDF</a> &amp; <a href="?tool=flatten-pdf" style="color:#7e22ce; font-weight:600;">Flatten PDF</a> – Lock files with passwords, scrub sensitive content permanently, and flatten forms for reliable archiving.</li>
            </ul>
          </section>

          <article style="background:#ffffff; border:1px solid #e2e8f0; border-radius:16px; padding:28px; margin-bottom:28px;">
            <h2 style="font-size:22px; font-weight:700; color:#0f172a; margin:0 0 8px;">
              Client-Side PDF Privacy: Why In-Browser Document Processing Matters
            </h2>
            <p style="font-size:13px; color:#64748b; margin:0 0 16px;">Security, Permanent Redaction, Metadata Hygiene &amp; Encryption Best Practices</p>
            <p style="margin:0 0 14px;">
              Every day, millions of employment contracts, medical summaries, tax filings, bank statements, visa applications, and academic transcripts are edited online. With conventional cloud PDF converters, the very first step requires uploading your unencrypted document across the public internet to a remote server queue. Even when a cloud provider promises temporary deletion after one or two hours, transmitting sensitive financial or personal identification records across third-party storage introduces unnecessary privacy and compliance exposure for freelancers, legal teams, accountants, healthcare coordinators, and students alike.
            </p>
            <p style="margin:0 0 14px;">
              Toolazon takes a local-first architectural approach built around modern web standards. When you open a document inside <a href="?tool=pdf-editor" style="color:#7e22ce; font-weight:600;">PDF Editor</a>, <a href="?tool=merge-pdf" style="color:#7e22ce; font-weight:600;">Merge PDF</a>, or <a href="?tool=split-pdf" style="color:#7e22ce; font-weight:600;">Split PDF</a>, the binary bytes stay inside your browser&apos;s own JavaScript memory and WebAssembly worker threads. Page rendering, font embedding, image filtering, vector annotations, and byte reassembly execute directly on your device&apos;s CPU without uploading a single page to an external processing server. Once you download the finished PDF and close the browser tab, your temporary working memory is cleared automatically.
            </p>
            <h3 style="font-size:17px; font-weight:700; color:#0f172a; margin:18px 0 8px;">
              Permanent Redaction vs. Visual Whiteout Boxes
            </h3>
            <p style="margin:0 0 14px;">
              One of the most frequent and costly document privacy mistakes happens when someone places a solid black rectangle or whiteout shape over sensitive lines in a basic PDF viewer and assumes the hidden information has been erased. In standard PDF page streams, decorative shapes simply sit in an upper visual drawing layer while the underlying text operators remain intact inside the file. Anyone who opens the document in a text-capable reader can drag a cursor underneath the black box, copy and paste the hidden string, inspect page source streams, or run a keyword search to reveal Social Security numbers, client fees, or home addresses.
            </p>
            <p style="margin:0 0 14px;">
              Whenever you need to censor confidential details before sharing records externally, with opposing counsel, or for public disclosure, always rely on <a href="?tool=redact-pdf" style="color:#7e22ce; font-weight:600;">Redact PDF</a>. Rather than leaving text objects buried behind an annotation, true redaction burns opaque black masks directly into flattened page output and removes selectable character data inside redacted coordinates so obscured text and visual regions cannot be recovered, copied, or indexed later.
            </p>
            <h3 style="font-size:17px; font-weight:700; color:#0f172a; margin:18px 0 8px;">
              Flattening Signatures, Auditing Changes &amp; Stripping Hidden Metadata
            </h3>
            <p style="margin:0 0 12px;">
              Before emailing signed agreements, vendor quotes, or public whitepapers, three final document hygiene checks eliminate common leaks and layout surprises across operating systems:
            </p>
            <ul style="padding-left:20px; margin:0;">
              <li><strong>Lock interactive fields and signatures:</strong> Interactive form fields, checkboxes, dropdown selections, and placed signature stamps often remain editable in recipient viewers or fail to display consistently in lightweight mobile previewers. Running <a href="?tool=flatten-pdf" style="color:#7e22ce; font-weight:600;">Flatten PDF</a> merges form values and markups permanently into static page content so totals, dates, and signatures cannot be altered accidentally.</li>
              <li><strong>Scrub embedded document properties:</strong> Office suites and desktop scanners routinely write employee usernames, internal folder paths, software build tags, and creation timestamps into hidden header dictionaries. Opening <a href="?tool=edit-metadata" style="color:#7e22ce; font-weight:600;">Edit Metadata</a> lets you inspect, standardize, or clear Title, Author, Subject, Creator, and Keywords cleanly in seconds.</li>
              <li><strong>Apply access passwords and permission locks:</strong> For sensitive packets distributed over email, using <a href="?tool=protect-pdf" style="color:#7e22ce; font-weight:600;">Protect PDF</a> lets you require an open password and restrict unauthorized printing or text extraction. If you later need to archive an authorized internal copy without password prompts, <a href="?tool=unlock-pdf" style="color:#7e22ce; font-weight:600;">Unlock PDF</a> and <a href="?tool=compare-pdf" style="color:#7e22ce; font-weight:600;">Compare PDFs</a> help you remove restrictions and verify every final revision visually before delivery.</li>
            </ul>
            <h3 style="font-size:17px; font-weight:700; color:#0f172a; margin:18px 0 8px;">
              Safe Collaboration Checklist Before External Distribution
            </h3>
            <p style="margin:0;">
              Even experienced teams overlook subtle leaks when combining attachments from multiple departments. Before publishing a quarterly filing or sharing client deliverables, run a quick four-point inspection: first, check embedded word counts, fonts, and hidden document metadata inside <a href="?tool=pdf-inspector" style="color:#7e22ce; font-weight:600;">PDF Inspector</a>; second, verify whether confidential pricing tables or personal numbers require permanent burning with Redact PDF rather than simple highlight overlays; third, confirm that approved stamps or draft labels applied with <a href="?tool=watermark-pdf" style="color:#7e22ce; font-weight:600;">Watermark PDF</a> appear cleanly on every page; and fourth, export a flattened final packet directly from your own browser so zero remote cloud logs or cached server copies ever exist.
            </p>
          </article>

          <article style="background:#ffffff; border:1px solid #e2e8f0; border-radius:16px; padding:28px; margin-bottom:28px;">
            <h2 style="font-size:22px; font-weight:700; color:#0f172a; margin:0 0 8px;">
              How to Reduce PDF File Size Without Sacrificing Sharp Text or Readability
            </h2>
            <p style="font-size:13px; color:#64748b; margin:0 0 16px;">DPI Resolution Presets, Grayscale Savings &amp; Smart Size Partitioning</p>
            <p style="margin:0 0 14px;">
              Government immigration portals, university admission dashboards, municipal permit systems, HR onboarding forms, and corporate mail servers routinely enforce strict attachment limits between 2 MB and 10 MB. Yet modern smartphone scanner apps, multi-function office copiers, and desktop publishing exports frequently generate multi-page PDFs weighing 25 MB to 80 MB. When an important submission bounces or times out minutes before a deadline, shrinking the file safely without turning small numbers, barcodes, or signatures into blurry artifacts becomes essential.
            </p>
            <p style="margin:0 0 14px;">
              Effective file optimization begins with understanding what actually inflates a PDF document. Pure vector text outlines, headings, and solid vector borders occupy only a few kilobytes per page—even inside a 150-page technical handbook. Instead, more than 90 percent of typical PDF bloat comes from uncompressed raster photographs, full-page camera scans saved at 300 to 600 DPI, redundant ICC color profiles, and oversized embedded PNG layers captured from screenshots. Using <a href="?tool=compress-pdf" style="color:#7e22ce; font-weight:600;">Compress PDF</a>, you control both rendering resolution (DPI) and JPEG compression balance locally inside your browser, tailoring output specifically to how your recipient will read or archive the file.
            </p>
            <h3 style="font-size:17px; font-weight:700; color:#0f172a; margin:18px 0 8px;">
              Choosing the Right Resolution Preset for Your Document Type
            </h3>
            <p style="margin:0 0 12px;">
              Blindly applying maximum compression to every document is rarely the best choice. Invoices read on laptops have very different visual requirements than architectural blueprints or medical lab charts. Matching your preset to the final destination delivers dramatic size savings while preserving crisp legibility:
            </p>
            <ul style="padding-left:20px; margin:0 0 14px;">
              <li><strong>Web &amp; Email Attachments (72–110 DPI):</strong> Ideal for everyday business invoices, slide handouts, receipts, and passport or ID copies reviewed on screens. Standard 20 MB phone-scanned packets routinely shrink by 65 percent to 85 percent while keeping body text clearly readable.</li>
              <li><strong>Balanced Office &amp; Portal Quality (150 DPI):</strong> The sweet spot for legal exhibits, academic essays, financial statements, and technical datasheets containing small 8-point footnotes, spreadsheet borders, and detailed product diagrams.</li>
              <li><strong>High-Detail Print Preparation (220–300 DPI):</strong> Preserves smooth photographic tonal transitions and crisp halftone graphics when preparing booklets or brochures for physical printing, while still eliminating bloated raw uncompressed streams.</li>
            </ul>
            <h3 style="font-size:17px; font-weight:700; color:#0f172a; margin:18px 0 8px;">
              Combining Grayscale, Page Trimming &amp; Size Splitting for Massive Packets
            </h3>
            <p style="margin:0 0 14px;">
              Sometimes a 200-page due-diligence binder or scanned textbook remains too large for a 5 MB portal even at 110 DPI. Combining four targeted clean-up steps unlocks significant extra savings without degrading readability. First, converting full-color scans to crisp monochrome with <a href="?tool=grayscale-pdf" style="color:#7e22ce; font-weight:600;">Grayscale PDF</a> collapses three RGB color channels into a single luminance channel, shrinking bitmap payloads while preventing faded color toner prints in monochrome office printers.
            </p>
            <p style="margin:0 0 14px;">
              Second, strip unnecessary weight before compressing: remove blank divider sheets or duplicate appendix pages with <a href="?tool=delete-pages" style="color:#7e22ce; font-weight:600;">Delete Pages</a>, and trim wide dark scanner borders or extra white margins using <a href="?tool=crop-pdf" style="color:#7e22ce; font-weight:600;">Crop PDF</a> or <a href="?tool=resize-pdf" style="color:#7e22ce; font-weight:600;">Resize PDF</a> to normalize mixed Letter and A4 sheets. Finally, when an upload form simply forbids single files over a strict megabyte threshold, run <a href="?tool=split-size" style="color:#7e22ce; font-weight:600;">Split By Size</a> to partition your compressed document automatically into cleanly numbered parts under your target limit, or use <a href="?tool=nup-pdf" style="color:#7e22ce; font-weight:600;">N-Up &amp; Booklet</a> to place 2 or 4 compact reference pages onto every printable sheet.
            </p>
            <h3 style="font-size:17px; font-weight:700; color:#0f172a; margin:18px 0 8px;">
              Avoiding Common Compression Pitfalls with Barcodes, Tables &amp; Scans
            </h3>
            <p style="margin:0;">
              Whenever you shrink documents containing QR codes, shipping barcodes, dense financial spreadsheets, or faint handwritten ink signatures, always zoom to 100 percent magnification on the exported preview before deleting your original file. Over-aggressive downsampling below 72 DPI can soften quiet-zone spacing between thin barcode bars generated with <a href="?tool=barcode-generator" style="color:#7e22ce; font-weight:600;">Barcode Generator</a> or blur 6-point tax table digits. If a 10-page document starts at 30 MB because of raw camera photos converted via <a href="?tool=jpg-to-pdf" style="color:#7e22ce; font-weight:600;">JPG To PDF</a>, stepping down selectively to 150 DPI typically reduces file size by 75 percent while preserving sharp edges on every line, QR square, and handwritten signature. And when submitting multi-file applications, organizing clean sequential filenames with <a href="?tool=batch-rename" style="color:#7e22ce; font-weight:600;">Batch Rename</a> ensures reviewers receive compact, clearly labeled packets on the first upload.
            </p>
          </article>

          <article style="background:#ffffff; border:1px solid #e2e8f0; border-radius:16px; padding:28px; margin-bottom:32px;">
            <h2 style="font-size:22px; font-weight:700; color:#0f172a; margin:0 0 8px;">
              From Paper Stack to Searchable Archive: Duplex Mixing, Deskew &amp; OCR
            </h2>
            <p style="font-size:13px; color:#64748b; margin:0 0 16px;">Organizing Double-Sided Scans &amp; Extracting Editable Word or Excel Data</p>
            <p style="margin:0 0 14px;">
              Digitizing a double-sided manual, lease agreement, tax binder, or printed research binder on a single-sided automatic document feeder (ADF) almost always leaves you with two fragmented PDF files: one file containing odd-numbered front sides (pages 1, 3, 5, 7) and a second file containing even-numbered back sides (pages 2, 4, 6, 8)—frequently captured in reverse order (8, 6, 4, 2) after flipping the paper stack face-down into the feeder tray. Trying to reassemble 40 or 100 mismatched thumbnails manually by dragging pages one by one is slow and error-prone.
            </p>
            <p style="margin:0 0 14px;">
              With <a href="?tool=alternate-mix" style="color:#7e22ce; font-weight:600;">Alternate &amp; Mix PDF</a>, you can restore exact page order in seconds. Drop the odd-pages PDF on the left and the even-pages PDF on the right, enable Pick pages in Reverse Order for the second file if the back sides were scanned backwards, and run the mix to interleave them cleanly into natural sequence (1, 2, 3, 4...). If a packet has sideways pages or upside-down divider sheets, <a href="?tool=rotate-pdf" style="color:#7e22ce; font-weight:600;">Rotate PDF</a> and <a href="?tool=organize-pdf" style="color:#7e22ce; font-weight:600;">Organize PDF</a> let you orient and reorder visual thumbnails in seconds, while <a href="?tool=header-footer" style="color:#7e22ce; font-weight:600;">Header &amp; Footer</a> or <a href="?tool=bates-numbering" style="color:#7e22ce; font-weight:600;">Bates Numbering</a> adds clean sequential numbering across the finished bundle.
            </p>
            <h3 style="font-size:17px; font-weight:700; color:#0f172a; margin:18px 0 8px;">
              Straightening Skewed Scans &amp; Splitting Two-Page Book Spreads
            </h3>
            <p style="margin:0 0 14px;">
              Mechanical paper feeders and handheld phone scanners rarely feed sheets at an exact zero-degree angle. Even a subtle two- or three-degree tilt forces optical character recognition engines to misread punctuation, merge adjacent lines, and scramble multi-column financial tables. Before extracting text, run <a href="?tool=deskew-pdf" style="color:#7e22ce; font-weight:600;">Deskew PDF</a> to automatically straighten crooked scan baselines and follow up with <a href="?tool=crop-pdf" style="color:#7e22ce; font-weight:600;">Crop PDF</a> to remove dark binder shadows and punch-hole edges around the borders.
            </p>
            <p style="margin:0 0 14px;">
              Flatbed book scans introduce a second structural challenge: two facing pages are often captured side-by-side on a single wide A3 or landscape canvas. Instead of cropping every page twice by hand, open <a href="?tool=split-half" style="color:#7e22ce; font-weight:600;">Split In Half</a> to bisect double-page spreads vertically (or horizontally) with a live gutter guide, turning 30 wide book spreads into 60 upright reading pages ready for mobile screens and e-readers.
            </p>
            <h3 style="font-size:17px; font-weight:700; color:#0f172a; margin:18px 0 8px;">
              Turning Static Scans into Editable Text, Word Docs &amp; Excel Spreadsheets
            </h3>
            <p style="margin:0 0 14px;">
              Once your scanned PDF is straight, cleanly cropped, and in sequence, <a href="?tool=ocr-pdf" style="color:#7e22ce; font-weight:600;">OCR PDF</a> runs client-side optical character recognition across multiple languages directly inside your browser so every scanned page becomes searchable and selectable. Depending on your next task, Toolazon also lets you repurpose content cleanly without retyping: extract structured paragraphs into plain text or Markdown with <a href="?tool=pdf-text" style="color:#7e22ce; font-weight:600;">PDF To Text</a>, export editable drafts with <a href="?tool=pdf-to-word" style="color:#7e22ce; font-weight:600;">PDF To Word</a>, pull tabular invoices and bank statements into spreadsheets via <a href="?tool=pdf-to-excel" style="color:#7e22ce; font-weight:600;">PDF To Excel</a>, or recover full-resolution embedded photos and charts directly with <a href="?tool=extract-images" style="color:#7e22ce; font-weight:600;">Extract Images</a>.
            </p>
            <h3 style="font-size:17px; font-weight:700; color:#0f172a; margin:18px 0 8px;">
              Archival Post-Processing: Invert for Night Reading, Page Numbers &amp; Repair
            </h3>
            <p style="margin:0;">
              Once optical character recognition and conversion are complete, a few finishing touches turn raw paper scans into a durable reference library. For late-night research sessions on OLED laptops or tablets, running <a href="?tool=invert-pdf" style="color:#7e22ce; font-weight:600;">Invert PDF Colors</a> creates a comfortable dark-mode copy with low eye strain without altering your master archive. When sharing large multi-chapter reference manuals generated from <a href="?tool=markdown-to-pdf" style="color:#7e22ce; font-weight:600;">Markdown To PDF</a> or <a href="?tool=html-to-pdf" style="color:#7e22ce; font-weight:600;">HTML To PDF</a>, running <a href="?tool=split-bookmarks" style="color:#7e22ce; font-weight:600;">Split By Bookmarks</a> keeps individual sections lightweight, while <a href="?tool=repair-pdf" style="color:#7e22ce; font-weight:600;">Repair PDF</a> helps recover readable pages whenever an older scanner driver writes broken cross-reference tables. Finally, adding consistent running headers or page counters before exporting ensures colleagues can cite exact page numbers in meetings, audit logs, and contract amendments. Consistent indexing and clean formatting save teams hours during legal discovery, tax preparation, and long-term digital compliance reviews. Combined with client-side browser execution, every archival stage finishes rapidly while keeping sensitive company, legal, and personal records off remote servers.
            </p>
          </article>

          <section style="background:#ffffff; border:1px solid #e2e8f0; border-radius:16px; padding:28px; margin-bottom:28px;">
            <h2 style="font-size:20px; font-weight:700; color:#0f172a; margin:0 0 12px;">
              Frequently Asked Questions
            </h2>
            <p style="margin:0 0 12px;"><strong>Are my PDF files private and safe on Toolazon?</strong> Yes. All PDF editing, merging, splitting, compression, OCR, and conversion tools run 100 percent locally inside your web browser. Your files never leave your device or get uploaded to external servers.</p>
            <p style="margin:0 0 12px;"><strong>How do I merge multiple PDF files online for free?</strong> Open <a href="?tool=merge-pdf" style="color:#7e22ce; font-weight:600;">Merge PDF</a>, select or drag-and-drop two or more PDFs or images, reorder pages visually, and download one unified PDF document.</p>
            <p style="margin:0 0 12px;"><strong>How can I edit text, images, and signatures inside a PDF?</strong> Open <a href="?tool=pdf-editor" style="color:#7e22ce; font-weight:600;">PDF Editor</a> to update text, adjust image opacity, filters, and drop shadows, draw shapes, highlight clauses, fill forms, and add digital signatures.</p>
            <p style="margin:0;"><strong>About Toolazon, Credentials &amp; Policies:</strong> Established in 2013 by our document engineering team, Toolazon builds fast, accessible, privacy-first browser document utilities. Review our <a href="https://policies.google.com/technologies/ads" target="_blank" rel="noopener noreferrer" style="color:#7e22ce; font-weight:600;">Google Advertising Disclosures</a>, visit our <a href="?tool=about" style="color:#7e22ce; font-weight:600;">About Us</a> page, reach support via <a href="?tool=contact" style="color:#7e22ce; font-weight:600;">Contact Us</a> (toolazon@gmail.com), or review our <a href="?tool=privacy" style="color:#7e22ce; font-weight:600;">Privacy Policy</a>, <a href="?tool=terms" style="color:#7e22ce; font-weight:600;">Terms &amp; Conditions</a>, <a href="?tool=cookies" style="color:#7e22ce; font-weight:600;">Cookies Policy</a>, and <a href="?tool=disclaimer" style="color:#7e22ce; font-weight:600;">Disclaimer</a>.</p>
          </section>
        </main>

        <footer style="padding-top:24px; border-top:1px solid #e2e8f0; display:flex; flex-wrap:wrap; justify-content:space-between; gap:12px; font-size:13px; color:#64748b;">
          <span>© 2013–2026 Toolazon · Fast, private PDF tools processed locally in your browser</span>
          <nav aria-label="Footer Links" style="display:flex; flex-wrap:wrap; gap:14px;">
            <a href="?tool=guides" style="color:#475569; text-decoration:none;">PDF Guides</a>
            <a href="?tool=about" style="color:#475569; text-decoration:none;">About</a>
            <a href="?tool=contact" style="color:#475569; text-decoration:none;">Contact</a>
            <a href="?tool=privacy" style="color:#475569; text-decoration:none;">Privacy Policy</a>
            <a href="?tool=terms" style="color:#475569; text-decoration:none;">Terms of Use</a>
            <a href="?tool=cookies" style="color:#475569; text-decoration:none;">Cookies Policy</a>
            <a href="?tool=disclaimer" style="color:#475569; text-decoration:none;">Disclaimer</a>
          </nav>
        </footer>
      </div>
`;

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
          var l = window.location;
          if (l && l.protocol === 'http:' && l.hostname && !/^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])$/i.test(l.hostname)) {
            l.replace('https://' + l.host + l.pathname + l.search + l.hash);
          }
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
    <script defer='defer' src="https://unpkg.com/pdf-lib@1.17.1/dist/pdf-lib.min.js"></script>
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
      .toolazon-social-link {
        color: #09090b;
        background-color: #ffffff;
        border: 1px solid rgba(15, 23, 42, 0.22);
        transition: color 0.15s ease, border-color 0.15s ease, background-color 0.15s ease, transform 0.15s ease;
      }
      .toolazon-social-link:hover,
      .toolazon-social-link:focus-visible {
        color: var(--theme-color, #9333ea);
        border-color: var(--theme-color, #9333ea);
        background-color: color-mix(in srgb, var(--theme-color, #9333ea) 12%, #ffffff);
        transform: translateY(-1px);
        outline: none;
      }
      html.dark .toolazon-social-link {
        color: #ffffff;
        background-color: #09090b;
        border-color: rgba(255, 255, 255, 0.24);
      }
      html.dark .toolazon-social-link:hover,
      html.dark .toolazon-social-link:focus-visible {
        color: var(--theme-color, #c084fc);
        border-color: var(--theme-color, #c084fc);
        background-color: color-mix(in srgb, var(--theme-color, #9333ea) 20%, #09090b);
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
          var l = window.location;
          if (l && l.protocol === 'http:' && l.hostname && !/^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])$/i.test(l.hostname)) {
            l.replace('https://' + l.host + l.pathname + l.search + l.hash);
          }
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
    <script defer src="https://unpkg.com/pdf-lib@1.17.1/dist/pdf-lib.min.js"></script>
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
      .toolazon-social-link {
        color: #09090b;
        background-color: #ffffff;
        border: 1px solid rgba(15, 23, 42, 0.22);
        transition: color 0.15s ease, border-color 0.15s ease, background-color 0.15s ease, transform 0.15s ease;
      }
      .toolazon-social-link:hover,
      .toolazon-social-link:focus-visible {
        color: var(--theme-color, #9333ea);
        border-color: var(--theme-color, #9333ea);
        background-color: color-mix(in srgb, var(--theme-color, #9333ea) 12%, #ffffff);
        transform: translateY(-1px);
        outline: none;
      }
      html.dark .toolazon-social-link {
        color: #ffffff;
        background-color: #09090b;
        border-color: rgba(255, 255, 255, 0.24);
      }
      html.dark .toolazon-social-link:hover,
      html.dark .toolazon-social-link:focus-visible {
        color: var(--theme-color, #c084fc);
        border-color: var(--theme-color, #c084fc);
        background-color: color-mix(in srgb, var(--theme-color, #9333ea) 20%, #09090b);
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
    <script defer src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"></script>
    <script defer src="https://unpkg.com/pdf-lib@1.17.1/dist/pdf-lib.min.js"></script>
    <script defer src="https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js"></script>
    <script defer src="https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js"></script>
    <script defer src="https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js"></script>
    <script defer src="https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js"></script>
    <script defer src="https://cdn.jsdelivr.net/npm/tesseract.js@5.0.5/dist/tesseract.min.js"></script>
    <script>
      window.process = window.process || { env: { NODE_ENV: 'production' } };
      document.addEventListener('DOMContentLoaded', function () {
        if (window.pdfjsLib && window.pdfjsLib.GlobalWorkerOptions && !window.pdfjsLib.GlobalWorkerOptions.workerSrc) {
          window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
        }
      });
    </script>`;
  if (!distHtml.includes('pdf-lib@1.17.1')) {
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

