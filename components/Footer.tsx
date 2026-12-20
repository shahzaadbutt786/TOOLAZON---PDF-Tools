import React, { useState } from 'react';
import { ArrowUp, ArrowUpRight, Check, ChevronDown, Globe, Moon, Sun } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { useTheme } from '../contexts/ThemeContext';
import { useCookieConsent } from '../contexts/CookieConsentContext';
import { LanguageCode, NavProps } from '../types';
import LanguageModal from './LanguageModal';

const Footer: React.FC<NavProps> = ({ onNavigate }) => {
  const { t, availableLanguages, language, setLanguage } = useLanguage();
  const { isDarkMode, toggleDarkMode } = useTheme();
  const { openPreferences } = useCookieConsent();
  const [langModalOpen, setLangModalOpen] = useState(false);

  const currentYear = new Date().getFullYear();
  const activeLanguage =
    availableLanguages.find((lang) => lang.code === language) || availableLanguages[0];

  const handleLanguageSelect = (code: LanguageCode) => {
    setLanguage(code);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const popularTools: { view: Parameters<NavProps['onNavigate']>[0]; labelKey: string; fallback: string }[] = [
    { view: 'pdf-editor', labelKey: 'tool.pdf-editor.title', fallback: 'PDF Editor' },
    { view: 'merge-pdf', labelKey: 'tool.merge.title', fallback: 'Merge PDF' },
    { view: 'split-pdf', labelKey: 'tool.split.title', fallback: 'Split PDF' },
    { view: 'compress-pdf', labelKey: 'tool.compress.title', fallback: 'Compress PDF' },
    { view: 'rotate-pdf', labelKey: 'tool.rotate-pdf.title', fallback: 'Rotate PDF' },
    { view: 'pdf-to-word', labelKey: 'tool.pdf-to-word.title', fallback: 'PDF to Word' },
    { view: 'word-pdf', labelKey: 'tool.word-pdf.title', fallback: 'Word to PDF' },
    { view: 'jpg-to-pdf', labelKey: 'tool.jpg-pdf.title', fallback: 'JPG to PDF' },
    { view: 'ocr-pdf', labelKey: 'tool.ocr.title', fallback: 'OCR PDF' },
    { view: 'unlock-pdf', labelKey: 'tool.unlock.title', fallback: 'Unlock PDF' },
  ];

  const moreTools: { view: Parameters<NavProps['onNavigate']>[0]; labelKey: string; fallback: string }[] = [
    { view: 'alternate-mix', labelKey: 'tool.alternate.title', fallback: 'Alternate & Mix' },
    { view: 'redact-pdf', labelKey: 'tool.redact-pdf.title', fallback: 'Redact PDF' },
    { view: 'compare-pdf', labelKey: 'tool.compare-pdf.title', fallback: 'Compare PDFs' },
    { view: 'nup-pdf', labelKey: 'tool.nup-pdf.title', fallback: 'N-Up & Booklet' },
    { view: 'extract-images', labelKey: 'tool.extract-images.title', fallback: 'Extract Images' },
    { view: 'repair-pdf', labelKey: 'tool.repair.title', fallback: 'Repair PDF' },
    { view: 'barcode-generator', labelKey: 'tool.barcode-generator.title', fallback: 'Barcode Generator' },
    { view: 'flip-pdf', labelKey: 'tool.flip-pdf.title', fallback: 'Flip PDF' },
    { view: 'batch-rename', labelKey: 'tool.batch-rename.title', fallback: 'Batch Rename' },
    { view: 'generate-qr-code', labelKey: 'tool.generate-qr-code.title', fallback: 'QR Code Generator' },
    { view: 'image-to-text', labelKey: 'tool.image-to-text.title', fallback: 'Image To Text' },
  ];

  const companyLinks: { view: Parameters<NavProps['onNavigate']>[0]; labelKey: string; fallback: string }[] = [
    { view: 'guides', labelKey: 'footer.guides', fallback: 'How-To PDF Guide' },
    { view: 'about', labelKey: 'footer.about', fallback: 'About' },
    { view: 'contact', labelKey: 'footer.contact', fallback: 'Contact' },
    { view: 'terms', labelKey: 'footer.terms', fallback: 'Terms of Use' },
    { view: 'privacy', labelKey: 'footer.privacy', fallback: 'Privacy Policy' },
    { view: 'cookies', labelKey: 'footer.cookies', fallback: 'Cookies' },
    { view: 'disclaimer', labelKey: 'footer.disclaimer', fallback: 'Disclaimer' },
  ];

  const linkClassName =
    'group/link inline-flex items-center gap-1 text-[13.5px] leading-snug text-slate-600 dark:text-slate-400 hover:text-brand-600 dark:hover:text-brand-400 transition-colors duration-150 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 rounded-sm';

  return (
    <>
      <footer className="relative z-10 mt-auto overflow-hidden border-t border-slate-200/80 dark:border-slate-800/90 bg-gradient-to-b from-slate-50/95 via-white to-slate-100/90 dark:from-slate-950 dark:via-[#0b1120] dark:to-[#060913] transition-colors">
        {/* Top luminous hairline border */}
        <div
          aria-hidden="true"
          className="relative z-20 h-px w-full bg-gradient-to-r from-transparent via-brand-500/45 dark:via-brand-400/40 to-transparent"
        />

        {/* Subtle ambient radial glow anchored at top-center */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 left-1/2 -translate-x-1/2 w-[720px] h-[220px] rounded-full opacity-35 dark:opacity-20 blur-3xl z-0"
          style={{
            background:
              'radial-gradient(circle, var(--brand-300, #d8b4fe) 0%, transparent 72%)',
          }}
        />

        {/* 45-degree running light shade sweeping left to right */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden z-[1]"
        >
          <div className="toolazon-footer-light-track">
            <div className="toolazon-footer-light-beam" />
          </div>
        </div>

        <div className="relative z-10 max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 pt-14 pb-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12">
            {/* Brand & Preferences Column */}
            <div className="lg:col-span-4 flex flex-col justify-between">
              <div>
                <button
                  type="button"
                  onClick={() => onNavigate('home')}
                  data-no-translate="true"
                  className="group inline-flex items-center gap-3 text-left rounded-xl p-1 -m-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60"
                >
                  <div className="relative flex-shrink-0">
                    <span className="pointer-events-none absolute -inset-1 rounded-2xl bg-brand-400/45 dark:bg-brand-500/30 blur-md opacity-0 scale-75 transition-all duration-500 ease-out group-hover:opacity-100 group-hover:scale-110" />
                    <div className="relative w-10 h-10 rounded-xl bg-gradient-to-br from-brand-400 via-brand-500 to-brand-700 flex items-center justify-center text-white font-bold text-xl shadow-sm ring-1 ring-inset ring-white/25">
                      <span className="toolazon-brand-t relative z-10 inline-block origin-center">T</span>
                    </div>
                  </div>
                  <div className="flex flex-col">
                    <span className="text-[22px] font-bold tracking-tight text-slate-900 dark:text-white transition-colors duration-200 group-hover:text-brand-600 dark:group-hover:text-brand-400">
                      Toolazon
                    </span>
                    <span className="pointer-events-none h-[2px] w-0 group-hover:w-full rounded-full bg-gradient-to-r from-brand-400 via-brand-500 to-brand-600 transition-all duration-300 ease-out" />
                  </div>
                </button>

                <p className="mt-4 text-sm leading-relaxed text-slate-600 dark:text-slate-400 max-w-sm">
                  {t(
                    'footer.tagline',
                    'Every PDF tool you need, simplified. Merge, split, edit, convert, and protect documents directly in your browser.'
                  )}
                </p>

                <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <span>100% Client-Side</span>
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                  <span>Zero File Uploads</span>
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                  <span>Free Suite</span>
                </div>
              </div>

              {/* Quick Language & Theme Controls */}
              <div className="mt-7 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setLangModalOpen(true)}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200/90 dark:border-slate-800 bg-white/85 dark:bg-slate-900/85 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-brand-300 dark:hover:border-brand-700 hover:text-brand-600 dark:hover:text-brand-400 shadow-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 whitespace-nowrap shrink-0"
                  aria-label={t('ui.select_language', 'Select language')}
                >
                  <Globe className="w-3.5 h-3.5 text-brand-500 dark:text-brand-400 flex-shrink-0" />
                  <span data-no-translate="true">{activeLanguage?.name || 'English'}</span>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                </button>

                <button
                  type="button"
                  onClick={toggleDarkMode}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200/90 dark:border-slate-800 bg-white/85 dark:bg-slate-900/85 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-brand-300 dark:hover:border-brand-700 hover:text-brand-600 dark:hover:text-brand-400 shadow-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 whitespace-nowrap shrink-0"
                  aria-label={isDarkMode ? 'Switch to light theme' : 'Switch to dark theme'}
                >
                  {isDarkMode ? (
                    <Sun className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
                  ) : (
                    <Moon className="w-3.5 h-3.5 text-slate-500 flex-shrink-0" />
                  )}
                  <span>{isDarkMode ? 'Dark Mode' : 'Light Mode'}</span>
                </button>
              </div>
            </div>

            {/* Navigation Columns */}
            <div className="lg:col-span-8 grid grid-cols-2 sm:grid-cols-4 gap-x-8 gap-y-10">
              <div>
                <h4 className="text-xs font-semibold tracking-wide text-slate-900 dark:text-slate-100 pb-2.5 mb-4 border-b border-slate-200/75 dark:border-slate-800/80">
                  {t('footer.tools', 'Popular Tools')}
                </h4>
                <ul className="space-y-2.5">
                  {popularTools.map((item) => (
                    <li key={item.labelKey}>
                      <a
                        href={`?tool=${encodeURIComponent(item.view)}`}
                        onClick={(e) => {
                          e.preventDefault();
                          onNavigate(item.view);
                        }}
                        className={linkClassName}
                      >
                        <span className="transition-transform duration-150 group-hover/link:translate-x-0.5">
                          {t(item.labelKey, item.fallback)}
                        </span>
                      </a>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <h4 className="text-xs font-semibold tracking-wide text-slate-900 dark:text-slate-100 pb-2.5 mb-4 border-b border-slate-200/75 dark:border-slate-800/80">
                  {t('footer.more_tools', 'More Utilities')}
                </h4>
                <ul className="space-y-2.5">
                  {moreTools.map((item) => (
                    <li key={item.labelKey}>
                      <a
                        href={`?tool=${encodeURIComponent(item.view)}`}
                        onClick={(e) => {
                          e.preventDefault();
                          onNavigate(item.view);
                        }}
                        className={linkClassName}
                      >
                        <span className="transition-transform duration-150 group-hover/link:translate-x-0.5">
                          {t(item.labelKey, item.fallback)}
                        </span>
                      </a>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <h4 className="text-xs font-semibold tracking-wide text-slate-900 dark:text-slate-100 pb-2.5 mb-4 border-b border-slate-200/75 dark:border-slate-800/80">
                  {t('footer.legal', 'Company & Legal')}
                </h4>
                <ul className="space-y-2.5">
                  {companyLinks.map((item) => (
                    <li key={item.view}>
                      <a
                        href={`?tool=${encodeURIComponent(item.view)}`}
                        onClick={(e) => {
                          e.preventDefault();
                          onNavigate(item.view);
                        }}
                        className={linkClassName}
                      >
                        <span className="transition-transform duration-150 group-hover/link:translate-x-0.5">
                          {t(item.labelKey, item.fallback)}
                        </span>
                      </a>
                    </li>
                  ))}
                  <li>
                    <a
                      href="#desktop-app"
                      onClick={(e) => {
                        e.preventDefault();
                        onNavigate('home');
                        setTimeout(() => document.getElementById('desktop-app')?.scrollIntoView({ behavior: 'smooth' }), 120);
                      }}
                      className={linkClassName}
                    >
                      <span className="transition-transform duration-150 group-hover/link:translate-x-0.5">
                        Desktop App
                      </span>
                    </a>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={openPreferences}
                      className={linkClassName}
                    >
                      <span className="transition-transform duration-150 group-hover/link:translate-x-0.5">
                        Cookie Settings
                      </span>
                    </button>
                  </li>
                </ul>
              </div>

              <div>
                <h4 className="text-xs font-semibold tracking-wide text-slate-900 dark:text-slate-100 pb-2.5 mb-4 border-b border-slate-200/75 dark:border-slate-800/80">
                  {t('footer.languages', 'Languages')}
                </h4>
                <ul className="space-y-2.5" data-no-translate="true">
                  {availableLanguages.slice(0, 7).map((lang) => {
                    const isActive = lang.code === language;
                    return (
                      <li key={lang.code}>
                        <button
                          type="button"
                          onClick={() => handleLanguageSelect(lang.code)}
                          className={`group/lang inline-flex items-center gap-1.5 text-[13.5px] leading-snug transition-colors duration-150 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 rounded-sm ${
                            isActive
                              ? 'text-brand-600 dark:text-brand-400 font-semibold'
                              : 'text-slate-600 dark:text-slate-400 hover:text-brand-600 dark:hover:text-brand-400'
                          }`}
                        >
                          <span className="transition-transform duration-150 group-hover/lang:translate-x-0.5">
                            {lang.name}
                          </span>
                          {isActive && <Check className="w-3.5 h-3.5 flex-shrink-0" />}
                        </button>
                      </li>
                    );
                  })}
                  <li className="pt-0.5">
                    <button
                      type="button"
                      onClick={() => setLangModalOpen(true)}
                      className="inline-flex items-center gap-1 text-[13px] font-semibold text-brand-600 dark:text-brand-400 hover:underline transition-colors text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 rounded-sm tabular-nums whitespace-nowrap"
                    >
                      <span>+{availableLanguages.length - 7} more languages</span>
                      <ArrowUpRight className="w-3.5 h-3.5 flex-shrink-0" />
                    </button>
                  </li>
                </ul>
              </div>
            </div>
          </div>

          {/* Editorial Publisher & AdSense Advertising Disclosure */}
          <div className="mt-10 pt-6 border-t border-slate-200/80 dark:border-slate-800/80 grid grid-cols-1 md:grid-cols-2 gap-4 text-[12px] leading-relaxed text-slate-600 dark:text-slate-400">
            <div>
              <span className="font-semibold text-slate-800 dark:text-slate-200">Editorial &amp; Publisher Notice:</span>{' '}
              Maintained independently since 2013 by the Toolazon Document Engineering Team. Documentation and tool workflows are verified against{' '}
              <a
                href="https://pdfa.org/"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-brand-600 dark:text-brand-400 hover:underline"
              >
                ISO 32000 PDF standards
              </a>{' '}
              for educational productivity only (not legal, tax, or compliance advice). Questions:{' '}
              <a
                href="mailto:toolazon@gmail.com"
                className="font-medium text-brand-600 dark:text-brand-400 hover:underline"
              >
                toolazon@gmail.com
              </a>
              .
            </div>
            <div>
              <span className="font-semibold text-slate-800 dark:text-slate-200">Advertising &amp; Privacy Disclosure:</span>{' '}
              Toolazon remains 100% free via{' '}
              <a
                href="https://policies.google.com/technologies/ads"
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-brand-600 dark:text-brand-400 hover:underline"
              >
                Google AdSense
              </a>
              . Ad partners never inspect or access files processed locally inside your browser. Read our{' '}
              <a
                href="?tool=about"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('about');
                }}
                className="font-medium text-brand-600 dark:text-brand-400 hover:underline"
              >
                Editorial Principles
              </a>
              .
            </div>
          </div>

          {/* Bottom Legal & Utility Bar */}
          <div className="mt-6 pt-5 border-t border-slate-200/70 dark:border-slate-800/70 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-2.5 gap-y-1">
              <span className="font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
                © 2013–{currentYear} Toolazon
              </span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
              <span>Independent browser PDF publisher · Local device processing</span>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
              <a
                href="?tool=privacy"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('privacy');
                }}
                className="hover:text-brand-600 dark:hover:text-brand-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 rounded-sm whitespace-nowrap shrink-0"
              >
                {t('footer.privacy', 'Privacy Policy')}
              </a>
              <a
                href="?tool=terms"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('terms');
                }}
                className="hover:text-brand-600 dark:hover:text-brand-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 rounded-sm whitespace-nowrap shrink-0"
              >
                {t('footer.terms', 'Terms of Use')}
              </a>
              <a
                href="?tool=disclaimer"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('disclaimer');
                }}
                className="hover:text-brand-600 dark:hover:text-brand-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 rounded-sm whitespace-nowrap shrink-0"
              >
                {t('footer.disclaimer', 'Disclaimer')}
              </a>
              <button
                type="button"
                onClick={openPreferences}
                className="hover:text-brand-600 dark:hover:text-brand-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 rounded-sm whitespace-nowrap shrink-0"
              >
                Cookie Settings
              </button>
              <button
                type="button"
                onClick={scrollToTop}
                className="group/top inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 text-slate-700 dark:text-slate-300 hover:border-brand-300 dark:hover:border-brand-700 hover:text-brand-600 dark:hover:text-brand-400 font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 whitespace-nowrap shrink-0"
                aria-label="Scroll back to top"
              >
                <span>Back to top</span>
                <ArrowUp className="w-3.5 h-3.5 transition-transform duration-150 group-hover/top:-translate-y-0.5" />
              </button>
            </div>
          </div>
        </div>
      </footer>

      <LanguageModal isOpen={langModalOpen} onClose={() => setLangModalOpen(false)} />
    </>
  );
};

export default Footer;