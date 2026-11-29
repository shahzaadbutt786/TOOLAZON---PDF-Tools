import React, { useState } from 'react';
import { ArrowLeft, ArrowUpRight, ChevronRight } from 'lucide-react';
import { View } from '../types';

export interface InfoPageSection {
  id: string;
  label: string;
}

interface InfoPageShellProps {
  currentView: 'about' | 'contact' | 'terms' | 'privacy' | 'cookies' | 'disclaimer';
  onNavigate: (view: View) => void;
  category: string;
  title: string;
  subtitle: string;
  metaItems: string[];
  sections: InfoPageSection[];
  children: React.ReactNode;
}

const TRUST_PAGES: { view: 'about' | 'contact' | 'terms' | 'privacy' | 'cookies' | 'disclaimer'; label: string }[] = [
  { view: 'about', label: 'About Us' },
  { view: 'contact', label: 'Contact Us' },
  { view: 'terms', label: 'Terms & Conditions' },
  { view: 'privacy', label: 'Privacy Policy' },
  { view: 'cookies', label: 'Cookies Policy' },
  { view: 'disclaimer', label: 'Disclaimer' },
];

export const scrollToInfoSection = (id: string) => {
  const el = document.getElementById(id);
  if (el) {
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
};

const InfoPageShell: React.FC<InfoPageShellProps> = ({
  currentView,
  onNavigate,
  category,
  title,
  subtitle,
  metaItems,
  sections,
  children,
}) => {
  const [activeSection, setActiveSection] = useState<string>(sections[0]?.id || '');

  const handleJump = (id: string) => {
    setActiveSection(id);
    scrollToInfoSection(id);
  };

  return (
    <div className="min-h-screen bg-slate-50/70 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors">
      {/* Top Breadcrumb & Title Header */}
      <header className="border-b border-slate-200/80 dark:border-slate-800/90 bg-white dark:bg-slate-900/75">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-11">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-brand-300 dark:hover:border-brand-700 hover:text-brand-600 dark:hover:text-brand-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/50 whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to PDF Tools</span>
            </button>

            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <button
                type="button"
                onClick={() => onNavigate('home')}
                className="hover:text-brand-600 dark:hover:text-brand-400 transition-colors whitespace-nowrap"
              >
                Toolazon
              </button>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
              <span className="text-slate-700 dark:text-slate-200 font-medium whitespace-nowrap">{title}</span>
            </nav>
          </div>

          <div className="max-w-3xl">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-slate-500 dark:text-slate-400 mb-3">
              <span className="text-brand-600 dark:text-brand-400 font-semibold">{category}</span>
              {metaItems.map((item) => (
                <React.Fragment key={item}>
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                  <span className="tabular-nums">{item}</span>
                </React.Fragment>
              ))}
            </div>

            <h1
              className="font-bold tracking-tight text-slate-900 dark:text-white leading-tight [text-wrap:balance]"
              style={{ fontSize: 'clamp(1.85rem, 3.2vw, 2.65rem)' }}
            >
              {title}
            </h1>

            <p className="mt-3.5 text-base sm:text-[17px] leading-relaxed text-slate-600 dark:text-slate-300 max-w-2xl">
              {subtitle}
            </p>
          </div>
        </div>
      </header>

      {/* Main 2-Column Editorial Layout */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          {/* Sticky Sidebar: Table of Contents + Policy Switcher */}
          <aside className="lg:col-span-4 xl:col-span-3 lg:sticky lg:top-24 space-y-6">
            {sections.length > 0 && (
              <div className="rounded-xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5">
                <h2 className="text-xs font-semibold tracking-wide text-slate-900 dark:text-slate-100 pb-3 mb-3 border-b border-slate-200/75 dark:border-slate-800">
                  On this page
                </h2>
                <ul className="space-y-1">
                  {sections.map((section) => {
                    const isCurrent = activeSection === section.id;
                    return (
                      <li key={section.id}>
                        <button
                          type="button"
                          onClick={() => handleJump(section.id)}
                          className={`w-full text-left px-2.5 py-2 rounded-lg text-[13px] leading-snug transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/50 ${
                            isCurrent
                              ? 'bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300 font-semibold'
                              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
                          }`}
                        >
                          {section.label}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            <div className="rounded-xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-5">
              <h2 className="text-xs font-semibold tracking-wide text-slate-900 dark:text-slate-100 pb-3 mb-3 border-b border-slate-200/75 dark:border-slate-800">
                Trust &amp; Legal Center
              </h2>
              <ul className="space-y-1">
                {TRUST_PAGES.map((page) => {
                  const isActive = page.view === currentView;
                  return (
                    <li key={page.view}>
                      <button
                        type="button"
                        onClick={() => {
                          onNavigate(page.view);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/50 ${
                          isActive
                            ? 'bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300 font-semibold'
                            : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
                        }`}
                      >
                        <span className="truncate">{page.label}</span>
                        {!isActive && <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          </aside>

          {/* Primary Document Canvas */}
          <article className="lg:col-span-8 xl:col-span-9 rounded-2xl border border-slate-200/85 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-6 sm:p-10 lg:p-12">
            {children}

            {/* Unified Bottom Policy Cross-Links */}
            <div className="mt-12 pt-7 border-t border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
              <span>
                Need clarification on any Toolazon policy or tool? Email{' '}
                <a
                  href="mailto:toolazon@gmail.com"
                  className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                >
                  toolazon@gmail.com
                </a>
              </span>
              {currentView !== 'contact' && (
                <button
                  type="button"
                  onClick={() => {
                    onNavigate('contact');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-brand-300 dark:hover:border-brand-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-brand-600 dark:hover:text-brand-400 transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
                >
                  <span>Contact Support</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </article>
        </div>
      </div>
    </div>
  );
};

export default InfoPageShell;
