import React, { useState, useMemo, useRef, useEffect } from 'react';
import { ChevronDown, ArrowRight, Search, X, Clock } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { NavProps, View } from '../types';
import { SEARCHABLE_TOOLS, getToolMetaForView, getIconBgTintClass } from '../utils/toolNavigation';
import { preloadCdnLibsForView } from '../utils/cdnLibs';

interface HeroProps extends NavProps {
  recentTools?: View[];
  onClearRecentTools?: () => void;
}

const CAT_TRANSLATION_MAP: Record<string, string> = {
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

const Hero: React.FC<HeroProps> = ({
  onNavigate,
  recentTools = [],
  onClearRecentTools,
}) => {
  const { t } = useLanguage();
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const scrollToTools = () => {
    const element = document.getElementById('all-tools');
    if (element) {
      element.scrollIntoView({ behavior: 'smooth' });
    }
  };

  // Close search dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(e.target as Node)
      ) {
        setIsSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filteredTools = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];

    const matches = SEARCHABLE_TOOLS.filter((entry) => {
      const englishTitle = entry.item.title.toLowerCase();
      const localizedTitle = t(
        `tool.${entry.item.id}.title`,
        entry.item.title
      ).toLowerCase();
      const englishDesc = entry.item.description.toLowerCase();
      const localizedDesc = t(
        `tool.${entry.item.id}.desc`,
        entry.item.description
      ).toLowerCase();
      const category = entry.category.toLowerCase();

      return (
        englishTitle.includes(q) ||
        localizedTitle.includes(q) ||
        englishDesc.includes(q) ||
        localizedDesc.includes(q) ||
        category.includes(q)
      );
    });

    // Prioritize exact prefix/title matches before description matches
    return matches.sort((a, b) => {
      const aTitle = t(`tool.${a.item.id}.title`, a.item.title).toLowerCase();
      const bTitle = t(`tool.${b.item.id}.title`, b.item.title).toLowerCase();
      const aOrig = a.item.title.toLowerCase();
      const bOrig = b.item.title.toLowerCase();

      const aStarts = aTitle.startsWith(q) || aOrig.startsWith(q) ? 0 : 1;
      const bStarts = bTitle.startsWith(q) || bOrig.startsWith(q) ? 0 : 1;
      if (aStarts !== bStarts) return aStarts - bStarts;

      const aInTitle = aTitle.includes(q) || aOrig.includes(q) ? 0 : 1;
      const bInTitle = bTitle.includes(q) || bOrig.includes(q) ? 0 : 1;
      return aInTitle - bInTitle;
    });
  }, [searchQuery, t]);

  useEffect(() => {
    setHighlightedIndex(0);
  }, [searchQuery]);

  const handleSelectSearchResult = (view: View) => {
    setIsSearchOpen(false);
    setSearchQuery('');
    onNavigate(view);
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setIsSearchOpen(false);
      searchInputRef.current?.blur();
      return;
    }
    if (filteredTools.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setIsSearchOpen(true);
      setHighlightedIndex((prev) => (prev + 1) % filteredTools.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setIsSearchOpen(true);
      setHighlightedIndex((prev) =>
        prev === 0 ? filteredTools.length - 1 : prev - 1
      );
    } else if (e.key === 'Enter' && isSearchOpen) {
      e.preventDefault();
      const selected = filteredTools[highlightedIndex] || filteredTools[0];
      if (selected) {
        handleSelectSearchResult(selected.view);
      }
    }
  };

  const resolvedRecentTools = useMemo(() => {
    return recentTools
      .map((view) => {
        const meta = getToolMetaForView(view);
        return meta ? { view, item: meta } : null;
      })
      .filter((entry): entry is { view: View; item: NonNullable<ReturnType<typeof getToolMetaForView>> } => entry !== null);
  }, [recentTools]);

  const showDropdown = isSearchOpen && searchQuery.trim().length > 0;

  return (
    <section className="hero-warm-bg pt-14 sm:pt-20 pb-20 sm:pb-24 md:pb-28 text-center px-4 relative transition-colors">
      <div
        aria-hidden="true"
        className="absolute inset-0 overflow-hidden pointer-events-none z-0"
      >
        <div className="hero-dots absolute inset-0" />
        <svg
          className="absolute bottom-0 left-0 right-0 w-full h-14 sm:h-20 md:h-24 text-white dark:text-slate-950 transition-colors duration-200"
          viewBox="0 0 1440 120"
          preserveAspectRatio="none"
          fill="currentColor"
        >
          <path d="M0,20 Q720,120 1440,20 L1440,120 L0,120 Z" />
        </svg>
      </div>

      <div className="relative z-20 max-w-4xl mx-auto">
        <h1 className="text-3xl sm:text-4xl md:text-[3.5rem] font-black text-slate-900 dark:text-white mb-5 sm:mb-6 leading-tight tracking-tight drop-shadow-sm">
          {t('hero.title')}
        </h1>
        <p className="text-lg md:text-2xl text-slate-700 dark:text-slate-200 font-medium mb-10 max-w-2xl mx-auto leading-relaxed">
          {t('hero.subtitle')}
        </p>

        {/* Search Bar */}
        <div
          ref={searchContainerRef}
          className="max-w-xl mx-auto mb-8 relative z-30 text-left rtl:text-right"
        >
          <div className="relative">
            <Search className="w-5 h-5 text-slate-500 dark:text-slate-400 absolute left-4 rtl:left-auto rtl:right-4 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setIsSearchOpen(true);
              }}
              onFocus={() => {
                if (searchQuery.trim().length > 0) {
                  setIsSearchOpen(true);
                }
              }}
              onKeyDown={handleSearchKeyDown}
              placeholder={t(
                'hero.search_placeholder',
                'Search PDF tools (e.g. Merge, Compress, Edit)...'
              )}
              aria-label={t('hero.search_label', 'Search PDF tools')}
              className="w-full pl-12 pr-11 rtl:pl-11 rtl:pr-12 py-4 rounded-2xl bg-white dark:bg-slate-800 border-2 border-gray-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder-slate-500 dark:placeholder-slate-400 text-base font-medium shadow-md shadow-gray-200/50 dark:shadow-none focus:outline-none focus:border-brand-500 dark:focus:border-brand-400 focus:ring-4 focus:ring-brand-200 dark:focus:ring-brand-900 transition-[border-color,box-shadow]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setIsSearchOpen(false);
                  searchInputRef.current?.focus();
                }}
                aria-label={t('hero.clear_search', 'Clear search')}
                className="absolute right-3.5 rtl:right-auto rtl:left-3.5 top-1/2 -translate-y-1/2 p-1.5 rounded-full text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-slate-700 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Search Results Dropdown */}
          {showDropdown && (
            <div className="absolute left-0 right-0 mt-2 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-2xl shadow-2xl overflow-hidden max-h-80 overflow-y-auto z-40">
              {filteredTools.length > 0 ? (
                <ul className="divide-y divide-gray-100 dark:divide-slate-800">
                  {filteredTools.map((entry, idx) => {
                    const Icon = entry.item.icon;
                    const title = t(
                      `tool.${entry.item.id}.title`,
                      entry.item.title
                    );
                    const description = t(
                      `tool.${entry.item.id}.desc`,
                      entry.item.description
                    );
                    const categoryLabel = t(
                      CAT_TRANSLATION_MAP[entry.category] || entry.category,
                      entry.category
                    );
                    const iconTintClass = getIconBgTintClass(entry.item.color);
                    const isHighlighted = idx === highlightedIndex;

                    return (
                      <li key={entry.item.id}>
                        <button
                          type="button"
                          onMouseEnter={() => {
                            setHighlightedIndex(idx);
                            preloadCdnLibsForView(entry.view);
                          }}
                          onClick={() => handleSelectSearchResult(entry.view)}
                          className={`w-full px-4 py-3 flex items-center gap-3.5 text-left rtl:text-right transition-colors ${
                            isHighlighted
                              ? 'bg-brand-50 dark:bg-slate-800'
                              : 'hover:bg-gray-50 dark:hover:bg-slate-800/70'
                          }`}
                        >
                          <div
                            className={`p-2.5 rounded-lg shrink-0 ${iconTintClass}`}
                          >
                            <Icon
                              className={`w-5 h-5 ${
                                entry.item.color ||
                                'text-slate-700 dark:text-slate-300'
                              }`}
                              aria-hidden="true"
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="font-bold text-sm text-slate-900 dark:text-white truncate">
                                  {title}
                                </span>
                                {entry.item.isNew && (
                                  <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-emerald-50 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 shrink-0 whitespace-nowrap">
                                    {t('badge.new', 'New')}
                                  </span>
                                )}
                              </div>
                              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 shrink-0">
                                {categoryLabel}
                              </span>
                            </div>
                            <p className="text-xs text-slate-600 dark:text-slate-400 truncate mt-0.5">
                              {description}
                            </p>
                          </div>
                          <ArrowRight className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0" aria-hidden="true" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className="px-6 py-8 text-center">
                  <p className="text-sm font-medium text-gray-600 dark:text-gray-300 mb-3">
                    {t('hero.no_search_results', 'No PDF tools found matching')}{' '}
                    "{searchQuery.trim()}"
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setIsSearchOpen(false);
                      scrollToTools();
                    }}
                    className="text-xs font-bold text-brand-600 dark:text-brand-400 hover:underline inline-flex items-center gap-1"
                  >
                    {t('hero.browse_all_tools', 'Browse all tools')}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* CTA Container - Vertical Layout */}
        <div className="flex flex-col items-center justify-center gap-4">
          <button
            type="button"
            onMouseEnter={() => preloadCdnLibsForView('pdf-editor')}
            onClick={() => onNavigate('pdf-editor')}
            className="w-full max-w-[340px] sm:w-auto sm:min-w-[280px] bg-brand-600 hover:bg-brand-700 text-white font-bold py-4 sm:py-5 px-6 sm:px-12 rounded-2xl text-lg sm:text-xl shadow-xl shadow-brand-200 dark:shadow-none transition-[transform,box-shadow,background-color] hover:-translate-y-1 hover:shadow-2xl flex items-center justify-center group ring-offset-2 focus:ring-4 ring-brand-200 z-10 relative overflow-hidden"
          >
            <span className="relative z-10">{t('hero.cta_main')}</span>
            <span className="opacity-75 mx-2 font-light relative z-10">|</span>
            <span className="text-white/95 font-medium relative z-10">
              {t('hero.cta_free')}
            </span>
            <ChevronDown className="w-5 h-5 ml-3 -rotate-90 group-hover:translate-x-1 transition-transform relative z-10" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={scrollToTools}
            className="text-slate-700 dark:text-slate-200 hover:text-brand-700 dark:hover:text-brand-300 font-semibold text-sm flex items-center justify-center px-4 py-2 rounded-full hover:bg-white/60 dark:hover:bg-slate-800/60 transition-[color,background-color] group mt-1"
          >
            {t('hero.cta_secondary')}
            <ArrowRight className="w-3 h-3 ml-1.5 group-hover:translate-x-1 transition-transform opacity-80" aria-hidden="true" />
          </button>
        </div>

        {/* Recent Tools Section (Session History) */}
        {resolvedRecentTools.length > 0 && (
          <div className="mt-10 max-w-3xl mx-auto">
            <div className="flex items-center justify-between mb-3 px-1">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                <Clock className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400" aria-hidden="true" />
                <span>{t('hero.recent_tools', 'Recent Tools')}</span>
              </div>
              {onClearRecentTools && (
                <button
                  type="button"
                  onClick={onClearRecentTools}
                  className="text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-brand-600 dark:hover:text-brand-400 transition-colors"
                >
                  {t('hero.clear_recent', 'Clear')}
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {resolvedRecentTools.map(({ view, item }) => {
                const Icon = item.icon;
                const title = t(`tool.${item.id}.title`, item.title);
                const iconTintClass = getIconBgTintClass(item.color);

                return (
                  <button
                    key={view}
                    type="button"
                    onMouseEnter={() => preloadCdnLibsForView(view)}
                    onClick={() => onNavigate(view)}
                    className="inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800/90 border border-gray-200/80 dark:border-slate-700 hover:border-brand-400 dark:hover:border-brand-500 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-[transform,box-shadow,border-color] group"
                  >
                    <span
                      className={`p-1.5 rounded-lg ${iconTintClass}`}
                    >
                      <Icon
                        className={`w-4 h-4 ${
                          item.color || 'text-slate-700 dark:text-slate-300'
                        }`}
                        aria-hidden="true"
                      />
                    </span>
                    <span className="text-sm font-semibold text-slate-800 dark:text-slate-200 group-hover:text-brand-600 dark:group-hover:text-brand-400 transition-colors">
                      {title}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};

export default Hero;