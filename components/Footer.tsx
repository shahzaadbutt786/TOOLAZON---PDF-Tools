import React, { useState } from 'react';
import { ArrowUp, Check, ChevronDown, Globe, Moon, Sun } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { useTheme } from '../contexts/ThemeContext';
import { LanguageCode, NavProps } from '../types';
import LanguageModal from './LanguageModal';

const Footer: React.FC<NavProps> = ({ onNavigate }) => {
  const { t, availableLanguages, language, setLanguage } = useLanguage();
  const { isDarkMode, toggleDarkMode } = useTheme();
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
    { view: 'pdf-to-word', labelKey: 'tool.pdf-to-word.title', fallback: 'PDF to Word' },
    { view: 'jpg-to-pdf', labelKey: 'tool.jpg-pdf.title', fallback: 'JPG to PDF' },
    { view: 'ocr-pdf', labelKey: 'tool.ocr.title', fallback: 'OCR PDF' },
    { view: 'unlock-pdf', labelKey: 'tool.unlock.title', fallback: 'Unlock PDF' },
  ];

  const moreTools: { view: Parameters<NavProps['onNavigate']>[0]; labelKey: string; fallback: string }[] = [
    { view: 'extract-pages', labelKey: 'tool.extract.title', fallback: 'Extract Pages' },
    { view: 'organize-pdf', labelKey: 'tool.organize.title', fallback: 'Organize PDF' },
    { view: 'header-footer', labelKey: 'tool.page-numbers.title', fallback: 'Page Numbers' },
    { view: 'batch-rename', labelKey: 'tool.batch-rename.title', fallback: 'Batch Rename' },
    { view: 'bates-numbering', labelKey: 'tool.bates.title', fallback: 'Bates Numbering' },
    { view: 'protect-pdf', labelKey: 'tool.protect.title', fallback: 'Protect PDF' },
    { view: 'watermark-pdf', labelKey: 'tool.watermark.title', fallback: 'Watermark PDF' },
    { view: 'html-to-pdf', labelKey: 'tool.html-pdf.title', fallback: 'HTML to PDF' },
  ];

  const companyLinks: { view: Parameters<NavProps['onNavigate']>[0]; labelKey: string; fallback: string }[] = [
    { view: 'about', labelKey: 'footer.about', fallback: 'About' },
    { view: 'contact', labelKey: 'footer.contact', fallback: 'Contact' },
    { view: 'terms', labelKey: 'footer.terms', fallback: 'Terms of Use' },
    { view: 'privacy', labelKey: 'footer.privacy', fallback: 'Privacy Policy' },
    { view: 'cookies', labelKey: 'footer.cookies', fallback: 'Cookies' },
  ];

  const linkClassName =
    'text-[13px] leading-snug text-gray-600 dark:text-gray-400 hover:text-brand-600 dark:hover:text-brand-400 transition-colors text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 rounded-sm';

  return (
    <>
      <footer className="relative z-10 mt-auto bg-white/85 dark:bg-slate-950/90 backdrop-blur-md border-t border-gray-200/80 dark:border-slate-800/80 transition-colors">
        <div
          aria-hidden="true"
          className="h-px w-full bg-gradient-to-r from-transparent via-brand-400/35 dark:via-brand-500/30 to-transparent"
        />

        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-14 pb-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12">
            {/* Brand & Preferences Column */}
            <div className="lg:col-span-4 flex flex-col justify-between">
              <div>
                <button
                  type="button"
                  onClick={() => onNavigate('home')}
                  data-no-translate="true"
                  className="group inline-flex items-center gap-2.5 text-left rounded-xl p-1 -m-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60"
                >
                  <div className="relative flex-shrink-0">
                    <span className="pointer-events-none absolute -inset-1 rounded-2xl bg-brand-400/45 dark:bg-brand-500/30 blur-md opacity-0 scale-75 transition-all duration-500 ease-out group-hover:opacity-100 group-hover:scale-110" />
                    <div className="relative w-9 h-9 rounded-xl bg-gradient-to-br from-brand-400 via-brand-500 to-brand-700 flex items-center justify-center text-white font-bold text-xl shadow-sm ring-1 ring-inset ring-white/25">
                      <span className="toolazon-brand-t relative z-10 inline-block origin-center">T</span>
                    </div>
                  </div>
                  <div className="flex flex-col">
                    <span className="text-xl font-bold tracking-tight text-black dark:text-white transition-colors duration-300 group-hover:text-brand-500 dark:group-hover:text-brand-400">
                      Toolazon
                    </span>
                    <span className="pointer-events-none h-[2px] w-0 group-hover:w-full rounded-full bg-gradient-to-r from-brand-400 via-brand-500 to-brand-600 transition-all duration-300 ease-out" />
                  </div>
                </button>

                <p className="mt-4 text-sm leading-relaxed text-gray-600 dark:text-gray-400 max-w-sm">
                  {t(
                    'footer.tagline',
                    'Every PDF tool you need, simplified. Merge, split, edit, convert, and protect documents directly in your browser.'
                  )}
                </p>
              </div>

              {/* Quick Language & Theme Controls */}
              <div className="mt-6 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setLangModalOpen(true)}
                  className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-gray-200 dark:border-slate-800 bg-gray-50/80 dark:bg-slate-900/80 text-xs font-medium text-gray-700 dark:text-gray-200 hover:border-brand-300 dark:hover:border-brand-700 hover:text-brand-600 dark:hover:text-brand-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 whitespace-nowrap"
                  aria-label={t('ui.select_language', 'Select language')}
                >
                  <Globe className="w-3.5 h-3.5 text-brand-500 dark:text-brand-400 flex-shrink-0" />
                  <span data-no-translate="true">{activeLanguage?.name || 'English'}</span>
                  <ChevronDown className="w-3.5 h-3.5 text-gray-400" />
                </button>

                <button
                  type="button"
                  onClick={toggleDarkMode}
                  className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-gray-200 dark:border-slate-800 bg-gray-50/80 dark:bg-slate-900/80 text-xs font-medium text-gray-700 dark:text-gray-200 hover:border-brand-300 dark:hover:border-brand-700 hover:text-brand-600 dark:hover:text-brand-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 whitespace-nowrap"
                  aria-label={isDarkMode ? 'Switch to light theme' : 'Switch to dark theme'}
                >
                  {isDarkMode ? (
                    <Sun className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
                  ) : (
                    <Moon className="w-3.5 h-3.5 text-gray-500 flex-shrink-0" />
                  )}
                  <span>{isDarkMode ? 'Dark' : 'Light'}</span>
                </button>
              </div>
            </div>

            {/* Navigation Columns */}
            <div className="lg:col-span-8 grid grid-cols-2 sm:grid-cols-4 gap-8">
              <div>
                <h4 className="text-[11px] font-semibold uppercase tracking-[0.1em] text-gray-900 dark:text-gray-100 mb-4">
                  {t('footer.tools', 'Tools')}
                </h4>
                <ul className="space-y-2.5">
                  {popularTools.map((item) => (
                    <li key={item.labelKey}>
                      <button
                        type="button"
                        onClick={() => onNavigate(item.view)}
                        className={linkClassName}
                      >
                        {t(item.labelKey, item.fallback)}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <h4 className="text-[11px] font-semibold uppercase tracking-[0.1em] text-gray-900 dark:text-gray-100 mb-4">
                  {t('footer.more_tools', 'More Tools')}
                </h4>
                <ul className="space-y-2.5">
                  {moreTools.map((item) => (
                    <li key={item.labelKey}>
                      <button
                        type="button"
                        onClick={() => onNavigate(item.view)}
                        className={linkClassName}
                      >
                        {t(item.labelKey, item.fallback)}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <h4 className="text-[11px] font-semibold uppercase tracking-[0.1em] text-gray-900 dark:text-gray-100 mb-4">
                  {t('footer.legal', 'Legal')}
                </h4>
                <ul className="space-y-2.5">
                  {companyLinks.map((item) => (
                    <li key={item.view}>
                      <button
                        type="button"
                        onClick={() => onNavigate(item.view)}
                        className={linkClassName}
                      >
                        {t(item.labelKey, item.fallback)}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <h4 className="text-[11px] font-semibold uppercase tracking-[0.1em] text-gray-900 dark:text-gray-100 mb-4">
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
                          className={`inline-flex items-center gap-1.5 text-[13px] leading-snug transition-colors text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 rounded-sm ${
                            isActive
                              ? 'text-brand-600 dark:text-brand-400 font-semibold'
                              : 'text-gray-600 dark:text-gray-400 hover:text-brand-600 dark:hover:text-brand-400'
                          }`}
                        >
                          <span>{lang.name}</span>
                          {isActive && <Check className="w-3 h-3 flex-shrink-0" />}
                        </button>
                      </li>
                    );
                  })}
                  <li className="pt-0.5">
                    <button
                      type="button"
                      onClick={() => setLangModalOpen(true)}
                      className="text-[13px] font-medium text-brand-600 dark:text-brand-400 hover:underline transition-colors text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 rounded-sm"
                    >
                      +{availableLanguages.length - 7} more
                    </button>
                  </li>
                </ul>
              </div>
            </div>
          </div>

          {/* Bottom Legal & Utility Bar */}
          <div className="mt-12 pt-7 border-t border-gray-200/75 dark:border-slate-800/80 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-gray-500 dark:text-gray-400">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-2.5 gap-y-1">
              <span className="font-medium text-gray-700 dark:text-gray-300">
                © 2013–{currentYear} Toolazon
              </span>
              <span aria-hidden="true" className="text-gray-300 dark:text-slate-700">·</span>
              <span>Fast, private PDF tools in your browser</span>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
              <button
                type="button"
                onClick={() => onNavigate('privacy')}
                className="hover:text-brand-600 dark:hover:text-brand-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 rounded-sm whitespace-nowrap"
              >
                {t('footer.privacy', 'Privacy Policy')}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('terms')}
                className="hover:text-brand-600 dark:hover:text-brand-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 rounded-sm whitespace-nowrap"
              >
                {t('footer.terms', 'Terms of Use')}
              </button>
              <button
                type="button"
                onClick={scrollToTop}
                className="inline-flex items-center gap-1 text-gray-600 dark:text-gray-300 hover:text-brand-600 dark:hover:text-brand-400 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 rounded-sm whitespace-nowrap"
                aria-label="Scroll back to top"
              >
                <span>Back to top</span>
                <ArrowUp className="w-3.5 h-3.5" />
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