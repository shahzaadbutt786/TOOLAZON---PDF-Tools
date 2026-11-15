import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';

interface LanguageModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const LanguageModal: React.FC<LanguageModalProps> = ({ isOpen, onClose }) => {
  const { availableLanguages, setLanguage, language, t } = useLanguage();

  // Disable body scroll when modal is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSelect = (code: any) => {
    setLanguage(code);
    onClose();
  };

  // Split languages into two columns
  const midPoint = Math.ceil(availableLanguages.length / 2);
  const col1 = availableLanguages.slice(0, midPoint);
  const col2 = availableLanguages.slice(midPoint);

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center px-4 py-6 sm:py-12">
      <div 
        className="fixed inset-0 bg-black/50 backdrop-blur-sm transition-opacity" 
        onClick={onClose}
      />
      <div className="relative bg-white dark:bg-slate-900 border border-gray-100 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-2xl flex flex-col max-h-full animate-in fade-in zoom-in-95 duration-200">
        <div className="flex items-center justify-between p-5 border-b border-gray-100 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-t-2xl z-10">
          <h2 className="text-xl text-gray-800 dark:text-white font-semibold">{t('ui.select_language', 'Select language')}</h2>
          <button 
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-colors p-2 rounded-full hover:bg-gray-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        
        <div className="p-6 md:p-8 overflow-y-auto" data-no-translate="true">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-12 gap-y-3">
            <div className="space-y-1">
              {col1.map((lang) => (
                <button
                  key={lang.code}
                  onClick={() => handleSelect(lang.code)}
                  className={`block w-full text-left text-[15px] px-3 py-2 rounded-lg transition-colors font-medium ${
                    language === lang.code
                      ? 'bg-brand-50 dark:bg-brand-950 text-brand-600 dark:text-brand-400 font-bold'
                      : 'text-gray-600 dark:text-gray-300 hover:text-brand-600 dark:hover:text-brand-400 hover:bg-brand-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {lang.name}
                </button>
              ))}
            </div>
            <div className="space-y-1">
              {col2.map((lang) => (
                <button
                  key={lang.code}
                  onClick={() => handleSelect(lang.code)}
                  className={`block w-full text-left text-[15px] px-3 py-2 rounded-lg transition-colors font-medium ${
                    language === lang.code
                      ? 'bg-brand-50 dark:bg-brand-950 text-brand-600 dark:text-brand-400 font-bold'
                      : 'text-gray-600 dark:text-gray-300 hover:text-brand-600 dark:hover:text-brand-400 hover:bg-brand-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {lang.name}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default LanguageModal;
