import React, { useEffect, useState } from 'react';
import { ArrowLeft, Check, Copy, Download, FileCode2, FileText, Loader2 } from 'lucide-react';

interface OwnerBloggerExportProps {
  onClose?: () => void;
}

const isValidToolazonHtml = (text: string): boolean => {
  const trimmed = text.trim();
  return (
    trimmed.length > 50000 &&
    /^<!doctype html/i.test(trimmed) &&
    trimmed.includes('Toolazon') &&
    !trimmed.includes('__SECURE-aistudio_auth_flow')
  );
};

const fetchBloggerBundleText = async (): Promise<string> => {
  const candidates = [
    `./api/download-blogger-html?t=${Date.now()}`,
    `./toolazon-blogger.html?t=${Date.now()}`,
    `./toolazon-standalone.html?t=${Date.now()}`,
  ];

  let lastError = 'Could not locate built HTML file.';
  for (const url of candidates) {
    try {
      const res = await fetch(url, { credentials: 'include', cache: 'no-store' });
      if (!res.ok) {
        lastError = `HTTP ${res.status} from ${url}`;
        continue;
      }
      const text = await res.text();
      if (isValidToolazonHtml(text)) {
        return text;
      }
      lastError = 'Received unexpected response instead of Toolazon HTML bundle.';
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }
  }
  throw new Error(lastError);
};

const OwnerBloggerExport: React.FC<OwnerBloggerExportProps> = ({ onClose }) => {
  const [cachedHtml, setCachedHtml] = useState<string | null>(null);
  const [busy, setBusy] = useState<'download' | 'txt' | 'copy' | 'preload' | null>('preload');
  const [status, setStatus] = useState<{ kind: 'idle' | 'ok' | 'err'; text: string }>({
    kind: 'idle',
    text: 'Loading toolazon-blogger.html bundle...',
  });

  useEffect(() => {
    let active = true;
    fetchBloggerBundleText()
      .then((text) => {
        if (!active) return;
        setCachedHtml(text);
        setBusy(null);
        setStatus({
          kind: 'ok',
          text: `Ready: toolazon-blogger.html (${(new Blob([text]).size / 1024).toFixed(1)} KB)`,
        });
      })
      .catch((err) => {
        if (!active) return;
        setBusy(null);
        setStatus({
          kind: 'err',
          text: `Could not preload bundle: ${err instanceof Error ? err.message : String(err)}`,
        });
      });
    return () => {
      active = false;
    };
  }, []);

  const loadHtml = async (): Promise<string> => {
    if (cachedHtml) return cachedHtml;
    const text = await fetchBloggerBundleText();
    setCachedHtml(text);
    return text;
  };

  const triggerBlobSave = (html: string, filename: string, mimeType: string) => {
    const blob = new Blob([html], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    window.setTimeout(() => a.remove(), 1000);
    window.setTimeout(() => URL.revokeObjectURL(url), 60000);
    return blob.size;
  };

  const [showCode, setShowCode] = useState(false);
  const codeTextareaRef = React.useRef<HTMLTextAreaElement>(null);
  const inIframe = typeof window !== 'undefined' && window.self !== window.top;

  const handleDownload = async () => {
    setBusy('download');
    try {
      const html = await loadHtml();
      const size = triggerBlobSave(html, 'toolazon-blogger.html', 'text/html;charset=utf-8');
      setStatus({
        kind: 'ok',
        text: inIframe
          ? `Triggered download for toolazon-blogger.html (${(size / 1024).toFixed(1)} KB). If the preview frame blocked saving the file, click "Copy to Clipboard", "Open in New Tab", or "View HTML Code" below.`
          : `Downloaded toolazon-blogger.html (${(size / 1024).toFixed(1)} KB). If your browser blocked .html download, use "Download .txt" or "Copy to Clipboard".`,
      });
    } catch (err) {
      setStatus({
        kind: 'err',
        text: `Download failed: ${err instanceof Error ? err.message : String(err)}`,
      });
    } finally {
      setBusy(null);
    }
  };

  const handleDownloadTxt = async () => {
    setBusy('txt');
    try {
      const html = await loadHtml();
      const size = triggerBlobSave(html, 'toolazon-blogger-html.txt', 'text/plain;charset=utf-8');
      setStatus({
        kind: 'ok',
        text: inIframe
          ? `Triggered download for toolazon-blogger-html.txt (${(size / 1024).toFixed(1)} KB). If the preview frame blocked the download, use "Copy to Clipboard" or "View HTML Code".`
          : `Downloaded toolazon-blogger-html.txt (${(size / 1024).toFixed(1)} KB).`,
      });
    } catch (err) {
      setStatus({
        kind: 'err',
        text: `Download failed: ${err instanceof Error ? err.message : String(err)}`,
      });
    } finally {
      setBusy(null);
    }
  };

  const handleCopy = async () => {
    setBusy('copy');
    try {
      const html = await loadHtml();
      let copied = false;
      if (navigator.clipboard?.writeText) {
        try {
          await navigator.clipboard.writeText(html);
          copied = true;
        } catch {
          copied = false;
        }
      }
      if (!copied) {
        const ta = document.createElement('textarea');
        ta.value = html;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.top = '0';
        ta.style.left = '0';
        ta.style.width = '1px';
        ta.style.height = '1px';
        ta.style.opacity = '0.01';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        ta.setSelectionRange(0, html.length);
        try {
          copied = document.execCommand('copy');
        } catch {
          copied = false;
        }
        ta.remove();
      }
      if (copied) {
        setStatus({
          kind: 'ok',
          text: `Copied full HTML (${(html.length / 1024).toFixed(1)} KB) to clipboard! Paste directly into Blogger.`,
        });
      } else {
        setShowCode(true);
        setStatus({
          kind: 'err',
          text: 'Clipboard access was blocked by the preview frame. Use "Select All" in the code box below and press Ctrl+C / Cmd+C.',
        });
      }
    } catch (err) {
      setStatus({
        kind: 'err',
        text: `Copy failed: ${err instanceof Error ? err.message : String(err)}`,
      });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-2xl rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl p-5 sm:p-7">
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-slate-200 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Toolazon
          </button>
        )}

        <div className="flex items-center gap-3 mb-3">
          <div className="w-10 h-10 rounded-xl bg-purple-600/20 border border-purple-500/30 text-purple-400 flex items-center justify-center shrink-0">
            <FileCode2 className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-white">Blogger Standalone HTML Export</h1>
            <p className="text-xs text-slate-400">Private owner export (hidden from end users)</p>
          </div>
        </div>

        <p className="text-sm text-slate-300 leading-relaxed mb-5">
          Download the compiled standalone <code className="text-purple-300">toolazon-blogger.html</code> bundle or copy the full HTML directly for Blogger.
        </p>

        <div className="flex flex-wrap gap-2.5 sm:gap-3">
          <button
            type="button"
            disabled={busy !== null}
            onClick={handleDownload}
            className="flex-1 min-w-[210px] inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-60 text-white font-semibold text-sm transition-colors"
          >
            {busy === 'download' || busy === 'preload' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Download className="w-4 h-4" />
            )}
            Download toolazon-blogger.html
          </button>

          <button
            type="button"
            disabled={busy !== null}
            onClick={handleCopy}
            className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-60 border border-slate-700 text-slate-100 font-semibold text-sm transition-colors"
          >
            {busy === 'copy' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : status.kind === 'ok' ? (
              <Check className="w-4 h-4 text-emerald-400" />
            ) : (
              <Copy className="w-4 h-4" />
            )}
            Copy to Clipboard
          </button>

          <button
            type="button"
            disabled={busy !== null}
            onClick={handleDownloadTxt}
            className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-60 border border-slate-700 text-slate-200 font-semibold text-sm transition-colors"
          >
            {busy === 'txt' ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
            Download .txt
          </button>

          <a
            href="./blogger-download"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-semibold text-sm transition-colors"
          >
            <Download className="w-4 h-4" />
            Open in New Tab
          </a>

          <button
            type="button"
            disabled={busy === 'preload'}
            onClick={() => setShowCode((v) => !v)}
            className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-60 border border-slate-700 text-slate-200 font-semibold text-sm transition-colors"
          >
            <FileCode2 className="w-4 h-4" />
            {showCode ? 'Hide HTML Code' : 'View HTML Code'}
          </button>
        </div>

        {cachedHtml && (
          <p className="mt-3 text-xs text-slate-400">
            AdSense ID:{' '}
            <span className={cachedHtml.includes('ca-pub-1735499213598296') ? 'text-emerald-400 font-semibold' : 'text-rose-400 font-semibold'}>
              {cachedHtml.includes('ca-pub-1735499213598296') ? 'ca-pub-1735499213598296 included' : 'Missing AdSense ID — rebuild required'}
            </span>
          </p>
        )}

        <p
          className={`mt-4 text-xs leading-relaxed ${
            status.kind === 'ok'
              ? 'text-emerald-400'
              : status.kind === 'err'
              ? 'text-rose-400'
              : 'text-slate-400'
          }`}
        >
          {status.text}
        </p>

        {showCode && cachedHtml && (
          <div className="mt-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-300">
                Full Blogger HTML ({(cachedHtml.length / 1024).toFixed(1)} KB)
              </span>
              <button
                type="button"
                onClick={() => {
                  const ta = codeTextareaRef.current;
                  if (ta) {
                    ta.focus();
                    ta.select();
                    ta.setSelectionRange(0, cachedHtml.length);
                  }
                }}
                className="px-2.5 py-1 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-xs font-semibold"
              >
                Select All
              </button>
            </div>
            <textarea
              ref={codeTextareaRef}
              readOnly
              value={cachedHtml}
              onClick={(e) => {
                const ta = e.currentTarget;
                ta.select();
              }}
              className="w-full h-56 rounded-xl bg-slate-950 border border-slate-700 p-3 text-[11px] font-mono text-slate-300 focus:outline-none focus:border-purple-500"
            />
          </div>
        )}
      </div>
    </div>
  );
};

export default OwnerBloggerExport;
