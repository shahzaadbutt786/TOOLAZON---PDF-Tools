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

// Break minified CSS cleanly at rule boundaries outside quotes/parens for reliable line counts
const formatCssSafeLines = (css) => {
  if (!css || (css.includes('\n') && css.split('\n').length > 40)) return css;
  let out = '';
  let depth = 0;
  let parenDepth = 0;
  let quote = null;
  let lineLen = 0;
  for (let i = 0; i < css.length; i++) {
    const ch = css[i];
    const prev = i > 0 ? css[i - 1] : '';
    out += ch;
    lineLen++;
    if (quote) {
      if (ch === quote && prev !== '\\') quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === '(') {
      parenDepth++;
    } else if (ch === ')' && parenDepth > 0) {
      parenDepth--;
    } else if (ch === '{') {
      depth++;
    } else if (ch === '}' && depth > 0) {
      depth--;
      if (depth <= 1 && parenDepth === 0 && lineLen >= 4000) {
        out += '\n';
        lineLen = 0;
      }
    }
  }
  return out;
};

const safeJsContent = makeJsSafeForXml(jsContent);
const safeHtmlJsContent = jsContent.replace(/<\/script/gi, '<\\/script');
const safeCssContent = formatCssSafeLines(escapeXmlControlChars(cssContent).replace(/\]\]>/g, ']] >'));

// Prepend DOM safety polyfills & ensure external globals exist before IIFE executes
const domPolyfill = `if(typeof window!=='undefined'){try{var _tk='__tz__';window.localStorage.setItem(_tk,_tk);window.localStorage.removeItem(_tk);}catch(e){try{var _ms={};Object.defineProperty(window,'localStorage',{value:{getItem:function(k){return _ms[k]||null;},setItem:function(k,v){_ms[k]=String(v);},removeItem:function(k){delete _ms[k];},clear:function(){for(var k in _ms)delete _ms[k];},get length(){return Object.keys(_ms).length;},key:function(i){return Object.keys(_ms)[i]||null;}},configurable:true,writable:true});}catch(_e){}}window.process=window.process||{env:{NODE_ENV:'production'}};}if(typeof document!=='undefined'){if(!document.head)document.head=document.getElementsByTagName('head')[0]||document.documentElement;try{var _cl=document.querySelector("link[rel='canonical']");if(_cl&&typeof window!=='undefined'&&window.location)_cl.href=window.location.origin+window.location.pathname;if(typeof window!=='undefined'&&window.location&&window.location.search){var _gsc=new URLSearchParams(window.location.search).get('gsc');if(_gsc){var _gm=document.querySelector("meta[name='google-site-verification']");if(!_gm){_gm=document.createElement('meta');_gm.name='google-site-verification';document.head.appendChild(_gm);}_gm.content=_gsc;try{window.localStorage.setItem('toolazon_gsc_code',_gsc);}catch(_e){}}}var _sg=window.localStorage?window.localStorage.getItem('toolazon_gsc_code'):null;if(_sg){var _gm2=document.querySelector("meta[name='google-site-verification']");if(_gm2&&_gm2.content.indexOf('YOUR_GOOGLE_SEARCH_CONSOLE')!==-1)_gm2.content=_sg;}}catch(e){}}`;

const needsFirebaseCdn = jsContent.includes('ToolazonFirebase');
const firebaseCdnModuleHeader = needsFirebaseCdn
  ? `import * as _ToolazonFbApp from 'https://www.gstatic.com/firebasejs/13.3.0/firebase-app.js';import * as _ToolazonFbAuth from 'https://www.gstatic.com/firebasejs/13.3.0/firebase-auth.js';import * as _ToolazonFbFirestore from 'https://www.gstatic.com/firebasejs/13.3.0/firebase-firestore.js';if(typeof window!=='undefined'){window.ToolazonFirebaseApp=_ToolazonFbApp;window.ToolazonFirebaseAuth=_ToolazonFbAuth;window.ToolazonFirebaseFirestore=_ToolazonFbFirestore;}`
  : '';

const buildBootWrappedJs = (coreCode) => {
  const bootPrefix = `(function(){var _b=0;function _s(){var w=typeof window!=='undefined'?window:globalThis;if(!w)return;if(!w.__tzHadSetImmediate&&typeof w.setImmediate==='function'){try{delete w.setImmediate;}catch(e){w.setImmediate=void 0;}try{delete w.clearImmediate;}catch(e){w.clearImmediate=void 0;}}if(!w.pdfjsLib&&(w['pdfjs-dist/build/pdf']||w.pdfjs))w.pdfjsLib=w['pdfjs-dist/build/pdf']||w.pdfjs;if(w.pdfjsLib&&w.pdfjsLib.GlobalWorkerOptions)w.pdfjsLib.GlobalWorkerOptions.workerSrc='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';}function _e(){if(_b)return;_b=1;_s();_r();if(typeof window!=='undefined')window.addEventListener('load',_s,{once:1});}function _r(){`;
  const bootSuffix = `}if(typeof document!=='undefined'&&document.readyState==='loading'){document.addEventListener('DOMContentLoaded',_e);}else{_e();}})();`;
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
    "@type": "Organization",
    "@id": "https://toolazon.blogspot.com/#organization",
    "name": "Toolazon",
    "url": "https://toolazon.blogspot.com/",
    "email": "toolazon@gmail.com",
    "foundingDate": "2013",
    "publishingPrinciples": "https://toolazon.blogspot.com/?tool=about"
  },
  {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": "https://toolazon.blogspot.com/#website",
    "name": "Toolazon PDF Tools",
    "url": "https://toolazon.blogspot.com/",
    "inLanguage": "en",
    "publisher": { "@id": "https://toolazon.blogspot.com/#organization" }
  },
  {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    "name": "Toolazon PDF Tools",
    "url": "https://toolazon.blogspot.com/",
    "author": { "@type": "Organization", "name": "Toolazon Document Engineering Team" },
    "publisher": { "@id": "https://toolazon.blogspot.com/#organization" },
    "applicationCategory": "UtilitiesApplication",
    "operatingSystem": "All",
    "isAccessibleForFree": true,
    "description": "Free browser-based PDF suite to merge, split, compress, edit, convert, OCR, extract image text, and digitally sign documents privately.",
    "offers": {
      "@type": "Offer",
      "price": "0",
      "priceCurrency": "USD"
    },
    "featureList": [
      "Merge, alternate/mix, split, extract, and reorder PDF pages",
      "Compress PDFs locally and clean scans with Deskew, Grayscale, Invert",
      "Interactive PDF Editor with text, rotatable images, forms & signatures",
      "OCR PDF, Image To Text extraction, and PKCS#7 certificate signing",
      "Convert PDF to Word, Excel, PPT, Images and Protect or Redact PDFs"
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
          "text": "Yes. All PDF editing, merging, splitting, compression, OCR, and conversion tools run 100% locally in your browser without uploading files to servers."
        }
      },
      {
        "@type": "Question",
        "name": "How do I merge or split PDF files online for free?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Open Merge PDF or Split PDF, pick files from your device, order pages or select ranges, and download your processed PDF immediately."
        }
      },
      {
        "@type": "Question",
        "name": "How can I reduce a PDF file size without losing clarity?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Use Compress PDF to choose your target resolution and compression preset while keeping vector text crisp locally in your browser."
        }
      },
      {
        "@type": "Question",
        "name": "Can I edit text, rotate images, or digitally sign a PDF?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Yes. Use PDF Editor to edit text, rotate images, fill forms, and add signatures, or Certificate Sign PDF for X.509 RSA-2048 signing."
        }
      },
      {
        "@type": "Question",
        "name": "Can Toolazon convert PDFs to Word, Excel, or JPG images?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Yes. Toolazon converts PDFs locally to Word (.docx), Excel (.xlsx / CSV), PowerPoint, plain text, and JPG or PNG images."
        }
      }
    ]
  }
]);

const buildCompactToolSeoScript = () => {
  try {
    const toolSeoPath = path.join(rootDir, 'utils', 'toolSeo.ts');
    if (!fs.existsSync(toolSeoPath)) return '';
    const src = fs.readFileSync(toolSeoPath, 'utf8');
    const cut = src.indexOf('export function getViewSeoMeta');
    const mapSrc = cut > 0 ? src.slice(0, cut) : src;
    const pairs = [...mapSrc.matchAll(/'?([a-z0-9-]+)'?:\s*\{\s*name:\s*'((?:\\'|[^'])*)'/g)];
    if (!pairs.length) return '';
    const acr = { pdf: 'PDF', ocr: 'OCR', jpg: 'JPG', png: 'PNG', ppt: 'PPT', html: 'HTML', qr: 'QR', to: 'To', in: 'In', by: 'By' };
    const autoName = (k) => k.split('-').map((w) => acr[w] || (w[0].toUpperCase() + w.slice(1))).join(' ');
    const exceptions = {};
    for (const m of pairs) {
      const k = m[1];
      const name = m[2].replace(/\\'/g, "'");
      if (k && k !== 'home' && autoName(k) !== name) exceptions[k] = name;
    }
    const exJson = JSON.stringify(exceptions).replace(/<\//g, '<\\/');
    return `(function(){try{var E=${exJson},A={pdf:'PDF',ocr:'OCR',jpg:'JPG',png:'PNG',ppt:'PPT',html:'HTML',qr:'QR',to:'To',in:'In',by:'By'},q=(location.search||'').match(/[?&]tool=([^&]+)/i),h=(location.hash||'').replace(/^#/,'').trim().toLowerCase(),k=(h||(q&&decodeURIComponent(q[1]))||'').toLowerCase();if(!k||k==='home')return;var n=E[k]||k.split('-').map(function(w){return A[w]||(w?w[0].toUpperCase()+w.slice(1):'');}).join(' ');if(!n)return;var t=n+' – Free Browser Tool | Toolazon',d='Use '+n+' privately in your browser on Toolazon. Step-by-step instructions, supported formats, security details, and FAQs with zero server uploads.';document.title=t;var o=(location.origin&&location.origin!=='null')?location.origin:'https://toolazon.blogspot.com',u=o+(location.pathname||'/')+'?tool='+encodeURIComponent(k),D=document.head,s=function(a,b,v){var e=D&&D.querySelector('meta['+a+'="'+b+'"]');e&&e.setAttribute('content',v);};s('name','description',d);s('property','og:title',t);s('property','og:description',d);s('property','og:url',u);s('name','twitter:title',t);s('name','twitter:description',d);var c=D&&D.querySelector('link[rel="canonical"]');c&&c.setAttribute('href',u);var h1=document.getElementById('toolazon-static-h1'),p=document.getElementById('toolazon-static-desc');h1&&(h1.textContent=n+' – Free Online PDF Tool');p&&(p.textContent=d);}catch(e){}})();`;
  } catch {
    return '';
  }
};
const compactToolSeoSyncJs = buildCompactToolSeoScript();

const staticEditorialHtml = `<div class="tz-ed"><header class="tz-hd"><div class="tz-row"><a href="?tool=home" class="tz-logo">Toolazon PDF Tools</a><nav aria-label="Primary"><a href="?tool=pdf-editor">PDF Editor</a><a href="?tool=merge-pdf">Merge PDF</a><a href="?tool=split-pdf">Split PDF</a><a href="?tool=compress-pdf">Compress PDF</a><a href="?tool=image-to-text">Image To Text</a><a href="?tool=ocr-pdf">OCR PDF</a><a href="?tool=certificate-sign">Sign Certificate</a><a href="?tool=guides" class="tz-p">PDF Guides</a><a href="?tool=about">About</a><a href="?tool=contact">Contact</a></nav></div><h1 id="toolazon-static-h1">Toolazon – Free Online PDF Tools, Document Editor &amp; File Converters</h1><p id="toolazon-static-desc" class="tz-lead">Merge, split, compress, edit, redact, OCR, extract text from images, digitally sign, and convert PDF documents inside your browser following <a href="https://pdfa.org/" target="_blank" rel="noopener">ISO 32000 PDF standards</a> and <a href="https://developer.mozilla.org/en-US/docs/WebAssembly" target="_blank" rel="noopener">WebAssembly browser architecture</a>.</p></header><main><section class="tz-mb"><h2>Complete Browser-Based PDF &amp; Document Suite</h2><p>Toolazon replaces fragmented desktop software with 45+ focused utilities running locally on Windows, macOS, Linux, iOS, and Android:</p><ul><li><a href="?tool=pdf-editor">PDF Editor</a> &amp; <a href="?tool=create-forms">Create Forms</a> – Modify PDF text, place and rotate images by mouse, draw shapes, highlight lines, and build fillable forms.</li><li><a href="?tool=merge-pdf">Merge PDF</a>, <a href="?tool=split-pdf">Split PDF</a>, <a href="?tool=organize-pdf">Organize PDF</a> &amp; <a href="?tool=extract-pages">Extract Pages</a> – Combine files, interleave duplex scans, reorder pages, or split by bookmarks or MB limit.</li><li><a href="?tool=compress-pdf">Compress PDF</a>, <a href="?tool=deskew-pdf">Deskew PDF</a>, <a href="?tool=ocr-pdf">OCR PDF</a> &amp; <a href="?tool=image-to-text">Image To Text</a> – Reduce scan sizes while keeping text sharp, straighten crooked scans, verify text presence in photos, and extract exact spelling.</li><li><a href="?tool=pdf-to-word">PDF To Word</a>, <a href="?tool=pdf-to-excel">PDF To Excel</a>, <a href="?tool=pdf-to-jpg">PDF To JPG</a> &amp; <a href="?tool=jpg-to-pdf">JPG To PDF</a> – Convert locally across PDF, Word, Excel, PowerPoint, HTML, Markdown, and high-DPI images.</li><li><a href="?tool=certificate-sign">Sign PDF (Certificate)</a>, <a href="?tool=protect-pdf">Protect PDF</a>, <a href="?tool=unlock-pdf">Unlock PDF</a>, <a href="?tool=flatten-pdf">Flatten PDF</a> &amp; <a href="?tool=redact-pdf">Redact PDF</a> – Apply PKCS#7 X.509 RSA-2048 signatures, encrypt documents, lock forms, and burn permanent redactions.</li></ul></section><section class="tz-box"><h2>How Client-Side PDF Processing Works in 3 Steps</h2><p><strong>1. Load documents locally:</strong> Pick any PDF, spreadsheet, Word file, or image from your device. Browser File APIs read bytes directly into tab memory without external upload queues.</p><p><strong>2. Inspect and configure visually:</strong> Preview pages with sharp canvas rendering, set compression presets, mark redactions, reorder sheets, or sign with an X.509 certificate.</p><p><strong>3. Export immediately with zero server storage:</strong> Save your processed file or ZIP archive directly to your downloads folder. Closing the tab clears temporary memory clean.</p></section><section class="tz-box"><h2>Privacy-First Architecture &amp; Frequently Asked Questions</h2><p><strong>Are my confidential contracts, scans, or private keys uploaded?</strong> No. All PDF editing, merging, compression, OCR, redaction, and WebCrypto RSA-2048 certificate signing run locally inside your browser.</p><p><strong>Why is permanent Redact PDF safer than drawing black boxes?</strong> Simple black shapes only sit visually above text streams. Redact PDF burns opaque masks into flattened pages so sensitive identifiers cannot be copied or searched.</p><p><strong>How does Image To Text handle blank or photo-only uploads?</strong> It checks whether readable text exists before transcribing; if no text is found, it clearly notifies you that the image contains no text.</p><p><strong>Publisher Policies &amp; Support:</strong> Review our <a href="?tool=guides">PDF Guides</a>, <a href="https://policies.google.com/technologies/ads" target="_blank" rel="noopener">Advertising Disclosures</a>, <a href="?tool=about">About Toolazon</a>, <a href="?tool=contact">Contact</a> (toolazon@gmail.com), <a href="?tool=privacy">Privacy Policy</a>, <a href="?tool=terms">Terms</a>, <a href="?tool=cookies">Cookies</a>, and <a href="?tool=disclaimer">Disclaimer</a>.</p></section></main><footer class="tz-ft"><p class="tz-disc"><strong>Editorial &amp; AdSense Disclosure:</strong> Independently maintained since 2013 by the Toolazon Document Engineering Team against ISO 32000 standards (educational use only; contact <a href="mailto:toolazon@gmail.com">toolazon@gmail.com</a>). Free tools are funded by Google AdSense; ads never inspect or access files processed locally in your browser.</p><div class="tz-row"><span>© 2013–2026 Toolazon · Independent Browser PDF Publisher</span><nav aria-label="Footer"><a href="?tool=guides">PDF Guides</a><a href="?tool=about">About</a><a href="?tool=contact">Contact</a><a href="?tool=privacy">Privacy Policy</a><a href="?tool=terms">Terms</a><a href="?tool=cookies">Cookies</a><a href="?tool=disclaimer">Disclaimer</a></nav></div></footer></div>`;

const compactXmlHead = (str) =>
  str
    .split('\n')
    .map((line) => line.replace(/^[ \t]+/, ''))
    .filter((line) => line.length > 0)
    .join('\n');

const bloggerXml = compactXmlHead(`<?xml version="1.0" encoding="UTF-8" ?>
<!DOCTYPE html>
<!-- Toolazon PDF Tools - Copyright (c) 2013-2026 Toolazon (https://toolazon.blogspot.com/). All Rights Reserved. -->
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
<script>//<![CDATA[
(function(){try{window.__tzHadSetImmediate=typeof window.setImmediate==='function';if(window.self!==window.top)return;var l=window.location;if(!l||l.protocol!=='http:'||!l.hostname)return;var h=l.hostname.toLowerCase();if(/^(localhost|127\.\d+\.\d+\.\d+|0\.0\.0\.0|\[::1\]|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)$/i.test(h)||/\.local$/i.test(h))return;var target='https://'+l.host+l.pathname+l.search+l.hash;var key='__tz_https_upgrade_v1';if(window.sessionStorage){if(window.sessionStorage.getItem(key)===target)return;window.sessionStorage.setItem(key,target);}l.replace(target);}catch(e){}})();
//]]></script>
<title><data:blog.pageTitle/></title>
<link expr:href='data:blog.canonicalUrl' rel='canonical'/>
<meta content='YOUR_GOOGLE_SEARCH_CONSOLE_VERIFICATION_CODE' name='google-site-verification'/>
<script>//<![CDATA[
(function(){window.dataLayer=window.dataLayer||[];window.gtag=window.gtag||function(){window.dataLayer.push(arguments);};var adState='denied',analyticsState='denied';try{var saved=window.localStorage&&window.localStorage.getItem('toolazon_cookie_consent_v1');if(saved){var parsed=JSON.parse(saved);if(parsed&&typeof parsed.advertising==='boolean')adState=parsed.advertising?'granted':'denied';if(parsed&&typeof parsed.analytics==='boolean')analyticsState=parsed.analytics?'granted':'denied';}}catch(e){}window.gtag('consent','default',{ad_storage:adState,ad_user_data:adState,ad_personalization:adState,analytics_storage:analyticsState,functionality_storage:'granted',personalization_storage:'granted',security_storage:'granted',wait_for_update:500});window.gtag('set','ads_data_redaction',adState!=='granted');window.adsbygoogle=window.adsbygoogle||[];window.adsbygoogle.requestNonPersonalizedAds=adState==='granted'?0:1;try{var q=window.location?window.location.search:'';var h=window.location?window.location.hash:'';var p=window.location?window.location.pathname.toLowerCase():'';if(/[?&](embed=(1|true)|owner=blogger-export)/i.test(q)||/#?(owner-blogger-export|blogger-export)/i.test(h)||p==='/blogger-export'||p==='/owner-blogger-export'){window.adsbygoogle.pauseAdRequests=1;}}catch(e){}})();
//]]></script>
<b:if cond='data:blog.pageType != "error_page"'>
<meta content='ca-pub-1735499213598296' name='google-adsense-account'/>
<script async='async' crossorigin='anonymous' src='https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-1735499213598296'></script>
</b:if>
<meta content='index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1' name='robots'/>
<meta content='index, follow, max-snippet:-1, max-image-preview:large' name='googlebot'/>
<meta content='Free all-in-one PDF tools to merge, split, compress, edit, convert, and sign PDF files directly in your browser. 100% private, instant, and secure.' name='description'/>
<meta content='pdf tools, merge pdf, split pdf, compress pdf, edit pdf, pdf to word, excel to pdf, pdf to excel, crop pdf, watermark pdf, protect pdf, unlock pdf, sign pdf, ocr pdf, free pdf converter' name='keywords'/>
<meta content='Toolazon' name='author'/>
<meta content='Copyright (c) Toolazon (https://toolazon.blogspot.com/). All Rights Reserved.' name='copyright'/>
<meta content='#9333ea' name='theme-color'/>
<meta content='website' property='og:type'/>
<meta content='Toolazon' property='og:site_name'/>
<meta content='Toolazon – Free All-In-One Online PDF Tools &amp; Editor' property='og:title'/>
<meta content='Merge, split, compress, edit, convert, and sign PDF documents online for free. Fast, client-side, and 100% private.' property='og:description'/>
<meta content='en_US' property='og:locale'/>
<meta content='summary_large_image' name='twitter:card'/>
<meta content='Toolazon – Free All-In-One Online PDF Tools &amp; Editor' name='twitter:title'/>
<meta content='Merge, split, compress, edit, convert, and sign PDF documents online for free. Fast, client-side, and 100% private.' name='twitter:description'/>
<script type='application/ld+json'>//<![CDATA[
${schemaJsonLd}
//]]></script>
<script defer='defer' id='toolazon-tailwind-cdn' src='https://cdn.tailwindcss.com'></script>
<script>//<![CDATA[
(function(){function a(){if(!window.tailwind)return;window.tailwind.config={darkMode:'class',theme:{extend:{colors:{brand:{50:'var(--brand-50)',100:'var(--brand-100)',200:'var(--brand-200)',300:'var(--brand-300)',400:'var(--brand-400)',500:'var(--brand-500)',600:'var(--brand-600)',700:'var(--brand-700)',800:'var(--brand-800)',900:'var(--brand-900)',950:'var(--brand-950)'}}}}};}var s=document.getElementById('toolazon-tailwind-cdn');if(s)s.addEventListener('load',a);a();})();
//]]></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&amp;display=swap" id="toolazon-inter-font" media="print" rel="stylesheet" />
<noscript><link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&amp;display=swap" rel="stylesheet" /></noscript>
<script defer='defer' src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"></script>
<script defer='defer' src="https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js"></script>
<script defer='defer' src="https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js"></script>
<script defer='defer' src="https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js"></script>
<script defer='defer' src="https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js"></script>
<script defer='defer' src="https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js"></script>
<script defer='defer' src="https://cdn.jsdelivr.net/npm/tesseract.js@5.0.5/dist/tesseract.min.js"></script>
<script>//<![CDATA[
(function(){var f=document.getElementById('toolazon-inter-font');if(f)f.addEventListener('load',function(){f.media='all';});})();
//]]></script>
<b:skin><![CDATA[
#navbar-iframe{display:none!important}.section,.widget{margin:0;padding:0}.toolazon-ad-slot{display:block;margin:20px auto;text-align:center;max-width:100%;overflow:hidden}.tz-ed{max-width:980px;margin:0 auto;padding:24px 20px 48px;font-family:Inter,sans-serif;color:#1e293b;line-height:1.68;background:#f7f9fc}.tz-ed a{color:#7e22ce;font-weight:600;text-decoration:none}.tz-ed nav{display:flex;flex-wrap:wrap;gap:12px;font-size:14px}.tz-ed nav a{color:#475569}.tz-p{color:#7e22ce!important}.tz-hd{padding-bottom:18px;border-bottom:1px solid #e2e8f0;margin-bottom:22px}.tz-row{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px}.tz-logo{font-size:22px;font-weight:700;color:#0f172a!important}.tz-ed h1{font-size:30px;font-weight:700;color:#0f172a;line-height:1.25;margin:16px 0 8px}.tz-lead{font-size:15px;color:#475569;margin:0}.tz-ed h2{font-size:19px;font-weight:700;color:#0f172a;margin:0 0 8px}.tz-ed p{margin:0 0 8px;color:#334155}.tz-ed p:last-child{margin:0}.tz-ed ul{padding-left:20px;margin:0;color:#334155}.tz-mb,.tz-box{margin-bottom:22px}.tz-box{background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:20px}.tz-ft{padding-top:16px;border-top:1px solid #e2e8f0;font-size:13px;color:#64748b}.tz-disc{margin:0 0 10px!important;font-size:12px;color:#475569!important}
${safeCssContent}
]]></b:skin>
</head>
<body>
<b:section id='main' showaddelement='no'><b:widget id='Blog1' locked='true' title='Blog Posts' type='Blog' visible='false'/></b:section>
<b:if cond='data:blog.pageType == "error_page"'>
<div style="max-width:760px;margin:48px auto;padding:24px;font-family:Inter,sans-serif;color:#1e293b;">
<h1 style="font-size:26px;font-weight:700;margin:0 0 10px;">Page Not Found on Toolazon</h1>
<p style="margin:0 0 16px;color:#475569;">The requested address does not exist, or you can launch all free browser-based PDF tools directly from the main directory.</p>
<p style="margin:0;"><a href="/" style="color:#7e22ce;font-weight:700;text-decoration:none;">Return to Toolazon PDF Tools →</a></p>
</div>
<b:else/>
<div id="root">
${staticEditorialHtml}
</div>
${compactToolSeoSyncJs ? `<script>//<![CDATA[\n${compactToolSeoSyncJs}\n//]]></script>` : ''}
<noscript><div style="max-width:800px;margin:32px auto;padding:20px;font-family:sans-serif;line-height:1.6;color:#334155;"><h2>Toolazon PDF Tools</h2><p>Enable JavaScript to use interactive client-side PDF editing, merging, splitting, compression, OCR, Image To Text, and X.509 digital certificate signing directly inside your browser.</p></div></noscript>
<script id="toolazon-app-script"${needsFirebaseCdn ? ' type="module"' : ''}>
//<![CDATA[
${finalXmlJs}
//]]>
</script>
</b:if>
</body>
</html>`);

// Also generate standalone HTML with complete SEO, AdSense, and Google Search Console tags
const standaloneHtml = compactXmlHead(`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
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
<script>(function(){try{window.__tzHadSetImmediate=typeof window.setImmediate==='function';if(window.self!==window.top)return;var l=window.location;if(!l||l.protocol!=='http:'||!l.hostname)return;var h=l.hostname.toLowerCase();if(/^(localhost|127\.\d+\.\d+\.\d+|0\.0\.0\.0|\[::1\]|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)$/i.test(h)||/\.local$/i.test(h))return;var target='https://'+l.host+l.pathname+l.search+l.hash;var key='__tz_https_upgrade_v1';if(window.sessionStorage){if(window.sessionStorage.getItem(key)===target)return;window.sessionStorage.setItem(key,target);}l.replace(target);}catch(e){}})();</script>
<title>Toolazon – Free All-In-One Online PDF Tools &amp; Editor</title>
<meta name="google-site-verification" content="YOUR_GOOGLE_SEARCH_CONSOLE_VERIFICATION_CODE" />
<script>(function(){window.dataLayer=window.dataLayer||[];window.gtag=window.gtag||function(){window.dataLayer.push(arguments);};var adState='denied',analyticsState='denied';try{var saved=window.localStorage&&window.localStorage.getItem('toolazon_cookie_consent_v1');if(saved){var parsed=JSON.parse(saved);if(parsed&&typeof parsed.advertising==='boolean')adState=parsed.advertising?'granted':'denied';if(parsed&&typeof parsed.analytics==='boolean')analyticsState=parsed.analytics?'granted':'denied';}}catch(e){}window.gtag('consent','default',{ad_storage:adState,ad_user_data:adState,ad_personalization:adState,analytics_storage:analyticsState,functionality_storage:'granted',personalization_storage:'granted',security_storage:'granted',wait_for_update:500});window.gtag('set','ads_data_redaction',adState!=='granted');window.adsbygoogle=window.adsbygoogle||[];window.adsbygoogle.requestNonPersonalizedAds=adState==='granted'?0:1;try{var q=window.location?window.location.search:'';var h=window.location?window.location.hash:'';var p=window.location?window.location.pathname.toLowerCase():'';if(/[?&](embed=(1|true)|owner=blogger-export)/i.test(q)||/#?(owner-blogger-export|blogger-export)/i.test(h)||p==='/blogger-export'||p==='/owner-blogger-export'){window.adsbygoogle.pauseAdRequests=1;}}catch(e){}})();</script>
<meta name="google-adsense-account" content="ca-pub-1735499213598296" />
<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-1735499213598296" crossorigin="anonymous"></script>
<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1" />
<meta name="googlebot" content="index, follow, max-snippet:-1, max-image-preview:large" />
<link rel="canonical" href="https://toolazon.blogspot.com/" />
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
<meta property="og:type" content="website" />
<meta property="og:site_name" content="Toolazon" />
<meta property="og:title" content="Toolazon – Free All-In-One Online PDF Tools &amp; Editor" />
<meta property="og:description" content="Merge, split, compress, edit, convert, and sign PDF documents online for free. Fast, client-side, and 100% private." />
<meta property="og:locale" content="en_US" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="Toolazon – Free All-In-One Online PDF Tools &amp; Editor" />
<meta name="twitter:description" content="Merge, split, compress, edit, convert, and sign PDF documents online for free. Fast, client-side, and 100% private." />
<script type="application/ld+json">${schemaJsonLd}</script>
<script id="toolazon-tailwind-cdn" defer src="https://cdn.tailwindcss.com"></script>
<script>(function(){function a(){if(!window.tailwind)return;window.tailwind.config={darkMode:'class',theme:{extend:{colors:{brand:{50:'var(--brand-50)',100:'var(--brand-100)',200:'var(--brand-200)',300:'var(--brand-300)',400:'var(--brand-400)',500:'var(--brand-500)',600:'var(--brand-600)',700:'var(--brand-700)',800:'var(--brand-800)',900:'var(--brand-900)',950:'var(--brand-950)'}}}}};}var s=document.getElementById('toolazon-tailwind-cdn');if(s)s.addEventListener('load',a);a();})();</script>
<link id="toolazon-inter-font" href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap" rel="stylesheet" media="print" />
<noscript><link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap" rel="stylesheet" /></noscript>
<script defer src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"></script>
<script defer src="https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js"></script>
<script defer src="https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js"></script>
<script defer src="https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js"></script>
<script defer src="https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js"></script>
<script defer src="https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js"></script>
<script defer src="https://cdn.jsdelivr.net/npm/tesseract.js@5.0.5/dist/tesseract.min.js"></script>
<script>(function(){var f=document.getElementById('toolazon-inter-font');if(f)f.addEventListener('load',function(){f.media='all';});})();</script>
<style>
.toolazon-ad-slot{display:block;margin:20px auto;text-align:center;max-width:100%;overflow:hidden}.tz-ed{max-width:980px;margin:0 auto;padding:24px 20px 48px;font-family:Inter,sans-serif;color:#1e293b;line-height:1.68;background:#f7f9fc}.tz-ed a{color:#7e22ce;font-weight:600;text-decoration:none}.tz-ed nav{display:flex;flex-wrap:wrap;gap:12px;font-size:14px}.tz-ed nav a{color:#475569}.tz-p{color:#7e22ce!important}.tz-hd{padding-bottom:18px;border-bottom:1px solid #e2e8f0;margin-bottom:22px}.tz-row{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px}.tz-logo{font-size:22px;font-weight:700;color:#0f172a!important}.tz-ed h1{font-size:30px;font-weight:700;color:#0f172a;line-height:1.25;margin:16px 0 8px}.tz-lead{font-size:15px;color:#475569;margin:0}.tz-ed h2{font-size:19px;font-weight:700;color:#0f172a;margin:0 0 8px}.tz-ed p{margin:0 0 8px;color:#334155}.tz-ed p:last-child{margin:0}.tz-ed ul{padding-left:20px;margin:0;color:#334155}.tz-mb,.tz-box{margin-bottom:22px}.tz-box{background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:20px}.tz-ft{padding-top:16px;border-top:1px solid #e2e8f0;font-size:13px;color:#64748b}.tz-disc{margin:0 0 10px!important;font-size:12px;color:#475569!important}
${safeCssContent}
</style>
</head>
<body>
<div id="root">
${staticEditorialHtml}
</div>
${compactToolSeoSyncJs ? `<script>${compactToolSeoSyncJs}</script>` : ''}
<noscript><div style="max-width:800px;margin:24px auto;padding:16px;font-family:sans-serif;color:#334155"><p>Enable JavaScript to run interactive PDF merging, splitting, editing, OCR, Image To Text, and X.509 signing locally in your browser.</p></div></noscript>
<script id="toolazon-app-script"${needsFirebaseCdn ? ' type="module"' : ''}>
${finalHtmlJs}
</script>
</body>
</html>`);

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
      const slugMatches = [...mapSectionMatch[0].matchAll(/'?([a-z0-9-]+)'?:\s*\{\s*name:/g)].map((m) => m[1]);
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

