
import React from 'react';
import { Star, Pin } from 'lucide-react';
import { TOOL_CATEGORIES } from '../constants';
import { ToolItem, NavProps } from '../types';
import { useLanguage } from '../contexts/LanguageContext';
import { useRatings } from '../contexts/RatingsContext';
import { useFavorites } from '../contexts/FavoritesContext';
import { getViewForToolId, getIconBgTintClass } from '../utils/toolNavigation';
import { preloadCdnLibsForView } from '../utils/cdnLibs';
import { getCategorySlug } from '../utils/toolSeo';

interface ToolCardProps {
  item: ToolItem;
  onClick: () => void;
}

const AnimatedDeleteBinIcon = React.forwardRef<SVGSVGElement, { className?: string }>(
  ({ className = '' }, ref) => (
    <svg
      ref={ref}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`w-6 h-6 overflow-visible ${className}`}
      aria-hidden="true"
    >
      {/* Subtle puff / confirmation sparks when bin snaps shut */}
      <g className="delete-bin-spark">
        <circle cx="8" cy="2" r="0.9" fill="currentColor" stroke="none" />
        <circle cx="16" cy="2" r="0.9" fill="currentColor" stroke="none" />
        <path d="M12 0.5v2" strokeWidth="1.6" />
      </g>

      {/* Hinged Bin Lid */}
      <g className="delete-bin-lid">
        <path d="M3 6h18" />
        <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
      </g>

      {/* Bin Body */}
      <g className="delete-bin-body">
        <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
        <path d="M10 11v6" />
        <path d="M14 11v6" />
      </g>
    </svg>
  )
);
AnimatedDeleteBinIcon.displayName = 'AnimatedDeleteBinIcon';

function getToolIconAnimClass(toolId: string): string {
  if (toolId === 'compress' || toolId === 'compress-2') return 'tool-anim-compress';
  if (toolId === 'rotate-pdf' || toolId === 'deskew') return 'tool-anim-rotate';
  if (toolId === 'flip-pdf' || toolId === 'flip') return 'tool-anim-flip';
  if (toolId.startsWith('split') || toolId === 'extract' || toolId === 'extract-2') return 'tool-anim-snip';
  if (toolId === 'merge' || toolId === 'merge-2' || toolId === 'alternate') return 'tool-anim-merge';
  return 'tool-anim-float';
}

const ToolCard: React.FC<ToolCardProps> = ({ item, onClick }) => {
  const { t } = useLanguage();
  const { getToolRating } = useRatings();
  const { isFavorite, toggleFavorite } = useFavorites();
  const Icon = item.icon;
  const binRef = React.useRef<SVGSVGElement | null>(null);
  const titleRef = React.useRef<HTMLHeadingElement | null>(null);

  // Dynamic translations
  const title = t(`tool.${item.id}.title`, item.title);
  const description = t(`tool.${item.id}.desc`, item.description);

  const iconTintClass = getIconBgTintClass(item.color);
  const targetView = getViewForToolId(item.id);
  const { average, count } = getToolRating(targetView);
  const pinned = isFavorite(item.id);
  const isDeleteTool = item.id === 'delete-pages' || item.id === 'delete-pages-2';
  const iconAnimClass = getToolIconAnimClass(item.id);

  const updateDeleteTrajectory = React.useCallback(() => {
    if (!isDeleteTool || !binRef.current || !titleRef.current) return;
    const binRect = binRef.current.getBoundingClientRect();
    if (!binRect.width || !binRect.height) return;

    // Target exact horizontal center and top mouth rim (y=6 in 24px viewBox) of the open bin
    const targetX = binRect.left + binRect.width * 0.5;
    const targetY = binRect.top + binRect.height * 0.25;

    const slots = titleRef.current.querySelectorAll<HTMLElement>('.delete-char-slot');
    slots.forEach((slot) => {
      const rect = slot.getBoundingClientRect();
      const charCenterX = rect.left + rect.width * 0.5;
      const charCenterY = rect.top + rect.height * 0.5;
      const inner = slot.firstElementChild as HTMLElement | null;
      if (inner) {
        inner.style.setProperty('--bin-dx', `${(targetX - charCenterX).toFixed(1)}px`);
        inner.style.setProperty('--bin-dy', `${(targetY - charCenterY).toFixed(1)}px`);
      }
    });
  }, [isDeleteTool]);

  React.useEffect(() => {
    if (!isDeleteTool) return;
    updateDeleteTrajectory();
    window.addEventListener('resize', updateDeleteTrajectory);
    return () => window.removeEventListener('resize', updateDeleteTrajectory);
  }, [isDeleteTool, title, updateDeleteTrajectory]);

  const handleTogglePin = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    toggleFavorite(item.id);
  };

  const handleWarmup = () => {
    preloadCdnLibsForView(targetView);
    if (isDeleteTool) updateDeleteTrajectory();
  };

  let runningCharIdx = 0;

  return (
    <article
      onMouseEnter={handleWarmup}
      onFocus={handleWarmup}
      className={`relative tool-card-surface bg-white dark:bg-slate-900 p-6 rounded-xl border shadow-sm hover:shadow-lg hover:-translate-y-1 transition-[transform,box-shadow,border-color] duration-200 flex flex-col h-full group focus-within:ring-2 focus-within:ring-brand-500 ${
        pinned
          ? 'border-brand-200 dark:border-brand-800 hover:border-brand-400 dark:hover:border-brand-500'
          : 'border-gray-200/80 dark:border-slate-800 hover:border-brand-400 dark:hover:border-brand-500'
      }`}
    >
      <div className="flex items-start justify-between gap-2 mb-4">
        <div className="flex items-start min-w-0">
          <div className={`tool-card-icon-wrap relative z-10 p-3 rounded-lg mr-4 rtl:mr-0 rtl:ml-4 shrink-0 ${iconTintClass}`}>
            {isDeleteTool ? (
              <AnimatedDeleteBinIcon ref={binRef} className={item.color || 'text-red-500'} />
            ) : (
              <Icon className={`w-6 h-6 ${iconAnimClass} ${item.color || 'text-slate-700 dark:text-slate-300'}`} aria-hidden="true" />
            )}
          </div>
          {isDeleteTool ? (
            <h3
              ref={titleRef}
              className="relative z-20 text-slate-900 dark:text-white font-bold text-lg group-hover:text-red-600 dark:group-hover:text-red-400 transition-colors mt-1 leading-snug"
            >
              <a
                href={`?tool=${encodeURIComponent(targetView)}`}
                onClick={(e) => {
                  e.preventDefault();
                  onClick();
                }}
                aria-label={title}
                className="focus:outline-none after:content-[''] after:absolute after:inset-0"
              >
                <span className="sr-only">{title}</span>
                <span aria-hidden="true" className="inline">
                  {title.split(' ').map((word, wordIdx, wordsArr) => {
                    const chars = Array.from(word);
                    return (
                      <React.Fragment key={`${word}-${wordIdx}`}>
                        <span className="inline-block whitespace-nowrap">
                          {chars.map((ch) => {
                            const idx = runningCharIdx++;
                            return (
                              <span key={idx} className="delete-char-slot">
                                <span
                                  className="delete-char"
                                  style={{ '--char-idx': idx } as React.CSSProperties}
                                >
                                  {ch}
                                </span>
                              </span>
                            );
                          })}
                        </span>
                        {wordIdx < wordsArr.length - 1 ? ' ' : null}
                      </React.Fragment>
                    );
                  })}
                </span>
              </a>
            </h3>
          ) : (
            <h3 className="text-slate-900 dark:text-white font-bold text-lg group-hover:text-brand-600 dark:group-hover:text-brand-400 transition-colors mt-1 leading-snug">
              <a
                href={`?tool=${encodeURIComponent(targetView)}`}
                onClick={(e) => {
                  e.preventDefault();
                  onClick();
                }}
                className="focus:outline-none after:content-[''] after:absolute after:inset-0"
              >
                {title}
              </a>
            </h3>
          )}
        </div>

        <div className="relative z-20 flex items-center gap-1.5 shrink-0">
          {item.isNew && (
            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-emerald-50 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 whitespace-nowrap">
              {t('badge.new', 'New')}
            </span>
          )}
          <button
            type="button"
            onClick={handleTogglePin}
            aria-pressed={pinned}
            aria-label={pinned ? `${t('favorites.unpin', 'Unpin tool')}: ${title}` : `${t('favorites.pin', 'Pin to top')}: ${title}`}
            title={pinned ? t('favorites.unpin', 'Unpin tool') : t('favorites.pin', 'Pin to top')}
            className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
              pinned
                ? 'bg-brand-50 dark:bg-brand-950 border-brand-200 dark:border-brand-800 text-brand-600 dark:text-brand-400 hover:bg-brand-100 dark:hover:bg-brand-900'
                : 'bg-transparent border-transparent text-slate-500 dark:text-slate-400 hover:text-brand-600 dark:hover:text-brand-400 hover:bg-gray-50 dark:hover:bg-slate-800 hover:border-gray-200 dark:hover:border-slate-700'
            }`}
          >
            <Pin className={`w-4 h-4 transition-transform ${pinned ? 'fill-current -rotate-45' : ''}`} aria-hidden="true" />
          </button>
        </div>
      </div>

      <p className="text-slate-600 dark:text-slate-300 text-sm leading-relaxed flex-grow">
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
              <span key={starIdx} className="relative inline-block w-3.5 h-3.5" aria-hidden="true">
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
          <span className="font-semibold text-slate-700 dark:text-slate-200 tabular-nums" data-no-translate="true">
            {average.toFixed(1)}{' '}
            <span className="font-normal text-slate-600 dark:text-slate-400">({count})</span>
          </span>
        ) : (
          <span className="text-slate-600 dark:text-slate-400">
            {t('rating.no_ratings', 'No ratings')}
          </span>
        )}
      </div>
    </article>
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
                <h2 className="text-sm font-bold text-slate-700 dark:text-slate-200 uppercase tracking-widest">
                  {t('cat.favorites', 'PINNED FAVORITES')}
                </h2>
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums" aria-hidden="true">
                  ·
                </span>
                <span className="text-xs font-semibold text-brand-600 dark:text-brand-400 tabular-nums" data-no-translate="true">
                  {favoriteTools.length}
                </span>
              </div>

              <button
                type="button"
                onClick={clearFavorites}
                className="text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-brand-600 dark:hover:text-brand-400 transition-colors whitespace-nowrap shrink-0 py-1 px-2 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
              >
                {t('favorites.clear_all', 'Clear all')}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-6">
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
            <h2 className="text-sm font-bold text-slate-600 dark:text-slate-300 uppercase tracking-widest mb-6 border-b border-gray-200 dark:border-slate-800 pb-2 inline-block">
              {getCatTitle(category.title)}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-6">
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
