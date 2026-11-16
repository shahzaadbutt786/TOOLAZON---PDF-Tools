import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Clock } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { useTheme } from '../contexts/ThemeContext';
import { ToolItem, View } from '../types';
import { getToolMetaForView } from '../utils/toolNavigation';

interface RecentToolsSidebarProps {
  recentTools: View[];
  currentView: View;
  onNavigate: (view: View) => void;
}

const MAX_QUICK_ACCESS_TOOLS = 3;

const RecentToolsSidebar: React.FC<RecentToolsSidebarProps> = ({
  recentTools,
  currentView,
  onNavigate,
}) => {
  const { t } = useLanguage();
  const { themeColor } = useTheme();
  const [isCollapsed, setIsCollapsed] = useState(false);

  const quickTools = useMemo(() => {
    const entries: { view: View; item: ToolItem }[] = [];
    for (const view of recentTools) {
      const meta = getToolMetaForView(view);
      if (meta) {
        entries.push({ view, item: meta });
        if (entries.length >= MAX_QUICK_ACCESS_TOOLS) break;
      }
    }
    return entries;
  }, [recentTools]);

  if (quickTools.length === 0) {
    return null;
  }

  const labelRecentTools = t('hero.recent_tools', 'Recent Tools');

  return (
    <aside
      aria-label={labelRecentTools}
      className="fixed left-2 sm:left-3 md:left-4 rtl:left-auto rtl:right-2 sm:rtl:right-3 md:rtl:right-4 top-1/2 -translate-y-1/2 z-[44] select-none font-sans"
    >
      {isCollapsed ? (
        <button
          type="button"
          onClick={() => setIsCollapsed(false)}
          aria-expanded={false}
          aria-label={t('sidebar.expand_recent', 'Show recent tools')}
          title={labelRecentTools}
          className="group/expand relative flex items-center justify-center w-10 h-11 rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200/90 dark:border-slate-700/80 shadow-lg shadow-slate-900/10 dark:shadow-black/40 text-slate-600 dark:text-slate-300 hover:text-brand-600 dark:hover:text-brand-400 transition-transform duration-150 ease-out hover:scale-105 active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
        >
          <Clock className="w-4 h-4" style={{ color: themeColor }} />
          <ChevronRight className="w-3 h-3 ml-0.5 rtl:rotate-180 opacity-70" />
          <span
            role="tooltip"
            className="pointer-events-none absolute left-full ml-2.5 rtl:left-auto rtl:right-full rtl:mr-2.5 px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-800 text-white text-xs font-semibold whitespace-nowrap shadow-lg border border-slate-800 dark:border-slate-700 opacity-0 -translate-x-1 rtl:translate-x-1 group-hover/expand:opacity-100 group-hover/expand:translate-x-0 group-focus-visible/expand:opacity-100 group-focus-visible/expand:translate-x-0 transition-[opacity,transform] duration-150 ease-out"
          >
            {labelRecentTools} ({quickTools.length})
          </span>
        </button>
      ) : (
        <nav
          aria-label={labelRecentTools}
          className="flex flex-col items-center gap-1.5 p-1.5 rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200/90 dark:border-slate-700/80 shadow-xl shadow-slate-900/10 dark:shadow-black/40"
        >
          {/* Header / Collapse toggle */}
          <button
            type="button"
            onClick={() => setIsCollapsed(true)}
            aria-expanded={true}
            aria-label={t('sidebar.collapse_recent', 'Collapse recent tools')}
            title={labelRecentTools}
            className="group/collapse relative w-10 h-7 rounded-xl flex items-center justify-center gap-0.5 text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
          >
            <Clock className="w-3.5 h-3.5" style={{ color: themeColor }} />
            <ChevronLeft className="w-3 h-3 rtl:rotate-180" />
            <span
              role="tooltip"
              className="pointer-events-none absolute left-full ml-3 rtl:left-auto rtl:right-full rtl:mr-3 px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-slate-800 text-white text-[11px] font-semibold whitespace-nowrap shadow-lg border border-slate-800 dark:border-slate-700 opacity-0 -translate-x-1 rtl:translate-x-1 group-hover/collapse:opacity-100 group-hover/collapse:translate-x-0 group-focus-visible/collapse:opacity-100 group-focus-visible/collapse:translate-x-0 transition-[opacity,transform] duration-150 ease-out"
            >
              {labelRecentTools}
            </span>
          </button>

          <div className="w-6 h-px bg-slate-200/80 dark:bg-slate-700/80" />

          {/* Last 3 Tools Used */}
          <div className="flex flex-col items-center gap-1.5">
            {quickTools.map(({ view, item }) => {
              const Icon = item.icon;
              const title = t(`tool.${item.id}.title`, item.title);
              const isActive = currentView === view;
              const bgColorClass = item.color
                ? item.color.replace('text-', 'bg-')
                : 'bg-slate-100';

              return (
                <button
                  key={view}
                  type="button"
                  onClick={() => {
                    if (isActive) {
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    } else {
                      onNavigate(view);
                    }
                  }}
                  aria-label={title}
                  aria-current={isActive ? 'page' : undefined}
                  className={`group/item relative w-10 h-10 rounded-xl flex items-center justify-center transition-transform duration-150 ease-out hover:scale-105 active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
                    isActive
                      ? 'bg-brand-50 dark:bg-brand-950/70 ring-1 ring-brand-300 dark:ring-brand-700 shadow-xs'
                      : 'hover:bg-slate-100 dark:hover:bg-slate-800/90'
                  }`}
                >
                  <span
                    className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                      isActive
                        ? `${bgColorClass} bg-opacity-15 dark:bg-opacity-25`
                        : `${bgColorClass} bg-opacity-10 dark:bg-opacity-20`
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 ${
                        item.color || 'text-slate-600 dark:text-slate-300'
                      }`}
                    />
                  </span>

                  {/* Hover / Focus-Visible Flyout Tooltip */}
                  <span
                    role="tooltip"
                    className="pointer-events-none absolute left-full ml-3 rtl:left-auto rtl:right-full rtl:mr-3 px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-800 text-white text-xs font-semibold whitespace-nowrap shadow-xl border border-slate-800 dark:border-slate-700 opacity-0 -translate-x-1 rtl:translate-x-1 group-hover/item:opacity-100 group-hover/item:translate-x-0 group-focus-visible/item:opacity-100 group-focus-visible/item:translate-x-0 transition-[opacity,transform] duration-150 ease-out flex items-center gap-2"
                  >
                    <span>{title}</span>
                    {isActive && (
                      <span className="text-[10px] font-medium text-brand-300 uppercase tracking-wider">
                        {t('sidebar.active', 'Active')}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </aside>
  );
};

export default RecentToolsSidebar;
