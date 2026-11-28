import React, { useEffect, useState } from 'react';
import { useTheme } from '../contexts/ThemeContext';

interface ToolazonLoadingScreenProps {
  durationMs?: number;
  onComplete: () => void;
}

const ToolazonLoadingScreen: React.FC<ToolazonLoadingScreenProps> = ({
  durationMs = 5000,
  onComplete,
}) => {
  const { themeColor } = useTheme();
  const [isExiting, setIsExiting] = useState(false);

  useEffect(() => {
    const fadeDuration = 350;
    const exitDelayMs = Math.max(400, durationMs - fadeDuration);

    const exitTimer = window.setTimeout(() => {
      setIsExiting(true);
    }, exitDelayMs);

    const completeTimer = window.setTimeout(() => {
      onComplete();
    }, durationMs);

    return () => {
      window.clearTimeout(exitTimer);
      window.clearTimeout(completeTimer);
    };
  }, [durationMs, onComplete]);

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading"
      className={`fixed inset-0 z-[200] flex items-center justify-center bg-[#f7f9fc] dark:bg-[#080d1a] select-none overflow-hidden transition-all duration-300 ease-out ${
        isExiting ? 'opacity-0 scale-[1.015] pointer-events-none' : 'opacity-100 scale-100'
      }`}
    >
      {/* Soft ambient aura behind animated icon */}
      <div
        aria-hidden="true"
        className="absolute w-[360px] h-[360px] rounded-full blur-3xl pointer-events-none opacity-20 dark:opacity-25"
        style={{
          background: `radial-gradient(circle, ${themeColor}, transparent 68%)`,
        }}
      />

      {/* Icon-Only Multi-Sheet PDF Workbench Animation */}
      <div
        aria-hidden="true"
        className="relative z-10 w-64 h-44 flex items-center justify-center"
      >
        {/* Left Floating Document Sheet */}
        <div className="toolazon-loader-sheet-left absolute w-24 h-32 rounded-xl bg-white/95 dark:bg-slate-800/95 border border-slate-200 dark:border-slate-700 shadow-lg p-3 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="w-5 h-2 rounded-sm bg-red-500/90" />
            <span className="w-3 h-3 rounded-sm bg-slate-100 dark:bg-slate-700" />
          </div>
          <div className="space-y-1.5 my-auto">
            <div className="h-1.5 w-full rounded bg-slate-200 dark:bg-slate-600" />
            <div className="h-1.5 w-4/5 rounded bg-slate-200 dark:bg-slate-600" />
            <div className="h-1.5 w-3/5 rounded bg-slate-200/80 dark:bg-slate-600/80" />
          </div>
          <div className="h-1.5 w-8 rounded bg-slate-200/70 dark:bg-slate-700" />
        </div>

        {/* Right Floating Document Sheet */}
        <div className="toolazon-loader-sheet-right absolute w-24 h-32 rounded-xl bg-white/95 dark:bg-slate-800/95 border border-slate-200 dark:border-slate-700 shadow-lg p-3 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span
              className="w-5 h-2 rounded-sm opacity-90"
              style={{ backgroundColor: themeColor }}
            />
            <span className="w-2.5 h-2.5 rounded-full bg-slate-200 dark:bg-slate-700" />
          </div>
          <div className="space-y-1.5 my-auto">
            <div className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-[2px] border border-slate-300 dark:border-slate-600" />
              <div className="h-1.5 flex-1 rounded bg-slate-200 dark:bg-slate-600" />
            </div>
            <div className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-[2px] border border-slate-300 dark:border-slate-600" />
              <div className="h-1.5 w-4/5 rounded bg-slate-200 dark:bg-slate-600" />
            </div>
            <div className="h-4 w-full rounded border border-dashed border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-900/50" />
          </div>
          <div className="h-1.5 w-8 ml-auto rounded bg-slate-200/70 dark:bg-slate-700" />
        </div>

        {/* Center Hero PDF Icon Sheet with Dog-Ear Fold, Signature Stroke & Optical Scan Beam */}
        <div className="toolazon-loader-sheet-center relative z-10 w-32 h-40 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-3.5 flex flex-col justify-between overflow-hidden">
          <div className="absolute top-0 right-0 w-6 h-6 bg-slate-100 dark:bg-slate-800 border-b border-l border-slate-200 dark:border-slate-700 rounded-bl-lg" />

          {/* Corner Document Emblem */}
          <div className="flex items-center gap-1.5">
            <span
              className="w-6 h-2.5 rounded-sm shadow-xs"
              style={{ backgroundColor: themeColor }}
            />
            <span className="w-2 h-2 rounded-full bg-red-500/85" />
          </div>

          {/* Geometric Page Skeleton */}
          <div className="space-y-2 my-auto pt-1">
            <div className="h-2 w-4/5 rounded bg-slate-800/15 dark:bg-slate-200/20" />
            <div className="space-y-1">
              <div className="h-1.5 w-full rounded bg-slate-200 dark:bg-slate-700" />
              <div className="h-1.5 w-11/12 rounded bg-slate-200 dark:bg-slate-700" />
              <div className="h-1.5 w-3/4 rounded bg-slate-200 dark:bg-slate-700" />
            </div>
            <div className="grid grid-cols-3 gap-1.5 pt-0.5">
              <div className="col-span-1 h-6 rounded bg-red-500/10 border border-red-500/20" />
              <div className="col-span-2 h-6 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700" />
            </div>
          </div>

          {/* Animated Vector Signature Stroke */}
          <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <svg viewBox="0 0 80 18" className="w-16 h-4 overflow-visible" fill="none">
              <path
                d="M2 13 C 10 3, 16 15, 24 8 C 31 2, 36 14, 46 9 C 54 5, 62 12, 76 7"
                stroke={themeColor}
                strokeWidth="2"
                strokeLinecap="round"
                className="toolazon-loader-signature-path"
              />
            </svg>
            <span className="w-3 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700" />
          </div>

          {/* Sweeping Optical Scan Beam */}
          <div
            className="toolazon-loader-scan-beam absolute inset-x-0 h-8 pointer-events-none"
            style={{
              background: `linear-gradient(180deg, transparent 0%, color-mix(in srgb, ${themeColor} 22%, transparent) 55%, ${themeColor} 100%)`,
              borderBottom: `2px solid ${themeColor}`,
            }}
          />
        </div>
      </div>
    </div>
  );
};

export default ToolazonLoadingScreen;
