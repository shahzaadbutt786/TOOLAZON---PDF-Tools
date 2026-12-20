import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const CDN_VIRTUAL_PREFIX = '\0toolazon-cdn:';
const CDN_PACKAGE_IDS = new Set([
  'pdf-lib',
  'pdfjs-dist',
  'xlsx',
  'jspdf',
  'jspdf-autotable',
  'qrcode',
  'jszip',
  'tesseract.js',
  'html2canvas',
  '@pdfsmaller/pdf-encrypt',
  '@pdfsmaller/pdf-decrypt',
]);

function toolazonCdnGlobalsPlugin(isBloggerBundle = false): Plugin {
  return {
    name: 'toolazon-cdn-globals',
    enforce: 'pre',
    resolveId(source) {
      if (CDN_PACKAGE_IDS.has(source)) {
        return CDN_VIRTUAL_PREFIX + source;
      }
      if (isBloggerBundle && /(?:^|\/)OwnerBloggerExport(?:\.tsx?)?$/.test(source)) {
        return '\0toolazon-stub:OwnerBloggerExport';
      }
      if (isBloggerBundle && /(?:^|\/)ToolHowToTour(?:\.tsx?)?$/.test(source)) {
        return '\0toolazon-stub:ToolHowToTour';
      }
      if (isBloggerBundle && /(?:^|\/)PWAInstallButton(?:\.tsx?)?$/.test(source)) {
        return '\0toolazon-stub:PWAInstallButton';
      }
      return null;
    },
    load(id) {
      if (id === '\0toolazon-stub:OwnerBloggerExport') {
        return 'export default function OwnerBloggerExport(){return null;}';
      }
      if (id === '\0toolazon-stub:ToolHowToTour') {
        return 'export const TOOL_TOURS = {}; export default function ToolHowToTour(){return null;}';
      }
      if (id === '\0toolazon-stub:PWAInstallButton') {
        return 'export default function PWAInstallButton(){return null;}';
      }
      if (!id.startsWith(CDN_VIRTUAL_PREFIX)) return null;
      const pkg = id.slice(CDN_VIRTUAL_PREFIX.length);

      if (pkg === 'pdf-lib') {
        return `
          const getLib = () => globalThis.PDFLib || {};
          const makeClassProxy = (name) => new Proxy(function () {}, {
            get(_t, prop) {
              if (prop === Symbol.hasInstance) {
                return (inst) => {
                  const cls = getLib()[name];
                  return Boolean(cls && inst instanceof cls);
                };
              }
              const cls = getLib()[name];
              if (!cls) return undefined;
              const val = cls[prop];
              return typeof val === 'function' ? val.bind(cls) : val;
            },
            construct(_t, args) {
              const cls = getLib()[name];
              return Reflect.construct(cls, args);
            },
          });
          const makeNsProxy = (name) => new Proxy({}, {
            get(_t, prop) { return getLib()[name]?.[prop]; },
          });
          const makeFn = (name) => (...args) => getLib()[name](...args);
          export const PDFDocument = makeClassProxy('PDFDocument');
          export const PDFName = makeClassProxy('PDFName');
          export const PDFHexString = makeClassProxy('PDFHexString');
          export const PDFString = makeClassProxy('PDFString');
          export const PDFArray = makeClassProxy('PDFArray');
          export const PDFDict = makeClassProxy('PDFDict');
          export const PDFNumber = makeClassProxy('PDFNumber');
          export const PDFRawStream = makeClassProxy('PDFRawStream');
          export const PDFRef = makeClassProxy('PDFRef');
          export const PDFStream = makeClassProxy('PDFStream');
          export const PDFPage = makeClassProxy('PDFPage');
          export const PDFFont = makeClassProxy('PDFFont');
          export const PDFBool = makeClassProxy('PDFBool');
          export const PDFNull = makeClassProxy('PDFNull');
          export const PDFObject = makeClassProxy('PDFObject');
          export const StandardFonts = makeNsProxy('StandardFonts');
          export const rgb = makeFn('rgb');
          export const cmyk = makeFn('cmyk');
          export const grayscale = makeFn('grayscale');
          export const degrees = makeFn('degrees');
          export const radians = makeFn('radians');
          export const decodePDFRawStream = makeFn('decodePDFRawStream');
          export default new Proxy({}, {
            get(_t, prop) {
              const lib = getLib();
              const val = lib[prop];
              return typeof val === 'function' && !/^[A-Z]/.test(String(prop)) ? val.bind(lib) : val;
            },
          });
        `;
      }

      if (pkg === 'pdfjs-dist') {
        return `
          const fallbackWorker = { workerSrc: '' };
          const getLib = () => globalThis.pdfjsLib || globalThis.pdfjs || {};
          export const GlobalWorkerOptions = new Proxy(fallbackWorker, {
            get(target, prop) {
              const opts = getLib().GlobalWorkerOptions;
              return opts && prop in opts ? opts[prop] : target[prop];
            },
            set(target, prop, value) {
              target[prop] = value;
              const lib = getLib();
              if (lib.GlobalWorkerOptions) {
                lib.GlobalWorkerOptions[prop] = value;
              }
              return true;
            },
          });
          export const getDocument = (...args) => {
            const lib = getLib();
            if (lib.GlobalWorkerOptions && fallbackWorker.workerSrc) {
              lib.GlobalWorkerOptions.workerSrc = fallbackWorker.workerSrc;
            }
            return lib.getDocument(...args);
          };
          export const OPS = new Proxy({}, { get(_t, prop) { return getLib().OPS?.[prop]; } });
          export const Util = new Proxy({}, {
            get(_t, prop) {
              const u = getLib().Util;
              const val = u?.[prop];
              return typeof val === 'function' && !/^[A-Z]/.test(String(prop)) ? val.bind(u) : val;
            },
          });
          export const version = '3.11.174';
          export default new Proxy({}, {
            get(_t, prop) {
              if (prop === 'GlobalWorkerOptions') return GlobalWorkerOptions;
              if (prop === 'OPS') return OPS;
              if (prop === 'Util') return Util;
              const lib = getLib();
              const val = lib[prop];
              return typeof val === 'function' && !/^[A-Z]/.test(String(prop)) ? val.bind(lib) : val;
            },
          });
        `;
      }

      if (pkg === 'xlsx') {
        return `
          const getLib = () => globalThis.XLSX || {};
          export const read = (...args) => getLib().read(...args);
          export const write = (...args) => getLib().write(...args);
          export const writeFile = (...args) => getLib().writeFile(...args);
          export const utils = new Proxy({}, {
            get(_t, prop) {
              const u = getLib().utils;
              const val = u?.[prop];
              return typeof val === 'function' ? val.bind(u) : val;
            },
          });
          export default new Proxy({}, {
            get(_t, prop) {
              const lib = getLib();
              const val = lib[prop];
              return typeof val === 'function' ? val.bind(lib) : val;
            },
          });
        `;
      }

      if (pkg === 'jspdf') {
        return `
          const getCtor = () => (globalThis.jspdf && globalThis.jspdf.jsPDF) || globalThis.jsPDF;
          export const jsPDF = new Proxy(function () {}, {
            get(_t, prop) {
              if (prop === Symbol.hasInstance) {
                return (inst) => {
                  const ctor = getCtor();
                  return Boolean(ctor && inst instanceof ctor);
                };
              }
              const ctor = getCtor();
              if (!ctor) return undefined;
              const val = ctor[prop];
              return typeof val === 'function' ? val.bind(ctor) : val;
            },
            construct(_t, args) {
              return Reflect.construct(getCtor(), args);
            },
            apply(_t, thisArg, args) {
              return Reflect.apply(getCtor(), thisArg, args);
            },
          });
          export default jsPDF;
        `;
      }

      if (pkg === 'jszip') {
        return `
          const JSZipProxy = new Proxy(function () {}, {
            get(_t, prop) {
              if (prop === Symbol.hasInstance) {
                return (inst) => {
                  const ctor = globalThis.JSZip;
                  return Boolean(ctor && inst instanceof ctor);
                };
              }
              const ctor = globalThis.JSZip;
              if (!ctor) return undefined;
              const val = ctor[prop];
              return typeof val === 'function' ? val.bind(ctor) : val;
            },
            construct(_t, args) {
              return Reflect.construct(globalThis.JSZip, args);
            },
          });
          export default JSZipProxy;
        `;
      }

      if (pkg === 'tesseract.js') {
        return `
          export default new Proxy({}, {
            get(_t, prop) {
              const lib = globalThis.Tesseract || {};
              const val = lib[prop];
              return typeof val === 'function' ? val.bind(lib) : val;
            },
          });
        `;
      }

      if (pkg === 'jspdf-autotable') {
        return `
          export default function autoTableProxy(doc, options) {
            if (doc && typeof doc.autoTable === 'function') {
              return doc.autoTable(options);
            }
            if (globalThis.jspdf && typeof globalThis.jspdf.autoTable === 'function') {
              return globalThis.jspdf.autoTable(doc, options);
            }
            if (typeof globalThis.autoTable === 'function') {
              return globalThis.autoTable(doc, options);
            }
            throw new Error('jsPDF AutoTable plugin failed to load');
          }
        `;
      }

      if (pkg === 'qrcode') {
        return `
          export default new Proxy({}, {
            get(_t, prop) {
              const lib = globalThis.QRCode || {};
              const val = lib[prop];
              return typeof val === 'function' ? val.bind(lib) : val;
            },
          });
        `;
      }

      if (pkg === 'html2canvas') {
        return `
          export default function html2canvasProxy(...args) {
            return globalThis.html2canvas(...args);
          }
        `;
      }

      if (pkg === '@pdfsmaller/pdf-encrypt') {
        return `
          const getLib = () => globalThis.ToolazonPdfEncrypt || {};
          export const encryptPDF = (...args) => getLib().encryptPDF(...args);
          export const AlreadyEncryptedError = class AlreadyEncryptedError extends Error {};
          export const PasswordEncodingError = class PasswordEncodingError extends Error {};
          export default new Proxy({}, {
            get(_t, prop) {
              const lib = getLib();
              const val = lib[prop];
              return typeof val === 'function' ? val.bind(lib) : val;
            },
          });
        `;
      }

      if (pkg === '@pdfsmaller/pdf-decrypt') {
        return `
          const getLib = () => globalThis.ToolazonPdfDecrypt || {};
          export const decryptPDF = (...args) => getLib().decryptPDF(...args);
          export const isEncrypted = (...args) => getLib().isEncrypted(...args);
          export default new Proxy({}, {
            get(_t, prop) {
              const lib = getLib();
              const val = lib[prop];
              return typeof val === 'function' ? val.bind(lib) : val;
            },
          });
        `;
      }

      return null;
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  const isBloggerBundle = process.env.BLOGGER_BUNDLE === '1' || env.BLOGGER_BUNDLE === '1';

  return {
    base: './',
    server: {
      port: 3000,
      host: '0.0.0.0',
      allowedHosts: true,
      hmr: false,
      ws: false,
    },
    plugins: [
      toolazonCdnGlobalsPlugin(isBloggerBundle),
      tailwindcss(),
      react(),
      ...(!isBloggerBundle
        ? [
            VitePWA({
              registerType: 'autoUpdate',
              includeAssets: [
                'icon.svg',
                'apple-touch-icon.png',
                'pwa-192x192.png',
                'pwa-512x512.png',
                'pwa-maskable-512x512.png',
              ],
              manifest: {
                id: '/',
                name: 'Toolazon PDF Tools',
                short_name: 'Toolazon',
                description:
                  'Free browser-based PDF tools to merge, split, compress, edit, convert, OCR, and sign documents privately.',
                theme_color: '#9333ea',
                background_color: '#f7f9fc',
                display: 'standalone',
                start_url: '/',
                scope: '/',
                icons: [
                  {
                    src: '/pwa-192x192.png',
                    sizes: '192x192',
                    type: 'image/png',
                    purpose: 'any',
                  },
                  {
                    src: '/pwa-512x512.png',
                    sizes: '512x512',
                    type: 'image/png',
                    purpose: 'any',
                  },
                  {
                    src: '/pwa-maskable-512x512.png',
                    sizes: '512x512',
                    type: 'image/png',
                    purpose: 'maskable',
                  },
                ],
              },
              workbox: {
                globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
                globIgnores: [
                  '**/toolazon-blogger*',
                  '**/toolazon-standalone*',
                  '**/blogger-*',
                  '**/sitemap.xml',
                  '**/node_modules/**/*',
                ],
                maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
                navigateFallback: 'index.html',
                navigateFallbackDenylist: [/^\/api\//],
                runtimeCaching: [
                  {
                    urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
                    handler: 'CacheFirst',
                    options: {
                      cacheName: 'google-fonts-cache',
                      expiration: {
                        maxEntries: 10,
                        maxAgeSeconds: 60 * 60 * 24 * 365,
                      },
                      cacheableResponse: { statuses: [0, 200] },
                    },
                  },
                  {
                    urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
                    handler: 'CacheFirst',
                    options: {
                      cacheName: 'gstatic-fonts-cache',
                      expiration: {
                        maxEntries: 10,
                        maxAgeSeconds: 60 * 60 * 24 * 365,
                      },
                      cacheableResponse: { statuses: [0, 200] },
                    },
                  },
                  {
                    urlPattern:
                      /^https:\/\/(cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net|unpkg\.com|cdn\.tailwindcss\.com)\/.*/i,
                    handler: 'StaleWhileRevalidate',
                    options: {
                      cacheName: 'toolazon-cdn-libs-cache',
                      expiration: {
                        maxEntries: 40,
                        maxAgeSeconds: 60 * 60 * 24 * 30,
                      },
                      cacheableResponse: { statuses: [0, 200] },
                    },
                  },
                ],
              },
              devOptions: {
                enabled: true,
                type: 'module',
              },
            }),
          ]
        : []),
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    esbuild: {
      legalComments: 'none',
    },
    build: {
      outDir: isBloggerBundle ? '.blogger-build' : 'dist',
      assetsDir: 'assets',
      sourcemap: !isBloggerBundle,
      minify: isBloggerBundle ? 'terser' : 'esbuild',
      terserOptions: isBloggerBundle
        ? {
            compress: {
              ecma: 2020,
              passes: 4,
              toplevel: true,
              drop_debugger: true,
              drop_console: ['log', 'info', 'debug', 'warn'],
              keep_fargs: false,
              pure_getters: true,
              unsafe_arrows: true,
              unsafe_comps: true,
              unsafe_math: true,
              unsafe_methods: true,
              unsafe_proto: true,
            },
            mangle: {
              toplevel: true,
            },
            format: {
              comments: false,
              max_line_len: 4000,
            },
          }
        : undefined,
      target: 'es2022',
      cssCodeSplit: !isBloggerBundle,
      rollupOptions: {
        external: isBloggerBundle ? ['firebase/app', 'firebase/auth', 'firebase/firestore'] : [],
        output: isBloggerBundle
          ? {
              inlineDynamicImports: true,
              format: 'iife',
              name: 'ToolazonApp',
              globals: {
                'firebase/app': 'ToolazonFirebaseApp',
                'firebase/auth': 'ToolazonFirebaseAuth',
                'firebase/firestore': 'ToolazonFirebaseFirestore',
              },
              entryFileNames: `assets/[name].js`,
              chunkFileNames: `assets/[name].js`,
              assetFileNames: `assets/[name].[ext]`,
            }
          : {
              format: 'es',
              globals: {
                'firebase/app': 'ToolazonFirebaseApp',
                'firebase/auth': 'ToolazonFirebaseAuth',
                'firebase/firestore': 'ToolazonFirebaseFirestore',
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
                if (id.includes('node_modules/qrcode') || id.includes('node_modules/jspdf-autotable')) {
                  return 'vendor-doc-utils';
                }
                return undefined;
              },
              entryFileNames: `assets/[name].js`,
              chunkFileNames: `assets/chunk-[name]-[hash].js`,
              assetFileNames: `assets/[name].[ext]`,
            },
      },
    },
  };
});
