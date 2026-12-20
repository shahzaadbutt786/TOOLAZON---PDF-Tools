import React, { useMemo } from 'react';
import { Download } from 'lucide-react';
import { DESKTOP_DOWNLOADS, DesktopPlatformId } from '../utils/desktopDownloads';

const OS_ICON: Record<DesktopPlatformId, string> = {
  windows: 'M0 3.449L9.75 2.1v9.451H0m10.949-9.602L24 0v11.4H10.949M0 12.6h9.75v9.451L0 20.699M10.949 12.6H24V24l-12.9-1.801',
  macos: 'M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.96 6.37c.68-.83 1.15-1.99 1.02-3.15-.99.04-2.2.66-2.91 1.49-.63.73-1.19 1.91-1.04 3.04 1.11.09 2.24-.56 2.93-1.38',
  linux: 'M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zm3 5l4 3-4 3m5 0h5',
};

const DesktopDownloadSection: React.FC = () => {
  const isElectron =
    typeof window !== 'undefined' &&
    Boolean((window as unknown as { toolazonDesktop?: { isDesktop?: boolean } }).toolazonDesktop?.isDesktop);

  const detectedOs = useMemo<DesktopPlatformId>(() => {
    if (typeof navigator === 'undefined') return 'windows';
    const ua = navigator.userAgent.toLowerCase();
    if (ua.includes('mac')) return 'macos';
    if (ua.includes('linux')) return 'linux';
    return 'windows';
  }, []);

  if (isElectron) return null;

  return (
    <section
      id="desktop-app"
      className="relative z-10 max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-16"
      aria-labelledby="desktop-download-heading"
    >
      <div className="relative overflow-hidden rounded-3xl border border-slate-200/90 dark:border-slate-800 bg-white/95 dark:bg-slate-900/90 shadow-sm p-6 sm:p-10">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 right-1/4 w-[480px] h-[220px] rounded-full opacity-25 dark:opacity-15 blur-3xl"
          style={{ background: 'radial-gradient(circle, var(--brand-400, #c084fc) 0%, transparent 72%)' }}
        />

        <div className="relative z-10 text-center max-w-2xl mx-auto mb-8">
          <h2
            id="desktop-download-heading"
            className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white"
          >
            Download Toolazon Desktop App
          </h2>
          <p className="mt-2.5 text-sm sm:text-base text-slate-600 dark:text-slate-300">
            Standalone offline app window with bundled PDF engines and zero browser tabs.
          </p>
        </div>

        <div className="relative z-10 grid grid-cols-1 md:grid-cols-3 gap-5">
          {DESKTOP_DOWNLOADS.map((item) => {
            const isRec = item.id === detectedOs;
            const isLinux = item.id === 'linux';
            return (
              <div
                key={item.id}
                className={`group flex flex-col rounded-2xl border p-6 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg ${
                  isRec
                    ? 'border-brand-400/80 dark:border-brand-500/70 bg-brand-50/40 dark:bg-brand-950/25 shadow-sm'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-4">
                  <div
                    className={`w-11 h-11 rounded-xl flex items-center justify-center ${
                      isRec
                        ? 'bg-brand-600 text-white shadow-sm'
                        : 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <svg
                      viewBox="0 0 24 24"
                      className="w-5 h-5"
                      fill={isLinux ? 'none' : 'currentColor'}
                      stroke={isLinux ? 'currentColor' : 'none'}
                      strokeWidth={isLinux ? 2 : 0}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d={OS_ICON[item.id]} />
                    </svg>
                  </div>
                  {isRec && (
                    <span className="text-[11px] font-bold uppercase tracking-wider text-brand-700 dark:text-brand-300">
                      For your device
                    </span>
                  )}
                </div>

                <h3 className="text-lg font-bold text-slate-900 dark:text-white">{item.name}</h3>
                <p className="mt-1 text-xs font-medium text-slate-600 dark:text-slate-400">{item.fileLabel}</p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-500 mb-5">{item.req}</p>

                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`mt-auto inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors ${
                    isRec
                      ? 'bg-brand-600 hover:bg-brand-700 text-white shadow-sm'
                      : 'bg-white dark:bg-slate-800 hover:bg-brand-600 hover:text-white dark:hover:bg-brand-600 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 hover:border-brand-600'
                  }`}
                >
                  <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Download for {item.id === 'linux' ? 'Ubuntu' : item.name}</span>
                </a>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};

export default DesktopDownloadSection;
