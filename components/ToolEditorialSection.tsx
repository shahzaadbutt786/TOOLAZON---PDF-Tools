import React, { useMemo } from 'react';
import { ArrowRight, BookOpen, CheckCircle2, FileText, HelpCircle, Layers, ShieldCheck } from 'lucide-react';
import { TOOL_CATEGORIES } from '../constants';
import { View } from '../types';
import { getIconBgTintClass, getToolMetaForView, getViewForToolId } from '../utils/toolNavigation';
import { getCategoryMeta, getViewSeoMeta, TOOL_FAQS, type FaqEntry } from '../utils/toolSeo';

interface ToolEditorialSectionProps {
  toolView: View;
  onNavigate: (view: View) => void;
}

interface Playbook {
  engine: string;
  uses: [string, string];
  steps: [string, string, string];
  formats: string;
}

const CAT_PLAYBOOKS: Record<string, Playbook> = {
  MERGE: {
    engine: 'Runs byte-level PDF object assembly locally via pdf-lib, preserving crisp fonts, hyperlinks, and vector charts.',
    uses: [
      'Assemble multi-part reports, invoices, or front-and-back duplex scans into one ordered PDF packet.',
      'Reorganize mixed page batches or insert clean divider sheets prior to distribution.',
    ],
    steps: [
      'Load one or more PDF files directly from your device into the browser canvas.',
      'Arrange, interleave, or insert pages visually until the sequence is exact.',
      'Export and download your unified PDF immediately with zero uploads.',
    ],
    formats: 'Standard PDF (.pdf) files and image sheets; keeps original vector clarity.',
  },
  SPLIT: {
    engine: 'Parses PDF page trees and bookmarks in browser memory, cloning selected pages cleanly into standalone PDFs or ZIP packages.',
    uses: [
      'Extract individual chapters, tax forms, or client receipts out of large multi-page bundles.',
      'Divide oversized PDFs under strict email attachment limits or slice double-page scans in half.',
    ],
    steps: [
      'Open your source PDF document locally inside your browser tab.',
      'Pick page ranges, bookmark depth, half-page split orientation, or target file size.',
      'Download individual split PDF files or a complete ZIP archive.',
    ],
    formats: 'Outputs standard PDF (.pdf) documents or multi-file .zip archives.',
  },
  'EDIT & SIGN': {
    engine: 'Combines PDF.js canvas rendering, Fabric vector layers, and pdf-lib binary writing for text edits, rotatable images, forms, and metadata.',
    uses: [
      'Update PDF text, place and freely rotate images by mouse, annotate clauses, or add e-signatures.',
      'Build interactive fillable forms, stamp running headers or page numbers, and fix tilted pages.',
    ],
    steps: [
      'Select your PDF to render every page clearly inside the local editor workspace.',
      'Apply text updates, shapes, rotatable images, form fields, page rotation, or metadata edits.',
      'Review changes across pages and click Apply or Download to save the finished PDF.',
    ],
    formats: 'Supports standard PDF files plus PNG/JPG image overlays; exports PDF 1.7.',
  },
  'COMPRESS & SCANS': {
    engine: 'Uses local Canvas image resampling, deskew geometry detection, tonal filters, and Tesseract optical character recognition.',
    uses: [
      'Shrink heavy scanned contracts and portfolios for faster uploads without blurring sharp type.',
      'Straighten crooked camera scans, extract text via OCR, or optimize pages for printing and night reading.',
    ],
    steps: [
      'Select your PDF or scanned image document directly on your device.',
      'Choose compression strength, OCR language, grayscale tone, or deskew sensitivity.',
      'Run browser processing and save your optimized document or extracted text.',
    ],
    formats: 'Accepts PDF documents and scanned PNG, JPG, or WebP uploads.',
  },
  SECURITY: {
    engine: 'Executes client-side encryption, WebCrypto X.509 RSA-2048 signing (PKCS#7/CMS), form flattening, and permanent bitmap redaction in memory.',
    uses: [
      'Password-lock confidential packets, apply cryptographic certificates, or verify files for tampering.',
      'Burn permanent redaction masks over private identifiers and lock completed form fields.',
    ],
    steps: [
      'Load the PDF you want to protect, sign, unlock, flatten, watermark, or redact.',
      'Configure your password rules, X.509 certificate, watermark style, or redaction boxes.',
      'Apply security changes locally and keep a backup copy of your original document.',
    ],
    formats: 'ISO 32000 compatible output readable in Acrobat, Chrome, Edge, and Preview.',
  },
  'CONVERT FROM PDF': {
    engine: 'Extracts text streams, tabular coordinates, embedded images, and rendered canvases directly in browser memory.',
    uses: [
      'Convert read-only PDFs into editable Word documents, Excel/CSV spreadsheets, PowerPoint decks, or Markdown.',
      'Export crisp high-DPI JPG/PNG page images or pull original embedded photos out of reports.',
    ],
    steps: [
      'Upload your PDF file into the client-side converter.',
      'Pick output options such as DPI quality, spreadsheet format, or page selection.',
      'Convert and download your Office file, text, images, or ZIP package.',
    ],
    formats: 'Exports DOCX, XLSX/CSV, PPTX, TXT/MD, JPG, PNG, or TIFF locally.',
  },
  'CONVERT TO PDF': {
    engine: 'Renders Office sheets, HTML markup, Markdown, and photos into clean, paginated PDF layouts via local client libraries.',
    uses: [
      'Turn Word drafts, Excel tables, PowerPoint slides, HTML templates, and Markdown into shareable PDFs.',
      'Combine smartphone receipt or document photos into uniform A4 or US Letter sheets.',
    ],
    steps: [
      'Choose your image, Word, Excel, PowerPoint, HTML, or Markdown source file.',
      'Adjust page size, orientation, margins, and layout preview settings.',
      'Export and download a portable PDF with locked pagination.',
    ],
    formats: 'Converts JPG, PNG, WebP, DOCX, XLSX, CSV, PPTX, HTML, and MD into PDF.',
  },
  OTHERS: {
    engine: 'Runs page imposition, pixel-diff inspection, structural PDF repair, batch renaming, and vector QR/barcode generation locally.',
    uses: [
      'Build 2/4/6/9-up or booklet print sheets, stamp legal Bates numbers, or repair broken PDF files.',
      'Compare contract revisions visually, inspect word counts/fonts, and generate scannable QR or barcodes.',
    ],
    steps: [
      'Load your PDF documents or enter your custom barcode, QR, or Bates sequence.',
      'Configure imposition grids, comparison overlays, page sizes, or code formatting.',
      'Preview the output and download your PDF, ZIP bundle, PNG, or SVG.',
    ],
    formats: 'Produces standard PDF, ZIP archives, plus crisp PNG and vector SVG assets.',
  },
};

const TOOL_EXTRA: Partial<Record<View, Partial<Playbook>>> = {
  'pdf-editor': {
    steps: [
      'Upload your PDF to render every page interactively inside the browser editor.',
      'Edit text inline, insert and rotate images smoothly by mouse, draw shapes, or place a signature.',
      'Verify edits across pages and click Apply Changes to download the updated PDF.',
    ],
  },
  'image-to-text': {
    engine: 'Inspects uploaded images first to confirm whether readable text exists before extracting exact spelling, numbers, and line breaks.',
    steps: [
      'Upload a JPG, PNG, WebP, or camera photo containing printed or typed text.',
      'Image To Text verifies whether text is present; blank or graphic-only images are reported clearly.',
      'Review, copy, or download the accurately transcribed text.',
    ],
    formats: 'Supports JPG, PNG, WebP, BMP, and GIF images; preserves original wording and layout.',
  },
  'certificate-sign': {
    engine: 'Generates RSA-2048 keys and X.509 certificates via WebCrypto and embeds PKCS#7 / CMS ByteRange signatures—or verifies files for tampering.',
    steps: [
      'Upload the PDF you want to sign, or switch to Verify mode to check a signed PDF.',
      'Generate a WebCrypto X.509 signer certificate or import your existing .crt/.key PEM files.',
      'Apply the PKCS#7 digital signature locally and download both the signed PDF and public certificate.',
    ],
    formats: 'ISO 32000 Adbe.pkcs7.detached / CMS signatures; private keys never leave tab memory.',
  },
};

const ToolEditorialSection: React.FC<ToolEditorialSectionProps> = ({ toolView, onNavigate }) => {
  const seoMeta = getViewSeoMeta(toolView);
  const toolMeta = getToolMetaForView(toolView);
  const categoryMeta = getCategoryMeta(seoMeta.categoryKey);
  const toolTitle = toolMeta?.title || seoMeta.name;

  const playbook = useMemo<Playbook>(() => {
    const base = CAT_PLAYBOOKS[categoryMeta.key] || CAT_PLAYBOOKS.OTHERS;
    const extra = TOOL_EXTRA[toolView];
    return extra ? { ...base, ...extra } : base;
  }, [categoryMeta.key, toolView]);

  const faqs = useMemo<FaqEntry[]>(() => {
    const explicit = TOOL_FAQS[toolView] || [];
    const standard: FaqEntry[] = [
      {
        question: `How does ${toolTitle} protect my document privacy?`,
        answer: `${toolTitle} runs locally inside your web browser using client-side JavaScript and WebAssembly. Files remain in volatile device memory and are never uploaded to external servers.`,
      },
      {
        question: `Is ${toolTitle} free without watermarks or registration?`,
        answer: `Yes. ${toolTitle} works directly in your browser with no account signup, software installation, or per-document paywalls.`,
      },
    ];
    const out = [...explicit];
    for (const q of standard) {
      if (out.length >= 3) break;
      if (!out.some((item) => item.question === q.question)) out.push(q);
    }
    return out;
  }, [toolTitle, toolView]);

  const relatedTools = useMemo(() => {
    const cat = TOOL_CATEGORIES.find((c) => c.title === categoryMeta.key) || TOOL_CATEGORIES[0];
    const seen = new Set<View>([toolView]);
    const list: { view: View; title: string; desc: string; color?: string; icon: any }[] = [];
    for (const item of cat.items) {
      const v = getViewForToolId(item.id);
      if (seen.has(v) || v === 'home') continue;
      seen.add(v);
      list.push({ view: v, title: item.title, desc: item.description, color: item.color, icon: item.icon });
      if (list.length >= 4) break;
    }
    return list;
  }, [categoryMeta.key, toolView]);

  return (
    <article
      aria-label={`${toolTitle} guide and technical documentation`}
      className="bg-white dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 py-12 px-4 sm:px-6 transition-colors"
    >
      <div className="max-w-5xl mx-auto space-y-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start pb-8 border-b border-slate-200/80 dark:border-slate-800">
          <div className="lg:col-span-7 space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-brand-600 dark:text-brand-400">
              {categoryMeta.label} Guide
            </p>
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight leading-snug">
              How to Use {toolTitle} Online Privately
            </h2>
            <p className="text-[15px] leading-[1.7] text-slate-600 dark:text-slate-300">
              {seoMeta.description} {seoMeta.ogDescription || `Built for private, zero-upload browser execution inside ${toolTitle} so sensitive files stay strictly on your own device.`}
            </p>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              {playbook.engine}
            </p>
          </div>

          <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/70 p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Layers className="w-4 h-4 text-brand-600 dark:text-brand-400 shrink-0" />
              <span>Practical Use Cases</span>
            </h3>
            <ul className="space-y-2 text-[13px] leading-relaxed text-slate-600 dark:text-slate-300">
              {playbook.uses.map((u, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <span>{u}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <section className="pb-8 border-b border-slate-200/80 dark:border-slate-800">
          <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-5">
            Step-by-Step Instructions
          </h3>
          <ol className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {playbook.steps.map((stepText, idx) => (
              <li
                key={idx}
                className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/60 p-5"
              >
                <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-brand-600 text-white text-xs font-bold tabular-nums mb-3">
                  {idx + 1}
                </span>
                <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">{stepText}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="grid grid-cols-1 md:grid-cols-2 gap-6 pb-8 border-b border-slate-200/80 dark:border-slate-800">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>Local Processing &amp; Zero Uploads</span>
            </h3>
            <p className="text-[13.5px] leading-relaxed text-slate-600 dark:text-slate-300">
              Every step inside {toolTitle} runs locally inside Chrome, Edge, Firefox, or Safari on desktop and mobile. Temporary document bytes clear automatically when you close the tab.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <FileText className="w-4 h-4 text-brand-600 dark:text-brand-400 shrink-0" />
              <span>Supported Formats &amp; Compatibility</span>
            </h3>
            <p className="text-[13.5px] leading-relaxed text-slate-600 dark:text-slate-300">
              {playbook.formats}
            </p>
          </div>
        </section>

        <section className="pb-8 border-b border-slate-200/80 dark:border-slate-800">
          <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2 mb-5">
            <HelpCircle className="w-5 h-5 text-brand-600 dark:text-brand-400 shrink-0" />
            <span>Frequently Asked Questions</span>
          </h3>
          <dl className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {faqs.map((faq) => (
              <div key={faq.question} className="space-y-1.5">
                <dt className="text-sm font-bold text-slate-900 dark:text-white leading-snug">{faq.question}</dt>
                <dd className="text-[13.5px] leading-relaxed text-slate-600 dark:text-slate-300">{faq.answer}</dd>
              </div>
            ))}
          </dl>
        </section>

        {relatedTools.length > 0 && (
          <section>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Related {categoryMeta.label} Tools</h3>
              <a
                href="?tool=guides"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('guides');
                }}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-600 dark:text-brand-400 hover:underline"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Complete How-To PDF Guide</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </a>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {relatedTools.map((rel) => {
                const Icon = rel.icon;
                return (
                  <a
                    key={rel.view}
                    href={`?tool=${encodeURIComponent(rel.view)}`}
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigate(rel.view);
                    }}
                    className="group rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70 p-4 hover:border-brand-400 dark:hover:border-brand-500 transition-colors flex flex-col justify-between gap-2"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className={`p-2 rounded-lg shrink-0 ${getIconBgTintClass(rel.color)}`}>
                        <Icon className={`w-4 h-4 ${rel.color || 'text-slate-700 dark:text-slate-300'}`} aria-hidden="true" />
                      </span>
                      <span className="text-sm font-bold text-slate-900 dark:text-white group-hover:text-brand-600 dark:group-hover:text-brand-400 transition-colors truncate">
                        {rel.title}
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400 line-clamp-2">{rel.desc}</p>
                  </a>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </article>
  );
};

export default ToolEditorialSection;
