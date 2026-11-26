
import React from 'react';
import { Star, Pin } from 'lucide-react';
import { TOOL_CATEGORIES } from '../constants';
import { ToolItem, NavProps } from '../types';
import { useLanguage } from '../contexts/LanguageContext';
import { useRatings } from '../contexts/RatingsContext';
import { useFavorites } from '../contexts/FavoritesContext';
import { getViewForToolId } from '../utils/toolNavigation';
import { getCategorySlug } from '../utils/toolSeo';

interface ToolCardProps {
  item: ToolItem;
  onClick: () => void;
}

const ToolCard: React.FC<ToolCardProps> = ({ item, onClick }) => {
  const { t } = useLanguage();
  const { getToolRating } = useRatings();
  const { isFavorite, toggleFavorite } = useFavorites();
  const Icon = item.icon;

  // Dynamic translations
  const title = t(`tool.${item.id}.title`, item.title);
  const description = t(`tool.${item.id}.desc`, item.description);

  const bgColorClass = item.color ? item.color.replace('text-', 'bg-') : 'bg-gray-100';
  const targetView = getViewForToolId(item.id);
  const { average, count } = getToolRating(targetView);
  const pinned = isFavorite(item.id);

  const handleTogglePin = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    toggleFavorite(item.id);
  };

  return (
    <div
      onClick={onClick}
      className={`bg-white dark:bg-slate-900 p-6 rounded-xl border shadow-sm hover:shadow-lg hover:-translate-y-1 transition-all duration-200 cursor-pointer flex flex-col h-full group ${
        pinned
          ? 'border-brand-200 dark:border-brand-800 hover:border-brand-400 dark:hover:border-brand-500'
          : 'border-gray-100 dark:border-slate-800 hover:border-brand-400 dark:hover:border-brand-500'
      }`}
    >
      <div className="flex items-start justify-between gap-2 mb-4">
        <div className="flex items-start min-w-0">
          <div className={`p-3 rounded-lg bg-opacity-10 dark:bg-opacity-20 mr-4 rtl:mr-0 rtl:ml-4 shrink-0 ${bgColorClass}`}>
            <Icon className={`w-6 h-6 ${item.color || 'text-gray-600 dark:text-gray-300'}`} />
          </div>
          <h3 className="text-gray-800 dark:text-white font-bold text-lg group-hover:text-brand-600 dark:group-hover:text-brand-400 transition-colors mt-1 leading-snug">
            {title}
          </h3>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {item.isNew && (
            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-emerald-50 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 whitespace-nowrap">
              {t('badge.new', 'New')}
            </span>
          )}
          <button
            type="button"
            onClick={handleTogglePin}
            aria-pressed={pinned}
            aria-label={pinned ? t('favorites.unpin', 'Unpin tool') : t('favorites.pin', 'Pin to top')}
            title={pinned ? t('favorites.unpin', 'Unpin tool') : t('favorites.pin', 'Pin to top')}
            className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
              pinned
                ? 'bg-brand-50 dark:bg-brand-950 border-brand-200 dark:border-brand-800 text-brand-600 dark:text-brand-400 hover:bg-brand-100 dark:hover:bg-brand-900'
                : 'bg-transparent border-transparent text-gray-300 dark:text-slate-600 hover:text-brand-500 dark:hover:text-brand-400 hover:bg-gray-50 dark:hover:bg-slate-800 hover:border-gray-200 dark:hover:border-slate-700'
            }`}
          >
            <Pin className={`w-4 h-4 transition-transform ${pinned ? 'fill-current -rotate-45' : ''}`} />
          </button>
        </div>
      </div>

      <p className="text-gray-500 dark:text-gray-400 text-sm leading-relaxed flex-grow">
        {description}
      </p>

      {/* Aggregate Star Rating */}
      <div className="mt-4 pt-3 border-t border-gray-100 dark:border-slate-800/80 flex items-center justify-between gap-2 text-xs">
        <div
          className="inline-flex items-center gap-0.5"
          dir="ltr"
          aria-label={count > 0 ? `${average.toFixed(1)} / 5` : t('rating.no_ratings', 'No ratings')}
        >
          {[1, 2, 3, 4, 5].map((starIdx) => {
            const fillRatio = Math.min(1, Math.max(0, average - (starIdx - 1)));
            return (
              <span key={starIdx} className="relative inline-block w-3.5 h-3.5">
                <Star className="w-3.5 h-3.5 text-gray-200 dark:text-slate-700 fill-gray-200 dark:fill-slate-700" />
                {fillRatio > 0 && (
                  <span
                    className="absolute inset-0 overflow-hidden"
                    style={{ width: `${fillRatio * 100}%` }}
                  >
                    <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                  </span>
                )}
              </span>
            );
          })}
        </div>
        {count > 0 ? (
          <span className="font-semibold text-gray-600 dark:text-gray-300 tabular-nums" data-no-translate="true">
            {average.toFixed(1)}{' '}
            <span className="font-normal text-gray-400 dark:text-gray-500">({count})</span>
          </span>
        ) : (
          <span className="text-gray-400 dark:text-gray-500">
            {t('rating.no_ratings', 'No ratings')}
          </span>
        )}
      </div>
    </div>
  );
};

const ToolsGrid: React.FC<NavProps> = ({ onNavigate }) => {
  const { t } = useLanguage();
  const { favoriteTools, clearFavorites } = useFavorites();

  const getCatTitle = (key: string) => {
    const map: Record<string, string> = {
      'MOST POPULAR': 'cat.popular',
      'MERGE': 'cat.merge',
      'SPLIT': 'cat.split',
      'EDIT & SIGN': 'cat.edit_sign',
      'COMPRESS & SCANS': 'cat.compress',
      'SECURITY': 'cat.security',
      'CONVERT FROM PDF': 'cat.convert_from',
      'CONVERT TO PDF': 'cat.convert_to',
      'OTHERS': 'cat.others',
    };
    return t(map[key] || key);
  };

  const handleToolClick = (toolId: string) => {
    onNavigate(getViewForToolId(toolId));
  };

  return (
    <div id="all-tools" className="max-w-[1200px] mx-auto px-4 md:px-8 pb-24 -mt-12 relative z-10 scroll-mt-28">
      <div className="space-y-16">
        {favoriteTools.length > 0 && (
          <section aria-label={t('cat.favorites', 'PINNED FAVORITES')} className="pb-12 border-b border-gray-200 dark:border-slate-800">
            <div className="flex items-center justify-between gap-4 mb-6">
              <div className="flex items-center gap-2 border-b border-brand-400 dark:border-brand-600 pb-2">
                <Pin className="w-4 h-4 text-brand-500 fill-current -rotate-45 shrink-0" />
                <h2 className="text-sm font-bold text-gray-700 dark:text-gray-200 uppercase tracking-widest">
                  {t('cat.favorites', 'PINNED FAVORITES')}
                </h2>
                <span className="text-xs font-semibold text-gray-400 dark:text-gray-500 tabular-nums" aria-hidden="true">
                  ·
                </span>
                <span className="text-xs font-semibold text-brand-600 dark:text-brand-400 tabular-nums" data-no-translate="true">
                  {favoriteTools.length}
                </span>
              </div>

              <button
                type="button"
                onClick={clearFavorites}
                className="text-xs font-semibold text-gray-400 dark:text-gray-500 hover:text-brand-600 dark:hover:text-brand-400 transition-colors whitespace-nowrap shrink-0 py-1 px-2 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
              >
                {t('favorites.clear_all', 'Clear all')}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
              {favoriteTools.map((item) => (
                <ToolCard
                  key={`fav-${item.id}`}
                  item={item}
                  onClick={() => handleToolClick(item.id)}
                />
              ))}
            </div>
          </section>
        )}

        {TOOL_CATEGORIES.map((category) => (
          <div
            key={category.title}
            id={getCategorySlug(category.title)}
            className="scroll-mt-24"
          >
            <h2 className="text-sm font-bold text-gray-400 dark:text-gray-500 uppercase tracking-widest mb-6 border-b border-gray-200 dark:border-slate-800 pb-2 inline-block">
              {getCatTitle(category.title)}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
              {category.items.map((item) => (
                <ToolCard
                  key={item.id}
                  item={item}
                  onClick={() => handleToolClick(item.id)}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default ToolsGrid;
