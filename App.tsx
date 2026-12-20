import React, { useState, useEffect, ReactNode, ErrorInfo, Component, Suspense, lazy } from 'react';
import Navbar from './components/Navbar';
import Hero from './components/Hero';
import ToolsGrid from './components/ToolsGrid';
import Guides from './components/Guides';
import Footer from './components/Footer';
import { ThemeProvider, useTheme } from './contexts/ThemeContext';
import { LanguageProvider } from './contexts/LanguageContext';
import { RatingsProvider } from './contexts/RatingsContext';
import { FavoritesProvider } from './contexts/FavoritesContext';
import { UnsavedChangesProvider, useUnsavedChanges } from './contexts/UnsavedChangesContext';
import { CookieConsentProvider } from './contexts/CookieConsentContext';
import ToolBreadcrumbBar from './components/ToolBreadcrumbBar';
import ToolEditorialSection from './components/ToolEditorialSection';
import CookieConsentBanner from './components/CookieConsentBanner';
import OfflineIndicator from './components/OfflineIndicator';
import DesktopDownloadSection from './components/DesktopDownloadSection';
import { View } from './types';
import { isToolView } from './utils/toolNavigation';
import { syncDocumentSeo } from './utils/toolSeo';
import { ensureCdnLibsForView, preloadCdnLibsForView } from './utils/cdnLibs';
import { AlertTriangle, ArrowUp, Loader2, RefreshCw } from 'lucide-react';

const ExtractPages = lazy(() => import('./components/tools/ExtractPages'));
const CompressPdf = lazy(() => import('./components/tools/CompressPdf'));
const MergePdf = lazy(() => import('./components/tools/MergePdf'));
const AlternateMixPdf = lazy(() => import('./components/tools/AlternateMixPdf'));
const DeletePages = lazy(() => import('./components/tools/DeletePages'));
const CropPdf = lazy(() => import('./components/tools/CropPdf'));
const PdfEditor = lazy(() => import('./components/tools/PdfEditor'));
const PdfToWord = lazy(() => import('./components/tools/PdfToWord'));
const SplitPdf = lazy(() => import('./components/tools/SplitPdf'));
const EditMetadata = lazy(() => import('./components/tools/EditMetadata'));
const OrganizePdf = lazy(() => import('./components/tools/OrganizePdf'));
const HeaderFooterPdf = lazy(() => import('./components/tools/HeaderFooterPdf'));
const ExcelToPdf = lazy(() => import('./components/tools/ExcelToPdf'));
const PdfToJpg = lazy(() => import('./components/tools/PdfToJpg'));
const PdfToExcel = lazy(() => import('./components/tools/PdfToExcel'));
const OcrPdf = lazy(() => import('./components/tools/OcrPdf'));
const ImageToText = lazy(() => import('./components/tools/ImageToText'));
const CreateForms = lazy(() => import('./components/tools/CreateForms'));
const UnlockPdf = lazy(() => import('./components/tools/UnlockPdf'));
const ProtectPdf = lazy(() => import('./components/tools/ProtectPdf'));
const SignCertificatePdf = lazy(() => import('./components/tools/SignCertificatePdf'));
const WatermarkPdf = lazy(() => import('./components/tools/WatermarkPdf'));
const GrayscalePdf = lazy(() => import('./components/tools/GrayscalePdf'));
const FlattenPdf = lazy(() => import('./components/tools/FlattenPdf'));
const ResizePdf = lazy(() => import('./components/tools/ResizePdf'));
const BatesNumbering = lazy(() => import('./components/tools/BatesNumbering'));
const BatchRenamePdf = lazy(() => import('./components/tools/BatchRenamePdf'));
const GenerateQrCode = lazy(() => import('./components/tools/GenerateQrCode'));
const FlipPdf = lazy(() => import('./components/tools/FlipPdf'));
const DeskewPdf = lazy(() => import('./components/tools/DeskewPdf'));
const JpgToPdf = lazy(() => import('./components/tools/JpgToPdf'));
const HtmlToPdf = lazy(() => import('./components/tools/HtmlToPdf'));
const RotatePdf = lazy(() => import('./components/tools/RotatePdf'));
const NUpPdf = lazy(() => import('./components/tools/NUpPdf'));
const ExtractImages = lazy(() => import('./components/tools/ExtractImages'));
const ComparePdf = lazy(() => import('./components/tools/ComparePdf'));
const RedactPdf = lazy(() => import('./components/tools/RedactPdf'));
const InvertPdf = lazy(() => import('./components/tools/InvertPdf'));
const InsertBlankPages = lazy(() => import('./components/tools/InsertBlankPages'));
const SplitHalfPdf = lazy(() => import('./components/tools/SplitHalfPdf'));
const SplitBySizePdf = lazy(() => import('./components/tools/SplitBySizePdf'));
const SplitByBookmarksPdf = lazy(() => import('./components/tools/SplitByBookmarksPdf'));
const PdfToText = lazy(() => import('./components/tools/PdfToText'));
const RepairPdf = lazy(() => import('./components/tools/RepairPdf'));
const WordToPdf = lazy(() => import('./components/tools/WordToPdf'));
const PdfToPpt = lazy(() => import('./components/tools/PdfToPpt'));
const PptToPdf = lazy(() => import('./components/tools/PptToPdf'));
const BarcodeGenerator = lazy(() => import('./components/tools/BarcodeGenerator'));
const MarkdownToPdf = lazy(() => import('./components/tools/MarkdownToPdf'));
const PdfInspector = lazy(() => import('./components/tools/PdfInspector'));
const TermsOfUse = lazy(() => import('./components/TermsOfUse'));
const PrivacyPolicy = lazy(() => import('./components/PrivacyPolicy'));
const CookiesPolicy = lazy(() => import('./components/CookiesPolicy'));
const ContactUs = lazy(() => import('./components/ContactUs'));
const About = lazy(() => import('./components/About'));
const Disclaimer = lazy(() => import('./components/Disclaimer'));
const PdfGuidePage = lazy(() => import('./components/PdfGuidePage'));
const ToolRatingSection = lazy(() => import('./components/ToolRatingSection'));
const ToolHowToTour = lazy(() => import('./components/ToolHowToTour'));
const OwnerBloggerExport = lazy(() => import('./components/OwnerBloggerExport'));

const RECENT_TOOLS_SESSION_KEY = 'toolazon_recent_tools';
const MAX_RECENT_TOOLS = 6;

interface ErrorBoundaryProps {
  children?: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error?: Error;
}

class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = { hasError: false };
  public props: ErrorBoundaryProps;

  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.props = props;
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    try {
      const w = window as unknown as { adsbygoogle?: unknown[] & { pauseAdRequests?: number } };
      w.adsbygoogle = w.adsbygoogle || ([] as unknown[] & { pauseAdRequests?: number });
      w.adsbygoogle.pauseAdRequests = 1;
    } catch {}
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("Uncaught error:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-slate-900 flex-col p-4 text-center font-sans">
            <h2 className="text-2xl font-bold text-gray-800 dark:text-white mb-2">Something went wrong</h2>
            <p className="text-gray-500 dark:text-gray-400 mb-6">We're sorry, but the application encountered an error.</p>
            <button 
                onClick={() => window.location.reload()} 
                className="flex items-center gap-2 bg-brand-500 text-white px-6 py-3 rounded-lg hover:bg-brand-600 transition-colors"
            >
                <RefreshCw className="w-4 h-4" /> Reload Page
            </button>
        </div>
      );
    }

    return this.props.children || null;
  }
}

const TOOL_ROUTE_MAPPING: Record<string, View> = {
  'jpg-to-pdf': 'jpg-to-pdf',
  'jpg-pdf': 'jpg-to-pdf',
  'jpgtopdf': 'jpg-to-pdf',
  'html-to-pdf': 'html-to-pdf',
  'html-pdf': 'html-to-pdf',
  'htmltopdf': 'html-to-pdf',
  'extract-pages': 'extract-pages',
  'compress-pdf': 'compress-pdf',
  'merge-pdf': 'merge-pdf',
  'alternate-mix': 'alternate-mix',
  'alternate': 'alternate-mix',
  'alternate-and-mix': 'alternate-mix',
  'delete-pages': 'delete-pages',
  'crop-pdf': 'crop-pdf',
  'pdf-editor': 'pdf-editor',
  'pdf-to-word': 'pdf-to-word',
  'split-pdf': 'split-pdf',
  'edit-metadata': 'edit-metadata',
  'organize-pdf': 'organize-pdf',
  'header-footer': 'header-footer',
  'excel-to-pdf': 'excel-to-pdf',
  'pdf-to-jpg': 'pdf-to-jpg',
  'pdf-to-excel': 'pdf-to-excel',
  'ocr-pdf': 'ocr-pdf',
  'image-to-text': 'image-to-text',
  'img-to-text': 'image-to-text',
  'imagetotext': 'image-to-text',
  'image-ocr': 'image-to-text',
  'photo-to-text': 'image-to-text',
  'create-forms': 'create-forms',
  'unlock-pdf': 'unlock-pdf',
  'protect-pdf': 'protect-pdf',
  'certificate-sign': 'certificate-sign',
  'sign-pdf': 'certificate-sign',
  'digital-signature': 'certificate-sign',
  'verify-signature': 'certificate-sign',
  'watermark-pdf': 'watermark-pdf',
  'grayscale-pdf': 'grayscale-pdf',
  'flatten-pdf': 'flatten-pdf',
  'resize-pdf': 'resize-pdf',
  'bates-numbering': 'bates-numbering',
  'batch-rename': 'batch-rename',
  'batchrename': 'batch-rename',
  'generate-qr-code': 'generate-qr-code',
  'generateqrcode': 'generate-qr-code',
  'qr-code': 'generate-qr-code',
  'qrcode': 'generate-qr-code',
  'flip-pdf': 'flip-pdf',
  'flip': 'flip-pdf',
  'flippdf': 'flip-pdf',
  'deskew-pdf': 'deskew-pdf',
  'rotate-pdf': 'rotate-pdf',
  'rotate': 'rotate-pdf',
  'nup-pdf': 'nup-pdf',
  'nup': 'nup-pdf',
  'booklet': 'nup-pdf',
  'extract-images': 'extract-images',
  'compare-pdf': 'compare-pdf',
  'compare': 'compare-pdf',
  'redact-pdf': 'redact-pdf',
  'redact': 'redact-pdf',
  'invert-pdf': 'invert-pdf',
  'invert': 'invert-pdf',
  'insert-pages': 'insert-pages',
  'split-half': 'split-half',
  'split-size': 'split-size',
  'split-bookmarks': 'split-bookmarks',
  'pdf-text': 'pdf-text',
  'pdf-to-text': 'pdf-text',
  'repair-pdf': 'repair-pdf',
  'repair': 'repair-pdf',
  'word-pdf': 'word-pdf',
  'word-to-pdf': 'word-pdf',
  'pdf-ppt': 'pdf-ppt',
  'pdf-to-ppt': 'pdf-ppt',
  'ppt-pdf': 'ppt-pdf',
  'ppt-to-pdf': 'ppt-pdf',
  'barcode-generator': 'barcode-generator',
  'barcode': 'barcode-generator',
  'markdown-to-pdf': 'markdown-to-pdf',
  'markdown': 'markdown-to-pdf',
  'pdf-inspector': 'pdf-inspector',
  'word-counter': 'pdf-inspector',
  'terms': 'terms',
  'privacy': 'privacy',
  'cookies': 'cookies',
  'contact': 'contact',
  'contact-us': 'contact',
  'about': 'about',
  'disclaimer': 'disclaimer',
  'guides': 'guides',
  'guide': 'guides',
  'pdf-guide': 'guides',
  'how-to-guide': 'guides',
  'how-to-pdf-guide': 'guides',
};

const resolveInitialView = (): { view: View; isEmbed: boolean } => {
  if (typeof window === 'undefined') return { view: 'home', isEmbed: false };
  try {
    const hash = window.location.hash.replace('#', '').trim().toLowerCase();
    const params = new URLSearchParams(window.location.search);
    const queryTool = params.get('tool')?.toLowerCase() || '';
    const pathSlug = window.location.pathname.replace(/^\/+|\/+$/g, '').toLowerCase();
    const isEmbed = params.get('embed') === '1' || params.get('embed') === 'true';
    const target = hash || queryTool || pathSlug;
    if (target && TOOL_ROUTE_MAPPING[target]) {
      return { view: TOOL_ROUTE_MAPPING[target], isEmbed };
    }
    return { view: isEmbed ? 'create-forms' : 'home', isEmbed };
  } catch {
    return { view: 'home', isEmbed: false };
  }
};

const checkIsOwnerBloggerExport = (): boolean => {
  if (typeof window === 'undefined') return false;
  try {
    const pathname = window.location.pathname.toLowerCase();
    const hash = window.location.hash.replace('#', '').trim().toLowerCase();
    const params = new URLSearchParams(window.location.search);
    return (
      pathname === '/blogger-export' ||
      pathname === '/owner-blogger-export' ||
      hash === 'owner-blogger-export' ||
      hash === 'blogger-export' ||
      params.get('owner') === 'blogger-export'
    );
  } catch {
    return false;
  }
};

const AppContent: React.FC = () => {
  const { themeColor } = useTheme();
  const { hasUnsavedChanges, clearDirty } = useUnsavedChanges();
  const [isOwnerBloggerExport, setIsOwnerBloggerExport] = useState<boolean>(checkIsOwnerBloggerExport);
  const initialRoute = resolveInitialView();
  const [isEmbedMode] = useState<boolean>(initialRoute.isEmbed);
  const [currentView, setCurrentView] = useState<View>(initialRoute.view);
  const [displayedView, setDisplayedView] = useState<View>(initialRoute.view);
  const [isViewTransitioning, setIsViewTransitioning] = useState<boolean>(false);
  const hasNavigatedViewRef = React.useRef<boolean>(false);
  const activeCategoryAnchorRef = React.useRef<string | null>(null);
  const [pendingView, setPendingView] = useState<View | null>(null);
  const pendingCategoryScrollRef = React.useRef<string | null>(null);
  const allowHashNavigationRef = React.useRef(false);
  const hasUnsavedRef = React.useRef(hasUnsavedChanges);
  hasUnsavedRef.current = hasUnsavedChanges;
  const currentViewRef = React.useRef(currentView);
  currentViewRef.current = currentView;
  const [recentTools, setRecentTools] = useState<View[]>(() => {
    try {
      if (typeof window !== 'undefined' && 'sessionStorage' in window) {
        const raw = window.sessionStorage.getItem(RECENT_TOOLS_SESSION_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            const seen = new Set<View>();
            const valid: View[] = [];
            for (const item of parsed) {
              if (typeof item === 'string' && isToolView(item) && !seen.has(item)) {
                seen.add(item);
                valid.push(item);
                if (valid.length >= MAX_RECENT_TOOLS) break;
              }
            }
            return valid;
          }
        }
      }
    } catch {}
    return [];
  });
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);

  const recordRecentTool = (view: View) => {
    if (!isToolView(view)) return;
    setRecentTools((prev) => {
      const next = [view, ...prev.filter((v) => v !== view)].slice(0, MAX_RECENT_TOOLS);
      try {
        if (typeof window !== 'undefined' && 'sessionStorage' in window) {
          window.sessionStorage.setItem(RECENT_TOOLS_SESSION_KEY, JSON.stringify(next));
        }
      } catch {}
      return next;
    });
  };

  const clearRecentTools = () => {
    setRecentTools([]);
    try {
      if (typeof window !== 'undefined' && 'sessionStorage' in window) {
        window.sessionStorage.removeItem(RECENT_TOOLS_SESSION_KEY);
      }
    } catch {}
  };

  const scrollToHomeAnchor = (anchorId: string) => {
    window.setTimeout(() => {
      const targetEl = document.getElementById(anchorId);
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 60);
  };

  const commitNavigation = (view: View) => {
    clearDirty();
    setPendingView(null);
    allowHashNavigationRef.current = true;
    const categoryAnchor = view === 'home' ? pendingCategoryScrollRef.current : null;
    pendingCategoryScrollRef.current = null;
    activeCategoryAnchorRef.current = categoryAnchor;
    setCurrentView(view);
    recordRecentTool(view);
    preloadCdnLibsForView(view);
    try {
      if (view === 'home') {
        if (categoryAnchor) {
          history.replaceState(null, '', `${window.location.pathname}${window.location.search}#${categoryAnchor}`);
        } else if (window.location.hash) {
          history.replaceState(null, '', window.location.pathname + window.location.search);
        }
      } else {
        window.location.hash = view;
      }
    } catch (e) {}
    window.setTimeout(() => {
      allowHashNavigationRef.current = false;
    }, 60);
  };

  const handleNavigate = (view: View) => {
    pendingCategoryScrollRef.current = null;
    if (view === currentView) return;
    if (hasUnsavedChanges && isToolView(currentView)) {
      setPendingView(view);
      return;
    }
    commitNavigation(view);
  };

  const handleNavigateToCategory = (categorySlug: string) => {
    if (currentView === 'home') {
      scrollToHomeAnchor(categorySlug);
      return;
    }
    pendingCategoryScrollRef.current = categorySlug;
    if (hasUnsavedChanges && isToolView(currentView)) {
      setPendingView('home');
      return;
    }
    commitNavigation('home');
  };

  // Sync view with URL hash and parameters (e.g. #html-to-pdf, #jpg-to-pdf, ?tool=create-forms&embed=1)
  useEffect(() => {
    const checkLocationView = () => {
      if (checkIsOwnerBloggerExport()) {
        setIsOwnerBloggerExport(true);
        return;
      }
      setIsOwnerBloggerExport(false);

      const hash = window.location.hash.replace('#', '').trim().toLowerCase();
      const params = new URLSearchParams(window.location.search);
      const queryTool = params.get('tool')?.toLowerCase();
      const target = hash || queryTool;

      if (!target) {
        if (
          !allowHashNavigationRef.current &&
          hasUnsavedRef.current &&
          isToolView(currentViewRef.current)
        ) {
          try {
            history.replaceState(null, '', `#${currentViewRef.current}`);
          } catch {}
          setPendingView('home');
        }
        return;
      }

      if (TOOL_ROUTE_MAPPING[target]) {
        const mappedView = TOOL_ROUTE_MAPPING[target];
        if (
          !allowHashNavigationRef.current &&
          hasUnsavedRef.current &&
          isToolView(currentViewRef.current) &&
          mappedView !== currentViewRef.current
        ) {
          try {
            history.replaceState(null, '', `#${currentViewRef.current}`);
          } catch {}
          setPendingView(mappedView);
          return;
        }
        setCurrentView(mappedView);
        recordRecentTool(mappedView);
      } else if (target === 'all-tools' || target.startsWith('category-')) {
        if (
          !allowHashNavigationRef.current &&
          hasUnsavedRef.current &&
          isToolView(currentViewRef.current)
        ) {
          try {
            history.replaceState(null, '', `#${currentViewRef.current}`);
          } catch {}
          pendingCategoryScrollRef.current = target;
          setPendingView('home');
          return;
        }
        setCurrentView('home');
        scrollToHomeAnchor(target);
      }
    };

    checkLocationView();
    window.addEventListener('hashchange', checkLocationView);
    return () => window.removeEventListener('hashchange', checkLocationView);
  }, []);

  useEffect(() => {
    syncDocumentSeo(currentView);
  }, [currentView]);

  useEffect(() => {
    try {
      const w = window as unknown as { adsbygoogle?: unknown[] & { pauseAdRequests?: number } };
      w.adsbygoogle = w.adsbygoogle || ([] as unknown[] & { pauseAdRequests?: number });
      w.adsbygoogle.pauseAdRequests = isOwnerBloggerExport || isEmbedMode ? 1 : 0;
    } catch {}
  }, [isOwnerBloggerExport, isEmbedMode]);

  useEffect(() => {
    if (isToolView(displayedView)) {
      ensureCdnLibsForView(displayedView).catch(() => {});
    }
  }, [displayedView]);

  useEffect(() => {
    if (currentView === displayedView) {
      setIsViewTransitioning(false);
      return;
    }
    hasNavigatedViewRef.current = true;
    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      setDisplayedView(currentView);
      setIsViewTransitioning(false);
      const anchor = activeCategoryAnchorRef.current;
      activeCategoryAnchorRef.current = null;
      if (currentView === 'home' && anchor) {
        scrollToHomeAnchor(anchor);
      } else {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
      return;
    }

    setIsViewTransitioning(true);
    const timer = window.setTimeout(() => {
      setDisplayedView(currentView);
      setIsViewTransitioning(false);
      const anchor = activeCategoryAnchorRef.current;
      activeCategoryAnchorRef.current = null;
      if (currentView === 'home' && anchor) {
        scrollToHomeAnchor(anchor);
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }, 115);

    return () => window.clearTimeout(timer);
  }, [currentView, displayedView]);

  useEffect(() => {
    const handleScroll = () => {
      const scrollY = window.scrollY;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      const progress = docHeight > 0 ? (scrollY / docHeight) * 100 : 0;
      setScrollProgress(Math.min(100, Math.max(0, progress)));
      setShowScrollTop(scrollY > 200);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const scrollToTop = () => {
    window.scrollTo({
      top: 0,
      behavior: 'smooth',
    });
  };

  useEffect(() => {
    const handleOwnerShortcut = (e: KeyboardEvent) => {
      if (
        (e.ctrlKey && e.altKey && e.key.toLowerCase() === 'b') ||
        (e.altKey && e.shiftKey && e.key.toLowerCase() === 'b')
      ) {
        e.preventDefault();
        setIsOwnerBloggerExport((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleOwnerShortcut);
    return () => {
      window.removeEventListener('keydown', handleOwnerShortcut);
    };
  }, []);

  // Circular progress calculations for the back to top button
  // Radius = 21, circumference = 2 * PI * 21 = 131.95
  const radius = 21;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (scrollProgress / 100) * circumference;

  const toolSuspenseFallback = (
    <div className="min-h-[55vh] flex flex-col items-center justify-center px-4 py-16 text-center">
      <Loader2 className="w-8 h-8 animate-spin mb-3" style={{ color: themeColor }} />
      <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
        Loading Toolazon workspace...
      </p>
    </div>
  );

  if (isOwnerBloggerExport) {
    return (
      <Suspense fallback={toolSuspenseFallback}>
        <OwnerBloggerExport
          onClose={() => {
            setIsOwnerBloggerExport(false);
            try {
              if (
                window.location.hash === '#owner-blogger-export' ||
                window.location.hash === '#blogger-export' ||
                window.location.pathname.toLowerCase() === '/blogger-export' ||
                window.location.pathname.toLowerCase() === '/owner-blogger-export'
              ) {
                history.replaceState(null, '', '/');
              }
            } catch {}
          }}
        />
      </Suspense>
    );
  }

  return (
    <div className="min-h-screen bg-white dark:bg-slate-950 text-gray-900 dark:text-gray-100 flex flex-col relative transition-colors duration-200">
      {/* Scroll Progress Line pinned at the very top of the page */}
      {!isEmbedMode && (
        <div className="fixed top-0 left-0 right-0 h-1 z-[100] bg-transparent pointer-events-none">
          <div 
            className="h-full transition-all duration-75 ease-out"
            style={{ 
              width: `${scrollProgress}%`, 
              backgroundColor: themeColor,
              boxShadow: `0 0 8px ${themeColor}`
            }} 
          />
        </div>
      )}

      {!isEmbedMode && <Navbar onNavigate={handleNavigate} />}
      
      <main className="flex-grow">
        <div
          key={displayedView}
          className={`tool-view-stage ${
            isViewTransitioning
              ? 'tool-view-exiting'
              : hasNavigatedViewRef.current
                ? 'tool-view-entering'
                : ''
          }`}
        >
          {!isEmbedMode && isToolView(displayedView) && (
            <ToolBreadcrumbBar
              currentView={displayedView}
              onNavigate={handleNavigate}
              onNavigateCategory={handleNavigateToCategory}
            />
          )}
          {displayedView === 'home' ? (
          <>
              <Hero
                onNavigate={handleNavigate}
                recentTools={recentTools}
                onClearRecentTools={clearRecentTools}
              />
              <ToolsGrid onNavigate={handleNavigate} />
              <Guides onNavigate={handleNavigate} />
              <DesktopDownloadSection />
          </>
          ) : (
            <Suspense fallback={toolSuspenseFallback}>
              {displayedView === 'guides' ? (
              <PdfGuidePage onNavigate={handleNavigate} />
              ) : displayedView === 'extract-pages' ? (
              <ExtractPages />
              ) : displayedView === 'compress-pdf' ? (
              <CompressPdf />
              ) : displayedView === 'merge-pdf' ? (
              <MergePdf />
              ) : displayedView === 'alternate-mix' ? (
              <AlternateMixPdf />
              ) : displayedView === 'delete-pages' ? (
              <DeletePages />
              ) : displayedView === 'crop-pdf' ? (
              <CropPdf />
              ) : displayedView === 'pdf-editor' ? (
              <PdfEditor />
              ) : displayedView === 'pdf-to-word' ? (
              <PdfToWord />
              ) : displayedView === 'split-pdf' ? (
              <SplitPdf />
              ) : displayedView === 'edit-metadata' ? (
              <EditMetadata />
              ) : displayedView === 'organize-pdf' ? (
              <OrganizePdf />
              ) : displayedView === 'header-footer' ? (
              <HeaderFooterPdf />
              ) : displayedView === 'excel-to-pdf' ? (
              <ExcelToPdf />
              ) : displayedView === 'pdf-to-jpg' ? (
              <PdfToJpg />
              ) : displayedView === 'pdf-to-excel' ? (
              <PdfToExcel />
              ) : displayedView === 'ocr-pdf' ? (
              <OcrPdf />
              ) : displayedView === 'image-to-text' ? (
              <ImageToText />
              ) : displayedView === 'create-forms' ? (
              <CreateForms embedded={isEmbedMode} />
              ) : displayedView === 'unlock-pdf' ? (
              <UnlockPdf />
              ) : displayedView === 'protect-pdf' ? (
              <ProtectPdf />
              ) : displayedView === 'certificate-sign' ? (
              <SignCertificatePdf />
              ) : displayedView === 'watermark-pdf' ? (
              <WatermarkPdf />
              ) : displayedView === 'grayscale-pdf' ? (
              <GrayscalePdf />
              ) : displayedView === 'flatten-pdf' ? (
              <FlattenPdf />
              ) : displayedView === 'resize-pdf' ? (
              <ResizePdf />
              ) : displayedView === 'bates-numbering' ? (
              <BatesNumbering />
              ) : displayedView === 'batch-rename' ? (
              <BatchRenamePdf />
              ) : displayedView === 'generate-qr-code' ? (
              <GenerateQrCode />
              ) : displayedView === 'flip-pdf' ? (
              <FlipPdf />
              ) : displayedView === 'deskew-pdf' ? (
              <DeskewPdf />
              ) : displayedView === 'jpg-to-pdf' ? (
              <JpgToPdf />
              ) : displayedView === 'html-to-pdf' ? (
              <HtmlToPdf />
              ) : displayedView === 'rotate-pdf' ? (
              <RotatePdf />
              ) : displayedView === 'nup-pdf' ? (
              <NUpPdf />
              ) : displayedView === 'extract-images' ? (
              <ExtractImages />
              ) : displayedView === 'compare-pdf' ? (
              <ComparePdf />
              ) : displayedView === 'redact-pdf' ? (
              <RedactPdf />
              ) : displayedView === 'invert-pdf' ? (
              <InvertPdf />
              ) : displayedView === 'insert-pages' ? (
              <InsertBlankPages />
              ) : displayedView === 'split-half' ? (
              <SplitHalfPdf />
              ) : displayedView === 'split-size' ? (
              <SplitBySizePdf />
              ) : displayedView === 'split-bookmarks' ? (
              <SplitByBookmarksPdf />
              ) : displayedView === 'pdf-text' ? (
              <PdfToText />
              ) : displayedView === 'repair-pdf' ? (
              <RepairPdf />
              ) : displayedView === 'word-pdf' ? (
              <WordToPdf />
              ) : displayedView === 'pdf-ppt' ? (
              <PdfToPpt />
              ) : displayedView === 'ppt-pdf' ? (
              <PptToPdf />
              ) : displayedView === 'barcode-generator' ? (
              <BarcodeGenerator />
              ) : displayedView === 'markdown-to-pdf' ? (
              <MarkdownToPdf />
              ) : displayedView === 'pdf-inspector' ? (
              <PdfInspector />
              ) : displayedView === 'terms' ? (
              <TermsOfUse onNavigate={handleNavigate} />
              ) : displayedView === 'privacy' ? (
              <PrivacyPolicy onNavigate={handleNavigate} />
              ) : displayedView === 'cookies' ? (
              <CookiesPolicy onNavigate={handleNavigate} />
              ) : displayedView === 'contact' ? (
              <ContactUs onNavigate={handleNavigate} />
              ) : displayedView === 'about' ? (
              <About onNavigate={handleNavigate} />
              ) : displayedView === 'disclaimer' ? (
              <Disclaimer onNavigate={handleNavigate} />
              ) : null}
            </Suspense>
          )}

          {!isEmbedMode && isToolView(displayedView) && (
            <>
              <Suspense fallback={null}>
                <ToolRatingSection key={displayedView} toolView={displayedView} />
              </Suspense>
              <ToolEditorialSection
                key={`editorial-${displayedView}`}
                toolView={displayedView}
                onNavigate={handleNavigate}
              />
            </>
          )}
        </div>
      </main>
      
      {!isEmbedMode && <Footer onNavigate={handleNavigate} />}

      {!isEmbedMode && (
        <CookieConsentBanner onNavigate={handleNavigate} />
      )}

      {!isEmbedMode && isToolView(displayedView) && (
        <Suspense fallback={null}>
          <ToolHowToTour toolView={displayedView} />
        </Suspense>
      )}

      {/* Back to Top Button with Circular Progress Ring around the button */}
      {!isEmbedMode && (
      <div
        className={`fixed bottom-24 right-4 md:right-6 z-40 transition-all duration-300 transform ${
          showScrollTop ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 translate-y-10 scale-75 pointer-events-none'
        }`}
      >
        <button
          onClick={scrollToTop}
          className="relative w-12 h-12 flex items-center justify-center rounded-full bg-white dark:bg-slate-800 text-gray-700 dark:text-gray-200 shadow-xl border border-gray-100 dark:border-slate-700 hover:scale-105 active:scale-95 transition-all group"
          aria-label="Scroll to top"
          title={`Back to top (${Math.round(scrollProgress)}%)`}
        >
          {/* SVG Progress Circle around the button */}
          <svg 
            className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none" 
            viewBox="0 0 48 48"
          >
            {/* Background track */}
            <circle
              cx="24"
              cy="24"
              r={radius}
              fill="none"
              stroke="currentColor"
              strokeWidth="2.8"
              className="text-gray-200 dark:text-slate-700"
            />
            {/* Animated Progress Circle matching current theme color */}
            <circle
              cx="24"
              cy="24"
              r={radius}
              fill="none"
              stroke={themeColor}
              strokeWidth="3"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              strokeLinecap="round"
              className="transition-[stroke-dashoffset] duration-100 ease-out"
            />
          </svg>

          <ArrowUp 
            className="w-5 h-5 relative z-10 transition-transform group-hover:-translate-y-0.5" 
            style={{ color: themeColor }}
          />
        </button>
      </div>
      )}
      {/* Unsaved Document Changes Warning Modal */}
      {pendingView && (
        <div
          className="fixed inset-0 z-[130] flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="unsaved-doc-modal-title"
          aria-describedby="unsaved-doc-modal-desc"
        >
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6">
            <div className="flex items-start gap-4">
              <div className="w-11 h-11 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3
                  id="unsaved-doc-modal-title"
                  className="text-base font-bold text-slate-900 dark:text-white"
                >
                  Document Not Downloaded
                </h3>
                <p
                  id="unsaved-doc-modal-desc"
                  className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed"
                >
                  Your current document has been changed and has not been downloaded yet. If you switch tools now, your unsaved changes will be lost.
                </p>
              </div>
            </div>

            <div className="mt-6 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
              <button
                type="button"
                onClick={() => {
                  pendingCategoryScrollRef.current = null;
                  setPendingView(null);
                }}
                className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
              >
                Stay on Current Tool
              </button>
              <button
                type="button"
                onClick={() => commitNavigation(pendingView)}
                className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-bold shadow-sm transition-colors whitespace-nowrap shrink-0"
              >
                Leave Without Downloading
              </button>
            </div>
          </div>
        </div>
      )}
      <OfflineIndicator />
    </div>
  );
};

const App: React.FC = () => {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <LanguageProvider>
          <CookieConsentProvider>
            <RatingsProvider>
              <FavoritesProvider>
                <UnsavedChangesProvider>
                  <AppContent />
                </UnsavedChangesProvider>
              </FavoritesProvider>
            </RatingsProvider>
          </CookieConsentProvider>
        </LanguageProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
};

export default App;
