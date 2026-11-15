import React, { useState, useEffect } from 'react';
import { Star, CheckCircle2, RotateCcw, Pin } from 'lucide-react';
import { View } from '../types';
import { useRatings } from '../contexts/RatingsContext';
import { useFavorites } from '../contexts/FavoritesContext';
import { useLanguage } from '../contexts/LanguageContext';
import { getToolMetaForView } from '../utils/toolNavigation';

interface ToolRatingSectionProps {
  toolView: View;
}

const STAR_VALUES = [1, 2, 3, 4, 5] as const;

const ToolRatingSection: React.FC<ToolRatingSectionProps> = ({ toolView }) => {
  const { getToolRating, submitRating, clearUserRating } = useRatings();
  const { isFavorite, toggleFavorite } = useFavorites();
  const { t } = useLanguage();
  const [hoveredStar, setHoveredStar] = useState<number | null>(null);
  const [justRated, setJustRated] = useState(false);

  useEffect(() => {
    setHoveredStar(null);
    setJustRated(false);
  }, [toolView]);

  const meta = getToolMetaForView(toolView);
  const toolTitle = meta
    ? t(`tool.${meta.id}.title`, meta.title)
    : toolView;
  const pinned = meta ? isFavorite(meta.id) : false;

  const { average, count, userRating } = getToolRating(toolView);
  const activeDisplayStars = hoveredStar ?? userRating ?? 0;

  const handleSelectStar = (star: number) => {
    submitRating(toolView, star);
    setJustRated(true);
  };

  const handleClear = () => {
    clearUserRating(toolView);
    setJustRated(false);
    setHoveredStar(null);
  };

  return (
    <section
      aria-label={t('rating.section_label', 'Tool feedback rating')}
      className="bg-gray-50 dark:bg-slate-950 border-t border-gray-200 dark:border-slate-800 py-8 px-4 transition-colors"
    >
      <div className="max-w-2xl mx-auto bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm text-center">
        <div className="flex flex-wrap items-center justify-center gap-3 mb-1">
          <h3 className="text-base font-bold text-gray-800 dark:text-white">
            {t('rating.prompt_prefix', 'Rate')} {toolTitle}
          </h3>
          {meta && (
            <button
              type="button"
              onClick={() => toggleFavorite(meta.id)}
              aria-pressed={pinned}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
                pinned
                  ? 'bg-brand-50 dark:bg-brand-950 border-brand-200 dark:border-brand-800 text-brand-600 dark:text-brand-400 hover:bg-brand-100 dark:hover:bg-brand-900'
                  : 'bg-white dark:bg-slate-800 border-gray-200 dark:border-slate-700 text-gray-600 dark:text-gray-300 hover:border-brand-400 dark:hover:border-brand-500 hover:text-brand-600 dark:hover:text-brand-400'
              }`}
            >
              <Pin className={`w-3.5 h-3.5 ${pinned ? 'fill-current -rotate-45' : ''}`} />
              <span>
                {pinned ? t('favorites.pinned', 'Pinned') : t('favorites.pin_tool', 'Pin tool')}
              </span>
            </button>
          )}
        </div>
        <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">
          {t('rating.subtitle', 'How was your experience with this tool?')}
        </p>

        {/* Interactive 5-Star Picker */}
        <div
          className="inline-flex items-center justify-center gap-1.5 mb-3"
          dir="ltr"
          role="group"
          aria-label={t('rating.stars_label', 'Star rating')}
          onMouseLeave={() => setHoveredStar(null)}
        >
          {STAR_VALUES.map((star) => {
            const isFilled = star <= activeDisplayStars;
            const isSelected = userRating === star;

            return (
              <button
                key={star}
                type="button"
                onMouseEnter={() => setHoveredStar(star)}
                onClick={() => handleSelectStar(star)}
                aria-label={`${star} ${star === 1 ? t('rating.star_singular', 'star') : t('rating.star_plural', 'stars')}`}
                aria-pressed={isSelected}
                className="p-1.5 rounded-lg transition-transform hover:scale-110 active:scale-95 focus:outline-none focus:ring-2 focus:ring-brand-400"
              >
                <Star
                  className={`w-7 h-7 transition-colors ${
                    isFilled
                      ? 'fill-amber-400 text-amber-400'
                      : 'text-gray-300 dark:text-slate-600 hover:text-amber-300'
                  }`}
                />
              </button>
            );
          })}
        </div>

        {/* Feedback confirmation + Aggregate rating summary */}
        <div className="flex flex-col items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400">
          {userRating ? (
            <div className="inline-flex items-center gap-2 text-brand-600 dark:text-brand-400 font-semibold">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                {justRated
                  ? t('rating.thanks', 'Thanks for your feedback!')
                  : t('rating.your_rating', 'Your rating:')}
              </span>
              <span data-no-translate="true">{userRating}/5</span>
              <button
                type="button"
                onClick={handleClear}
                title={t('rating.reset', 'Remove rating')}
                className="inline-flex items-center gap-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 font-normal ml-1 transition-colors"
              >
                <RotateCcw className="w-3 h-3" />
                <span>{t('rating.reset_short', 'Reset')}</span>
              </button>
            </div>
          ) : null}

          <div className="inline-flex items-center gap-1.5 text-gray-500 dark:text-gray-400">
            {count > 0 ? (
              <>
                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400 shrink-0" />
                <span className="font-semibold text-gray-700 dark:text-gray-200" data-no-translate="true">
                  {average.toFixed(1)} / 5
                </span>
                <span>
                  (<span data-no-translate="true">{count}</span>{' '}
                  {count === 1
                    ? t('rating.count_singular', 'rating')
                    : t('rating.count_plural', 'ratings')}
                  )
                </span>
              </>
            ) : (
              <span>{t('rating.no_ratings_yet', 'No ratings yet — be the first to rate!')}</span>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};

export default ToolRatingSection;
