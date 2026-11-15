
import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, '.', '');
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
        outDir: 'dist',
        assetsDir: 'assets',
        sourcemap: false, // Disable sourcemaps for production to save space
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
          output: {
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
            // This ensures standard naming conventions for the output files
            entryFileNames: `assets/[name].js`,
            chunkFileNames: `assets/[name].js`,
            assetFileNames: `assets/[name].[ext]`
          }
        }
      }
    };
});
