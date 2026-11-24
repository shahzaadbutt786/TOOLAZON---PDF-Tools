import React, { useState, useMemo, useRef } from 'react';
import {
  FileUp,
  Download,
  FileCode2,
  AlertCircle,
  X,
  RefreshCw,
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';
import { emitDocumentDirty, emitDocumentDownloaded } from '../../contexts/UnsavedChangesContext';
import ProcessingOverlay from '../ProcessingOverlay';

type MdTheme = 'modern' | 'serif' | 'technical';
type PaperSize = 'a4' | 'letter';

const DEFAULT_MARKDOWN = `# Project Specification

Welcome to **Markdown To PDF** — write Markdown on the left and watch your print-ready PDF update live on the right.

## Key Capabilities

- Instant client-side rendering with **zero server uploads**
- Supports headings, lists, *emphasis*, \`inline code\`, and tables
- Ideal for READMEs, technical notes, invoices, and documentation

> Privacy note: Your notes remain strictly inside your browser session.

| Feature | Status | Notes |
| --- | --- | --- |
| Live Preview | Enabled | Real-time split view |
| Paginated PDF | Enabled | A4 & US Letter support |
| Upload .md | Enabled | Drag & drop supported |

\`\`\`ts
export function exportDocument(title: string): string {
  return \`Exported: \${title}\`;
}
\`\`\`
`;

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatInline(raw: string): string {
  let s = escapeHtml(raw);
  s = s.replace(/`([^`]+)`/g, '<code class="md-inline-code">$1</code>');
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  s = s.replace(
    /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
    '<a href="$2" class="md-link">$1</a>'
  );
  return s;
}

function markdownToHtml(md: string): string {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  let inCode = false;
  let codeBuf: string[] = [];
  let inUl = false;
  let inOl = false;
  let inTable = false;
  let tableHeaderDone = false;

  const closeLists = () => {
    if (inUl) {
      out.push('</ul>');
      inUl = false;
    }
    if (inOl) {
      out.push('</ol>');
      inOl = false;
    }
  };

  const closeTable = () => {
    if (inTable) {
      out.push('</tbody></table>');
      inTable = false;
      tableHeaderDone = false;
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    if (line.trim().startsWith('```')) {
      closeLists();
      closeTable();
      if (!inCode) {
        inCode = true;
        codeBuf = [];
      } else {
        out.push(`<pre class="md-pre"><code>${escapeHtml(codeBuf.join('\n'))}</code></pre>`);
        inCode = false;
      }
      continue;
    }

    if (inCode) {
      codeBuf.push(line);
      continue;
    }

    // Table row
    if (line.trim().startsWith('|') && line.trim().endsWith('|')) {
      closeLists();
      const cells = line
        .trim()
        .slice(1, -1)
        .split('|')
        .map((c) => c.trim());

      if (cells.every((c) => /^:?-{2,}:?$/.test(c))) {
        tableHeaderDone = true;
        continue;
      }

      if (!inTable) {
        out.push('<table class="md-table"><thead><tr>');
        cells.forEach((c) => out.push(`<th>${formatInline(c)}</th>`));
        out.push('</tr></thead><tbody>');
        inTable = true;
        tableHeaderDone = false;
      } else {
        if (!tableHeaderDone) tableHeaderDone = true;
        out.push('<tr>');
        cells.forEach((c) => out.push(`<td>${formatInline(c)}</td>`));
        out.push('</tr>');
      }
      continue;
    } else {
      closeTable();
    }

    const trimmed = line.trim();
    if (!trimmed) {
      closeLists();
      continue;
    }

    if (/^---+$/.test(trimmed) || /^\*\*\*+$/.test(trimmed)) {
      closeLists();
      out.push('<hr class="md-hr" />');
      continue;
    }

    const headingMatch = /^(#{1,6})\s+(.*)$/.exec(trimmed);
    if (headingMatch) {
      closeLists();
      const level = headingMatch[1].length;
      out.push(`<h${level}>${formatInline(headingMatch[2])}</h${level}>`);
      continue;
    }

    if (trimmed.startsWith('> ')) {
      closeLists();
      out.push(`<blockquote class="md-quote">${formatInline(trimmed.slice(2))}</blockquote>`);
      continue;
    }

    const ulMatch = /^[-*+]\s+(.*)$/.exec(trimmed);
    if (ulMatch) {
      if (inOl) {
        out.push('</ol>');
        inOl = false;
      }
      if (!inUl) {
        out.push('<ul class="md-ul">');
        inUl = true;
      }
      out.push(`<li>${formatInline(ulMatch[1])}</li>`);
      continue;
    }

    const olMatch = /^\d+\.\s+(.*)$/.exec(trimmed);
    if (olMatch) {
      if (inUl) {
        out.push('</ul>');
        inUl = false;
      }
      if (!inOl) {
        out.push('<ol class="md-ol">');
        inOl = true;
      }
      out.push(`<li>${formatInline(olMatch[1])}</li>`);
      continue;
    }

    closeLists();
    out.push(`<p>${formatInline(trimmed)}</p>`);
  }

  closeLists();
  closeTable();
  if (inCode) {
    out.push(`<pre class="md-pre"><code>${escapeHtml(codeBuf.join('\n'))}</code></pre>`);
  }

  return out.join('\n');
}

const MarkdownToPdf: React.FC = () => {
  const [markdown, setMarkdown] = useState<string>(DEFAULT_MARKDOWN);
  const [filename, setFilename] = useState<string>('document');
  const [theme, setTheme] = useState<MdTheme>('modern');
  const [paperSize, setPaperSize] = useState<PaperSize>('a4');

  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);

  const renderedHtml = useMemo(() => markdownToHtml(markdown), [markdown]);
  const wordCount = useMemo(() => {
    const trimmed = markdown.trim();
    return trimmed ? trimmed.split(/\s+/).length : 0;
  }, [markdown]);

  const handleUploadMd = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const f = fileList[0];
    try {
      const text = await f.text();
      setMarkdown(text);
      setFilename(f.name.replace(/\.(md|markdown|txt)$/i, '') || 'document');
      emitDocumentDirty();
      setErrorBanner(null);
    } catch {
      setErrorBanner('Failed to read Markdown file.');
    }
  };

  const handleDownloadPdf = async () => {
    if (!previewRef.current || !markdown.trim()) return;
    setProcessing(true);
    setProgress(20);
    setErrorBanner(null);

    try {
      const canvas = await html2canvas(previewRef.current, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff',
        logging: false,
      });
      setProgress(70);

      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'pt',
        format: paperSize === 'letter' ? 'letter' : 'a4',
      });

      const pageW = pdf.internal.pageSize.getWidth();
      const pageH = pdf.internal.pageSize.getHeight();
      const imgData = canvas.toDataURL('image/jpeg', 0.94);
      const imgH = (canvas.height * pageW) / canvas.width;

      let heightLeft = imgH;
      let yOffset = 0;

      pdf.addImage(imgData, 'JPEG', 0, yOffset, pageW, imgH);
      heightLeft -= pageH;

      while (heightLeft > 2) {
        yOffset -= pageH;
        pdf.addPage();
        pdf.addImage(imgData, 'JPEG', 0, yOffset, pageW, imgH);
        heightLeft -= pageH;
      }

      pdf.save(`${filename || 'markdown_document'}.pdf`);
      setProgress(100);
      emitDocumentDownloaded();
    } catch {
      setErrorBanner('Failed to export Markdown to PDF.');
    } finally {
      setProcessing(false);
    }
  };

  const themeClass =
    theme === 'serif'
      ? 'font-serif'
      : theme === 'technical'
      ? 'font-mono'
      : 'font-sans';

  return (
    <div className="min-h-screen bg-transparent flex flex-col font-sans transition-colors">
      {processing && <ProcessingOverlay status="Exporting Markdown to PDF..." progress={progress} />}

      <div className="bg-white dark:bg-slate-900 border-b border-gray-200 dark:border-slate-800 py-3 px-4 sm:px-6 sticky top-[60px] z-30 shadow-sm">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <FileCode2 className="w-5 h-5 text-brand-500 shrink-0" />
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold text-gray-800 dark:text-white truncate">
                Markdown To PDF
              </h1>
              <p className="text-xs text-gray-500 dark:text-gray-400 tabular-nums">
                {wordCount} words · {markdown.length} chars
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-0.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              {(
                [
                  { id: 'modern', label: 'Modern Sans' },
                  { id: 'serif', label: 'Classic Serif' },
                  { id: 'technical', label: 'Technical' },
                ] as const
              ).map((th) => (
                <button
                  key={th.id}
                  type="button"
                  onClick={() => setTheme(th.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    theme === th.id
                      ? 'bg-white dark:bg-slate-900 text-brand-600 dark:text-brand-400 shadow-xs'
                      : 'text-gray-600 dark:text-gray-300'
                  }`}
                >
                  {th.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-0.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              {(['a4', 'letter'] as const).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setPaperSize(sz)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold uppercase transition-colors ${
                    paperSize === sz
                      ? 'bg-white dark:bg-slate-900 text-gray-900 dark:text-white shadow-xs'
                      : 'text-gray-600 dark:text-gray-300'
                  }`}
                >
                  {sz}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-3 py-2 rounded-xl text-xs font-semibold border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-700 dark:text-gray-200 hover:border-brand-400 flex items-center gap-1.5"
            >
              <FileUp className="w-3.5 h-3.5" />
              <span>Upload .md</span>
            </button>
            <input
              type="file"
              ref={fileInputRef}
              onChange={(e) => {
                handleUploadMd(e.target.files);
                e.target.value = '';
              }}
              accept=".md,.markdown,.txt"
              className="hidden"
            />

            <button
              type="button"
              onClick={() => setMarkdown(DEFAULT_MARKDOWN)}
              className="px-3 py-2 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-gray-600 dark:text-gray-300 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center gap-1"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Reset Sample</span>
            </button>
          </div>
        </div>
      </div>

      <div className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-4">
        {errorBanner && (
          <div className="flex items-center justify-between gap-3 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 px-4 py-3 rounded-xl text-sm">
            <span className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {errorBanner}
            </span>
            <button type="button" onClick={() => setErrorBanner(null)} aria-label="Dismiss error">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
          {/* Editor Pane */}
          <section
            data-tour="markdown-editor"
            className="bg-white dark:bg-slate-900 rounded-2xl border border-gray-200 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col min-h-[540px]"
          >
            <div className="px-4 py-2.5 border-b border-gray-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/90 flex items-center justify-between">
              <span className="text-xs font-bold text-gray-700 dark:text-gray-200">
                Markdown Source
              </span>
              <input
                type="text"
                value={filename}
                onChange={(e) => setFilename(e.target.value)}
                aria-label="Output filename"
                className="px-2.5 py-1 rounded-lg border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-gray-700 dark:text-gray-200 w-40"
              />
            </div>
            <textarea
              value={markdown}
              onChange={(e) => {
                setMarkdown(e.target.value);
                emitDocumentDirty();
              }}
              spellCheck={false}
              className="flex-1 w-full p-5 bg-white dark:bg-slate-950 text-gray-800 dark:text-gray-100 font-mono text-xs sm:text-sm leading-relaxed focus:outline-none resize-none"
              placeholder="Write your Markdown here..."
            />
          </section>

          {/* Live PDF Paper Preview */}
          <section
            data-tour="markdown-preview"
            className="bg-slate-100/80 dark:bg-slate-950/70 rounded-2xl border border-gray-200 dark:border-slate-800 p-4 sm:p-6 overflow-auto min-h-[540px]"
          >
            <div
              ref={previewRef}
              className={`mx-auto bg-white text-slate-900 shadow-lg border border-gray-200 p-10 min-h-[500px] ${themeClass} [&>h1]:text-2xl [&>h1]:font-bold [&>h1]:text-slate-950 [&>h1]:border-b [&>h1]:border-slate-200 [&>h1]:pb-2 [&>h1]:mb-4 [&>h2]:text-xl [&>h2]:font-bold [&>h2]:text-slate-900 [&>h2]:mt-6 [&>h2]:mb-2 [&>h3]:text-lg [&>h3]:font-semibold [&>h3]:mt-4 [&>h3]:mb-1.5 [&>p]:text-sm [&>p]:leading-relaxed [&>p]:text-slate-700 [&>p]:mb-3 [&_.md-ul]:list-disc [&_.md-ul]:pl-6 [&_.md-ul]:mb-3 [&_.md-ul]:text-sm [&_.md-ul>li]:mb-1 [&_.md-ol]:list-decimal [&_.md-ol]:pl-6 [&_.md-ol]:mb-3 [&_.md-ol]:text-sm [&_.md-quote]:border-l-2 [&_.md-quote]:border-slate-300 [&_.md-quote]:pl-4 [&_.md-quote]:italic [&_.md-quote]:text-slate-600 [&_.md-quote]:my-3 [&_.md-pre]:bg-slate-900 [&_.md-pre]:text-slate-100 [&_.md-pre]:p-4 [&_.md-pre]:rounded-lg [&_.md-pre]:text-xs [&_.md-pre]:overflow-x-auto [&_.md-pre]:my-3 [&_.md-inline-code]:bg-slate-100 [&_.md-inline-code]:text-rose-700 [&_.md-inline-code]:px-1.5 [&_.md-inline-code]:py-0.5 [&_.md-inline-code]:rounded [&_.md-inline-code]:text-xs [&_.md-table]:w-full [&_.md-table]:border-collapse [&_.md-table]:my-4 [&_.md-table]:text-xs [&_.md-table_th]:border [&_.md-table_th]:border-slate-300 [&_.md-table_th]:bg-slate-100 [&_.md-table_th]:p-2 [&_.md-table_th]:text-left [&_.md-table_td]:border [&_.md-table_td]:border-slate-200 [&_.md-table_td]:p-2 [&_.md-hr]:my-5 [&_.md-hr]:border-slate-200 [&_.md-link]:text-blue-600 [&_.md-link]:underline`}
              dangerouslySetInnerHTML={{ __html: renderedHtml }}
            />
          </section>
        </div>
      </div>

      <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border-t border-gray-200 dark:border-slate-800 p-4 sticky bottom-0 z-30 flex justify-center shadow-[0_-4px_20px_rgba(0,0,0,0.05)]">
        <button
          type="button"
          data-tour="markdown-export"
          onClick={handleDownloadPdf}
          disabled={processing || !markdown.trim()}
          className="bg-brand-500 hover:bg-brand-600 disabled:opacity-50 text-white font-bold py-3.5 px-9 rounded-xl shadow-lg flex items-center gap-2.5 text-base transition-all"
        >
          <Download className="w-5 h-5" />
          <span>Export &amp; Download PDF</span>
        </button>
      </div>
    </div>
  );
};

export default MarkdownToPdf;
