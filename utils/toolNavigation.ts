import { TOOL_CATEGORIES } from '../constants';
import { ToolItem, View } from '../types';

export const TOOL_VIEWS: ReadonlySet<View> = new Set<View>([
  'extract-pages',
  'compress-pdf',
  'merge-pdf',
  'alternate-mix',
  'delete-pages',
  'crop-pdf',
  'pdf-editor',
  'pdf-to-word',
  'split-pdf',
  'split-half',
  'split-size',
  'split-bookmarks',
  'pdf-text',
  'repair-pdf',
  'word-pdf',
  'pdf-ppt',
  'ppt-pdf',
  'rotate-pdf',
  'nup-pdf',
  'extract-images',
  'compare-pdf',
  'redact-pdf',
  'invert-pdf',
  'insert-pages',
  'barcode-generator',
  'markdown-to-pdf',
  'pdf-inspector',
  'edit-metadata',
  'organize-pdf',
  'header-footer',
  'excel-to-pdf',
  'pdf-to-jpg',
  'pdf-to-excel',
  'ocr-pdf',
  'image-to-text',
  'create-forms',
  'unlock-pdf',
  'protect-pdf',
  'certificate-sign',
  'watermark-pdf',
  'grayscale-pdf',
  'flatten-pdf',
  'resize-pdf',
  'bates-numbering',
  'batch-rename',
  'generate-qr-code',
  'flip-pdf',
  'deskew-pdf',
  'jpg-to-pdf',
  'html-to-pdf',
]);

export function isToolView(view: string): view is View {
  return TOOL_VIEWS.has(view as View);
}

export function getViewForToolId(toolId: string): View {
  if (toolId === 'extract' || toolId === 'extract-2') return 'extract-pages';
  if (toolId === 'compress' || toolId === 'compress-2') return 'compress-pdf';
  if (toolId === 'merge' || toolId === 'merge-2') return 'merge-pdf';
  if (toolId === 'delete-pages' || toolId === 'delete-pages-2') return 'delete-pages';
  if (toolId === 'crop') return 'crop-pdf';
  if (toolId === 'pdf-editor' || toolId === 'pdf-editor-2' || toolId === 'fill-sign' || toolId === 'fill-sign-2') return 'pdf-editor';
  if (toolId === 'pdf-to-word' || toolId === 'pdf-word-2') return 'pdf-to-word';
  if (toolId === 'pdf-ppt') return 'pdf-ppt';
  if (toolId === 'pdf-text') return 'pdf-text';
  if (toolId === 'split' || toolId === 'split-pages' || toolId === 'split-text') return 'split-pdf';
  if (toolId === 'split-bookmarks') return 'split-bookmarks';
  if (toolId === 'split-half') return 'split-half';
  if (toolId === 'split-size') return 'split-size';
  if (toolId === 'edit-metadata') return 'edit-metadata';
  if (toolId === 'organize') return 'organize-pdf';
  if (toolId === 'alternate') return 'alternate-mix';
  if (toolId === 'header-footer' || toolId === 'page-numbers') return 'header-footer';
  if (toolId === 'excel-pdf') return 'excel-to-pdf';
  if (toolId === 'pdf-jpg') return 'pdf-to-jpg';
  if (toolId === 'pdf-excel') return 'pdf-to-excel';
  if (toolId === 'ocr') return 'ocr-pdf';
  if (toolId === 'image-to-text' || toolId === 'img-to-text' || toolId === 'image-ocr') return 'image-to-text';
  if (toolId === 'create-forms') return 'create-forms';
  if (toolId === 'unlock') return 'unlock-pdf';
  if (toolId === 'protect') return 'protect-pdf';
  if (toolId === 'certificate-sign' || toolId === 'sign-pdf' || toolId === 'digital-signature' || toolId === 'verify-signature') return 'certificate-sign';
  if (toolId === 'watermark') return 'watermark-pdf';
  if (toolId === 'grayscale') return 'grayscale-pdf';
  if (toolId === 'flatten') return 'flatten-pdf';
  if (toolId === 'resize') return 'resize-pdf';
  if (toolId === 'bates') return 'bates-numbering';
  if (toolId === 'batch-rename') return 'batch-rename';
  if (toolId === 'generate-qr-code' || toolId === 'qr-code') return 'generate-qr-code';
  if (toolId === 'flip-pdf' || toolId === 'flip') return 'flip-pdf';
  if (toolId === 'deskew') return 'deskew-pdf';
  if (toolId === 'jpg-pdf') return 'jpg-to-pdf';
  if (toolId === 'html-pdf') return 'html-to-pdf';
  if (toolId === 'word-pdf') return 'word-pdf';
  if (toolId === 'ppt-pdf') return 'ppt-pdf';
  if (toolId === 'repair' || toolId === 'repair-pdf') return 'repair-pdf';
  if (toolId === 'rotate-pdf') return 'rotate-pdf';
  if (toolId === 'nup-pdf') return 'nup-pdf';
  if (toolId === 'extract-images') return 'extract-images';
  if (toolId === 'compare-pdf') return 'compare-pdf';
  if (toolId === 'redact-pdf') return 'redact-pdf';
  if (toolId === 'invert-pdf') return 'invert-pdf';
  if (toolId === 'insert-pages') return 'insert-pages';
  if (toolId === 'barcode-generator') return 'barcode-generator';
  if (toolId === 'markdown-to-pdf') return 'markdown-to-pdf';
  if (toolId === 'pdf-inspector') return 'pdf-inspector';
  return 'home';
}

export interface SearchableTool {
  item: ToolItem;
  view: View;
  category: string;
}

const CANONICAL_ID_BY_VIEW: Partial<Record<View, string>> = {
  'extract-pages': 'extract',
  'compress-pdf': 'compress',
  'merge-pdf': 'merge',
  'alternate-mix': 'alternate',
  'delete-pages': 'delete-pages',
  'crop-pdf': 'crop',
  'pdf-editor': 'pdf-editor',
  'pdf-to-word': 'pdf-to-word',
  'split-pdf': 'split',
  'split-half': 'split-half',
  'split-size': 'split-size',
  'split-bookmarks': 'split-bookmarks',
  'pdf-text': 'pdf-text',
  'repair-pdf': 'repair',
  'word-pdf': 'word-pdf',
  'pdf-ppt': 'pdf-ppt',
  'ppt-pdf': 'ppt-pdf',
  'rotate-pdf': 'rotate-pdf',
  'nup-pdf': 'nup-pdf',
  'extract-images': 'extract-images',
  'compare-pdf': 'compare-pdf',
  'redact-pdf': 'redact-pdf',
  'invert-pdf': 'invert-pdf',
  'insert-pages': 'insert-pages',
  'barcode-generator': 'barcode-generator',
  'markdown-to-pdf': 'markdown-to-pdf',
  'pdf-inspector': 'pdf-inspector',
  'edit-metadata': 'edit-metadata',
  'organize-pdf': 'organize',
  'header-footer': 'header-footer',
  'excel-to-pdf': 'excel-pdf',
  'pdf-to-jpg': 'pdf-jpg',
  'pdf-to-excel': 'pdf-excel',
  'ocr-pdf': 'ocr',
  'image-to-text': 'image-to-text',
  'create-forms': 'create-forms',
  'unlock-pdf': 'unlock',
  'protect-pdf': 'protect',
  'certificate-sign': 'certificate-sign',
  'watermark-pdf': 'watermark',
  'grayscale-pdf': 'grayscale',
  'flatten-pdf': 'flatten',
  'resize-pdf': 'resize',
  'bates-numbering': 'bates',
  'batch-rename': 'batch-rename',
  'generate-qr-code': 'generate-qr-code',
  'flip-pdf': 'flip-pdf',
  'deskew-pdf': 'deskew',
  'jpg-to-pdf': 'jpg-pdf',
  'html-to-pdf': 'html-pdf',
};

const ALL_ITEMS_BY_ID: Record<string, ToolItem> = {};
const UNIQUE_SEARCHABLE_TOOLS: SearchableTool[] = [];
const SEEN_TITLES = new Set<string>();

for (const category of TOOL_CATEGORIES) {
  for (const item of category.items) {
    ALL_ITEMS_BY_ID[item.id] = item;
    const normalizedTitle = item.title.trim().toLowerCase();
    if (!SEEN_TITLES.has(normalizedTitle)) {
      SEEN_TITLES.add(normalizedTitle);
      UNIQUE_SEARCHABLE_TOOLS.push({
        item,
        view: getViewForToolId(item.id),
        category: category.title,
      });
    }
  }
}

export const SEARCHABLE_TOOLS: SearchableTool[] = UNIQUE_SEARCHABLE_TOOLS;

export function getToolMetaForView(view: View): ToolItem | undefined {
  const canonicalId = CANONICAL_ID_BY_VIEW[view];
  if (canonicalId && ALL_ITEMS_BY_ID[canonicalId]) {
    return ALL_ITEMS_BY_ID[canonicalId];
  }
  const match = UNIQUE_SEARCHABLE_TOOLS.find((t) => t.view === view);
  return match?.item;
}

const DUPLICATE_TOOL_ID_ALIASES: Record<string, string> = {
  'pdf-editor-2': 'pdf-editor',
  'compress-2': 'compress',
  'delete-pages-2': 'delete-pages',
  'merge-2': 'merge',
  'fill-sign-2': 'fill-sign',
  'pdf-word-2': 'pdf-to-word',
  'extract-2': 'extract',
};

export function getCanonicalToolId(toolId: string): string {
  return DUPLICATE_TOOL_ID_ALIASES[toolId] || toolId;
}

export function getToolItemById(toolId: string): ToolItem | undefined {
  const canonicalId = getCanonicalToolId(toolId);
  return ALL_ITEMS_BY_ID[canonicalId] || ALL_ITEMS_BY_ID[toolId];
}

const ICON_BG_TINT_MAP: Record<string, string> = {
  'text-amber-500': 'bg-amber-500/10 dark:bg-amber-500/20',
  'text-blue-400': 'bg-blue-400/10 dark:bg-blue-400/20',
  'text-blue-500': 'bg-blue-500/10 dark:bg-blue-500/20',
  'text-blue-600': 'bg-blue-600/10 dark:bg-blue-600/20',
  'text-brand-600': 'bg-brand-600/10 dark:bg-brand-600/20',
  'text-cyan-500': 'bg-cyan-500/10 dark:bg-cyan-500/20',
  'text-cyan-600': 'bg-cyan-600/10 dark:bg-cyan-600/20',
  'text-emerald-500': 'bg-emerald-500/10 dark:bg-emerald-500/20',
  'text-emerald-600': 'bg-emerald-600/10 dark:bg-emerald-600/20',
  'text-gray-400': 'bg-gray-400/10 dark:bg-gray-400/20',
  'text-gray-500': 'bg-gray-500/10 dark:bg-gray-500/20',
  'text-gray-600': 'bg-gray-600/10 dark:bg-gray-600/20',
  'text-green-600': 'bg-green-600/10 dark:bg-green-600/20',
  'text-indigo-500': 'bg-indigo-500/10 dark:bg-indigo-500/20',
  'text-orange-500': 'bg-orange-500/10 dark:bg-orange-500/20',
  'text-orange-600': 'bg-orange-600/10 dark:bg-orange-600/20',
  'text-pink-500': 'bg-pink-500/10 dark:bg-pink-500/20',
  'text-purple-500': 'bg-purple-500/10 dark:bg-purple-500/20',
  'text-purple-600': 'bg-purple-600/10 dark:bg-purple-600/20',
  'text-red-400': 'bg-red-400/10 dark:bg-red-400/20',
  'text-red-500': 'bg-red-500/10 dark:bg-red-500/20',
  'text-rose-600': 'bg-rose-600/10 dark:bg-rose-600/20',
  'text-sky-500': 'bg-sky-500/10 dark:bg-sky-500/20',
  'text-slate-700': 'bg-slate-700/10 dark:bg-slate-700/20',
  'text-teal-500': 'bg-teal-500/10 dark:bg-teal-500/20',
  'text-violet-600': 'bg-violet-600/10 dark:bg-violet-600/20',
  'text-yellow-500': 'bg-yellow-500/10 dark:bg-yellow-500/20',
  'text-yellow-600': 'bg-yellow-600/10 dark:bg-yellow-600/20',
  'text-zinc-500': 'bg-zinc-500/10 dark:bg-zinc-500/20',
};

export function getIconBgTintClass(colorClass?: string): string {
  if (!colorClass) return 'bg-gray-100 dark:bg-slate-800';
  return ICON_BG_TINT_MAP[colorClass] || 'bg-gray-100 dark:bg-slate-800';
}

