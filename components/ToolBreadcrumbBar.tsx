import React, { useMemo } from 'react';
import { ChevronRight, Home, LayoutGrid } from 'lucide-react';
import { TOOL_CATEGORIES } from '../constants';
import { useLanguage } from '../contexts/LanguageContext';
import { View } from '../types';
import { getToolMetaForView, getViewForToolId } from '../utils/toolNavigation';
import { getCategoryMeta, getViewSeoMeta } from '../utils/toolSeo';

interface ToolBreadcrumbBarProps {
  currentView: View;
  onNavigate: (view: View) => void;
  onNavigateCategory: (categorySlug: string) => void;
}

const ToolBreadcrumbBar: React.FC<ToolBreadcrumbBarProps> = ({
  currentView,
  onNavigate,
  onNavigateCategory,
}) => {
  const { t, language } = useLanguage();

  const seoMeta = getViewSeoMeta(currentView);
  const toolMeta = getToolMetaForView(currentView);
  const categoryMeta = getCategoryMeta(seoMeta.categoryKey);

  const rawTranslatedCat = t(categoryMeta.translationKey, categoryMeta.label);
  const categoryLabel =
    language === 'en' || rawTranslatedCat === categoryMeta.key
      ? categoryMeta.label
      : rawTranslatedCat;

  const toolLabel = toolMeta
    ? t(`tool.${toolMeta.id}.title`, toolMeta.title)
    : seoMeta.name;

  const relatedTools = useMemo(() => {
    const categoryGroup = TOOL_CATEGORIES.find((c) => c.title === categoryMeta.key);
    if (!categoryGroup) return [];

    const seenViews = new Set<View>([currentView]);
    const list: { view: View; label: string; href: string }[] = [];

    for (const item of categoryGroup.items) {
      const targetView = getViewForToolId(item.id);
      if (targetView === 'home' || seenViews.has(targetView)) continue;
      seenViews.add(targetView);
      list.push({
        view: targetView,
        label: t(`tool.${item.id}.title`, item.title),
        href: `?tool=${encodeURIComponent(targetView)}`,
      });
      if (list.length >= 3) break;
    }

    return list;
  }, [categoryMeta.key, currentView, t]);

  const handleLinkClick = (e: React.MouseEvent, action: () => void) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    action();
  };

  return (
    <div className="border-b border-slate-200/80 dark:border-slate-800/80 bg-slate-50/90 dark:bg-slate-900/75 transition-colors">
      <div className="max-w-[1400px] mx-auto px-4 md:px-8 py-2.5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2">
        <nav aria-label="Breadcrumb" className="min-w-0">
          <ol className="flex flex-wrap items-center gap-1.5 text-xs sm:text-[13px] text-slate-500 dark:text-slate-400">
            <li className="inline-flex items-center">
              <a
                href="/"
                onClick={(e) => handleLinkClick(e, () => onNavigate('home'))}
                className="inline-flex items-center gap-1.5 font-medium text-slate-600 dark:text-slate-300 hover:text-brand-600 dark:hover:text-brand-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/50 rounded-sm whitespace-nowrap shrink-0"
              >
                <Home className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{t('breadcrumb.home', 'Home')}</span>
              </a>
            </li>

            <li aria-hidden="true" className="text-slate-300 dark:text-slate-600 shrink-0">
              <ChevronRight className="w-3.5 h-3.5" />
            </li>

            <li className="inline-flex items-center">
              <a
                href="/#all-tools"
                onClick={(e) => handleLinkClick(e, () => onNavigateCategory('all-tools'))}
                className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-300 hover:text-brand-600 dark:hover:text-brand-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/50 rounded-sm whitespace-nowrap shrink-0"
              >
                <LayoutGrid className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-slate-500" aria-hidden="true" />
                <span>{t('nav.all_tools', 'All Tools')}</span>
              </a>
            </li>

            <li aria-hidden="true" className="text-slate-300 dark:text-slate-600 shrink-0">
              <ChevronRight className="w-3.5 h-3.5" />
            </li>

            <li className="inline-flex items-center">
              <a
                href={`/#${categoryMeta.slug}`}
                onClick={(e) => handleLinkClick(e, () => onNavigateCategory(categoryMeta.slug))}
                className="font-medium text-slate-600 dark:text-slate-300 hover:text-brand-600 dark:hover:text-brand-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/50 rounded-sm whitespace-nowrap shrink-0"
              >
                {categoryLabel}
              </a>
            </li>

            <li aria-hidden="true" className="text-slate-300 dark:text-slate-600 shrink-0">
              <ChevronRight className="w-3.5 h-3.5" />
            </li>

            <li className="inline-flex items-center min-w-0">
              <span
                aria-current="page"
                className="font-semibold text-slate-900 dark:text-slate-100 truncate"
              >
                {toolLabel}
              </span>
            </li>
          </ol>
        </nav>

        {relatedTools.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-medium text-slate-400 dark:text-slate-500 whitespace-nowrap shrink-0">
              {t('breadcrumb.related', 'Related')}:
            </span>
            {relatedTools.map((rel, idx) => (
              <React.Fragment key={rel.view}>
                {idx > 0 && (
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                    ·
                  </span>
                )}
                <a
                  href={rel.href}
                  onClick={(e) => handleLinkClick(e, () => onNavigate(rel.view))}
                  className="font-medium text-slate-600 dark:text-slate-300 hover:text-brand-600 dark:hover:text-brand-400 hover:underline transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/50 rounded-sm whitespace-nowrap shrink-0"
                >
                  {rel.label}
                </a>
              </React.Fragment>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default ToolBreadcrumbBar;
