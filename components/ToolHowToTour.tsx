import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import {
  HelpCircle,
  X,
  ChevronLeft,
  ChevronRight,
  Check,
  Compass,
  Lightbulb,
  RotateCcw,
} from 'lucide-react';
import { View } from '../types';

export interface TourStep {
  id: string;
  title: string;
  description: string;
  tip?: string;
  selector?: string;
  stageHint?: string;
  /** Marks steps that only appear after a document enters the workspace */
  isWorkspaceStep?: boolean;
}

export interface ToolTourConfig {
  toolName: string;
  tagline: string;
  autoNudgeOnWorkspace?: boolean;
  steps: TourStep[];
}

export const TOOL_TOURS: Partial<Record<View, ToolTourConfig>> = {
  'pdf-editor': {
    toolName: 'PDF Editor',
    tagline: 'Edit existing PDF text, sign pages, whiteout content, and search across documents.',
    autoNudgeOnWorkspace: true,
    steps: [
      {
        id: 'upload',
        title: 'Upload Your PDF Document',
        description:
          'Select any PDF from your device to render every page at full resolution locally in your browser.',
        tip: 'All editing stays 100% client-side — your file never leaves your computer.',
        selector: '[data-tour="pdf-editor-upload"]',
        stageHint: 'Upload step',
      },
      {
        id: 'text',
        title: 'Edit Existing Text or Add New Text',
        description:
          'Choose the Text tool, then click directly on existing PDF text to edit words inline while matching font, size, and color — or click blank space to add new text.',
        tip: 'Use the floating style bar above selected text to adjust bold, italic, alignment, size, or font.',
        selector: '[data-tour="pdf-editor-text"]',
        stageHint: 'Editor toolbar',
        isWorkspaceStep: true,
      },
      {
        id: 'sign-forms',
        title: 'Add Signatures, Links, Images & Checkmarks',
        description:
          'Open the Sign menu to draw, type, or upload a signature and stamp it anywhere. Use Links, Images, or Forms to insert clickable URLs, logos, and checkmarks.',
        tip: 'Saved signatures stay ready in your Sign dropdown for quick reuse across pages.',
        selector: '[data-tour="pdf-editor-sign"]',
        stageHint: 'Editor toolbar',
        isWorkspaceStep: true,
      },
      {
        id: 'annotate',
        title: 'Whiteout, Highlight & Draw Shapes',
        description:
          'Cover sensitive text cleanly with Whiteout, mark key lines with Annotate, or draw rectangles, circles, and lines with Shapes.',
        tip: 'Switch back to Select (cursor) anytime to drag, resize, duplicate, or delete any element.',
        selector: '[data-tour="pdf-editor-annotate"]',
        stageHint: 'Editor toolbar',
        isWorkspaceStep: true,
      },
      {
        id: 'search',
        title: 'Search & Highlight All Occurrences',
        description:
          'Click Search (or press Ctrl+F) to find every match of a keyword, jump between pages, highlight all occurrences in one click, or run Find & Replace.',
        tip: 'Toggle Match case or Whole word for precise legal or contract searches.',
        selector: '[data-tour="pdf-editor-search"]',
        stageHint: 'Editor toolbar · Shortcut Ctrl+F',
        isWorkspaceStep: true,
      },
      {
        id: 'apply',
        title: 'Undo Anytime & Apply Changes',
        description:
          'Made a mistake? Use Undo / Redo (Ctrl+Z / Ctrl+Y) anytime, then click Apply changes at the bottom to export your updated PDF.',
        tip: 'You can also rotate, zoom, delete, or insert blank pages using the controls above each page.',
        selector: '[data-tour="pdf-editor-apply"]',
        stageHint: 'Bottom bar',
        isWorkspaceStep: true,
      },
    ],
  },

  'merge-pdf': {
    toolName: 'Merge PDF',
    tagline: 'Combine multiple PDF documents in the exact order you need.',
    autoNudgeOnWorkspace: true,
    steps: [
      {
        id: 'upload',
        title: 'Select Multiple PDF Files',
        description:
          'Click Upload PDF files or drag and drop two or more PDFs onto the page to start building your combined document.',
        tip: 'You can select multiple files at once or append more files later.',
        selector: '[data-tour="merge-upload"]',
        stageHint: 'Upload step',
      },
      {
        id: 'reorder',
        title: 'Drag & Drop Cards to Reorder',
        description:
          'Drag and drop file cards directly to set your exact page sequence — or hover over any card to use up/down arrows and remove unwanted files.',
        tip: 'The final merged PDF follows this exact left-to-right grid order.',
        selector: '[data-tour="merge-grid"]',
        stageHint: 'Merge workspace',
        isWorkspaceStep: true,
      },
      {
        id: 'add-more',
        title: 'Add More PDFs or Clear',
        description:
          'Need another document? Click Add more files in the header bar or the dashed Add card at the end of the grid.',
        selector: '[data-tour="merge-add-more"]',
        stageHint: 'Top action bar',
        isWorkspaceStep: true,
      },
      {
        id: 'submit',
        title: 'Merge & Download Your Combined PDF',
        description:
          'Once your file order looks right, click Merge PDF files at the bottom to stitch all pages into a single PDF ready for download.',
        selector: '[data-tour="merge-submit"]',
        stageHint: 'Bottom action bar',
        isWorkspaceStep: true,
      },
    ],
  },

  'alternate-mix': {
    toolName: 'Alternate & Mix PDF Pages',
    tagline: 'Interleave odd and even PDF scans or alternate pages from 2 or more PDFs with custom step counts.',
    autoNudgeOnWorkspace: true,
    steps: [
      {
        id: 'upload',
        title: 'Upload Odd & Even PDF Files',
        description:
          'Click Upload PDF files or drag and drop two or more PDFs onto the page to start alternating pages.',
        tip: 'Place the odd pages PDF on the left and the even pages PDF on the right.',
        selector: '[data-tour="alternate-upload"]',
        stageHint: 'Upload step',
      },
      {
        id: 'order',
        title: 'Reorder Files & Set Pick Order or Step',
        description:
          'Drag and drop file cards (or use Swap Left / Right) to set document order, toggle Normal or Reverse Order per file, and adjust "Switch document after reading" step size.',
        tip: 'Use Reverse Order on the right file when even pages were scanned backwards (10, 8, 6, 4, 2).',
        selector: '[data-tour="alternate-grid"]',
        stageHint: 'Mix workspace',
        isWorkspaceStep: true,
      },
      {
        id: 'reverse-preset',
        title: 'One-Click Collate Reversed Even Preset',
        description:
          'Click Collate Reversed Even in the top bar to automatically keep the left (odd) file in Normal Order and switch the right (even) file to Reverse Order.',
        selector: '[data-tour="alternate-reverse-preset"]',
        stageHint: 'Top action bar',
        isWorkspaceStep: true,
      },
      {
        id: 'submit',
        title: 'Alternate, Mix & Download',
        description:
          'Verify the live Resulting Page Sequence Preview, then click Alternate & Mix at the bottom to build and download your collated PDF.',
        selector: '[data-tour="alternate-submit"]',
        stageHint: 'Bottom action bar',
        isWorkspaceStep: true,
      },
    ],
  },

  'create-forms': {
    toolName: 'Create PDF Forms',
    tagline: 'Design interactive, fillable AcroForm PDFs from scratch or on top of an existing PDF.',
    autoNudgeOnWorkspace: false,
    steps: [
      {
        id: 'mode',
        title: 'Start Blank or Upload an Existing PDF',
        description:
          'Use the mode tabs at the top to design on a clean blank sheet, overlay fields onto an uploaded PDF, or test everything in Preview Form.',
        selector: '[data-tour="forms-modes"]',
        stageHint: 'Top workspace header',
      },
      {
        id: 'palette',
        title: 'Drag or Click Form Elements',
        description:
          'Pick Text Input, Multiline Area, Checkbox, Radio Group, Dropdown, Date, Signature, Image Box, or Submit buttons from the left panel.',
        tip: 'Turn on Grid & Snap above the canvas for clean pixel-aligned form layouts.',
        selector: '[data-tour="forms-palette"]',
        stageHint: 'Left sidebar',
      },
      {
        id: 'properties',
        title: 'Customize Field Names & Validation',
        description:
          'Select any placed field on the canvas to edit its field ID, placeholder, required flag, dropdown options, colors, and font styling.',
        selector: '[data-tour="forms-properties"]',
        stageHint: 'Right inspector',
      },
      {
        id: 'download',
        title: 'Preview & Export Fillable AcroForm PDF',
        description:
          'Test required validation in Preview Form mode, then click Download PDF to export a standard fillable AcroForm compatible with Adobe Reader and browsers.',
        selector: '[data-tour="forms-download"]',
        stageHint: 'Top right toolbar',
      },
    ],
  },

  'organize-pdf': {
    toolName: 'Organize PDF',
    tagline: 'Reorder, rotate, insert blank pages, and remove unwanted pages visually.',
    autoNudgeOnWorkspace: true,
    steps: [
      {
        id: 'upload',
        title: 'Upload One or Multiple PDFs',
        description:
          'Upload your PDF files to inspect every page in an interactive thumbnail grid. Multi-file uploads stay queued at the top.',
        selector: '[data-tour="organize-upload"]',
        stageHint: 'Upload step',
      },
      {
        id: 'grid',
        title: 'Drag Pages to Reorder, Rotate, or Delete',
        description:
          'Drag any page thumbnail to change its position, or use the Rotate and Trash icons below each card.',
        selector: '[data-tour="organize-grid"]',
        stageHint: 'Page grid',
        isWorkspaceStep: true,
      },
      {
        id: 'save',
        title: 'Insert Blank Pages & Save',
        description:
          'Click Blank Page to append a fresh sheet anywhere, then click Save in the header bar to download your organized PDF.',
        selector: '[data-tour="organize-save"]',
        stageHint: 'Top bar',
        isWorkspaceStep: true,
      },
    ],
  },

  'split-pdf': {
    toolName: 'Split PDF',
    tagline: 'Split long documents visually at scissors markers or automatically by keyword.',
    autoNudgeOnWorkspace: true,
    steps: [
      {
        id: 'upload',
        title: 'Upload PDF File(s)',
        description:
          'Upload one or more PDFs to load page thumbnails with interactive split markers between pages.',
        selector: '[data-tour="split-upload"]',
        stageHint: 'Upload step',
      },
      {
        id: 'scissors',
        title: 'Click Scissors Icons Between Pages',
        description:
          'Click any scissors marker between two pages to toggle a split boundary. Active splits highlight with a dashed divider line.',
        selector: '[data-tour="split-workspace"]',
        stageHint: 'Page stream',
        isWorkspaceStep: true,
      },
      {
        id: 'text-split',
        title: 'Auto-Split by Keyword or OCR',
        description:
          'Use Split by Text in the header to automatically place split points before pages matching keywords such as "Invoice #" or "Chapter" — even on scanned PDFs.',
        selector: '[data-tour="split-by-text"]',
        stageHint: 'Header toolbar',
        isWorkspaceStep: true,
      },
      {
        id: 'export',
        title: 'Download All Split Parts as a ZIP',
        description:
          'Click Split PDF at the bottom to package each segment as its own numbered PDF inside one ZIP archive.',
        selector: '[data-tour="split-submit"]',
        stageHint: 'Bottom bar',
        isWorkspaceStep: true,
      },
    ],
  },

  'batch-rename': {
    toolName: 'Batch Rename PDFs',
    tagline: 'Standardize dozens of PDF filenames with patterns, drag-and-drop sequence ordering, and undo history.',
    autoNudgeOnWorkspace: true,
    steps: [
      {
        id: 'upload',
        title: 'Add Multiple PDFs to Rename',
        description:
          'Drop or select all PDFs you want to rename in one batch. Only files you choose are processed locally.',
        selector: '[data-tour="batch-rename-upload"]',
        stageHint: 'Upload step',
      },
      {
        id: 'patterns',
        title: 'Pick a Common Pattern or Custom Rules',
        description:
          'Select templates like Date_Filename or Sequential_Filename from Common Patterns, or configure prefix, suffix, text replacement, and zero-padded counters.',
        selector: '[data-tour="batch-rename-patterns"]',
        stageHint: 'Naming rules panel',
        isWorkspaceStep: true,
      },
      {
        id: 'table',
        title: 'Drag Rows to Reorder Sequence',
        description:
          'Drag any row handle in the Filename Preview table to update sequence numbers live, or click inline edit to customize individual output names.',
        selector: '[data-tour="batch-rename-table"]',
        stageHint: 'Preview table',
        isWorkspaceStep: true,
      },
      {
        id: 'process',
        title: 'Execute Batch Rename & Download ZIP',
        description:
          'Click Rename PDFs in the sticky header to run with live progress feedback. You can undo or restore previous batches anytime from History.',
        selector: '[data-tour="batch-rename-submit"]',
        stageHint: 'Sticky header',
        isWorkspaceStep: true,
      },
    ],
  },

  'crop-pdf': {
    toolName: 'Crop PDF',
    tagline: 'Trim PDF margins visually across all pages, page-by-page, or odd/even layouts.',
    autoNudgeOnWorkspace: true,
    steps: [
      {
        id: 'upload',
        title: 'Upload PDF(s) to Crop',
        description: 'Select one or multiple PDF files to inspect their margins visually.',
        selector: '[data-tour="crop-upload"]',
        stageHint: 'Upload step',
      },
      {
        id: 'modes',
        title: 'Choose Blended, Page-by-Page, or Odd & Even',
        description:
          'Blended previews your first 5 pages layered together so one crop fits all pages safely; Odd & Even handles duplex book scans.',
        selector: '[data-tour="crop-modes"]',
        stageHint: 'Top bar',
        isWorkspaceStep: true,
      },
      {
        id: 'box',
        title: 'Drag Handles or Click Auto-Crop',
        description:
          'Drag the corner handles on the preview or enter exact margins in inches or centimeters.',
        selector: '[data-tour="crop-controls"]',
        stageHint: 'Margin controls',
        isWorkspaceStep: true,
      },
      {
        id: 'apply',
        title: 'Apply Crop to Document',
        description:
          'Click Crop PDF at the bottom to trim the document cleanly without recompressing vector text.',
        selector: '[data-tour="crop-submit"]',
        stageHint: 'Bottom bar',
        isWorkspaceStep: true,
      },
    ],
  },

  'watermark-pdf': {
    toolName: 'Watermark PDF',
    tagline: 'Stamp custom text or image watermarks across queued PDFs.',
    autoNudgeOnWorkspace: false,
    steps: [
      {
        id: 'type',
        title: 'Choose Text or Image Watermark',
        description: 'Enter custom text such as CONFIDENTIAL or upload a transparent PNG/JPG logo.',
        stageHint: 'Watermark settings',
      },
      {
        id: 'style',
        title: 'Tune Rotation, Opacity & Placement',
        description: 'Preview placement live on the document thumbnail before batch stamping all queued PDFs.',
        stageHint: 'Live preview',
      },
      {
        id: 'apply',
        title: 'Stamp All Queued PDFs',
        description: 'Click Watermark PDF to process every queued document and download individually or as a ZIP.',
        stageHint: 'Queue execution',
      },
    ],
  },

  'header-footer': {
    toolName: 'Header & Footer',
    tagline: 'Insert consistent page numbers, dates, and titles in document margins.',
    autoNudgeOnWorkspace: false,
    steps: [
      {
        id: 'layout',
        title: 'Pick Header / Footer Position & Style',
        description: 'Choose left, center, or right alignment, font styling, and optional dynamic tokens like Page X of Y.',
        stageHint: 'Format options',
      },
      {
        id: 'range',
        title: 'Set Page Range Exclusions',
        description: 'Optionally skip cover pages or customize the starting page number.',
        stageHint: 'Page numbering',
      },
      {
        id: 'apply',
        title: 'Apply Across Queue',
        description: 'Run across all queued PDFs and download single documents or a ZIP bundle.',
        stageHint: 'Queue execution',
      },
    ],
  },

  'bates-numbering': {
    toolName: 'Bates Numbering',
    tagline: 'Stamp continuous legal and archival Bates identifiers across multiple PDFs.',
    autoNudgeOnWorkspace: false,
    steps: [
      {
        id: 'order',
        title: 'Verify File Sequence',
        description: 'Reorder queued PDFs so Bates counters increment smoothly from the last page of one file to the first page of the next.',
        stageHint: 'File queue',
      },
      {
        id: 'format',
        title: 'Configure Prefix, Digits & Starting Number',
        description: 'Set formats like CASE-0001 with custom margin placement, font size, and color.',
        stageHint: 'Bates configuration',
      },
      {
        id: 'export',
        title: 'Stamp & Download ZIP',
        description: 'Apply continuous Bates numbers across all documents and download the stamped archive.',
        stageHint: 'Export ZIP',
      },
    ],
  },

  'extract-pages': {
    toolName: 'Extract Pages',
    tagline: 'Select specific pages visually or by range and save them as a new PDF.',
    autoNudgeOnWorkspace: false,
    steps: [
      {
        id: 'select',
        title: 'Click Pages or Type Page Ranges',
        description: 'Click thumbnails directly in the grid or enter ranges such as 1-3, 5, 8-10.',
        stageHint: 'Page grid',
      },
      {
        id: 'extract',
        title: 'Extract Selected Pages',
        description: 'Export your chosen pages into a clean standalone PDF without altering the original file.',
        stageHint: 'Bottom bar',
      },
    ],
  },

  'delete-pages': {
    toolName: 'Delete Pages',
    tagline: 'Remove unwanted pages from a PDF by clicking thumbnails.',
    autoNudgeOnWorkspace: false,
    steps: [
      {
        id: 'mark',
        title: 'Click Pages to Mark for Removal',
        description: 'Click any page card (or use odd/even quick helpers) to mark it for deletion.',
        stageHint: 'Page grid',
      },
      {
        id: 'apply',
        title: 'Apply Changes & Save',
        description: 'All unmarked pages are preserved cleanly in your downloaded PDF.',
        stageHint: 'Bottom bar',
      },
    ],
  },

  'deskew-pdf': {
    toolName: 'Deskew PDF',
    tagline: 'Straighten crooked scanned PDF pages automatically or with manual angle tuning.',
    autoNudgeOnWorkspace: false,
    steps: [
      {
        id: 'detect',
        title: 'Auto-Detect Page Skew',
        description: 'Run automatic angle detection on scanned pages or adjust the tilt slider per page.',
        stageHint: 'Page preview',
      },
      {
        id: 'save',
        title: 'Straighten & Export PDF',
        description: 'Save the deskewed PDF with crisp aligned pages ready for reading or OCR.',
        stageHint: 'Bottom bar',
      },
    ],
  },

  'flip-pdf': {
    toolName: 'Flip PDF',
    tagline: 'Mirror PDF pages horizontally, vertically, or both with an instant live preview.',
    autoNudgeOnWorkspace: true,
    steps: [
      {
        id: 'upload',
        title: 'Upload Your PDF Document',
        description:
          'Select one or more PDFs from your computer or drag and drop them onto the upload zone to render crisp page thumbnails.',
        tip: 'All page rendering and flipping runs 100% locally in your browser.',
        selector: '[data-tour="flip-upload"]',
        stageHint: 'Upload step',
      },
      {
        id: 'controls',
        title: 'Choose Scope & Flip Horizontal, Vertical, or Both',
        description:
          'Pick All, Current, Odd, or Even pages, then toggle Flip Horizontal, Flip Vertical, or Both (H + V) to mirror pages immediately.',
        tip: 'Switch between All and Current Page anytime to combine different mirror directions within one PDF.',
        selector: '[data-tour="flip-controls"]',
        stageHint: 'Top studio toolbar',
        isWorkspaceStep: true,
      },
      {
        id: 'preview',
        title: 'Inspect Live Preview & Side-by-Side Compare',
        description:
          'Check the mirrored result in real time, zoom in to inspect details, toggle center Axis Guides, or turn on Compare Original to view before and after side-by-side.',
        selector: '[data-tour="flip-preview"]',
        stageHint: 'Live preview stage',
        isWorkspaceStep: true,
      },
      {
        id: 'pages',
        title: 'Fine-Tune Individual Pages',
        description:
          'Click any thumbnail in the Pages Overview grid to preview it, or use each card’s H and V toggles to flip specific pages independently.',
        selector: '[data-tour="flip-pages"]',
        stageHint: 'Pages overview grid',
        isWorkspaceStep: true,
      },
      {
        id: 'export',
        title: 'Apply Flip & Download Your PDF',
        description:
          'Once your live preview looks right, click Apply Flip & Download PDF at the bottom to save your mirrored PDF document.',
        selector: '[data-tour="flip-export"]',
        stageHint: 'Bottom action bar',
        isWorkspaceStep: true,
      },
    ],
  },
};

const COMPLETED_STORAGE_KEY = 'toolazon_tour_completed_v1';
const DISMISSED_NUDGE_KEY = 'toolazon_tour_nudge_dismissed_v1';

function readStorageMap(key: string): Record<string, boolean> {
  try {
    if (typeof window === 'undefined' || !('localStorage' in window)) return {};
    const raw = window.localStorage.getItem(key);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeStorageFlag(key: string, toolView: View) {
  try {
    if (typeof window === 'undefined' || !('localStorage' in window)) return;
    const current = readStorageMap(key);
    current[toolView] = true;
    window.localStorage.setItem(key, JSON.stringify(current));
  } catch {
    // ignore storage errors
  }
}

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface ToolHowToTourProps {
  toolView: View;
}

const ToolHowToTour: React.FC<ToolHowToTourProps> = ({ toolView }) => {
  const config = TOOL_TOURS[toolView];
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [showFirstTimeNudge, setShowFirstTimeNudge] = useState(false);
  const [hasCompleted, setHasCompleted] = useState<boolean>(() =>
    Boolean(readStorageMap(COMPLETED_STORAGE_KEY)[toolView])
  );
  const [spotlightRect, setSpotlightRect] = useState<SpotlightRect | null>(null);
  const popoverContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setPopoverOpen(false);
    setTourOpen(false);
    setStepIndex(0);
    setShowFirstTimeNudge(false);
    setSpotlightRect(null);
    setHasCompleted(Boolean(readStorageMap(COMPLETED_STORAGE_KEY)[toolView]));
  }, [toolView]);

  // First-time post-interaction workspace nudge (never triggered on initial upload screen)
  useEffect(() => {
    if (!config || !config.autoNudgeOnWorkspace) return;
    const alreadyCompleted = Boolean(readStorageMap(COMPLETED_STORAGE_KEY)[toolView]);
    const alreadyDismissed = Boolean(readStorageMap(DISMISSED_NUDGE_KEY)[toolView]);
    if (alreadyCompleted || alreadyDismissed) return;

    const workspaceSelectors = config.steps
      .filter((s) => s.isWorkspaceStep && s.selector)
      .map((s) => s.selector as string);
    if (workspaceSelectors.length === 0) return;

    const checkWorkspaceReady = () => {
      for (const sel of workspaceSelectors) {
        const el = document.querySelector(sel);
        if (el) {
          const rect = el.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) {
            setShowFirstTimeNudge(true);
            return true;
          }
        }
      }
      return false;
    };

    if (checkWorkspaceReady()) return;

    const observer = new MutationObserver(() => {
      if (checkWorkspaceReady()) {
        observer.disconnect();
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });

    return () => observer.disconnect();
  }, [toolView, config]);

  useEffect(() => {
    const handleExternalToggle = () => {
      setShowFirstTimeNudge(false);
      setPopoverOpen((prev) => !prev);
    };
    window.addEventListener('toolazon:toggle-tour', handleExternalToggle);
    return () => window.removeEventListener('toolazon:toggle-tour', handleExternalToggle);
  }, []);

  useEffect(() => {
    if (!popoverOpen) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-tour-trigger]')) {
        return;
      }
      if (
        popoverContainerRef.current &&
        !popoverContainerRef.current.contains(e.target as Node)
      ) {
        setPopoverOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [popoverOpen]);

  const activeStep: TourStep | undefined = config?.steps[stepIndex];

  const measureSpotlight = useCallback(() => {
    if (!tourOpen || !activeStep?.selector) {
      setSpotlightRect(null);
      return;
    }
    const el = document.querySelector(activeStep.selector) as HTMLElement | null;
    if (!el) {
      setSpotlightRect(null);
      return;
    }
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      setSpotlightRect(null);
      return;
    }
    const pad = 6;
    setSpotlightRect({
      top: Math.max(4, rect.top - pad),
      left: Math.max(4, rect.left - pad),
      width: rect.width + pad * 2,
      height: rect.height + pad * 2,
    });
  }, [tourOpen, activeStep]);

  useEffect(() => {
    if (!tourOpen) {
      setSpotlightRect(null);
      return;
    }

    if (activeStep?.selector) {
      const el = document.querySelector(activeStep.selector) as HTMLElement | null;
      if (el) {
        try {
          el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
        } catch {
          // ignore
        }
      }
    }

    const timer = window.setTimeout(measureSpotlight, 180);
    measureSpotlight();

    window.addEventListener('resize', measureSpotlight);
    window.addEventListener('scroll', measureSpotlight, true);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('resize', measureSpotlight);
      window.removeEventListener('scroll', measureSpotlight, true);
    };
  }, [tourOpen, stepIndex, activeStep, measureSpotlight]);

  const finishTour = useCallback(() => {
    setTourOpen(false);
    setPopoverOpen(false);
    setShowFirstTimeNudge(false);
    setHasCompleted(true);
    writeStorageFlag(COMPLETED_STORAGE_KEY, toolView);
    writeStorageFlag(DISMISSED_NUDGE_KEY, toolView);
  }, [toolView]);

  const dismissNudge = () => {
    setShowFirstTimeNudge(false);
    writeStorageFlag(DISMISSED_NUDGE_KEY, toolView);
  };

  const startTourAt = (index = 0) => {
    setPopoverOpen(false);
    setShowFirstTimeNudge(false);
    setStepIndex(index);
    setTourOpen(true);
  };

  useEffect(() => {
    if (!tourOpen && !popoverOpen && !showFirstTimeNudge) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (tourOpen) {
          setTourOpen(false);
          writeStorageFlag(DISMISSED_NUDGE_KEY, toolView);
        } else if (popoverOpen) {
          setPopoverOpen(false);
        } else if (showFirstTimeNudge) {
          dismissNudge();
        }
      } else if (tourOpen && config) {
        if (e.key === 'ArrowRight') {
          if (stepIndex < config.steps.length - 1) {
            setStepIndex((i) => i + 1);
          } else {
            finishTour();
          }
        } else if (e.key === 'ArrowLeft') {
          setStepIndex((i) => Math.max(0, i - 1));
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [tourOpen, popoverOpen, showFirstTimeNudge, stepIndex, config, toolView, finishTour]);

  const tourCardStyle = useMemo<React.CSSProperties>(() => {
    if (typeof window === 'undefined' || !spotlightRect) {
      return {};
    }
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (vw < 640) {
      return {};
    }
    const cardW = 360;
    const estimatedCardH = 260;
    const gap = 14;

    const spaceBelow = vh - (spotlightRect.top + spotlightRect.height);
    const spaceAbove = spotlightRect.top;

    let top: number;
    if (spaceBelow >= estimatedCardH + gap) {
      top = spotlightRect.top + spotlightRect.height + gap;
    } else if (spaceAbove >= estimatedCardH + gap) {
      top = spotlightRect.top - estimatedCardH - gap;
    } else {
      top = Math.max(
        16,
        Math.min(
          vh - estimatedCardH - 16,
          spotlightRect.top + spotlightRect.height / 2 - estimatedCardH / 2
        )
      );
    }

    const centeredLeft = spotlightRect.left + spotlightRect.width / 2 - cardW / 2;
    const left = Math.max(16, Math.min(vw - cardW - 16, centeredLeft));

    return {
      position: 'fixed',
      top: `${Math.round(top)}px`,
      left: `${Math.round(left)}px`,
      width: `${cardW}px`,
    };
  }, [spotlightRect]);

  if (!config) return null;

  const totalSteps = config.steps.length;
  const isFirstStep = stepIndex === 0;
  const isLastStep = stepIndex === totalSteps - 1;

  const handleStartFromWorkspaceOrFirst = () => {
    const firstVisibleIdx = config.steps.findIndex((s) => {
      if (!s.selector) return false;
      const el = document.querySelector(s.selector);
      if (!el) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    });
    startTourAt(firstVisibleIdx >= 0 ? firstVisibleIdx : 0);
  };

  const isCreateForms = toolView === 'create-forms';

  return (
    <>
      <div
        ref={popoverContainerRef}
        className={
          isCreateForms
            ? 'fixed top-36 right-4 lg:right-[21.5rem] z-[45] flex flex-col items-end gap-2.5 font-sans'
            : 'fixed bottom-24 left-4 md:left-6 z-[45] flex flex-col items-start gap-2.5 font-sans'
        }
      >
        {popoverOpen && !tourOpen && (
          <div
            role="dialog"
            aria-label={`How to use ${config.toolName}`}
            className="w-[calc(100vw-2rem)] sm:w-[360px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl overflow-hidden animate-in fade-in slide-in-from-bottom-2"
          >
            <div className="px-4 py-3 bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                  How to use · {totalSteps} steps
                </div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                  {config.toolName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPopoverOpen(false)}
                aria-label="Close how to use guide"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-700 transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {config.tagline}
              </p>

              <ol className="space-y-1.5 max-h-60 overflow-y-auto pr-0.5">
                {config.steps.map((step, idx) => {
                  const num = String(idx + 1).padStart(2, '0');
                  return (
                    <li key={step.id}>
                      <button
                        type="button"
                        onClick={() => startTourAt(idx)}
                        className="w-full text-left px-3 py-2 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 hover:border-brand-300 dark:hover:border-brand-700 hover:bg-brand-50/50 dark:hover:bg-brand-950/30 transition-colors group flex items-start gap-2.5"
                      >
                        <span className="text-[11px] font-mono font-bold text-brand-600 dark:text-brand-400 tabular-nums pt-0.5 shrink-0">
                          {num}.
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold text-slate-800 dark:text-slate-100 group-hover:text-brand-700 dark:group-hover:text-brand-300 truncate">
                            {step.title}
                          </div>
                          {step.stageHint && (
                            <div className="text-[11px] text-slate-400 dark:text-slate-500 truncate">
                              {step.stageHint}
                            </div>
                          )}
                        </div>
                        <ChevronRight className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 group-hover:text-brand-500 shrink-0 mt-0.5" />
                      </button>
                    </li>
                  );
                })}
              </ol>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleStartFromWorkspaceOrFirst}
                  className="flex-1 bg-brand-500 hover:bg-brand-600 text-white text-xs font-bold py-2.5 px-4 rounded-lg shadow-xs flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                >
                  {hasCompleted ? (
                    <>
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Replay Guided Tour</span>
                    </>
                  ) : (
                    <>
                      <Compass className="w-3.5 h-3.5" />
                      <span>Start Guided Tour</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {showFirstTimeNudge && !popoverOpen && !tourOpen && (
          <div
            role="status"
            className="w-[calc(100vw-2rem)] sm:w-[320px] bg-white dark:bg-slate-900 border border-brand-200 dark:border-brand-800 rounded-xl shadow-xl p-3.5 animate-in fade-in slide-in-from-bottom-2"
          >
            <div className="flex items-start justify-between gap-2 mb-1.5">
              <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                First time in {config.toolName}?
              </div>
              <button
                type="button"
                onClick={dismissNudge}
                aria-label="Dismiss tour prompt"
                className="p-0.5 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed mb-3">
              Take a quick {totalSteps}-step interactive walkthrough of the workspace controls.
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleStartFromWorkspaceOrFirst}
                className="bg-brand-500 hover:bg-brand-600 text-white text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Start Tour
              </button>
              <button
                type="button"
                onClick={dismissNudge}
                className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {!isCreateForms && (
          <button
            type="button"
            onClick={() => {
              setShowFirstTimeNudge(false);
              setPopoverOpen((prev) => !prev);
            }}
            aria-expanded={popoverOpen}
            className={`inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border text-xs font-semibold shadow-lg transition-colors whitespace-nowrap shrink-0 ${
              popoverOpen
                ? 'bg-brand-500 text-white border-brand-600'
                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-brand-400 dark:hover:border-brand-500 hover:text-brand-600 dark:hover:text-brand-400'
            }`}
            title={`How to use ${config.toolName}`}
          >
            <HelpCircle className="w-4 h-4 shrink-0" />
            <span>How to use</span>
          </button>
        )}
      </div>

      {tourOpen && activeStep && (
        <div
          className="fixed inset-0 z-[130] font-sans"
          role="dialog"
          aria-modal="true"
          aria-label={`${config.toolName} guided tour`}
        >
          <div
            className="fixed inset-0"
            onClick={() => {
              setTourOpen(false);
              writeStorageFlag(DISMISSED_NUDGE_KEY, toolView);
            }}
            style={{
              backgroundColor: spotlightRect ? 'transparent' : 'rgba(15, 23, 42, 0.58)',
            }}
          />

          {spotlightRect && (
            <div
              className="fixed rounded-xl pointer-events-none transition-all duration-200 ease-out ring-2 ring-brand-500 dark:ring-brand-400"
              style={{
                top: spotlightRect.top,
                left: spotlightRect.left,
                width: spotlightRect.width,
                height: spotlightRect.height,
                boxShadow: '0 0 0 9999px rgba(15, 23, 42, 0.56)',
              }}
            />
          )}

          <div
            style={spotlightRect ? tourCardStyle : undefined}
            onClick={(e) => e.stopPropagation()}
            className={
              spotlightRect
                ? 'fixed inset-x-4 bottom-4 sm:inset-x-auto sm:bottom-auto z-[135] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl overflow-hidden animate-in fade-in duration-150'
                : 'fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-[135] w-[calc(100vw-2rem)] max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl overflow-hidden animate-in fade-in duration-150'
            }
          >
            <div className="h-1 w-full bg-slate-100 dark:bg-slate-800">
              <div
                className="h-full bg-brand-500 transition-all duration-200"
                style={{ width: `${Math.round(((stepIndex + 1) / totalSteps) * 100)}%` }}
              />
            </div>

            <div className="p-5">
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums truncate">
                  {config.toolName} · Step {stepIndex + 1} of {totalSteps}
                  {activeStep.stageHint ? ` · ${activeStep.stageHint}` : ''}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setTourOpen(false);
                    writeStorageFlag(DISMISSED_NUDGE_KEY, toolView);
                  }}
                  aria-label="Close tour"
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <h3 className="text-base font-bold text-slate-900 dark:text-white mb-2">
                {activeStep.title}
              </h3>

              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {activeStep.description}
              </p>

              {!spotlightRect && activeStep.selector && activeStep.isWorkspaceStep && (
                <p className="mt-2.5 text-xs text-slate-500 dark:text-slate-400">
                  Tip: This control highlights automatically once you upload a file into the workspace.
                </p>
              )}

              {activeStep.tip && (
                <div className="mt-3 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300">
                  <Lightbulb className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                  <span>{activeStep.tip}</span>
                </div>
              )}

              <div className="mt-5 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                <div className="flex items-center gap-1" aria-label="Tour step progress">
                  {config.steps.map((s, idx) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setStepIndex(idx)}
                      aria-label={`Go to step ${idx + 1}: ${s.title}`}
                      className={`h-1.5 rounded-full transition-all ${
                        idx === stepIndex
                          ? 'w-5 bg-brand-500'
                          : idx < stepIndex
                          ? 'w-2 bg-brand-300 dark:bg-brand-700'
                          : 'w-2 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600'
                      }`}
                    />
                  ))}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {!isFirstStep && (
                    <button
                      type="button"
                      onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      <span>Back</span>
                    </button>
                  )}

                  {isLastStep ? (
                    <button
                      type="button"
                      onClick={finishTour}
                      className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-brand-500 hover:bg-brand-600 text-white text-xs font-bold transition-colors whitespace-nowrap shrink-0"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Done</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setStepIndex((i) => Math.min(totalSteps - 1, i + 1))}
                      className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-brand-500 hover:bg-brand-600 text-white text-xs font-bold transition-colors whitespace-nowrap shrink-0"
                    >
                      <span>Next</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default ToolHowToTour;
