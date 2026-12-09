import React, { useEffect, useState } from 'react';
import { Cookie, ShieldCheck, SlidersHorizontal, X } from 'lucide-react';
import { useCookieConsent } from '../contexts/CookieConsentContext';
import { View } from '../types';

interface CookieConsentBannerProps {
  onNavigate: (view: View) => void;
  hidden?: boolean;
}

const CookieConsentBanner: React.FC<CookieConsentBannerProps> = ({
  onNavigate,
  hidden = false,
}) => {
  const {
    consent,
    hasResponded,
    gpcEnabled,
    preferencesOpen,
    acceptAll,
    rejectNonEssential,
    savePreferences,
    openPreferences,
    closePreferences,
  } = useCookieConsent();

  const [analyticsEnabled, setAnalyticsEnabled] = useState<boolean>(
    consent?.analytics ?? false
  );
  const [advertisingEnabled, setAdvertisingEnabled] = useState<boolean>(
    consent?.advertising ?? false
  );

  useEffect(() => {
    if (preferencesOpen) {
      setAnalyticsEnabled(consent?.analytics ?? false);
      setAdvertisingEnabled(consent?.advertising ?? false);
    }
  }, [preferencesOpen, consent]);

  useEffect(() => {
    if (!preferencesOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closePreferences();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [preferencesOpen, closePreferences]);

  if (hidden) return null;

  return (
    <>
      {/* Non-blocking compact Cookie Consent Banner (bottom edge) */}
      {!hasResponded && !preferencesOpen && (
        <aside
          role="region"
          aria-label="Cookie consent"
          className="fixed inset-x-3 bottom-3 sm:inset-x-auto sm:left-6 sm:bottom-4 sm:w-[460px] max-w-[calc(100vw-1.5rem)] z-[95] rounded-xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200 dark:border-slate-800 shadow-2xl px-3.5 py-2.5 sm:p-4 font-sans"
        >
          <div className="flex flex-col gap-2 sm:gap-3">
            <div className="flex items-start gap-2.5">
              <div className="hidden sm:flex w-8 h-8 rounded-lg bg-brand-50 dark:bg-brand-950/70 border border-brand-200/80 dark:border-brand-800/70 text-brand-600 dark:text-brand-400 items-center justify-center shrink-0 mt-0.5">
                <Cookie className="w-4 h-4" />
              </div>
              <p className="text-[11.5px] sm:text-xs leading-snug text-slate-600 dark:text-slate-300">
                We use essential storage plus optional analytics &amp; Google AdSense cookies. Your PDFs stay 100% private in your browser.{' '}
                <button
                  type="button"
                  onClick={() => onNavigate('cookies')}
                  className="font-semibold text-brand-600 dark:text-brand-400 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 rounded-sm"
                >
                  Cookies Policy
                </button>
              </p>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={openPreferences}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 hover:bg-slate-50 dark:hover:bg-slate-800 text-[11.5px] font-semibold text-slate-700 dark:text-slate-200 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 whitespace-nowrap shrink-0"
              >
                Customize
              </button>
              <button
                type="button"
                onClick={rejectNonEssential}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-[11.5px] font-semibold text-slate-700 dark:text-slate-200 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 whitespace-nowrap shrink-0"
              >
                Reject All
              </button>
              <button
                type="button"
                onClick={acceptAll}
                className="px-3.5 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-[11.5px] font-semibold shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 whitespace-nowrap shrink-0"
              >
                Accept All
              </button>
            </div>
          </div>
        </aside>
      )}

      {/* Granular Cookie & AdSense Consent Preferences Dialog */}
      {preferencesOpen && (
        <div
          className="fixed inset-0 z-[140] flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 font-sans"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cookie-consent-modal-title"
          aria-describedby="cookie-consent-modal-desc"
          onClick={closePreferences}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3 bg-slate-50/70 dark:bg-slate-950/50">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-brand-50 dark:bg-brand-950/80 border border-brand-200 dark:border-brand-800 text-brand-600 dark:text-brand-400 flex items-center justify-center shrink-0">
                  <SlidersHorizontal className="w-4 h-4" />
                </div>
                <div>
                  <h2
                    id="cookie-consent-modal-title"
                    className="text-base font-bold text-slate-900 dark:text-white"
                  >
                    Cookie &amp; Ad Privacy Preferences
                  </h2>
                  <p
                    id="cookie-consent-modal-desc"
                    className="text-xs text-slate-600 dark:text-slate-400 mt-0.5"
                  >
                    Choose how Toolazon and Google AdSense use cookies in this browser.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closePreferences}
                aria-label="Close cookie preferences"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="px-5 py-4 space-y-4 max-h-[65vh] overflow-y-auto">
              <div className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  PDF editing, merging, splitting, and conversion run locally inside your browser. Cookies are never used to access or read your documents.
                </span>
              </div>

              {gpcEnabled && (
                <div className="rounded-lg border border-amber-200 dark:border-amber-800/80 bg-amber-50/80 dark:bg-amber-950/30 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
                  Global Privacy Control (GPC) signal detected from your browser. Non-essential advertising &amp; analytics cookies default to off unless you explicitly opt in below.
                </div>
              )}

              <div className="divide-y divide-slate-200/80 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                {/* 1. Strictly Necessary */}
                <div className="p-3.5 bg-slate-50/50 dark:bg-slate-950/40 flex items-start justify-between gap-4">
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      Strictly Necessary Storage
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                      Stores your theme, accent color, selected language, and this consent choice. Always active for core functionality.
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 whitespace-nowrap shrink-0 pt-0.5">
                    Always Active
                  </span>
                </div>

                {/* 2. Analytics & Performance */}
                <div className="p-3.5 flex items-start justify-between gap-4">
                  <div>
                    <label
                      htmlFor="consent-toggle-analytics"
                      className="text-sm font-semibold text-slate-900 dark:text-white cursor-pointer"
                    >
                      Analytics &amp; Performance
                    </label>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                      Helps measure aggregated tool usage and reliability via Google Consent Mode (<code className="text-[11px]">analytics_storage</code>).
                    </p>
                  </div>
                  <button
                    id="consent-toggle-analytics"
                    type="button"
                    role="switch"
                    aria-checked={analyticsEnabled}
                    onClick={() => setAnalyticsEnabled((prev) => !prev)}
                    className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors shrink-0 mt-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 ${
                      analyticsEnabled ? 'bg-brand-600' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                        analyticsEnabled ? 'translate-x-4' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                {/* 3. Advertising & Personalization */}
                <div className="p-3.5 flex items-start justify-between gap-4">
                  <div>
                    <label
                      htmlFor="consent-toggle-advertising"
                      className="text-sm font-semibold text-slate-900 dark:text-white cursor-pointer"
                    >
                      Advertising &amp; Personalization (Google AdSense)
                    </label>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                      Controls <code className="text-[11px]">ad_storage</code>, <code className="text-[11px]">ad_user_data</code>, and <code className="text-[11px]">ad_personalization</code> so Google AdSense delivers personalized ads when allowed or non-personalized contextual ads when off.
                    </p>
                  </div>
                  <button
                    id="consent-toggle-advertising"
                    type="button"
                    role="switch"
                    aria-checked={advertisingEnabled}
                    onClick={() => setAdvertisingEnabled((prev) => !prev)}
                    className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors shrink-0 mt-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 ${
                      advertisingEnabled ? 'bg-brand-600' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                        advertisingEnabled ? 'translate-x-4' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                <button
                  type="button"
                  onClick={() => {
                    closePreferences();
                    onNavigate('privacy');
                  }}
                  className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                >
                  Read Privacy Policy
                </button>
                <button
                  type="button"
                  onClick={() => {
                    closePreferences();
                    onNavigate('cookies');
                  }}
                  className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                >
                  Read Cookies Policy
                </button>
              </div>
            </div>

            {/* Footer Actions */}
            <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2">
              <button
                type="button"
                onClick={rejectNonEssential}
                className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
              >
                Reject Non-Essential
              </button>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() =>
                    savePreferences({
                      analytics: analyticsEnabled,
                      advertising: advertisingEnabled,
                    })
                  }
                  className="px-4 py-2 rounded-xl border border-brand-300 dark:border-brand-700 bg-brand-50 dark:bg-brand-950/60 hover:bg-brand-100 dark:hover:bg-brand-900 text-xs font-bold text-brand-700 dark:text-brand-300 transition-colors whitespace-nowrap shrink-0"
                >
                  Save Preferences
                </button>
                <button
                  type="button"
                  onClick={acceptAll}
                  className="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold shadow-xs transition-colors whitespace-nowrap shrink-0"
                >
                  Accept All
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default CookieConsentBanner;
