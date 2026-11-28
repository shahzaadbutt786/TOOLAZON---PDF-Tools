import React, { useState, useEffect, ReactNode, ErrorInfo, Component } from 'react';
import Navbar from './components/Navbar';
import Hero from './components/Hero';
import ToolsGrid from './components/ToolsGrid';
import Guides from './components/Guides';
import Footer from './components/Footer';
import ExtractPages from './components/tools/ExtractPages';
import CompressPdf from './components/tools/CompressPdf';
import MergePdf from './components/tools/MergePdf';
import AlternateMixPdf from './components/tools/AlternateMixPdf';
import DeletePages from './components/tools/DeletePages';
import CropPdf from './components/tools/CropPdf';
import PdfEditor from './components/tools/PdfEditor';
import PdfToWord from './components/tools/PdfToWord';
import SplitPdf from './components/tools/SplitPdf';
import EditMetadata from './components/tools/EditMetadata';
import OrganizePdf from './components/tools/OrganizePdf';
import HeaderFooterPdf from './components/tools/HeaderFooterPdf';
import ExcelToPdf from './components/tools/ExcelToPdf';
import PdfToJpg from './components/tools/PdfToJpg';
import PdfToExcel from './components/tools/PdfToExcel';
import OcrPdf from './components/tools/OcrPdf';
import CreateForms from './components/tools/CreateForms';
import UnlockPdf from './components/tools/UnlockPdf';
import ProtectPdf from './components/tools/ProtectPdf';
import WatermarkPdf from './components/tools/WatermarkPdf';
import GrayscalePdf from './components/tools/GrayscalePdf';
import FlattenPdf from './components/tools/FlattenPdf';
import ResizePdf from './components/tools/ResizePdf';
import BatesNumbering from './components/tools/BatesNumbering';
import BatchRenamePdf from './components/tools/BatchRenamePdf';
import GenerateQrCode from './components/tools/GenerateQrCode';
import FlipPdf from './components/tools/FlipPdf';
import DeskewPdf from './components/tools/DeskewPdf';
import JpgToPdf from './components/tools/JpgToPdf';
import HtmlToPdf from './components/tools/HtmlToPdf';
import RotatePdf from './components/tools/RotatePdf';
import NUpPdf from './components/tools/NUpPdf';
import ExtractImages from './components/tools/ExtractImages';
import ComparePdf from './components/tools/ComparePdf';
import RedactPdf from './components/tools/RedactPdf';
import InvertPdf from './components/tools/InvertPdf';
import InsertBlankPages from './components/tools/InsertBlankPages';
import SplitHalfPdf from './components/tools/SplitHalfPdf';
import SplitBySizePdf from './components/tools/SplitBySizePdf';
import SplitByBookmarksPdf from './components/tools/SplitByBookmarksPdf';
import PdfToText from './components/tools/PdfToText';
import RepairPdf from './components/tools/RepairPdf';
import WordToPdf from './components/tools/WordToPdf';
import PdfToPpt from './components/tools/PdfToPpt';
import PptToPdf from './components/tools/PptToPdf';
import BarcodeGenerator from './components/tools/BarcodeGenerator';
import MarkdownToPdf from './components/tools/MarkdownToPdf';
import PdfInspector from './components/tools/PdfInspector';
import TermsOfUse from './components/TermsOfUse';
import PrivacyPolicy from './components/PrivacyPolicy';
import CookiesPolicy from './components/CookiesPolicy';
import ContactUs from './components/ContactUs';
import About from './components/About';
import PdfGuidePage from './components/PdfGuidePage';
import { ThemeProvider, useTheme } from './contexts/ThemeContext';
import { LanguageProvider } from './contexts/LanguageContext';
import { RatingsProvider } from './contexts/RatingsContext';
import { FavoritesProvider } from './contexts/FavoritesContext';
import { UnsavedChangesProvider, useUnsavedChanges } from './contexts/UnsavedChangesContext';
import ToolRatingSection from './components/ToolRatingSection';
import ToolHowToTour from './components/ToolHowToTour';
import ToolBreadcrumbBar from './components/ToolBreadcrumbBar';
import ToolazonLoadingScreen from './components/ToolazonLoadingScreen';
import OwnerBloggerExport from './components/OwnerBloggerExport';
import { View } from './types';
import { isToolView } from './utils/toolNavigation';
import { syncDocumentSeo } from './utils/toolSeo';
import { AlertTriangle, ArrowUp, RefreshCw } from 'lucide-react';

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
  'create-forms': 'create-forms',
  'unlock-pdf': 'unlock-pdf',
  'protect-pdf': 'protect-pdf',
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
  const [showStartupLoader, setShowStartupLoader] = useState(true);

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
    const handleOwnerEvent = () => {
      setIsOwnerBloggerExport(true);
    };
    window.addEventListener('keydown', handleOwnerShortcut);
    window.addEventListener('toolazon:owner-blogger-export', handleOwnerEvent);
    return () => {
      window.removeEventListener('keydown', handleOwnerShortcut);
      window.removeEventListener('toolazon:owner-blogger-export', handleOwnerEvent);
    };
  }, []);

  // Circular progress calculations for the back to top button
  // Radius = 21, circumference = 2 * PI * 21 = 131.95
  const radius = 21;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (scrollProgress / 100) * circumference;

  if (isOwnerBloggerExport) {
    return (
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
    );
  }

  return (
    <div className="min-h-screen bg-white dark:bg-slate-950 text-gray-900 dark:text-gray-100 flex flex-col relative transition-colors duration-200">
      {showStartupLoader && (
        <ToolazonLoadingScreen
          durationMs={5000}
          onComplete={() => setShowStartupLoader(false)}
        />
      )}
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
          </>
          ) : displayedView === 'guides' ? (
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
          ) : displayedView === 'create-forms' ? (
          <CreateForms embedded={isEmbedMode} />
          ) : displayedView === 'unlock-pdf' ? (
          <UnlockPdf />
          ) : displayedView === 'protect-pdf' ? (
          <ProtectPdf />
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
          ) : null}

          {!isEmbedMode && isToolView(displayedView) && (
            <ToolRatingSection key={displayedView} toolView={displayedView} />
          )}
        </div>
      </main>
      
      {!isEmbedMode && <Footer onNavigate={handleNavigate} />}

      {!isEmbedMode && isToolView(displayedView) && (
        <ToolHowToTour toolView={displayedView} />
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
    </div>
  );
};

const App: React.FC = () => {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <LanguageProvider>
          <RatingsProvider>
            <FavoritesProvider>
              <UnsavedChangesProvider>
                <AppContent />
              </UnsavedChangesProvider>
            </FavoritesProvider>
          </RatingsProvider>
        </LanguageProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
};

export default App;
