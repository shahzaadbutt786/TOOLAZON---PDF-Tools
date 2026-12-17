import type { View } from '../types';

export interface CategoryMeta {
  key: string;
  slug: string;
  label: string;
  translationKey: string;
}

export const CATEGORY_LIST: CategoryMeta[] = [
  { key: 'MOST POPULAR', slug: 'category-most-popular', label: 'Most Popular', translationKey: 'cat.popular' },
  { key: 'MERGE', slug: 'category-merge', label: 'Merge', translationKey: 'cat.merge' },
  { key: 'SPLIT', slug: 'category-split', label: 'Split', translationKey: 'cat.split' },
  { key: 'EDIT & SIGN', slug: 'category-edit-sign', label: 'Edit & Sign', translationKey: 'cat.edit_sign' },
  { key: 'COMPRESS & SCANS', slug: 'category-compress-scans', label: 'Compress & Scans', translationKey: 'cat.compress' },
  { key: 'SECURITY', slug: 'category-security', label: 'Security', translationKey: 'cat.security' },
  { key: 'CONVERT FROM PDF', slug: 'category-convert-from-pdf', label: 'Convert from PDF', translationKey: 'cat.convert_from' },
  { key: 'CONVERT TO PDF', slug: 'category-convert-to-pdf', label: 'Convert to PDF', translationKey: 'cat.convert_to' },
  { key: 'OTHERS', slug: 'category-others', label: 'Others', translationKey: 'cat.others' },
];

const CATEGORY_BY_KEY: Record<string, CategoryMeta> = Object.fromEntries(
  CATEGORY_LIST.map((cat) => [cat.key, cat])
);

export function getCategorySlug(categoryKey: string): string {
  return (
    CATEGORY_BY_KEY[categoryKey]?.slug ||
    `category-${categoryKey.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`
  );
}

export function getCategoryMeta(categoryKey?: string): CategoryMeta {
  if (categoryKey && CATEGORY_BY_KEY[categoryKey]) {
    return CATEGORY_BY_KEY[categoryKey];
  }
  return CATEGORY_BY_KEY['OTHERS'];
}

export interface ViewSeoEntry {
  view: View;
  name: string;
  title: string;
  description: string;
  ogTitle?: string;
  ogDescription?: string;
  keywords?: string;
  categoryKey?: string;
}

type ViewSeoSeed = Omit<ViewSeoEntry, 'view'> & { view?: View };

export const VIEW_SEO_MAP: Record<View, ViewSeoSeed> = {
  home: {
    name: 'Toolazon PDF Tools',
    title: 'Toolazon – Free Online PDF Tools & Document Editor',
    description:
      'Merge, split, compress, edit, convert, OCR, and protect PDF files online for free with Toolazon. 100% private browser-based PDF tools.',
    ogTitle: 'Toolazon – Free Online PDF Tools & Document Editor',
    ogDescription:
      'Merge, split, compress, edit, convert, and sign PDF documents online for free. Fast, private, and processed directly in your browser.',
    keywords:
      'pdf tools, online pdf editor, merge pdf, split pdf, compress pdf, convert pdf, free pdf tools, toolazon',
  },
  guides: {
    name: 'How-To PDF Guide',
    title: 'How-To PDF Guide – Step-by-Step Instructions | Toolazon',
    description:
      'Learn how to edit, merge, split, compress, convert, OCR, sign, redact, and secure PDF files with brief step-by-step guides for every Toolazon PDF utility.',
    ogTitle: 'Complete How-To PDF Guide for All PDF Tools | Toolazon',
    ogDescription:
      'Step-by-step instructions and pro tips for every PDF editor, converter, splitter, compressor, and security utility in Toolazon.',
    keywords:
      'how to pdf guide, pdf tutorial, how to merge pdf, how to compress pdf, how to edit pdf, pdf user guide, toolazon',
  },
  'pdf-editor': {
    name: 'PDF Editor',
    title: 'Free Online PDF Editor – Edit, Annotate & Sign | Toolazon',
    description:
      'Edit PDF text, add images, draw shapes, highlight content, insert links, and sign documents online for free directly in your browser.',
    categoryKey: 'EDIT & SIGN',
  },
  'compress-pdf': {
    name: 'Compress PDF',
    title: 'Compress PDF Online – Reduce PDF File Size Free | Toolazon',
    description:
      'Shrink large PDF documents for email and web uploads without losing clarity. Choose compression levels and process files privately locally.',
    categoryKey: 'COMPRESS & SCANS',
  },
  'merge-pdf': {
    name: 'Merge PDF',
    title: 'Merge PDF Files Online Free – Combine Documents | Toolazon',
    description:
      'Combine multiple PDF documents and images into a single organized PDF file. Reorder pages visually and download instantly with Toolazon.',
    categoryKey: 'MERGE',
  },
  'split-pdf': {
    name: 'Split PDF',
    title: 'Split PDF Online Free – Separate Pages & Ranges | Toolazon',
    description:
      'Split a PDF into individual pages or extract custom page ranges into separate files fast, securely, and directly inside your browser.',
    categoryKey: 'SPLIT',
  },
  'extract-pages': {
    name: 'Extract Pages',
    title: 'Extract PDF Pages Online Free – Save Selected Pages | Toolazon',
    description:
      'Select and extract specific pages from any PDF into a brand-new document. Preview thumbnails and export instantly in your browser.',
    categoryKey: 'SPLIT',
  },
  'delete-pages': {
    name: 'Delete Pages',
    title: 'Delete PDF Pages Online Free – Remove Extra Pages | Toolazon',
    description:
      'Remove unwanted pages from any PDF document in seconds. Preview every page, click to delete, and download your updated PDF privately.',
    categoryKey: 'EDIT & SIGN',
  },
  'crop-pdf': {
    name: 'Crop PDF',
    title: 'Crop PDF Pages Online Free – Trim Margins & Size | Toolazon',
    description:
      'Crop PDF margins cleanly across single or all pages using an interactive visual frame. Adjust trim areas and download privately.',
    categoryKey: 'MOST POPULAR',
  },
  'pdf-to-word': {
    name: 'PDF To Word',
    title: 'PDF to Word Converter Online Free – Editable DOC | Toolazon',
    description:
      'Convert PDF files into editable Word documents right in your browser. Extract text and structure quickly with zero server uploads.',
    categoryKey: 'CONVERT FROM PDF',
  },
  'alternate-mix': {
    name: 'Alternate & Mix PDF',
    title: 'Alternate & Mix PDF Pages Online Free | Toolazon',
    description:
      'Interleave and alternate pages from multiple PDF files—ideal for combining front and back scans into one properly ordered PDF.',
    categoryKey: 'MERGE',
  },
  'organize-pdf': {
    name: 'Organize PDF',
    title: 'Organize & Reorder PDF Pages Online Free | Toolazon',
    description:
      'Drag, sort, rotate, duplicate, and rearrange PDF pages visually before exporting a neatly organized PDF document privately inside your browser.',
    categoryKey: 'MERGE',
  },
  'insert-pages': {
    name: 'Insert Blank & Duplicate Pages',
    title: 'Insert Blank Pages or Duplicate PDF Pages | Toolazon',
    description:
      'Add blank sheets or duplicate existing PDF pages at any position visually. Customize page sizes and download immediately.',
    categoryKey: 'MERGE',
  },
  'split-bookmarks': {
    name: 'Split By Bookmarks',
    title: 'Split PDF by Bookmarks & Chapters Free | Toolazon',
    description:
      'Automatically split multi-chapter PDF files into separate documents using existing outline bookmarks or table of contents levels.',
    categoryKey: 'SPLIT',
  },
  'split-half': {
    name: 'Split In Half',
    title: 'Split PDF Pages in Half (A3 to A4) Online Free | Toolazon',
    description:
      'Cut two-page book spreads or A3 PDF sheets vertically or horizontally into individual half-pages automatically in your browser.',
    categoryKey: 'SPLIT',
  },
  'split-size': {
    name: 'Split By Size',
    title: 'Split PDF by File Size Online Free | Toolazon',
    description:
      'Divide large PDF files into smaller chunks under a target MB size limit so attachments fit strict email or portal limits.',
    categoryKey: 'SPLIT',
  },
  'create-forms': {
    name: 'Create Forms',
    title: 'Free Fillable PDF Form Creator Online | Toolazon',
    description:
      'Turn static PDFs or templates into interactive fillable PDF forms with text boxes, checkboxes, radio buttons, and dropdowns.',
    categoryKey: 'EDIT & SIGN',
  },
  'edit-metadata': {
    name: 'Edit Metadata',
    title: 'Edit PDF Metadata Online – Title, Author & Tags | Toolazon',
    description:
      'Inspect and update PDF document properties including Title, Author, Subject, Creator, and Keywords cleanly in your browser.',
    categoryKey: 'EDIT & SIGN',
  },
  'header-footer': {
    name: 'Header, Footer & Page Numbers',
    title: 'Add Page Numbers, Headers & Footers to PDF | Toolazon',
    description:
      'Insert customizable page numbers, titles, dates, and header/footer text across your PDF pages with font, alignment, and range options.',
    categoryKey: 'EDIT & SIGN',
  },
  'rotate-pdf': {
    name: 'Rotate PDF',
    title: 'Rotate PDF Pages Online Free – 90° & 180° | Toolazon',
    description:
      'Permanently rotate individual or all PDF pages 90 degrees left, right, or 180 degrees with instant visual thumbnails right inside your browser.',
    categoryKey: 'EDIT & SIGN',
  },
  'deskew-pdf': {
    name: 'Deskew PDF',
    title: 'Deskew Scanned PDF Online Free – Straighten Pages | Toolazon',
    description:
      'Automatically detect tilt angles and straighten crooked scanned PDF pages for cleaner reading, printing, and OCR accuracy.',
    categoryKey: 'COMPRESS & SCANS',
  },
  'ocr-pdf': {
    name: 'OCR PDF',
    title: 'OCR PDF Online Free – Make Scans Searchable | Toolazon',
    description:
      'Run optical character recognition on scanned PDFs and images to extract editable text or build searchable PDF documents privately.',
    categoryKey: 'COMPRESS & SCANS',
  },
  'image-to-text': {
    name: 'Image To Text',
    title: 'Intelligent Image To Text Converter Free – Exact Text OCR | Toolazon',
    description:
      'Verify whether an image contains readable text and extract exact, typo-free text from screenshots, photos, and scans.',
    categoryKey: 'COMPRESS & SCANS',
  },
  'grayscale-pdf': {
    name: 'Grayscale PDF',
    title: 'Convert PDF to Grayscale & Black and White Free | Toolazon',
    description:
      'Convert colorful PDFs to clean black-and-white grayscale to save printer ink, lower file size, and improve document legibility.',
    categoryKey: 'COMPRESS & SCANS',
  },
  'invert-pdf': {
    name: 'Invert PDF Colors',
    title: 'Invert PDF Colors Online – Dark Mode PDF Converter | Toolazon',
    description:
      'Invert PDF page backgrounds and text colors for comfortable night reading or dark-mode viewing directly in your browser.',
    categoryKey: 'COMPRESS & SCANS',
  },
  'protect-pdf': {
    name: 'Protect PDF',
    title: 'Protect PDF with Password & Encryption Free | Toolazon',
    description:
      'Lock sensitive PDF files with strong password encryption and restrict printing, copying, or editing directly in your browser.',
    categoryKey: 'SECURITY',
  },
  'unlock-pdf': {
    name: 'Unlock PDF',
    title: 'Unlock PDF Online Free – Remove PDF Restrictions | Toolazon',
    description:
      'Remove owner restrictions or unlock authorized password-protected PDFs for easier printing, copying, and editing in your browser.',
    categoryKey: 'SECURITY',
  },
  'certificate-sign': {
    name: 'Sign PDF (Certificate)',
    title: 'Sign PDF with X.509 Digital Certificate & Verify Free | Toolazon',
    description:
      'Cryptographically sign PDF files with PKCS#7 / CMS RSA-2048 X.509 certificates and verify signature integrity for tampering directly in your browser.',
    categoryKey: 'SECURITY',
  },
  'watermark-pdf': {
    name: 'Watermark PDF',
    title: 'Add Text or Image Watermark to PDF Free | Toolazon',
    description:
      'Stamp custom text or logo watermarks onto PDF pages with full control over opacity, rotation, tile pattern, and font styling.',
    categoryKey: 'SECURITY',
  },
  'flatten-pdf': {
    name: 'Flatten PDF',
    title: 'Flatten PDF Forms & Annotations Online Free | Toolazon',
    description:
      'Convert interactive PDF form fields, checkboxes, signatures, and markups into static, non-editable page content safely inside your browser.',
    categoryKey: 'SECURITY',
  },
  'redact-pdf': {
    name: 'Redact PDF',
    title: 'Redact PDF Online Free – Black Out Sensitive Text | Toolazon',
    description:
      'Permanently black out confidential text, SSNs, emails, and visual regions inside PDF documents before sharing externally—100% browser-private.',
    categoryKey: 'SECURITY',
  },
  'pdf-to-excel': {
    name: 'PDF To Excel',
    title: 'PDF to Excel & CSV Converter Online Free | Toolazon',
    description:
      'Extract PDF tables and structured rows into clean Microsoft Excel (.xlsx) or CSV spreadsheets quickly inside your browser.',
    categoryKey: 'CONVERT FROM PDF',
  },
  'pdf-to-jpg': {
    name: 'PDF To JPG',
    title: 'PDF to JPG, PNG & TIFF Image Converter Free | Toolazon',
    description:
      'Convert PDF pages into high-resolution JPG, PNG, or TIFF images. Choose DPI quality and download individual images or a ZIP.',
    categoryKey: 'CONVERT FROM PDF',
  },
  'pdf-ppt': {
    name: 'PDF To PowerPoint',
    title: 'Convert PDF to PowerPoint Presentation Online | Toolazon',
    description:
      'Transform PDF slides, reports, and handouts into editable PowerPoint presentation files quickly right inside your browser with zero uploads.',
    categoryKey: 'CONVERT FROM PDF',
  },
  'pdf-text': {
    name: 'PDF To Text',
    title: 'Extract Text & Markdown from PDF Online Free | Toolazon',
    description:
      'Convert PDF documents into clean plain text (.txt) or formatted Markdown instantly with page separators right in your browser.',
    categoryKey: 'CONVERT FROM PDF',
  },
  'extract-images': {
    name: 'Extract Images',
    title: 'Extract Embedded Images from PDF Online Free | Toolazon',
    description:
      'Pull embedded photos, diagrams, and charts directly out of PDF documents as crisp PNG or JPG images or a ZIP archive privately in your browser.',
    categoryKey: 'CONVERT FROM PDF',
  },
  'jpg-to-pdf': {
    name: 'JPG To PDF',
    title: 'JPG & PNG Images to PDF Converter Online Free | Toolazon',
    description:
      'Convert JPG, PNG, and WebP photos into a clean PDF document. Adjust page size, orientation, margins, and order visually.',
    categoryKey: 'CONVERT TO PDF',
  },
  'word-pdf': {
    name: 'Word To PDF',
    title: 'Convert Word (.docx) to PDF Online Free | Toolazon',
    description:
      'Turn Microsoft Word (.docx) documents into universally readable PDF files with clean pagination directly inside your browser.',
    categoryKey: 'CONVERT TO PDF',
  },
  'ppt-pdf': {
    name: 'PowerPoint To PDF',
    title: 'Convert PowerPoint (.pptx) to PDF Online Free | Toolazon',
    description:
      'Convert PowerPoint (.pptx) slide decks into compact, shareable PDF documents with crisp layout directly inside your browser—100% private.',
    categoryKey: 'CONVERT TO PDF',
  },
  'excel-to-pdf': {
    name: 'Excel To PDF',
    title: 'Convert Excel (.xlsx / .csv) to PDF Online Free | Toolazon',
    description:
      'Transform Excel spreadsheets and CSV tables into clean, print-ready PDF documents with custom page layout right in your browser.',
    categoryKey: 'CONVERT TO PDF',
  },
  'html-to-pdf': {
    name: 'HTML To PDF',
    title: 'Convert HTML Code or Files to PDF Online Free | Toolazon',
    description:
      'Render raw HTML snippets or uploaded HTML web templates into formatted, paginated PDF documents with live preview and page margin controls.',
    categoryKey: 'CONVERT TO PDF',
  },
  'markdown-to-pdf': {
    name: 'Markdown To PDF',
    title: 'Markdown to PDF Converter with Live Preview | Toolazon',
    description:
      'Write or paste Markdown with side-by-side live preview, clean typography themes, and export crisp paginated PDF documents.',
    categoryKey: 'CONVERT TO PDF',
  },
  'nup-pdf': {
    name: 'N-Up & Booklet',
    title: 'N-Up PDF & Booklet Imposition Online Free | Toolazon',
    description:
      'Arrange 2, 4, 6, or 9 PDF pages per sheet or create saddle-stitch printable booklets right in your browser for paper-saving prints.',
    categoryKey: 'OTHERS',
  },
  'compare-pdf': {
    name: 'Compare PDFs',
    title: 'Compare Two PDFs Visually Online Free | Toolazon',
    description:
      'Spot differences between two PDF revisions using side-by-side views, pixel diff highlights, and an interactive overlay slider.',
    categoryKey: 'OTHERS',
  },
  'pdf-inspector': {
    name: 'PDF Word Counter & Inspector',
    title: 'PDF Word Counter, Font & Page Inspector Free | Toolazon',
    description:
      'Count words and characters, inspect embedded fonts, check page dimensions, and audit PDF metadata right inside your browser.',
    categoryKey: 'OTHERS',
  },
  'barcode-generator': {
    name: 'Barcode Generator',
    title: 'Free Online Barcode Generator (SVG, PNG, PDF) | Toolazon',
    description:
      'Generate crisp Code 128, Code 39, EAN-13, UPC-A, and ITF barcodes ready for labels and packaging in SVG, PNG, or PDF formats.',
    categoryKey: 'OTHERS',
  },
  'batch-rename': {
    name: 'Batch Rename PDF',
    title: 'Batch Rename Multiple PDF Files Online Free | Toolazon',
    description:
      'Rename multiple PDF documents in bulk using custom prefixes, suffixes, text replacements, and sequential numbering directly inside your browser.',
    categoryKey: 'OTHERS',
  },
  'generate-qr-code': {
    name: 'QR Code Generator',
    title: 'Custom QR Code Generator (PNG, JPG, SVG) | Toolazon',
    description:
      'Generate scannable QR codes for URLs, text, Wi-Fi, or contact details with custom colors and rounded frames in PNG, JPG, or SVG.',
    categoryKey: 'OTHERS',
  },
  'flip-pdf': {
    name: 'Flip PDF',
    title: 'Flip PDF Pages Horizontally & Vertically Free | Toolazon',
    description:
      'Mirror PDF pages horizontally or flip them vertically with real-time preview—ideal for t-shirt transfers and mirrored print layouts.',
    categoryKey: 'OTHERS',
  },
  'bates-numbering': {
    name: 'Bates Numbering',
    title: 'Bates Numbering for Legal & Office PDFs Free | Toolazon',
    description:
      'Apply sequential Bates prefixes, case identifiers, and custom numbering stamps across multiple legal or business PDF files.',
    categoryKey: 'OTHERS',
  },
  'resize-pdf': {
    name: 'Resize PDF',
    title: 'Resize PDF Page Dimensions & Margins Free | Toolazon',
    description:
      'Scale PDF pages to A4, Letter, Legal, or custom dimensions and add clean binding margins or padding directly in your browser.',
    categoryKey: 'OTHERS',
  },
  'repair-pdf': {
    name: 'Repair PDF',
    title: 'Repair Damaged or Corrupted PDF Online Free | Toolazon',
    description:
      'Recover readable pages and rebuild cross-reference structures from damaged or partially corrupted PDF documents in your browser.',
    categoryKey: 'OTHERS',
  },
  about: {
    name: 'About Us',
    title: 'About Toolazon – Private Browser-Based PDF Suite',
    description:
      'Learn about Toolazon, our mission since 2013 to provide fast, accessible, 100% browser-based PDF editing and conversion tools.',
  },
  contact: {
    name: 'Contact Us',
    title: 'Contact Toolazon Support & Feedback',
    description:
      'Reach the Toolazon support team for bug reports, privacy inquiries, feature requests, or partnership questions at toolazon@gmail.com.',
  },
  terms: {
    name: 'Terms & Conditions',
    title: 'Terms & Conditions | Toolazon PDF Tools',
    description:
      'Read Toolazon Terms & Conditions covering acceptable use, browser-based document processing, intellectual property, and ad policies.',
  },
  privacy: {
    name: 'Privacy Policy',
    title: 'Privacy Policy & AdSense Disclosures | Toolazon',
    description:
      'Understand how Toolazon protects your files via local browser processing alongside Google AdSense, GDPR, CCPA, and COPPA disclosures.',
  },
  cookies: {
    name: 'Cookies Policy',
    title: 'Cookies & Local Storage Policy | Toolazon',
    description:
      'Review how Toolazon uses essential browser storage, analytics preferences, and Google AdSense advertising cookies with opt-out controls.',
  },
  disclaimer: {
    name: 'Disclaimer',
    title: 'Disclaimer & Software Responsibility | Toolazon',
    description:
      'Read the Toolazon Disclaimer covering client-side document responsibility, software accuracy, external links, and Google AdSense advertising disclosure.',
  },
};

export function getViewSeoMeta(view: View): ViewSeoEntry {
  const seed = VIEW_SEO_MAP[view];
  return seed ? { ...seed, view } : { ...VIEW_SEO_MAP.home, view: 'home' };
}

export function getCanonicalToolUrl(view: View, origin?: string, pathname = '/'): string {
  const baseOrigin =
    origin ||
    (typeof window !== 'undefined' && window.location.origin && window.location.origin !== 'null'
      ? window.location.origin
      : 'https://toolazon.blogspot.com');
  const cleanPath = pathname.startsWith('/') ? pathname : `/${pathname}`;
  if (view === 'home') {
    return `${baseOrigin}${cleanPath}`;
  }
  return `${baseOrigin}${cleanPath}?tool=${encodeURIComponent(view)}`;
}

function escapeMetaContent(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function upsertMetaByName(name: string, content: string): void {
  if (typeof document === 'undefined' || !document.head) return;
  let el = document.head.querySelector(`meta[name="${name}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute('name', name);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertMetaByProperty(property: string, content: string): void {
  if (typeof document === 'undefined' || !document.head) return;
  let el = document.head.querySelector(`meta[property="${property}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute('property', property);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonicalLink(href: string): void {
  if (typeof document === 'undefined' || !document.head) return;
  let el = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', 'canonical');
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

export interface FaqEntry {
  question: string;
  answer: string;
}

export const HOME_FAQS: FaqEntry[] = [
  {
    question: 'Are my PDF files private and safe on Toolazon?',
    answer:
      'Yes. All PDF editing, merging, splitting, compression, OCR, and conversion tools run 100% locally inside your web browser. Your files never leave your device or get uploaded to external servers.',
  },
  {
    question: 'How do I merge multiple PDF files online for free?',
    answer:
      'Open the Merge PDF tool on Toolazon, select or drag-and-drop two or more PDFs or images, drag cards to set your preferred page order, and click Merge PDF to download one unified document.',
  },
  {
    question: 'How can I reduce a PDF file size without losing clarity?',
    answer:
      'Use the Compress PDF tool to pick your preferred image resolution and compression strength. Toolazon optimizes embedded assets locally in your browser so text stays sharp while file size shrinks.',
  },
  {
    question: 'Can I edit text, add signatures, or fill forms inside a PDF?',
    answer:
      'Yes. Open the PDF Editor to click and edit existing text, insert images and vector shapes, highlight passages, add clickable links, fill form fields, or draw and type signatures directly on any page.',
  },
  {
    question: 'How do I split a PDF or extract only specific pages?',
    answer:
      'Open Split PDF to break every page into separate files or custom ranges, or choose Extract Pages to preview visual thumbnails and save only the pages you select as a new PDF.',
  },
  {
    question: 'Can Toolazon convert PDFs to Word, Excel, or JPG images?',
    answer:
      'Yes. Toolazon converts PDFs to editable Word (.docx), Excel (.xlsx / CSV) spreadsheets, plain text, PowerPoint, and high-resolution JPG, PNG, or TIFF images directly in your browser.',
  },
  {
    question: 'How do I password-protect or permanently redact a PDF?',
    answer:
      'Use Protect PDF to lock a document with a password and print/copy restrictions, or open Redact PDF to permanently black out sensitive text and visual regions before sharing.',
  },
];

export const TOOL_FAQS: Partial<Record<View, FaqEntry[]>> = {
  'pdf-editor': [
    {
      question: 'Can I edit existing text directly in a PDF with Toolazon PDF Editor?',
      answer:
        'Yes. Click on existing PDF text blocks to edit wording, font style, size, and color, or add new text boxes, images, shapes, highlights, links, and signatures.',
    },
    {
      question: 'Does Toolazon PDF Editor upload my document to edit it?',
      answer:
        'No. All PDF rendering, annotation, image placement, and exporting run locally inside your browser for complete privacy.',
    },
  ],
  'merge-pdf': [
    {
      question: 'Can I combine PDFs and images together in Merge PDF?',
      answer:
        'Yes. You can add multiple PDF files along with JPG or PNG images, reorder them visually, and merge them into a single PDF document.',
    },
    {
      question: 'Is there a file count or upload limit for merging PDFs?',
      answer:
        'Toolazon merges documents directly in your device memory with no server upload queues or paid daily limits.',
    },
  ],
  'split-pdf': [
    {
      question: 'How can I split a large PDF into smaller files?',
      answer:
        'Upload your PDF to Split PDF, choose to extract every page individually or specify custom page ranges, and download the resulting PDFs or ZIP archive.',
    },
    {
      question: 'Can I split a PDF by bookmarks or target file size instead?',
      answer:
        'Yes. Toolazon also offers dedicated Split By Bookmarks, Split In Half, and Split By Size tools inside the Split category.',
    },
  ],
  'compress-pdf': [
    {
      question: 'How much smaller will my compressed PDF be?',
      answer:
        'Compression savings depend on embedded photos and scans inside the file. Image-heavy PDFs often shrink by 40% to 80% while keeping text crisp.',
    },
    {
      question: 'Does Compress PDF preserve document privacy?',
      answer:
        'Yes. Compression runs entirely client-side inside your browser without sending contracts or personal scans to remote servers.',
    },
  ],
  'pdf-to-word': [
    {
      question: 'How do I convert a PDF to an editable Word document?',
      answer:
        'Open PDF To Word, load your PDF file, and click Convert to extract text and document flow into an editable Word file right in your browser.',
    },
  ],
  'pdf-to-excel': [
    {
      question: 'Can Toolazon extract tables from a PDF into Excel or CSV?',
      answer:
        'Yes. PDF To Excel parses tabular rows and columns from your PDF pages so you can download clean Excel (.xlsx) or CSV spreadsheets.',
    },
  ],
  'pdf-to-jpg': [
    {
      question: 'What image formats and DPI resolutions are supported in PDF To JPG?',
      answer:
        'You can export selected or all PDF pages as JPG, PNG, or TIFF images and adjust rendering DPI quality before downloading individual files or a ZIP archive.',
    },
  ],
  'ocr-pdf': [
    {
      question: 'How does OCR PDF turn scanned pages into searchable text?',
      answer:
        'OCR PDF runs client-side optical character recognition on scanned PDFs and images to extract selectable, searchable text in multiple languages.',
    },
  ],
  'image-to-text': [
    {
      question: 'What happens if I upload an image that does not contain any text?',
      answer:
        'Image To Text first scans the image to verify whether readable characters are present. If no text is detected, it stops and clearly notifies you that the image has no text.',
    },
    {
      question: 'How accurate is Image To Text for screenshots and documents?',
      answer:
        'It uses high-precision character recognition and spelling-preserving transcription to extract exact lines, numbers, punctuation, and layout cleanly.',
    },
  ],
  'protect-pdf': [
    {
      question: 'What protections can I add with Protect PDF?',
      answer:
        'You can set a user open password, add an owner permissions password, and restrict printing, copying, or editing directly inside your browser.',
    },
  ],
  'unlock-pdf': [
    {
      question: 'Can Unlock PDF remove printing and copying restrictions?',
      answer:
        'Yes. Authorized users can clear owner restrictions and remove passwords you supply from PDF documents locally in your browser.',
    },
  ],
  'certificate-sign': [
    {
      question: 'How does Toolazon Sign PDF (Certificate) work?',
      answer:
        'It uses your browser WebCrypto engine to sign the exact PDF byte range with an X.509 RSA-2048 certificate (generated on the fly or imported from your .crt and .key PEM files) in standard PKCS#7 / CMS format and lets you verify documents for tampering.',
    },
    {
      question: 'Are my private signing keys uploaded or saved anywhere?',
      answer:
        'No. Private keys stay strictly in browser memory during your signing session, never touch our servers or browser storage, and are cleared when you close the page.',
    },
  ],
  'redact-pdf': [
    {
      question: 'Is redacted content permanently removed from the PDF?',
      answer:
        'Yes. Redact PDF burns opaque redaction masks permanently into the exported pages so hidden sensitive information cannot be recovered.',
    },
  ],
  'rotate-pdf': [
    {
      question: 'Does Rotate PDF save the new page orientation permanently?',
      answer:
        'Yes. Rotating individual or all pages 90 degrees left, right, or 180 degrees updates the PDF page rotation metadata permanently upon download.',
    },
  ],
  'extract-pages': [
    {
      question: 'Can I preview and select non-consecutive pages to extract?',
      answer:
        'Yes. Every page appears as a visual thumbnail so you can click individual pages or enter comma-separated ranges and export a single new PDF.',
    },
  ],
  'delete-pages': [
    {
      question: 'Will deleting pages modify my original PDF file?',
      answer:
        'No. Delete Pages creates a brand-new downloaded copy with unwanted pages removed while leaving your original source file untouched on your device.',
    },
  ],
  'crop-pdf': [
    {
      question: 'Can I apply the same crop frame across every page in a PDF?',
      answer:
        'Yes. Adjust the crop handles visually on the preview canvas and choose to apply the trimmed margins either to the current page or across all pages.',
    },
  ],
  'jpg-to-pdf': [
    {
      question: 'Can I combine JPG, PNG, and WebP photos in custom order?',
      answer:
        'Yes. Load multiple photos, drag cards to reorder them, select A4, Letter, or Fit-to-Image sizing, and export one clean PDF document.',
    },
  ],
  'word-pdf': [
    {
      question: 'Does Word To PDF upload my .docx documents to a server?',
      answer:
        'No. Toolazon converts Word files locally inside your browser so contracts, resumes, and drafts never leave your device.',
    },
  ],
  'excel-to-pdf': [
    {
      question: 'How do I fit wide Excel columns cleanly onto PDF pages?',
      answer:
        'Switch orientation to Landscape and choose fit-to-page scaling before exporting so multi-column tables stay aligned on screen and print.',
    },
  ],
  'watermark-pdf': [
    {
      question: 'Can I customize watermark opacity, rotation, and tiled layout?',
      answer:
        'Yes. Add centered, diagonal, or tiled text or image watermarks with custom opacity, color, font size, and page range selection.',
    },
  ],
  'flatten-pdf': [
    {
      question: 'Why should I flatten a filled PDF form before sending it?',
      answer:
        'Flattening turns interactive form inputs, checkboxes, and placed signatures into static graphic content so recipients cannot alter or clear fields.',
    },
  ],
  'organize-pdf': [
    {
      question: 'Can I drag pages to reorder, rotate, and duplicate inside Organize PDF?',
      answer:
        'Yes. Visually rearrange page order, rotate sideways sheets, duplicate pages, or delete extras before saving your reorganized PDF.',
    },
  ],
  'compare-pdf': [
    {
      question: 'How does Compare PDFs highlight document differences?',
      answer:
        'Upload two PDF versions to compare pages side-by-side, highlight changed pixels in red/blue, or slide an interactive overlay across pages.',
    },
  ],
  'repair-pdf': [
    {
      question: 'When should I use Repair PDF on a file that will not open?',
      answer:
        'If a PDF has corrupted cross-reference tables or header errors, Repair PDF attempts to parse recoverable page streams and rebuild a clean PDF locally.',
    },
  ],
};

function buildFaqSchema(view: View, meta: ViewSeoEntry): Record<string, unknown> | null {
  if (view === 'home') {
    return {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: HOME_FAQS.map((item) => ({
        '@type': 'Question',
        name: item.question,
        acceptedAnswer: {
          '@type': 'Answer',
          text: item.answer,
        },
      })),
    };
  }

  if (!meta.categoryKey) return null;

  const toolFaqs: FaqEntry[] = TOOL_FAQS[view] || [
    {
      question: `How does ${meta.name} work on Toolazon?`,
      answer: `${meta.description} All processing happens locally inside your web browser with zero server uploads.`,
    },
    {
      question: `Is ${meta.name} free and private to use?`,
      answer: `Yes. Toolazon ${meta.name} is completely free to use and keeps your files private on your own device.`,
    },
  ];

  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: toolFaqs.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.answer,
      },
    })),
  };
}

function buildJsonLdSchemas(
  view: View,
  meta: ViewSeoEntry,
  canonicalUrl: string,
  baseOrigin: string
): Record<string, unknown>[] {
  const cleanOrigin = baseOrigin.replace(/\/+$/, '');
  const orgId = `${cleanOrigin}/#organization`;
  const publisherRef = {
    '@type': 'Organization',
    '@id': orgId,
    name: 'Toolazon',
    url: `${cleanOrigin}/`,
    email: 'toolazon@gmail.com',
    foundingDate: '2013',
    publishingPrinciples: `${cleanOrigin}/?tool=about`,
  };
  const schemas: Record<string, unknown>[] = [];

  if (view === 'home') {
    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'Organization',
      '@id': orgId,
      name: 'Toolazon',
      url: `${cleanOrigin}/`,
      email: 'toolazon@gmail.com',
      foundingDate: '2013',
      publishingPrinciples: `${cleanOrigin}/?tool=about`,
    });
    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      '@id': `${cleanOrigin}/#website`,
      name: 'Toolazon PDF Tools',
      url: `${cleanOrigin}/`,
      inLanguage: 'en',
      publisher: { '@id': orgId },
    });
    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: 'Toolazon PDF Tools',
      url: canonicalUrl,
      applicationCategory: 'UtilitiesApplication, BusinessApplication',
      operatingSystem: 'All',
      isAccessibleForFree: true,
      description: meta.description,
      author: { '@type': 'Organization', name: 'Toolazon Document Engineering Team' },
      publisher: { '@id': orgId },
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'USD',
      },
    });
  } else if (meta.categoryKey) {
    const cat = getCategoryMeta(meta.categoryKey);
    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'SoftwareApplication',
      name: `${meta.name} – Toolazon`,
      applicationCategory: 'UtilitiesApplication',
      operatingSystem: 'All',
      isAccessibleForFree: true,
      url: canonicalUrl,
      description: meta.description,
      author: { '@type': 'Organization', name: 'Toolazon Document Engineering Team' },
      publisher: publisherRef,
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'USD',
      },
    });
    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'HowTo',
      name: `How to Use ${meta.name}`,
      description: meta.description,
      totalTime: 'PT1M',
      step: [
        {
          '@type': 'HowToStep',
          position: 1,
          name: 'Select file',
          text: `Open ${meta.name} and choose your PDF or document locally from your device.`,
        },
        {
          '@type': 'HowToStep',
          position: 2,
          name: 'Configure options',
          text: 'Adjust tool settings with instant browser preview and zero server uploads.',
        },
        {
          '@type': 'HowToStep',
          position: 3,
          name: 'Download output',
          text: 'Process locally and save the finished document to your device.',
        },
      ],
    });
    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: 'Home',
          item: `${cleanOrigin}/`,
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: 'All PDF Tools',
          item: `${cleanOrigin}/#all-tools`,
        },
        {
          '@type': 'ListItem',
          position: 3,
          name: cat.label,
          item: `${cleanOrigin}/#${cat.slug}`,
        },
        {
          '@type': 'ListItem',
          position: 4,
          name: meta.name,
          item: canonicalUrl,
        },
      ],
    });
  } else {
    const pageType = view === 'about' ? 'AboutPage' : view === 'contact' ? 'ContactPage' : 'WebPage';
    schemas.push({
      '@context': 'https://schema.org',
      '@type': pageType,
      name: meta.title,
      url: canonicalUrl,
      description: meta.description,
      dateModified: '2026-12-15',
      publisher: publisherRef,
      isPartOf: { '@type': 'WebSite', '@id': `${cleanOrigin}/#website`, name: 'Toolazon PDF Tools', url: `${cleanOrigin}/` },
    });
    schemas.push({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: 'Home',
          item: `${cleanOrigin}/`,
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: meta.name,
          item: canonicalUrl,
        },
      ],
    });
  }

  const faqSchema = buildFaqSchema(view, meta);
  if (faqSchema) {
    schemas.push(faqSchema);
  }

  return schemas;
}

function upsertJsonLd(view: View, meta: ViewSeoEntry, canonicalUrl: string, baseOrigin: string): void {
  if (typeof document === 'undefined' || !document.head) return;
  let el = document.getElementById('toolazon-jsonld') as HTMLScriptElement | null;
  if (!el) {
    el = document.createElement('script');
    el.id = 'toolazon-jsonld';
    el.type = 'application/ld+json';
    document.head.appendChild(el);
  }

  el.textContent = JSON.stringify(buildJsonLdSchemas(view, meta, canonicalUrl, baseOrigin));
}

function getMetaKeywords(meta: ViewSeoEntry): string {
  return meta.keywords || `${meta.name.toLowerCase()}, free online pdf tool, toolazon`;
}

export function syncDocumentSeo(view: View): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  const meta = getViewSeoMeta(view);
  const origin =
    window.location.origin && window.location.origin !== 'null'
      ? window.location.origin
      : 'https://toolazon.blogspot.com';
  const pathname = window.location.pathname || '/';
  const canonicalUrl = getCanonicalToolUrl(view, origin, pathname);

  document.title = meta.title;
  upsertMetaByName('description', meta.description);
  upsertMetaByName('keywords', getMetaKeywords(meta));
  upsertMetaByProperty('og:type', 'website');
  upsertMetaByProperty('og:site_name', 'Toolazon PDF Tools');
  upsertMetaByProperty('og:title', meta.ogTitle || meta.title);
  upsertMetaByProperty('og:description', meta.ogDescription || meta.description);
  upsertMetaByProperty('og:url', canonicalUrl);
  upsertMetaByName('twitter:card', 'summary_large_image');
  upsertMetaByName('twitter:title', meta.ogTitle || meta.title);
  upsertMetaByName('twitter:description', meta.ogDescription || meta.description);
  upsertCanonicalLink(canonicalUrl);
  upsertJsonLd(view, meta, canonicalUrl, origin);
}

export function applySeoToHtmlTemplate(html: string, view: View, requestOrigin: string): string {
  const meta = getViewSeoMeta(view);
  const canonicalUrl = getCanonicalToolUrl(view, requestOrigin, '/');
  const titleEsc = escapeMetaContent(meta.title);
  const descEsc = escapeMetaContent(meta.description);
  const ogTitleEsc = escapeMetaContent(meta.ogTitle || meta.title);
  const ogDescEsc = escapeMetaContent(meta.ogDescription || meta.description);
  const kwEsc = escapeMetaContent(getMetaKeywords(meta));
  const urlEsc = escapeMetaContent(canonicalUrl);
  const staticH1Esc = escapeMetaContent(
    view === 'home'
      ? 'Toolazon – Free Online PDF Tools, Document Editor & File Converters'
      : meta.title.replace(/\s*\|\s*Toolazon.*$/i, '')
  );

  let updated = html;
  updated = updated.replace(/<title>[\s\S]*?<\/title>/i, `<title>${titleEsc}</title>`);
  updated = updated.replace(
    /<meta\s+name=["']description["']\s+content=["'][^"']*["']\s*\/?>/i,
    `<meta name="description" content="${descEsc}" />`
  );
  updated = updated.replace(
    /<meta\s+name=["']keywords["']\s+content=["'][^"']*["']\s*\/?>/i,
    `<meta name="keywords" content="${kwEsc}" />`
  );
  updated = updated.replace(
    /<meta\s+property=["']og:title["']\s+content=["'][^"']*["']\s*\/?>/i,
    `<meta property="og:title" content="${ogTitleEsc}" />`
  );
  updated = updated.replace(
    /<meta\s+property=["']og:description["']\s+content=["'][^"']*["']\s*\/?>/i,
    `<meta property="og:description" content="${ogDescEsc}" />`
  );
  updated = updated.replace(
    /<meta\s+property=["']og:url["']\s+content=["'][^"']*["']\s*\/?>/i,
    `<meta property="og:url" content="${urlEsc}" />`
  );
  updated = updated.replace(
    /<meta\s+name=["']twitter:title["']\s+content=["'][^"']*["']\s*\/?>/i,
    `<meta name="twitter:title" content="${ogTitleEsc}" />`
  );
  updated = updated.replace(
    /<meta\s+name=["']twitter:description["']\s+content=["'][^"']*["']\s*\/?>/i,
    `<meta name="twitter:description" content="${ogDescEsc}" />`
  );
  updated = updated.replace(
    /<link\s+rel=["']canonical["']\s+href=["'][^"']*["']\s*\/?>/i,
    `<link rel="canonical" href="${urlEsc}" />`
  );

  if (view !== 'home') {
    const jsonLdPayload = JSON.stringify(
      buildJsonLdSchemas(view, meta, canonicalUrl, requestOrigin)
    ).replace(/<\//g, '<\\/');
    updated = updated.replace(
      /(<script\s+id=["']toolazon-jsonld["'][^>]*>)[\s\S]*?(<\/script>)/i,
      `$1${jsonLdPayload}$2`
    );
    updated = updated.replace(
      /(<h1\s+id=["']toolazon-static-h1["'][^>]*>)[\s\S]*?(<\/h1>)/i,
      `$1${staticH1Esc}$2`
    );
    updated = updated.replace(
      /(<p\s+id=["']toolazon-static-desc["'][^>]*>)[\s\S]*?(<\/p>)/i,
      `$1${descEsc}$2`
    );
  }

  return updated;
}

export const ROUTE_VIEW_ALIASES: Record<string, View> = {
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

export function resolveViewFromSlug(slug?: string | null): View | null {
  if (!slug) return null;
  const cleaned = slug.replace(/^[#/]+|\/+$/g, '').trim().toLowerCase();
  if (!cleaned) return null;
  if (ROUTE_VIEW_ALIASES[cleaned]) return ROUTE_VIEW_ALIASES[cleaned];
  if (cleaned in VIEW_SEO_MAP) return cleaned as View;
  return null;
}

function escapeXmlText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function generateXmlSitemap(origin: string, lastmod?: string): string {
  const baseOrigin = (origin || 'https://toolazon.blogspot.com').replace(/\/+$/, '');
  const isoDate = lastmod || new Date().toISOString().slice(0, 10);
  const allEntries: ViewSeoEntry[] = Object.entries(VIEW_SEO_MAP).map(([k, v]) => ({
    ...v,
    view: k as View,
  }));

  const orderedEntries: ViewSeoEntry[] = [
    ...allEntries.filter((e) => e.view === 'home'),
    ...allEntries.filter((e) => e.view !== 'home' && Boolean(e.categoryKey)),
    ...allEntries.filter((e) => e.view !== 'home' && !e.categoryKey),
  ];

  const seenLocs = new Set<string>();
  const urlBlocks: string[] = [];

  for (const entry of orderedEntries) {
    const loc = getCanonicalToolUrl(entry.view, baseOrigin, '/');
    if (seenLocs.has(loc)) continue;
    seenLocs.add(loc);

    const isHome = entry.view === 'home';
    const isTool = Boolean(entry.categoryKey);
    const isGuide = entry.view === 'guides';
    const changefreq = isHome ? 'daily' : (isTool || isGuide) ? 'weekly' : 'monthly';
    const priority = isHome ? '1.0' : isTool ? '0.9' : isGuide ? '0.8' : '0.6';

    urlBlocks.push(
      `  <url>\n` +
        `    <loc>${escapeXmlText(loc)}</loc>\n` +
        `    <lastmod>${escapeXmlText(isoDate)}</lastmod>\n` +
        `    <changefreq>${changefreq}</changefreq>\n` +
        `    <priority>${priority}</priority>\n` +
        `  </url>`
    );
  }

  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    `${urlBlocks.join('\n')}\n` +
    `</urlset>\n`
  );
}
