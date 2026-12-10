
import { LucideIcon } from 'lucide-react';

export type LanguageCode = 'en' | 'es' | 'ar' | 'id' | 'de' | 'fr' | 'it' | 'pt' | 'ru' | 'ja' | 'ko' | 'zh' | 'zh-TW' | 'nl' | 'pl' | 'tr' | 'ro' | 'vi' | 'th' | 'sv' | 'no' | 'fi' | 'da' | 'hu' | 'cs' | 'sk' | 'bg' | 'hr' | 'sr' | 'uk' | 'el' | 'he' | 'ca' | 'hi' | 'bn' | 'ur' | 'fa' | 'pa' | 'mr' | 'te' | 'ta' | 'gu' | 'ne' | 'ms' | 'tl' | 'sw' | 'af';

export type View = 'home' | 'guides' | 'extract-pages' | 'compress-pdf' | 'merge-pdf' | 'alternate-mix' | 'delete-pages' | 'crop-pdf' | 'pdf-editor' | 'pdf-to-word' | 'split-pdf' | 'edit-metadata' | 'organize-pdf' | 'header-footer' | 'excel-to-pdf' | 'pdf-to-jpg' | 'pdf-to-excel' | 'ocr-pdf' | 'image-to-text' | 'create-forms' | 'unlock-pdf' | 'protect-pdf' | 'certificate-sign' | 'watermark-pdf' | 'grayscale-pdf' | 'flatten-pdf' | 'resize-pdf' | 'bates-numbering' | 'batch-rename' | 'generate-qr-code' | 'flip-pdf' | 'deskew-pdf' | 'jpg-to-pdf' | 'html-to-pdf' | 'rotate-pdf' | 'nup-pdf' | 'extract-images' | 'compare-pdf' | 'redact-pdf' | 'invert-pdf' | 'insert-pages' | 'split-half' | 'split-size' | 'split-bookmarks' | 'pdf-text' | 'repair-pdf' | 'word-pdf' | 'pdf-ppt' | 'ppt-pdf' | 'barcode-generator' | 'markdown-to-pdf' | 'pdf-inspector' | 'terms' | 'privacy' | 'cookies' | 'contact' | 'about' | 'disclaimer';

export interface ToolItem {
  id: string;
  title: string;
  description: string;
  icon: LucideIcon;
  color?: string; // e.g., 'text-green-500'
  isNew?: boolean;
}

export interface ToolCategory {
  title: string;
  items: ToolItem[];
}

export interface GuideStep {
  text: string;
}

export interface Guide {
  title: string;
  description?: string;
  steps: GuideStep[];
  linkText: string;
}

export interface NavProps {
  onNavigate: (view: View) => void;
}
