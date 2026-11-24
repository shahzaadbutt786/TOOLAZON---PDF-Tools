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
  'edit-metadata',
  'organize-pdf',
  'header-footer',
  'excel-to-pdf',
  'pdf-to-jpg',
  'pdf-to-excel',
  'ocr-pdf',
  'create-forms',
  'unlock-pdf',
  'protect-pdf',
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
  if (toolId === 'pdf-to-word' || toolId === 'pdf-word-2' || toolId === 'pdf-ppt' || toolId === 'pdf-text') return 'pdf-to-word';
  if (toolId === 'split' || toolId === 'split-pages' || toolId === 'split-bookmarks' || toolId === 'split-half' || toolId === 'split-size' || toolId === 'split-text') return 'split-pdf';
  if (toolId === 'edit-metadata') return 'edit-metadata';
  if (toolId === 'organize') return 'organize-pdf';
  if (toolId === 'alternate') return 'alternate-mix';
  if (toolId === 'header-footer' || toolId === 'page-numbers') return 'header-footer';
  if (toolId === 'excel-pdf') return 'excel-to-pdf';
  if (toolId === 'pdf-jpg') return 'pdf-to-jpg';
  if (toolId === 'pdf-excel') return 'pdf-to-excel';
  if (toolId === 'ocr') return 'ocr-pdf';
  if (toolId === 'create-forms') return 'create-forms';
  if (toolId === 'unlock') return 'unlock-pdf';
  if (toolId === 'protect') return 'protect-pdf';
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
  if (toolId === 'word-pdf' || toolId === 'ppt-pdf') return 'merge-pdf';
  if (toolId === 'repair') return 'compress-pdf';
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
  'edit-metadata': 'edit-metadata',
  'organize-pdf': 'organize',
  'header-footer': 'header-footer',
  'excel-to-pdf': 'excel-pdf',
  'pdf-to-jpg': 'pdf-jpg',
  'pdf-to-excel': 'pdf-excel',
  'ocr-pdf': 'ocr',
  'create-forms': 'create-forms',
  'unlock-pdf': 'unlock',
  'protect-pdf': 'protect',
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
