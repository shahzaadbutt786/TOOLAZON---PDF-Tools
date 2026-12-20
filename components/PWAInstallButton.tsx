import React, { useState } from 'react';
import { Download, X } from 'lucide-react';
import { usePWAInstall } from '../utils/usePWAInstall';

const PWAInstallButton: React.FC<{ fullWidth?: boolean }> = ({ fullWidth }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled || (!isInstallable && !isIOS)) return null;

  const hasManifest =
    typeof document !== 'undefined' && Boolean(document.querySelector('link[rel="manifest"]'));
  if (!isInstallable && isIOS && !hasManifest) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => (isInstallable ? void install() : setShowIOSGuide(true))}
        aria-label="Install Toolazon App"
        className={`${
          fullWidth ? 'w-full justify-center py-2.5' : 'px-3 py-2'
        } flex items-center gap-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs md:text-sm font-semibold shadow-sm transition-colors whitespace-nowrap shrink-0`}
      >
        <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>Install App</span>
      </button>

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-[140] flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Install Toolazon on iOS"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Install Toolazon App
              </h3>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label="Close"
                className="p-1 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="mt-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              1. Tap the <strong>Share</strong> icon in Safari.
              <br />
              2. Scroll down and tap <strong>Add to Home Screen</strong>.
            </p>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-5 w-full rounded-xl bg-brand-600 hover:bg-brand-700 py-2.5 text-sm font-semibold text-white transition-colors"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export default PWAInstallButton;
