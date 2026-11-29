
import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, '.', '');
    const isBloggerBundle = process.env.BLOGGER_BUNDLE === '1' || env.BLOGGER_BUNDLE === '1';

    return {
      // Base: './' ensures the app works in subfolders or when embedded,
      // instead of requiring the root domain.
      base: './',
      server: {
        port: 3000,
        host: '0.0.0.0',
        allowedHosts: true,
        hmr: false,
        ws: false,
      },
      plugins: [react()],
      resolve: {
        alias: {
          '@': path.resolve(__dirname, '.'),
        }
      },
      build: {
        outDir: isBloggerBundle ? '.blogger-build' : 'dist',
        assetsDir: 'assets',
        sourcemap: false,
        target: 'es2020',
        cssCodeSplit: !isBloggerBundle,
        rollupOptions: {
          external: [
            'pdf-lib',
            'pdfjs-dist',
            'xlsx',
            'jspdf',
            'jszip',
            'tesseract.js',
            'html2canvas',
            'firebase/app',
            'firebase/auth',
            'firebase/firestore'
          ],
          output: isBloggerBundle
            ? {
                inlineDynamicImports: true,
                format: 'iife',
                name: 'ToolazonApp',
                globals: {
                  'pdf-lib': 'PDFLib',
                  'pdfjs-dist': 'pdfjsLib',
                  'xlsx': 'XLSX',
                  'jspdf': 'jspdf',
                  'jszip': 'JSZip',
                  'tesseract.js': 'Tesseract',
                  'html2canvas': 'html2canvas',
                  'firebase/app': 'ToolazonFirebaseApp',
                  'firebase/auth': 'ToolazonFirebaseAuth',
                  'firebase/firestore': 'ToolazonFirebaseFirestore'
                },
                entryFileNames: `assets/[name].js`,
                chunkFileNames: `assets/[name].js`,
                assetFileNames: `assets/[name].[ext]`
              }
            : {
                format: 'es',
                globals: {
                  'pdf-lib': 'PDFLib',
                  'pdfjs-dist': 'pdfjsLib',
                  'xlsx': 'XLSX',
                  'jspdf': 'jspdf',
                  'jszip': 'JSZip',
                  'tesseract.js': 'Tesseract',
                  'html2canvas': 'html2canvas',
                  'firebase/app': 'ToolazonFirebaseApp',
                  'firebase/auth': 'ToolazonFirebaseAuth',
                  'firebase/firestore': 'ToolazonFirebaseFirestore'
                },
                manualChunks(id) {
                  if (id.includes('node_modules/react-dom') || id.includes('node_modules/react/')) {
                    return 'vendor-react';
                  }
                  if (id.includes('node_modules/lucide-react')) {
                    return 'vendor-icons';
                  }
                  if (id.includes('node_modules/fabric')) {
                    return 'vendor-fabric';
                  }
                  if (id.includes('node_modules/@pdfsmaller')) {
                    return 'vendor-pdf-crypto';
                  }
                  if (id.includes('node_modules/qrcode') || id.includes('node_modules/jspdf-autotable')) {
                    return 'vendor-doc-utils';
                  }
                  return undefined;
                },
                entryFileNames: `assets/[name].js`,
                chunkFileNames: `assets/chunk-[name]-[hash].js`,
                assetFileNames: `assets/[name].[ext]`
              }
        }
      }
    };
});
