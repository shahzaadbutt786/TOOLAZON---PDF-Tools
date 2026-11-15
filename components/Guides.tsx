import React from 'react';
import { ArrowRight } from 'lucide-react';
import { GUIDES } from '../constants';
import { useLanguage } from '../contexts/LanguageContext';

const Guides: React.FC = () => {
  const { t } = useLanguage();

  return (
    <section className="py-20 relative bg-transparent transition-colors">
      <div className="max-w-3xl mx-auto px-4 relative z-10">
        <h2 className="text-3xl font-bold text-gray-800 dark:text-white text-center mb-16">{t('guides.title')}</h2>

        <div className="space-y-12">
          {GUIDES.map((guide, index) => {
             const title = t(`guide.${index}.title`, guide.title);
             const description = guide.description ? t(`guide.${index}.desc`, guide.description) : null;
             const linkText = t(`guide.${index}.link`, guide.linkText);

             return (
              <div key={index} className="bg-white/90 dark:bg-slate-900/85 backdrop-blur-sm rounded-2xl p-6 md:p-8 border border-gray-200/75 dark:border-slate-800 shadow-sm">
                <h3 className="text-lg font-bold text-gray-800 dark:text-white mb-2">{title}</h3>
                {description && (
                    <h4 className="text-md font-bold text-gray-700 dark:text-gray-300 mb-4">{description}</h4>
                )}
                {!description && <div className="mb-4"></div>}
                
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
                <a href="#all-tools" className="text-brand-500 hover:text-brand-600 dark:text-brand-400 font-medium text-sm flex items-center inline-block group">
                  {linkText}
                  <ArrowRight className="w-4 h-4 ml-1 group-hover:translate-x-1 transition-transform" />
                </a>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};

export default Guides;
