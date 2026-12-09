import React from 'react';
import { ArrowRight, BookOpen, FileCheck2, Lock, ScanText } from 'lucide-react';
import { GUIDES } from '../constants';
import { useLanguage } from '../contexts/LanguageContext';
import { View } from '../types';

interface GuidesProps {
  onNavigate?: (view: View) => void;
}

const Guides: React.FC<GuidesProps> = ({ onNavigate }) => {
  const { t } = useLanguage();

  const navigateTool = (e: React.MouseEvent, view: View) => {
    if (onNavigate) {
      e.preventDefault();
      onNavigate(view);
    }
  };

  return (
    <section className="py-20 relative bg-transparent transition-colors">
      <div className="max-w-4xl mx-auto px-4 relative z-10">
        <div className="text-center mb-14">
          <h2 className="text-3xl font-bold text-gray-800 dark:text-white">{t('guides.title')}</h2>
          {onNavigate && (
            <div className="mt-5">
              <a
                href="?tool=guides"
                onClick={(e) => navigateTool(e, 'guides')}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold shadow-sm transition-colors"
              >
                <BookOpen className="w-4 h-4" />
                <span>View Complete How-To Guide for All PDF Tools</span>
                <ArrowRight className="w-4 h-4" />
              </a>
            </div>
          )}
        </div>

        {/* Quick Action Step Cards */}
        <div className="space-y-8 mb-20">
          {GUIDES.map((guide, index) => {
            const title = t(`guide.${index}.title`, guide.title);
            const description = guide.description ? t(`guide.${index}.desc`, guide.description) : null;
            const linkText = t(`guide.${index}.link`, guide.linkText);

            return (
              <div
                key={index}
                className="bg-white/90 dark:bg-slate-900/85 backdrop-blur-sm rounded-2xl p-6 md:p-8 border border-gray-200/75 dark:border-slate-800 shadow-sm"
              >
                <h3 className="text-lg font-bold text-gray-800 dark:text-white mb-2">{title}</h3>
                {description ? (
                  <h4 className="text-md font-bold text-gray-700 dark:text-gray-300 mb-4">{description}</h4>
                ) : (
                  <div className="mb-4" />
                )}

                <ul className="space-y-3 mb-6">
                  {guide.steps.map((step, stepIndex) => (
                    <li key={stepIndex} className="flex items-start">
                      <span className="flex-shrink-0 w-6 h-6 rounded-full bg-cyan-100 dark:bg-cyan-950 text-cyan-700 dark:text-cyan-300 flex items-center justify-center text-xs font-bold mr-3 mt-0.5">
                        {stepIndex + 1}
                      </span>
                      <span className="text-gray-600 dark:text-gray-300 text-sm leading-relaxed">
                        {t(`guide.${index}.step.${stepIndex}`, step.text)}
                      </span>
                    </li>
                  ))}
                </ul>
                <a
                  href="#all-tools"
                  className="text-brand-600 hover:text-brand-700 dark:text-brand-400 font-semibold text-sm inline-flex items-center group"
                >
                  {linkText}
                  <ArrowRight className="w-4 h-4 ml-1 group-hover:translate-x-1 transition-transform" aria-hidden="true" />
                </a>
              </div>
            );
          })}
        </div>

        {/* In-Depth Editorial Articles for PDF Productivity, Privacy & Document Quality */}
        <div className="space-y-10">
          <div className="text-center max-w-2xl mx-auto mb-8">
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
              In-Depth PDF Workflow Guides &amp; Best Practices
            </h2>
            <p className="mt-2.5 text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
              Practical engineering guides covering browser-side document security, lossless compression, duplex scan assembly, and optical character recognition.
            </p>
          </div>

          {/* Article 1: Client-Side PDF Privacy & Redaction (650+ words) */}
          <article className="bg-white/95 dark:bg-slate-900/90 rounded-2xl p-6 sm:p-9 border border-slate-200/85 dark:border-slate-800 shadow-xs space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-brand-50 dark:bg-brand-950/70 border border-brand-200 dark:border-brand-800 text-brand-600 dark:text-brand-400 flex items-center justify-center shrink-0">
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-xl font-bold text-slate-900 dark:text-white leading-snug">
                  Client-Side PDF Privacy: Why In-Browser Document Processing Matters
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  Security, Redaction, Metadata Hygiene &amp; Encryption Standards
                </p>
              </div>
            </div>

            <div className="space-y-4 text-[15px] leading-[1.75] text-slate-600 dark:text-slate-300">
              <p>
                Every day, millions of employment contracts, medical summaries, tax filings, bank statements, visa applications, and academic transcripts are edited online. With conventional cloud PDF converters, the very first step requires uploading your unencrypted document across the public internet to a remote server queue. Even when a cloud provider promises temporary deletion after one or two hours, transmitting sensitive financial or personal identification records across third-party storage introduces unnecessary privacy and compliance exposure for freelancers, legal teams, accountants, healthcare coordinators, and students alike.
              </p>
              <p>
                Toolazon takes a local-first architectural approach built around modern web standards. When you open a document inside{' '}
                <a
                  href="?tool=pdf-editor"
                  onClick={(e) => navigateTool(e, 'pdf-editor')}
                  className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                >
                  PDF Editor
                </a>
                ,{' '}
                <a
                  href="?tool=merge-pdf"
                  onClick={(e) => navigateTool(e, 'merge-pdf')}
                  className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                >
                  Merge PDF
                </a>
                , or{' '}
                <a
                  href="?tool=split-pdf"
                  onClick={(e) => navigateTool(e, 'split-pdf')}
                  className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                >
                  Split PDF
                </a>
                , the binary bytes stay inside your browser&apos;s own JavaScript memory and WebAssembly worker threads. Page rendering, font embedding, image filtering, vector annotations, and byte reassembly execute directly on your device&apos;s CPU without uploading a single page to an external processing server. Once you download the finished PDF and close the browser tab, your temporary working memory is cleared automatically.
              </p>
              <h4 className="text-base font-bold text-slate-900 dark:text-white pt-1">
                Permanent Redaction vs. Visual Whiteout Boxes
              </h4>
              <p>
                One of the most frequent and costly document privacy mistakes happens when someone places a solid black rectangle or whiteout shape over sensitive lines in a basic PDF viewer and assumes the hidden information has been erased. In standard PDF page streams, decorative shapes simply sit in an upper visual drawing layer while the underlying text operators remain intact inside the file. Anyone who opens the document in a text-capable reader can drag a cursor underneath the black box, copy and paste the hidden string, inspect page source streams, or run a keyword search to reveal Social Security numbers, client fees, or home addresses.
              </p>
              <p>
                Whenever you need to censor confidential details before sharing records externally, with opposing counsel, or for public disclosure, always rely on{' '}
                <a
                  href="?tool=redact-pdf"
                  onClick={(e) => navigateTool(e, 'redact-pdf')}
                  className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                >
                  Redact PDF
                </a>
                . Rather than leaving text objects buried behind an annotation, true redaction burns opaque black masks directly into flattened page output and removes selectable character data inside redacted coordinates so obscured text and visual regions cannot be recovered, copied, or indexed later.
              </p>
              <h4 className="text-base font-bold text-slate-900 dark:text-white pt-1">
                Flattening Signatures, Auditing Changes &amp; Stripping Hidden Metadata
              </h4>
              <p>
                Before emailing signed agreements, vendor quotes, or public whitepapers, three final document hygiene checks eliminate common leaks and layout surprises across operating systems:
              </p>
              <ul className="list-disc pl-5 space-y-2">
                <li>
                  <strong className="text-slate-900 dark:text-white">Lock interactive fields and signatures:</strong> Interactive form fields, checkboxes, dropdown selections, and placed signature stamps often remain editable in recipient viewers—or fail to display consistently in lightweight mobile previewers. Running{' '}
                  <a
                    href="?tool=flatten-pdf"
                    onClick={(e) => navigateTool(e, 'flatten-pdf')}
                    className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                  >
                    Flatten PDF
                  </a>{' '}
                  merges form values and markups permanently into static page content so totals, dates, and signatures cannot be altered accidentally.
                </li>
                <li>
                  <strong className="text-slate-900 dark:text-white">Scrub embedded document properties:</strong> Office suites and desktop scanners routinely write employee usernames, internal folder paths, software build tags, and creation timestamps into hidden header dictionaries. Opening{' '}
                  <a
                    href="?tool=edit-metadata"
                    onClick={(e) => navigateTool(e, 'edit-metadata')}
                    className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                  >
                    Edit Metadata
                  </a>{' '}
                  lets you inspect, standardize, or clear Title, Author, Subject, Creator, and Keywords cleanly in seconds.
                </li>
                <li>
                  <strong className="text-slate-900 dark:text-white">Apply access passwords and permission locks:</strong> For sensitive packets distributed over email, using{' '}
                  <a
                    href="?tool=protect-pdf"
                    onClick={(e) => navigateTool(e, 'protect-pdf')}
                    className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                  >
                    Protect PDF
                  </a>{' '}
                  lets you require an open password and restrict unauthorized printing or text extraction. If you later need to archive an authorized internal copy without password prompts,{' '}
                  <a
                    href="?tool=unlock-pdf"
                    onClick={(e) => navigateTool(e, 'unlock-pdf')}
                    className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                  >
                    Unlock PDF
                  </a>{' '}
                  and{' '}
                  <a
                    href="?tool=compare-pdf"
                    onClick={(e) => navigateTool(e, 'compare-pdf')}
                    className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                  >
                    Compare PDFs
                  </a>{' '}
                  help you remove restrictions and verify every final revision visually before delivery.
                </li>
              </ul>
              <h4 className="text-base font-bold text-slate-900 dark:text-white pt-1">
                Safe Collaboration Checklist Before External Distribution
              </h4>
              <p>
                Even experienced teams overlook subtle leaks when combining attachments from multiple departments. Before publishing a quarterly filing or sharing client deliverables, run a quick four-point inspection: first, check embedded word counts, fonts, and hidden document metadata inside{' '}
                <a
                  href="?tool=pdf-inspector"
                  onClick={(e) => navigateTool(e, 'pdf-inspector')}
                  className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                >
                  PDF Inspector
                </a>
                ; second, verify whether any confidential pricing tables or personal numbers require permanent burning with Redact PDF rather than simple highlight overlays; third, confirm that approved company stamps or draft labels applied with{' '}
                <a
                  href="?tool=watermark-pdf"
                  onClick={(e) => navigateTool(e, 'watermark-pdf')}
                  className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                >
                  Watermark PDF
                </a>{' '}
                appear cleanly on every page; and fourth, export a flattened final packet directly from your own browser so zero third-party cloud logs or cached server copies ever exist.
              </p>
            </div>
          </article>

          {/* Article 2: Compression & File Size Optimization (650+ words) */}
          <article className="bg-white/95 dark:bg-slate-900/90 rounded-2xl p-6 sm:p-9 border border-slate-200/85 dark:border-slate-800 shadow-xs space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-sky-50 dark:bg-sky-950/70 border border-sky-200 dark:border-sky-800 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                <FileCheck2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-xl font-bold text-slate-900 dark:text-white leading-snug">
                  How to Reduce PDF File Size Without Sacrificing Sharp Text or Readability
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  Understanding DPI Targets, Grayscale Ink Savings &amp; Size Splitting
                </p>
              </div>
            </div>

            <div className="space-y-4 text-[15px] leading-[1.75] text-slate-600 dark:text-slate-300">
              <p>
                Government immigration portals, university admission dashboards, municipal permit systems, HR onboarding forms, and corporate mail servers routinely enforce strict attachment limits between 2 MB and 10 MB. Yet modern smartphone scanner apps, multi-function office copiers, and desktop publishing exports frequently generate multi-page PDFs weighing 25 MB to 80 MB. When an important submission bounces or times out minutes before a deadline, shrinking the file safely without turning small numbers, barcodes, or signatures into blurry artifacts becomes essential.
              </p>
              <p>
                Effective file optimization begins with understanding what actually inflates a PDF document. Pure vector text outlines, headings, and solid vector borders occupy only a few kilobytes per page—even inside a 150-page technical handbook. Instead, more than 90% of typical PDF bloat comes from uncompressed raster photographs, full-page camera scans saved at 300 to 600 DPI, redundant ICC color profiles, and oversized embedded PNG layers captured from screenshots. Using{' '}
                <a
                  href="?tool=compress-pdf"
                  onClick={(e) => navigateTool(e, 'compress-pdf')}
                  className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                >
                  Compress PDF
                </a>
                , you control both rendering resolution (DPI) and JPEG compression balance locally inside your browser, tailoring output specifically to how your recipient will read or archive the file.
              </p>
              <h4 className="text-base font-bold text-slate-900 dark:text-white pt-1">
                Choosing the Right Resolution Preset for Your Document Type
              </h4>
              <p>
                Blindly applying maximum compression to every document is rarely the best choice. Invoices read on laptops have very different visual requirements than architectural blueprints or medical lab charts. Matching your preset to the final destination delivers dramatic size savings while preserving crisp legibility:
              </p>
              <ul className="list-disc pl-5 space-y-2">
                <li>
                  <strong className="text-slate-900 dark:text-white">Web &amp; Email Attachments (72–110 DPI):</strong> Ideal for everyday business invoices, slide handouts, receipts, and passport or ID copies reviewed on screens. Standard 20 MB phone-scanned packets routinely shrink by 65% to 85% while keeping body text clearly readable.
                </li>
                <li>
                  <strong className="text-slate-900 dark:text-white">Balanced Office &amp; Portal Quality (150 DPI):</strong> The sweet spot for legal exhibits, academic essays, financial statements, and technical datasheets containing small 8-point footnotes, spreadsheet borders, and detailed product diagrams.
                </li>
                <li>
                  <strong className="text-slate-900 dark:text-white">High-Detail Print Preparation (220–300 DPI):</strong> Preserves smooth photographic tonal transitions and crisp halftone graphics when preparing booklets or brochures for physical printing, while still eliminating bloated raw uncompressed streams.
                </li>
              </ul>
              <h4 className="text-base font-bold text-slate-900 dark:text-white pt-1">
                Combining Grayscale, Page Trimming &amp; Size Splitting for Massive Packets
              </h4>
              <p>
                Sometimes a 200-page due-diligence binder or scanned textbook remains too large for a 5 MB portal even at 110 DPI. Combining four targeted clean-up steps unlocks significant extra savings without degrading readability. First, converting full-color scans to crisp monochrome with{' '}
                <a
                  href="?tool=grayscale-pdf"
                  onClick={(e) => navigateTool(e, 'grayscale-pdf')}
                  className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                >
                  Grayscale PDF
                </a>{' '}
                collapses three RGB color channels into a single luminance channel, shrinking bitmap payloads while preventing faded color toner prints in monochrome office printers.
              </p>
              <p>
                Second, strip unnecessary weight before compressing: remove blank divider sheets or duplicate appendix pages with{' '}
                <a
                  href="?tool=delete-pages"
                  onClick={(e) => navigateTool(e, 'delete-pages')}
                  className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                >
                  Delete Pages
                </a>
                , and trim wide dark scanner borders or extra white margins using{' '}
                <a
                  href="?tool=crop-pdf"
                  onClick={(e) => navigateTool(e, 'crop-pdf')}
                  className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                >
                  Crop PDF
                </a>{' '}
                or{' '}
                <a
                  href="?tool=resize-pdf"
                  onClick={(e) => navigateTool(e, 'resize-pdf')}
                  className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                >
                  Resize PDF
                </a>{' '}
                to normalize mixed Letter and A4 sheets. Finally, when an upload form simply forbids single files over a strict megabyte threshold, run{' '}
                <a
                  href="?tool=split-size"
                  onClick={(e) => navigateTool(e, 'split-size')}
                  className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                >
                  Split By Size
                </a>{' '}
                to partition your compressed document automatically into cleanly numbered parts under your target limit, or use{' '}
                <a
                  href="?tool=nup-pdf"
                  onClick={(e) => navigateTool(e, 'nup-pdf')}
                  className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                >
                  N-Up &amp; Booklet
                </a>{' '}
                to place 2 or 4 compact reference pages onto every printable sheet.
              </p>
              <h4 className="text-base font-bold text-slate-900 dark:text-white pt-1">
                Avoiding Common Compression Pitfalls with Barcodes, Tables &amp; Scans
              </h4>
              <p>
                Whenever you shrink documents containing QR codes, shipping barcodes, dense financial spreadsheets, or faint handwritten ink signatures, always zoom to 100% magnification on the exported preview before deleting your original file. Over-aggressive downsampling below 72 DPI can soften quiet-zone spacing between thin barcode bars generated with{' '}
                <a
                  href="?tool=barcode-generator"
                  onClick={(e) => navigateTool(e, 'barcode-generator')}
                  className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                >
                  Barcode Generator
                </a>{' '}
                or blur 6-point tax table digits. If a 10-page document starts at 30 MB because of raw camera photos converted via{' '}
                <a
                  href="?tool=jpg-to-pdf"
                  onClick={(e) => navigateTool(e, 'jpg-to-pdf')}
                  className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                >
                  JPG To PDF
                </a>
                , stepping down selectively to 150 DPI typically reduces file size by 75% while preserving sharp edges on every line, QR square, and handwritten signature. And when submitting multi-file applications, organizing clean sequential filenames with{' '}
                <a
                  href="?tool=batch-rename"
                  onClick={(e) => navigateTool(e, 'batch-rename')}
                  className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                >
                  Batch Rename
                </a>{' '}
                ensures reviewers receive compact, clearly labeled packets on the first upload.
              </p>
            </div>
          </article>

          {/* Article 3: Duplex Scanning, Deskew & OCR (650+ words) */}
          <article className="bg-white/95 dark:bg-slate-900/90 rounded-2xl p-6 sm:p-9 border border-slate-200/85 dark:border-slate-800 shadow-xs space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/70 border border-amber-200 dark:border-amber-800 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                <ScanText className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-xl font-bold text-slate-900 dark:text-white leading-snug">
                  From Paper Stack to Searchable Archive: Duplex Mixing, Deskew &amp; OCR
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  Organizing Double-Sided Scans &amp; Extracting Editable Word or Excel Data
                </p>
              </div>
            </div>

            <div className="space-y-4 text-[15px] leading-[1.75] text-slate-600 dark:text-slate-300">
              <p>
                Digitizing a double-sided manual, lease agreement, tax binder, or printed research binder on a single-sided automatic document feeder (ADF) almost always leaves you with two fragmented PDF files: one file containing odd-numbered front sides (pages 1, 3, 5, 7) and a second file containing even-numbered back sides (pages 2, 4, 6, 8)—frequently captured in reverse order (8, 6, 4, 2) after flipping the paper stack face-down into the feeder tray. Trying to reassemble 40 or 100 mismatched thumbnails manually by dragging pages one by one is slow and error-prone.
              </p>
              <p>
                With{' '}
                <a
                  href="?tool=alternate-mix"
                  onClick={(e) => navigateTool(e, 'alternate-mix')}
                  className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                >
                  Alternate &amp; Mix PDF
                </a>
                , you can restore exact page order in seconds. Drop the odd-pages PDF on the left and the even-pages PDF on the right, enable <em>Pick pages in Reverse Order</em> for the second file if the back sides were scanned backwards, and run the mix to interleave them cleanly into natural sequence (1, 2, 3, 4...). If a packet has sideways pages or upside-down divider sheets,{' '}
                <a
                  href="?tool=rotate-pdf"
                  onClick={(e) => navigateTool(e, 'rotate-pdf')}
                  className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                >
                  Rotate PDF
                </a>{' '}
                and{' '}
                <a
                  href="?tool=organize-pdf"
                  onClick={(e) => navigateTool(e, 'organize-pdf')}
                  className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                >
                  Organize PDF
                </a>{' '}
                let you orient and reorder visual thumbnails in seconds, while{' '}
                <a
                  href="?tool=header-footer"
                  onClick={(e) => navigateTool(e, 'header-footer')}
                  className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                >
                  Header &amp; Footer
                </a>{' '}
                or{' '}
                <a
                  href="?tool=bates-numbering"
                  onClick={(e) => navigateTool(e, 'bates-numbering')}
                  className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                >
                  Bates Numbering
                </a>{' '}
                adds clean sequential numbering across the finished bundle.
              </p>
              <h4 className="text-base font-bold text-slate-900 dark:text-white pt-1">
                Straightening Skewed Scans &amp; Splitting Two-Page Book Spreads
              </h4>
              <p>
                Mechanical paper feeders and handheld phone scanners rarely feed sheets at an exact zero-degree angle. Even a subtle two- or three-degree tilt forces optical character recognition engines to misread punctuation, merge adjacent lines, and scramble multi-column financial tables. Before extracting text, run{' '}
                <a
                  href="?tool=deskew-pdf"
                  onClick={(e) => navigateTool(e, 'deskew-pdf')}
                  className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                >
                  Deskew PDF
                </a>{' '}
                to automatically straighten crooked scan baselines and follow up with{' '}
                <a
                  href="?tool=crop-pdf"
                  onClick={(e) => navigateTool(e, 'crop-pdf')}
                  className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                >
                  Crop PDF
                </a>{' '}
                to remove dark binder shadows and punch-hole edges around the borders.
              </p>
              <p>
                Flatbed book scans introduce a second structural challenge: two facing pages are often captured side-by-side on a single wide A3 or landscape canvas. Instead of cropping every page twice by hand, open{' '}
                <a
                  href="?tool=split-half"
                  onClick={(e) => navigateTool(e, 'split-half')}
                  className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                >
                  Split In Half
                </a>{' '}
                to bisect double-page spreads vertically (or horizontally) with a live gutter guide, turning 30 wide book spreads into 60 upright reading pages ready for mobile screens and e-readers.
              </p>
              <h4 className="text-base font-bold text-slate-900 dark:text-white pt-1">
                Turning Static Scans into Editable Text, Word Docs &amp; Excel Spreadsheets
              </h4>
              <p>
                Once your scanned PDF is straight, cleanly cropped, and in sequence,{' '}
                <a
                  href="?tool=ocr-pdf"
                  onClick={(e) => navigateTool(e, 'ocr-pdf')}
                  className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                >
                  OCR PDF
                </a>{' '}
                runs client-side optical character recognition across multiple languages directly inside your browser so every scanned page becomes searchable and selectable. Depending on your next task, Toolazon also lets you repurpose content cleanly without retyping: extract structured paragraphs into plain text or Markdown with{' '}
                <a
                  href="?tool=pdf-text"
                  onClick={(e) => navigateTool(e, 'pdf-text')}
                  className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                >
                  PDF To Text
                </a>
                , export editable drafts with{' '}
                <a
                  href="?tool=pdf-to-word"
                  onClick={(e) => navigateTool(e, 'pdf-to-word')}
                  className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                >
                  PDF To Word
                </a>
                , pull tabular invoices and bank statements into spreadsheets via{' '}
                <a
                  href="?tool=pdf-to-excel"
                  onClick={(e) => navigateTool(e, 'pdf-to-excel')}
                  className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                >
                  PDF To Excel
                </a>
                , or recover full-resolution embedded photos and charts directly with{' '}
                <a
                  href="?tool=extract-images"
                  onClick={(e) => navigateTool(e, 'extract-images')}
                  className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                >
                  Extract Images
                </a>
                .
              </p>
              <h4 className="text-base font-bold text-slate-900 dark:text-white pt-1">
                Archival Post-Processing: Invert for Night Reading, Page Numbers &amp; Repair
              </h4>
              <p>
                Once optical character recognition and conversion are complete, a few finishing touches turn raw paper scans into a durable reference library. For late-night research sessions on OLED laptops or tablets, running{' '}
                <a
                  href="?tool=invert-pdf"
                  onClick={(e) => navigateTool(e, 'invert-pdf')}
                  className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                >
                  Invert PDF Colors
                </a>{' '}
                creates a comfortable dark-mode copy with low eye strain without altering your master archive. When sharing large multi-chapter reference manuals generated from{' '}
                <a
                  href="?tool=markdown-to-pdf"
                  onClick={(e) => navigateTool(e, 'markdown-to-pdf')}
                  className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                >
                  Markdown To PDF
                </a>{' '}
                or{' '}
                <a
                  href="?tool=html-to-pdf"
                  onClick={(e) => navigateTool(e, 'html-to-pdf')}
                  className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                >
                  HTML To PDF
                </a>
                , running{' '}
                <a
                  href="?tool=split-bookmarks"
                  onClick={(e) => navigateTool(e, 'split-bookmarks')}
                  className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                >
                  Split By Bookmarks
                </a>{' '}
                keeps individual sections lightweight, while{' '}
                <a
                  href="?tool=repair-pdf"
                  onClick={(e) => navigateTool(e, 'repair-pdf')}
                  className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                >
                  Repair PDF
                </a>{' '}
                helps recover readable pages whenever an older scanner driver writes broken cross-reference tables. Finally, keeping a unified index by adding consistent running headers or page counters before exporting ensures colleagues can cite exact page numbers in meetings, audit logs, and contract amendments. Consistent indexing and clean formatting save teams hours during legal discovery, tax preparation, and long-term digital compliance reviews. Combined with client-side browser execution, every archival stage finishes rapidly while keeping sensitive company, legal, and personal records completely off remote servers.
              </p>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
};

export default Guides;
