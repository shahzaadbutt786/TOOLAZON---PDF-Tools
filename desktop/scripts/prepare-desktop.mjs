import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const desktopDir = path.resolve(__dirname, '..');
const rootDir = path.resolve(desktopDir, '..');
const distDir = path.join(rootDir, 'dist');
const appDir = path.join(desktopDir, 'app');
const vendorDir = path.join(appDir, 'vendor');

const shouldSkipBuild = process.argv.includes('--skip-build');
if (!shouldSkipBuild || !fs.existsSync(path.join(distDir, 'index.html'))) {
  console.log('Building Toolazon web dist/ assets...');
  execSync('npx vite build', {
    cwd: rootDir,
    stdio: 'inherit',
    env: { ...process.env, NODE_ENV: 'production' },
  });
}

if (fs.existsSync(appDir)) {
  fs.rmSync(appDir, { recursive: true, force: true });
}
fs.mkdirSync(vendorDir, { recursive: true });

const SKIP_FILES = new Set([
  'sitemap.xml',
  'sw.js',
  'sw.js.map',
  'registerSW.js',
  'manifest.webmanifest',
]);

function shouldSkip(name) {
  if (SKIP_FILES.has(name)) return true;
  if (name.endsWith('.map')) return true;
  if (name.startsWith('workbox-')) return true;
  if (name.startsWith('toolazon-blogger')) return true;
  if (name.startsWith('toolazon-standalone')) return true;
  if (name.startsWith('blogger-')) return true;
  return false;
}

function copyFiltered(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (shouldSkip(entry.name)) continue;
    const from = path.join(src, entry.name);
    const to = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyFiltered(from, to);
    } else {
      fs.copyFileSync(from, to);
    }
  }
}

copyFiltered(distDir, appDir);

// Bundle local browser builds of PDF/document libraries so tools work 100% offline
const vendorCopies = [
  ['node_modules/pdfjs-dist/build/pdf.min.js', 'pdf.min.js'],
  ['node_modules/pdfjs-dist/build/pdf.worker.min.js', 'pdf.worker.min.js'],
  ['node_modules/pdf-lib/dist/pdf-lib.min.js', 'pdf-lib.min.js'],
  ['node_modules/jszip/dist/jszip.min.js', 'jszip.min.js'],
  ['node_modules/xlsx/dist/xlsx.full.min.js', 'xlsx.full.min.js'],
  ['node_modules/jspdf/dist/jspdf.umd.min.js', 'jspdf.umd.min.js'],
  ['node_modules/jspdf-autotable/dist/jspdf.plugin.autotable.min.js', 'jspdf.plugin.autotable.min.js'],
  ['node_modules/html2canvas/dist/html2canvas.min.js', 'html2canvas.min.js'],
  ['node_modules/tesseract.js/dist/tesseract.min.js', 'tesseract.min.js'],
];

for (const [relSrc, destName] of vendorCopies) {
  const fullSrc = path.join(rootDir, relSrc);
  if (fs.existsSync(fullSrc)) {
    fs.copyFileSync(fullSrc, path.join(vendorDir, destName));
  } else {
    console.warn(`Warning: optional vendor bundle missing: ${relSrc}`);
  }
}

// Patch desktop/app/index.html for offline localhost Electron runtime
const indexPath = path.join(appDir, 'index.html');
let html = fs.readFileSync(indexPath, 'utf8');

// CRITICAL: Remove upgrade-insecure-requests so http://127.0.0.1 assets are not forced to https://
html = html.replace(/\s*upgrade-insecure-requests;?/gi, '');

// Strip PWA service worker registration & external AdSense script in desktop app
html = html.replace(/<script id="vite-plugin-pwa:register-sw"[^>]*><\/script>/gi, '');
html = html.replace(/<link rel="manifest"[^>]*>/gi, '');
html = html.replace(
  /<script[^>]*src="https:\/\/pagead2\.googlesyndication\.com\/[^"]*"[^>]*><\/script>/gi,
  ''
);

// Inject local vendor scripts + offline PDF.js worker + pause AdSense requests
const desktopHeadInjection = `
    <script>
      window.__tzHadSetImmediate = typeof window.setImmediate === 'function';
      window.process = window.process || { env: { NODE_ENV: 'production' } };
      window.adsbygoogle = window.adsbygoogle || [];
      window.adsbygoogle.pauseAdRequests = 1;
    </script>
    <script defer src="./vendor/pdf.min.js"></script>
    <script defer src="./vendor/pdf-lib.min.js"></script>
    <script defer src="./vendor/jszip.min.js"></script>
    <script defer src="./vendor/xlsx.full.min.js"></script>
    <script defer src="./vendor/jspdf.umd.min.js"></script>
    <script defer src="./vendor/jspdf.plugin.autotable.min.js"></script>
    <script defer src="./vendor/html2canvas.min.js"></script>
    <script defer src="./vendor/tesseract.min.js"></script>
    <script>
      document.addEventListener('DOMContentLoaded', function () {
        if (!window.__tzHadSetImmediate && typeof window.setImmediate === 'function') {
          try { delete window.setImmediate; } catch (e) { window.setImmediate = undefined; }
          try { delete window.clearImmediate; } catch (e) { window.clearImmediate = undefined; }
        }
        if (window.pdfjsLib && window.pdfjsLib.GlobalWorkerOptions) {
          window.pdfjsLib.GlobalWorkerOptions.workerSrc = './vendor/pdf.worker.min.js';
        }
      });
    </script>`;

html = html.replace('</head>', `${desktopHeadInjection}\n  </head>`);
fs.writeFileSync(indexPath, html, 'utf8');

console.log(`Prepared offline desktop bundle in ${appDir}`);
