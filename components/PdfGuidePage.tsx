import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Lightbulb,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { TOOL_CATEGORIES } from '../constants';
import { TOOL_TOURS } from './ToolHowToTour';
import { useLanguage } from '../contexts/LanguageContext';
import { NavProps, ToolItem, View } from '../types';
import { getViewForToolId, getIconBgTintClass } from '../utils/toolNavigation';

interface BriefToolGuide {
  summary: string;
  steps: string[];
  tip?: string;
}

const CATEGORY_DESCRIPTIONS: Record<string, { title: string; subtitle: string }> = {
  'MOST POPULAR': {
    title: 'Most Popular Workflows',
    subtitle: 'Essential everyday tools for editing text, compressing attachments, merging packets, and extracting pages.',
  },
  MERGE: {
    title: 'Merge & Assemble PDFs',
    subtitle: 'Combine multiple documents, interleave front-and-back scans, reorder thumbnails, or insert blank sheets.',
  },
  SPLIT: {
    title: 'Split & Extract Pages',
    subtitle: 'Break large files into smaller documents by page ranges, bookmarks, target MB size, or half-page cuts.',
  },
  'EDIT & SIGN': {
    title: 'Edit, Annotate & Sign',
    subtitle: 'Modify existing PDF text, build fillable forms, update document metadata, rotate pages, and add numbers.',
  },
  'COMPRESS & SCANS': {
    title: 'Compress & Clean Scans',
    subtitle: 'Shrink oversized PDFs, straighten crooked scans, run OCR text recognition, grayscale, or invert colors for night reading.',
  },
  SECURITY: {
    title: 'Security & Redaction',
    subtitle: 'Lock files with encryption passwords, remove forgotten restrictions, flatten forms, stamp watermarks, and permanently redact data.',
  },
  'CONVERT FROM PDF': {
    title: 'Convert from PDF',
    subtitle: 'Export PDF pages into editable Word, Excel spreadsheets, PowerPoint slides, plain text, or crisp PNG/JPG images.',
  },
  'CONVERT TO PDF': {
    title: 'Convert to PDF',
    subtitle: 'Turn photos, Word (.docx), PowerPoint (.pptx), Excel (.xlsx), HTML pages, and Markdown files into clean paginated PDFs.',
  },
  OTHERS: {
    title: 'Inspection & Print Utilities',
    subtitle: 'Impose N-Up booklets, compare revisions visually, repair damaged PDFs, inspect word counts, and generate QR/barcodes.',
  },
};

const EXTRA_TOOL_GUIDES: Partial<Record<View, BriefToolGuide>> = {
  'compress-pdf': {
    summary: 'Shrink large PDF documents for faster email sharing and uploads while keeping text sharp.',
    steps: [
      'Upload one or more PDF files directly in your browser.',
      'Select your preferred image DPI and JPEG quality preset to balance clarity and size.',
      'Click Compress PDF and download your optimized, lightweight file.',
    ],
    tip: 'Use Medium compression for everyday reports with crisp charts and text, or High for scanned packets.',
  },
  'pdf-to-word': {
    summary: 'Convert PDF documents into editable Word (.docx / DOC) files without losing text structure.',
    steps: [
      'Select the PDF document you want to convert into an editable Word file.',
      'Let Toolazon parse headings, paragraphs, and page layout locally.',
      'Click Convert & Download to save your editable Word document.',
    ],
    tip: 'If your PDF is a scanned image, run OCR PDF first so the extracted text is clean and editable.',
  },
  'pdf-to-excel': {
    summary: 'Extract structured tables and numerical columns from PDFs into Excel (.xlsx) or CSV.',
    steps: [
      'Upload the PDF containing tables, invoices, or financial statements.',
      'Choose Excel (.xlsx) or CSV output and preview detected tabular rows.',
      'Click Convert to export clean spreadsheet data ready for formulas.',
    ],
    tip: 'Clean multi-column tables export most accurately when pages are oriented upright.',
  },
  'pdf-to-jpg': {
    summary: 'Render PDF pages into high-resolution JPG, PNG, or TIFF images individually or in a ZIP.',
    steps: [
      'Upload your PDF document and choose JPG, PNG, or TIFF image format.',
      'Pick image resolution (72, 150, or 220+ DPI) and select specific pages or all pages.',
      'Convert and download individual images or a single bundled ZIP archive.',
    ],
    tip: 'Choose PNG for sharp diagrams and screenshots, or JPG for smaller photo-heavy slides.',
  },
  'ocr-pdf': {
    summary: 'Recognize text inside scanned PDFs and photos to make documents searchable and copyable.',
    steps: [
      'Load your scanned PDF or image-only document and pick the document language.',
      'Run local OCR recognition to detect words across every selected page.',
      'Download a searchable PDF with an invisible text layer or copy extracted plain text.',
    ],
    tip: 'For tilted scans, straighten pages with Deskew PDF beforehand to boost OCR accuracy.',
  },
  'protect-pdf': {
    summary: 'Encrypt sensitive PDF files with an open password and optional permission restrictions.',
    steps: [
      'Upload the PDF document you want to lock before sharing.',
      'Enter a strong open password and optionally restrict printing, copying, or editing.',
      'Click Protect PDF to encrypt the document locally and download the secured copy.',
    ],
    tip: 'Save your password safely — client-side encryption cannot be recovered without the key.',
  },
  'unlock-pdf': {
    summary: 'Remove owner restrictions or unlock password-protected PDF files you have access to.',
    steps: [
      'Select the restricted or locked PDF file from your device.',
      'Enter the document password if prompted to verify authorization.',
      'Click Unlock PDF to strip restrictions and download an unrestricted copy.',
    ],
    tip: 'Once unlocked, you can freely print, highlight, copy text, or merge the document.',
  },
  'grayscale-pdf': {
    summary: 'Convert full-color PDF pages into crisp black-and-white grayscale for ink-saving printing.',
    steps: [
      'Upload your color PDF document.',
      'Select all pages or specific page ranges to convert to monochrome tones.',
      'Apply grayscale conversion and download your print-ready PDF.',
    ],
    tip: 'Grayscale conversion often reduces file size on color brochures while lowering printer ink usage.',
  },
  'flatten-pdf': {
    summary: 'Lock interactive form fields, signatures, and annotations permanently into static PDF pages.',
    steps: [
      'Upload a filled PDF form or annotated agreement.',
      'Choose whether to flatten form fields and interactive overlays into static page graphics.',
      'Download a tamper-resistant, read-only PDF ready for archiving.',
    ],
    tip: 'Always flatten signed contracts before emailing so recipients cannot alter checkboxes or text inputs.',
  },
  'resize-pdf': {
    summary: 'Standardize mixed PDF page sizes to A4, Letter, Legal, or add balanced print margins.',
    steps: [
      'Upload a PDF with uneven or non-standard page dimensions.',
      'Pick a target paper size (A4, US Letter, etc.) or add custom padding around edges.',
      'Apply changes across all pages and download your uniformly sized PDF.',
    ],
    tip: 'Add extra inner margins when preparing documents for spiral binding or hole-punching.',
  },
  'edit-metadata': {
    summary: 'Inspect and edit internal PDF Title, Author, Subject, Keywords, and Creator fields.',
    steps: [
      'Open your PDF to read its existing internal metadata properties.',
      'Edit or clear fields like Author, Title, Subject, and SEO Keywords.',
      'Save changes and download your cleaned PDF file.',
    ],
    tip: 'Strip old Author and Creator tags before publishing reports externally for cleaner privacy.',
  },
  'jpg-to-pdf': {
    summary: 'Turn JPG, PNG, and WebP photos into a properly sized, ordered PDF document.',
    steps: [
      'Drop or select one or multiple image files from your computer or phone.',
      'Drag thumbnails to reorder images and set page orientation, size, and margins.',
      'Click Convert to PDF to combine all photos into a single shareable document.',
    ],
    tip: 'Use "Fit image to page" or small margins for crisp receipt scans and photo portfolios.',
  },
  'excel-to-pdf': {
    summary: 'Convert Excel (.xlsx, .xls, .csv) workbooks into cleanly formatted printable PDFs.',
    steps: [
      'Upload your spreadsheet workbook and preview worksheet tabs.',
      'Select orientation (Landscape recommended for wide sheets) and scaling options.',
      'Export to PDF so column widths stay locked across every viewer.',
    ],
    tip: 'Switch to Landscape orientation if wide financial tables would otherwise wrap across pages.',
  },
  'html-to-pdf': {
    summary: 'Convert raw HTML snippets or saved web pages into clean, paginated PDF files.',
    steps: [
      'Paste HTML markup or upload an `.html` file in the workspace.',
      'Adjust page size, margins, and layout preview settings.',
      'Generate and download your rendered PDF document.',
    ],
    tip: 'Inline CSS styles ensure fonts, borders, and tables render faithfully in the PDF.',
  },
  'generate-qr-code': {
    summary: 'Create customizable QR codes for URLs, Wi-Fi, or text and export SVG, PNG, JPG, or PDF.',
    steps: [
      'Enter your target URL, contact text, or custom message.',
      'Customize foreground color, background, corner rounding, and padding.',
      'Download instantly as crisp vector SVG, high-res PNG/JPG, or printable PDF.',
    ],
    tip: 'Always test scan your QR code with high contrast (dark ink on white background) before printing.',
  },
};

const BY_TOOL_ID_OVERRIDE: Record<string, BriefToolGuide> = {
  'fill-sign': {
    summary: 'Fill out PDF forms digitally and place drawn, typed, or uploaded e-signatures anywhere.',
    steps: [
      'Open your form or contract inside the PDF Editor workspace.',
      'Click anywhere to type answers, place checkmarks, or draw/insert your signature.',
      'Click Apply changes to save your signed and completed PDF.',
    ],
    tip: 'Saved signatures stay ready in your Sign dropdown for quick multi-page contracts.',
  },
  'page-numbers': {
    summary: 'Stamp clean sequential page numbers onto headers or footers across selected pages.',
    steps: [
      'Upload your PDF document inside Header & Footer.',
      'Choose top or bottom alignment and pick your numbering format (e.g., Page 1 of N).',
      'Apply formatting and download your numbered PDF.',
    ],
    tip: 'Use the start-page offset option to skip numbering your cover page.',
  },
  'split-text': {
    summary: 'Divide multi-document PDFs whenever page content or delimiters change.',
    steps: [
      'Upload the combined PDF and choose Split mode in Split PDF.',
      'Specify page intervals or inspect page previews to mark split boundaries.',
      'Export each section as a separate PDF inside a clean ZIP download.',
    ],
    tip: 'Ideal for separating batched invoices or payroll statements.',
  },
};

function getGuideForTool(item: ToolItem, view: View): BriefToolGuide {
  if (BY_TOOL_ID_OVERRIDE[item.id]) {
    return BY_TOOL_ID_OVERRIDE[item.id];
  }
  const tour = TOOL_TOURS[view];
  if (tour && tour.steps.length > 0) {
    const conciseSteps = tour.steps.slice(0, 4).map((step) => step.description);
    const firstTip = tour.steps.find((step) => Boolean(step.tip))?.tip;
    return {
      summary: tour.tagline || item.description,
      steps: conciseSteps,
      tip: firstTip,
    };
  }
  if (EXTRA_TOOL_GUIDES[view]) {
    return EXTRA_TOOL_GUIDES[view]!;
  }
  return {
    summary: item.description,
    steps: [
      `Open ${item.title} and upload your PDF file directly in your browser.`,
      'Adjust your preferred tool settings and review the live preview.',
      'Click apply and download your processed document instantly.',
    ],
  };
}

const GUIDE_FAQS = [
  {
    q: 'Do I need to upload sensitive documents to a server to follow these guides?',
    a: 'No. Every PDF tool on Toolazon processes documents locally inside your browser memory using client-side WebAssembly and JavaScript libraries. Contracts, IDs, and financial sheets stay on your device.',
  },
  {
    q: 'Why can I undo edits in PDF Editor but not after saving Redact PDF?',
    a: 'While inside PDF Editor, changes are non-destructive until you click Apply changes. In Redact PDF, blacked-out areas are permanently flattened/burned into the exported pages so hidden text can never be uncovered.',
  },
  {
    q: 'Which tool should I use first on scanned paper documents?',
    a: 'Start with Deskew PDF if the scan is crooked, run OCR PDF to embed searchable selectable text, and optionally use Compress PDF to reduce oversized scanner files for email.',
  },
  {
    q: 'How can I make a filled form uneditable before sending?',
    a: 'After completing fields or signatures in Fill & Sign or Create Forms, run Flatten PDF to convert all interactive inputs into permanent read-only page content.',
  },
];

const PdfGuidePage: React.FC<NavProps> = ({ onNavigate }) => {
  const { t } = useLanguage();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');

  const categoryBlocks = useMemo(() => {
    const seenPrimaryTools = new Set<string>();
    const q = searchQuery.trim().toLowerCase();

    return TOOL_CATEGORIES.map((category) => {
      const catMeta = CATEGORY_DESCRIPTIONS[category.title] || {
        title: category.title,
        subtitle: '',
      };

      // Deduplicate alias repeats when viewing ALL categories, while showing complete tools per category when filtered
      const baseItems = category.items.filter((item) => {
        const canonicalKey = `${getViewForToolId(item.id)}::${item.id === 'fill-sign' || item.id === 'fill-sign-2' ? 'fill-sign' : item.id === 'page-numbers' ? 'page-numbers' : item.id === 'split-text' ? 'split-text' : 'primary'}`;
        if (selectedCategory === 'ALL' && !q) {
          if (seenPrimaryTools.has(canonicalKey)) return false;
          seenPrimaryTools.add(canonicalKey);
        } else if (selectedCategory !== 'ALL') {
          // Deduplicate within a single category just in case
          return true;
        } else {
          if (seenPrimaryTools.has(canonicalKey)) return false;
          seenPrimaryTools.add(canonicalKey);
        }
        return true;
      });

      const enrichedItems = baseItems
        .map((item) => {
          const view = getViewForToolId(item.id);
          const title = t(`tool.${item.id}.title`, item.title);
          const guide = getGuideForTool(item, view);
          return {
            item,
            view,
            title,
            guide,
          };
        })
        .filter((entry) => {
          if (!q) return true;
          const haystack = [
            entry.title,
            entry.item.description,
            entry.guide.summary,
            entry.guide.tip || '',
            ...entry.guide.steps,
            catMeta.title,
          ]
            .join(' ')
            .toLowerCase();
          return haystack.includes(q);
        });

      return {
        key: category.title,
        title: catMeta.title,
        subtitle: catMeta.subtitle,
        items: enrichedItems,
      };
    }).filter((block) => {
      if (selectedCategory !== 'ALL' && block.key !== selectedCategory) return false;
      return block.items.length > 0;
    });
  }, [searchQuery, selectedCategory, t]);

  const totalDisplayedTools = useMemo(
    () => categoryBlocks.reduce((acc, block) => acc + block.items.length, 0),
    [categoryBlocks]
  );

  return (
    <div className="min-h-screen bg-slate-50/70 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors">
      {/* Top Editorial Guide Header */}
      <header className="border-b border-slate-200/80 dark:border-slate-800/90 bg-white dark:bg-slate-900/75">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-11">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-brand-300 dark:hover:border-brand-700 hover:text-brand-600 dark:hover:text-brand-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/50 whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to PDF Tools</span>
            </button>

            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <button
                type="button"
                onClick={() => onNavigate('home')}
                className="hover:text-brand-600 dark:hover:text-brand-400 transition-colors whitespace-nowrap"
              >
                Toolazon
              </button>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
              <span className="text-slate-700 dark:text-slate-200 font-medium whitespace-nowrap">
                How-To PDF Guide
              </span>
            </nav>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end">
            <div className="lg:col-span-7">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-slate-500 dark:text-slate-400 mb-3">
                <span className="inline-flex items-center gap-1.5 text-brand-600 dark:text-brand-400 font-semibold">
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Complete Documentation</span>
                </span>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                <span>All PDF Tools Covered</span>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                <span>100% Client-Side Workflows</span>
              </div>

              <h1
                className="font-bold tracking-tight text-slate-900 dark:text-white leading-tight [text-wrap:balance]"
                style={{ fontSize: 'clamp(1.9rem, 3.3vw, 2.75rem)' }}
              >
                How-To PDF Guide for Every Tool
              </h1>

              <p className="mt-3.5 text-base sm:text-[17px] leading-relaxed text-slate-600 dark:text-slate-300 max-w-2xl">
                Clear, step-by-step instructions and practical tips for every PDF editor, converter, splitter, compressor, and security utility in Toolazon.
              </p>
            </div>

            {/* Guide Search Input */}
            <div className="lg:col-span-5">
              <label htmlFor="pdf-guide-search" className="sr-only">
                Search PDF tool guides
              </label>
              <div className="relative flex items-center bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xs focus-within:ring-2 focus-within:ring-brand-500/40 focus-within:border-brand-500 transition-all">
                <Search className="w-4 h-4 text-slate-400 ml-3.5 shrink-0" />
                <input
                  id="pdf-guide-search"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search a guide (e.g., merge, compress, OCR, password)..."
                  className="w-full bg-transparent px-3 py-3 text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="p-2 mr-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                Showing {totalDisplayedTools} tool {totalDisplayedTools === 1 ? 'guide' : 'guides'}
                {selectedCategory !== 'ALL' ? ` in ${CATEGORY_DESCRIPTIONS[selectedCategory]?.title || selectedCategory}` : ''}
              </p>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content Grid */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          {/* Left Sticky Category Sidebar */}
          <aside className="lg:col-span-3 lg:sticky lg:top-24 space-y-6">
            <div className="rounded-xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5">
              <h2 className="text-xs font-semibold tracking-wide text-slate-900 dark:text-slate-100 pb-3 mb-3 border-b border-slate-200/75 dark:border-slate-800">
                Guide Categories
              </h2>
              <ul className="space-y-1">
                <li>
                  <button
                    type="button"
                    onClick={() => setSelectedCategory('ALL')}
                    className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-[13px] transition-colors ${
                      selectedCategory === 'ALL'
                        ? 'bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300 font-semibold'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    <span>All PDF Tools</span>
                  </button>
                </li>
                {TOOL_CATEGORIES.map((cat) => {
                  const meta = CATEGORY_DESCRIPTIONS[cat.title] || { title: cat.title };
                  const isActive = selectedCategory === cat.title;
                  return (
                    <li key={cat.title}>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCategory(cat.title);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-[13px] text-left transition-colors ${
                          isActive
                            ? 'bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300 font-semibold'
                            : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
                        }`}
                      >
                        <span className="truncate">{meta.title}</span>
                        <span className="text-[11px] tabular-nums text-slate-400 ml-2 shrink-0">
                          {cat.items.length}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>

            {/* Client-Side Privacy Reminder */}
            <div className="rounded-xl border border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/25 p-5">
              <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 font-semibold text-sm mb-2">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>Private by Design</span>
              </div>
              <p className="text-xs leading-relaxed text-emerald-800/90 dark:text-emerald-200/80">
                Every workflow in this guide runs directly in your browser. Your PDFs stay on your device without server uploads.
              </p>
            </div>
          </aside>

          {/* Right Guides Feed */}
          <main className="lg:col-span-9 space-y-10">
            {/* 3-Step Quick Overview */}
            {!searchQuery && selectedCategory === 'ALL' && (
              <section className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-6 sm:p-7">
                <h2 className="text-base font-bold text-slate-900 dark:text-white mb-4">
                  How Every Toolazon PDF Tool Works
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-800 p-4">
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-brand-600 text-white text-xs font-bold mb-2">
                      1
                    </span>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Load Files Locally</h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                      Drag and drop PDFs, Word docs, or images straight into your browser tab.
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-800 p-4">
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-brand-600 text-white text-xs font-bold mb-2">
                      2
                    </span>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Preview &amp; Adjust</h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                      Inspect real page thumbnails, set options, or edit elements visually before exporting.
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-800 p-4">
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-brand-600 text-white text-xs font-bold mb-2">
                      3
                    </span>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Export Instantly</h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                      Download your finished PDF, Word, Excel, or image archive in seconds.
                    </p>
                  </div>
                </div>
              </section>
            )}

            {/* Category Blocks */}
            {categoryBlocks.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
                <p className="text-base font-semibold text-slate-900 dark:text-white">
                  No tool guides matched "{searchQuery}"
                </p>
                <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
                  Try searching another keyword such as "merge", "split", "password", or "convert".
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedCategory('ALL');
                  }}
                  className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold transition-colors"
                >
                  Show All Guides
                </button>
              </div>
            ) : (
              categoryBlocks.map((block) => (
                <section key={block.key} className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-3 border-b border-slate-200/80 dark:border-slate-800">
                    <div>
                      <h2 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
                        {block.title}
                      </h2>
                      {block.subtitle && (
                        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                          {block.subtitle}
                        </p>
                      )}
                    </div>
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-400 tabular-nums shrink-0">
                      {block.items.length} {block.items.length === 1 ? 'tool' : 'tools'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    {block.items.map(({ item, view, title, guide }) => {
                      const Icon = item.icon;
                      const iconTintClass = getIconBgTintClass(item.color);
                      return (
                        <article
                          key={`${block.key}-${item.id}`}
                          className="flex flex-col justify-between rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5 sm:p-6 hover:border-brand-300 dark:hover:border-brand-700 hover:shadow-md transition-[border-color,box-shadow]"
                        >
                          <div>
                            <div className="flex items-start gap-3.5 mb-3">
                              <div className={`p-2.5 rounded-xl shrink-0 ${iconTintClass}`}>
                                <Icon className={`w-5 h-5 ${item.color || 'text-slate-600 dark:text-slate-300'}`} aria-hidden="true" />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-2">
                                  <h3 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                                    {title}
                                  </h3>
                                  {item.isNew && (
                                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-emerald-50 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 shrink-0">
                                      New
                                    </span>
                                  )}
                                </div>
                                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                                  {guide.summary}
                                </p>
                              </div>
                            </div>

                            <ol className="mt-4 space-y-2 border-t border-slate-100 dark:border-slate-800/80 pt-4">
                              {guide.steps.map((stepText, sIdx) => (
                                <li key={sIdx} className="flex items-start gap-2.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                                  <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-[10px] mt-0.5 shrink-0 tabular-nums">
                                    {sIdx + 1}
                                  </span>
                                  <span>{stepText}</span>
                                </li>
                              ))}
                            </ol>

                            {guide.tip && (
                              <div className="mt-3.5 flex items-start gap-2 rounded-lg bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200/70 dark:border-amber-900/50 px-3 py-2 text-[11.5px] leading-relaxed text-amber-900 dark:text-amber-200">
                                <Lightbulb className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                                <span>{guide.tip}</span>
                              </div>
                            )}
                          </div>

                          <div className="mt-5 pt-3.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between">
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Browser Ready</span>
                            </span>
                            <button
                              type="button"
                              onClick={() => onNavigate(view)}
                              className="group inline-flex items-center gap-1.5 text-xs font-semibold text-brand-600 dark:text-brand-400 hover:text-brand-700 dark:hover:text-brand-300 transition-colors"
                            >
                              <span>Open {title}</span>
                              <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </section>
              ))
            )}

            {/* Common Guide Questions */}
            <section className="rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-6 sm:p-8">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-5">
                Frequently Asked PDF Guide Questions
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {GUIDE_FAQS.map((faq) => (
                  <div key={faq.q} className="space-y-1.5">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white leading-snug">
                      {faq.q}
                    </h3>
                    <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                      {faq.a}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          </main>
        </div>
      </div>
    </div>
  );
};

export default PdfGuidePage;
