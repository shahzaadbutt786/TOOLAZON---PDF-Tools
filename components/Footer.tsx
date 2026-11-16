import React from 'react';
import { useLanguage } from '../contexts/LanguageContext';
import { NavProps } from '../types';

const Footer: React.FC<NavProps> = ({ onNavigate }) => {
  const { t, availableLanguages, setLanguage } = useLanguage();

  const handleLanguageClick = (e: React.MouseEvent, code: any) => {
    e.preventDefault();
    setLanguage(code);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <footer className="relative z-10 bg-white/75 dark:bg-slate-950/75 backdrop-blur-sm py-16 px-4 border-t border-gray-200/75 dark:border-slate-800 transition-colors">
      <div className="max-w-[1200px] mx-auto grid grid-cols-2 md:grid-cols-4 gap-8">
        <div>
          <h4 className="font-bold text-gray-800 dark:text-gray-200 mb-4 text-sm tracking-wider uppercase">{t('footer.legal', 'Legal')}</h4>
          <ul className="space-y-2 text-xs text-gray-600 dark:text-gray-400">
            <li>
              <button onClick={() => onNavigate('terms')} className="hover:text-brand-600 dark:hover:text-brand-400 text-left">
                {t('footer.terms', 'Terms of Use')}
              </button>
            </li>
            <li>
              <button onClick={() => onNavigate('privacy')} className="hover:text-brand-600 dark:hover:text-brand-400 text-left">
                {t('footer.privacy', 'Privacy Policy')}
              </button>
            </li>
            <li>
              <button onClick={() => onNavigate('cookies')} className="hover:text-brand-600 dark:hover:text-brand-400 text-left">
                {t('footer.cookies', 'Cookies')}
              </button>
            </li>
            <li>
              <button onClick={() => onNavigate('contact')} className="hover:text-brand-600 dark:hover:text-brand-400 text-left">
                {t('footer.contact', 'Contact Us')}
              </button>
            </li>
            <li>
              <button onClick={() => onNavigate('about')} className="hover:text-brand-600 dark:hover:text-brand-400 text-left">
                {t('footer.about', 'About')}
              </button>
            </li>
          </ul>
          <div className="mt-8 text-xs text-gray-400 dark:text-gray-500">
            <p>© Toolazon 2013-present.</p>
          </div>
        </div>

        <div>
           <h4 className="font-bold text-gray-800 dark:text-gray-200 mb-4 text-sm tracking-wider uppercase">{t('footer.tools')}</h4>
           <ul className="space-y-1.5 text-xs text-gray-600 dark:text-gray-400">
             <li><a href="#" onClick={(e) => { e.preventDefault(); onNavigate('header-footer'); }} className="hover:text-brand-600 dark:hover:text-brand-400">{t('tool.page-numbers.title', 'Add PDF Page Numbers')}</a></li>
             <li><a href="#" onClick={(e) => { e.preventDefault(); onNavigate('organize-pdf'); }} className="hover:text-brand-600 dark:hover:text-brand-400">{t('tool.alternate.title', 'Alternate & Mix PDF')}</a></li>
             <li><a href="#" onClick={(e) => { e.preventDefault(); onNavigate('batch-rename'); }} className="hover:text-brand-600 dark:hover:text-brand-400">{t('tool.batch-rename.title', 'Batch Rename')}</a></li>
             <li><a href="#" onClick={(e) => { e.preventDefault(); onNavigate('bates-numbering'); }} className="hover:text-brand-600 dark:hover:text-brand-400">{t('tool.bates.title', 'Bates Numbering PDF')}</a></li>
             <li><a href="#" onClick={(e) => { e.preventDefault(); onNavigate('compress-pdf'); }} className="hover:text-brand-600 dark:hover:text-brand-400">{t('tool.compress.title', 'Compress PDF')}</a></li>
             <li><a href="#" onClick={(e) => { e.preventDefault(); onNavigate('edit-metadata'); }} className="hover:text-brand-600 dark:hover:text-brand-400">{t('tool.edit-metadata.title', 'Edit PDF Metadata')}</a></li>
             <li><a href="#" onClick={(e) => { e.preventDefault(); onNavigate('extract-pages'); }} className="hover:text-brand-600 dark:hover:text-brand-400">{t('tool.extract.title', 'Extract Pages PDF')}</a></li>
             <li><a href="#" onClick={(e) => { e.preventDefault(); onNavigate('pdf-editor'); }} className="hover:text-brand-600 dark:hover:text-brand-400">{t('tool.fill-sign.title', 'Fill & Sign PDF')}</a></li>
             <li><a href="#" onClick={(e) => { e.preventDefault(); onNavigate('merge-pdf'); }} className="hover:text-brand-600 dark:hover:text-brand-400">{t('tool.merge.title', 'Merge PDF')}</a></li>
             <li><a href="#" onClick={(e) => { e.preventDefault(); onNavigate('ocr-pdf'); }} className="hover:text-brand-600 dark:hover:text-brand-400">{t('tool.ocr.title', 'OCR PDF')}</a></li>
             <li><a href="#" onClick={(e) => { e.preventDefault(); onNavigate('pdf-editor'); }} className="hover:text-brand-600 dark:hover:text-brand-400">{t('tool.pdf-editor.title', 'PDF Editor')}</a></li>
             <li><a href="#" onClick={(e) => { e.preventDefault(); onNavigate('pdf-to-excel'); }} className="hover:text-brand-600 dark:hover:text-brand-400">{t('tool.pdf-excel.title', 'PDF to Excel')}</a></li>
             <li><a href="#" onClick={(e) => { e.preventDefault(); onNavigate('pdf-to-word'); }} className="hover:text-brand-600 dark:hover:text-brand-400">{t('tool.pdf-word.title', 'PDF to Word')}</a></li>
             <li><a href="#" onClick={(e) => { e.preventDefault(); onNavigate('protect-pdf'); }} className="hover:text-brand-600 dark:hover:text-brand-400">{t('tool.protect.title', 'Protect PDF')}</a></li>
             <li><a href="#" onClick={(e) => { e.preventDefault(); onNavigate('split-pdf'); }} className="hover:text-brand-600 dark:hover:text-brand-400">{t('tool.split.title', 'Split PDF')}</a></li>
           </ul>
        </div>

        <div>
            <h4 className="font-bold text-gray-800 dark:text-gray-200 mb-4 text-sm tracking-wider uppercase">{t('footer.more_tools', 'More Tools')}</h4>
            <ul className="space-y-1.5 text-xs text-gray-600 dark:text-gray-400">
                <li><a href="#" onClick={(e) => { e.preventDefault(); onNavigate('jpg-to-pdf'); }} className="hover:text-brand-600 dark:hover:text-brand-400 font-semibold">{t('tool.jpg-pdf.title', 'JPG to PDF')}</a></li>
                <li><a href="#" onClick={(e) => { e.preventDefault(); onNavigate('html-to-pdf'); }} className="hover:text-brand-600 dark:hover:text-brand-400 font-semibold">{t('tool.html-pdf.title', 'HTML to PDF')}</a></li>
                <li><a href="#" onClick={(e) => { e.preventDefault(); onNavigate('generate-qr-code'); }} className="hover:text-brand-600 dark:hover:text-brand-400 font-semibold">{t('tool.generate-qr-code.title', 'Generate QR Code')}</a></li>
                <li><a href="#" onClick={(e) => { e.preventDefault(); onNavigate('resize-pdf'); }} className="hover:text-brand-600 dark:hover:text-brand-400">{t('tool.resize.title', 'Resize PDF')}</a></li>
                <li><a href="#" onClick={(e) => { e.preventDefault(); onNavigate('organize-pdf'); }} className="hover:text-brand-600 dark:hover:text-brand-400">{t('tool.rotate.title', 'Rotate PDF')}</a></li>
                <li><a href="#" onClick={(e) => { e.preventDefault(); onNavigate('split-pdf'); }} className="hover:text-brand-600 dark:hover:text-brand-400">{t('tool.split-pages.title', 'Split PDF by pages')}</a></li>
                <li><a href="#" onClick={(e) => { e.preventDefault(); onNavigate('unlock-pdf'); }} className="hover:text-brand-600 dark:hover:text-brand-400">{t('tool.unlock.title', 'Unlock PDF')}</a></li>
                <li><a href="#" onClick={(e) => { e.preventDefault(); onNavigate('watermark-pdf'); }} className="hover:text-brand-600 dark:hover:text-brand-400">{t('tool.watermark.title', 'Watermark PDF')}</a></li>
            </ul>
        </div>

        <div>
          <h4 className="font-bold text-gray-800 dark:text-gray-200 mb-4 text-sm tracking-wider uppercase">{t('footer.languages')}</h4>
          <ul className="space-y-2 text-xs text-gray-600 dark:text-gray-400" data-no-translate="true">
            {availableLanguages.slice(0, 10).map((lang) => (
               <li key={lang.code}>
                 <a 
                   href="#" 
                   onClick={(e) => handleLanguageClick(e, lang.code)}
                   className="hover:text-brand-600 dark:hover:text-brand-400"
                 >
                   {lang.name}
                 </a>
               </li>
            ))}
          </ul>
        </div>
      </div>
    </footer>
  );
};

export default Footer;