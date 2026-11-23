import React, { useEffect, useState } from 'react';
import { FileText, Layers, PenTool, ShieldCheck, Scissors } from 'lucide-react';
import { useTheme } from '../contexts/ThemeContext';

interface ToolazonLoadingScreenProps {
  durationMs?: number;
  onComplete: () => void;
}

const LOADING_STAGES = [
  { threshold: 0, label: 'Initializing client-side PDF engine' },
  { threshold: 26, label: 'Loading merge, split & page organizer' },
  { threshold: 54, label: 'Preparing PDF editor, forms & converters' },
  { threshold: 80, label: 'Securing private browser workspace' },
];

const CAPABILITY_ITEMS = [
  { icon: Layers, label: 'Merge & Organize', minPct: 0 },
  { icon: Scissors, label: 'Split & Crop', minPct: 24 },
  { icon: PenTool, label: 'Edit & Forms', minPct: 50 },
  { icon: ShieldCheck, label: '100% Private', minPct: 76 },
];

const ToolazonLoadingScreen: React.FC<ToolazonLoadingScreenProps> = ({
  durationMs = 5000,
  onComplete,
}) => {
  const { themeColor } = useTheme();
  const [progress, setProgress] = useState(0);
  const [isExiting, setIsExiting] = useState(false);

  useEffect(() => {
    const fadeDuration = 350;
    const fillTargetMs = Math.max(800, durationMs - fadeDuration);
    const startTime = performance.now();
    let rafId = 0;
    let exited = false;
    let completed = false;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const pct = Math.min(100, (elapsed / fillTargetMs) * 100);
      setProgress(pct);

      if (!exited && elapsed >= fillTargetMs) {
        exited = true;
        setIsExiting(true);
      }

      if (elapsed >= durationMs) {
        if (!completed) {
          completed = true;
          onComplete();
        }
        return;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    // Fallback timeout guard in case tab was backgrounded during rAF
    const fallbackTimer = window.setTimeout(() => {
      if (!exited) {
        exited = true;
        setIsExiting(true);
      }
      if (!completed) {
        completed = true;
        onComplete();
      }
    }, durationMs + 120);

    return () => {
      cancelAnimationFrame(rafId);
      window.clearTimeout(fallbackTimer);
    };
  }, [durationMs, onComplete]);

  const currentStage =
    [...LOADING_STAGES].reverse().find((s) => progress >= s.threshold) ||
    LOADING_STAGES[0];
  const displayPercent = Math.min(100, Math.round(progress));
  const remainingSeconds = Math.max(
    0,
    ((durationMs - (progress / 100) * Math.max(800, durationMs - 350)) / 1000)
  ).toFixed(1);

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading Toolazon PDF Tools"
      className={`fixed inset-0 z-[200] flex items-center justify-center bg-[#f7f9fc] dark:bg-[#080d1a] text-slate-900 dark:text-slate-100 select-none overflow-hidden transition-all duration-300 ease-out ${
        isExiting ? 'opacity-0 scale-[1.015] pointer-events-none' : 'opacity-100 scale-100'
      }`}
    >
      {/* Subtle architectural paper grid & soft brand aura */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none opacity-60 dark:opacity-35"
        style={{
          backgroundImage:
            'radial-gradient(circle at 1px 1px, rgba(148, 163, 184, 0.25) 1px, transparent 0)',
          backgroundSize: '24px 24px',
        }}
      />
      <div
        aria-hidden="true"
        className="absolute w-[540px] h-[540px] rounded-full blur-3xl pointer-events-none opacity-20 dark:opacity-25"
        style={{
          background: `radial-gradient(circle, ${themeColor}, transparent 68%)`,
        }}
      />

      <div className="relative z-10 w-full max-w-md px-6 flex flex-col items-center text-center">
        {/* Brand Identity Lockup */}
        <div className="flex items-center gap-3 mb-7" data-no-translate="true">
          <div
            className="w-11 h-11 rounded-xl flex items-center justify-center text-white font-bold text-2xl shadow-lg ring-1 ring-white/25 relative overflow-hidden"
            style={{
              background: `linear-gradient(135deg, ${themeColor}, #6b21a8)`,
            }}
          >
            <span className="absolute top-0 right-0 w-3 h-3 bg-white/25 rounded-bl-md" />
            <span>T</span>
          </div>
          <div className="text-left">
            <div className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white leading-none">
              Toolazon
            </div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-1">
              PDF Tools Suite · Browser Workspace
            </div>
          </div>
        </div>

        {/* Unique Multi-Sheet PDF Workbench Animation */}
        <div
          aria-hidden="true"
          className="relative w-72 h-44 flex items-center justify-center mb-6"
        >
          {/* Left Incoming PDF Sheet */}
          <div className="toolazon-loader-sheet-left absolute w-24 h-32 rounded-xl bg-white/95 dark:bg-slate-800/95 border border-slate-200 dark:border-slate-700 shadow-lg p-2.5 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="px-1.5 py-0.5 rounded bg-red-600 text-white font-mono text-[9px] font-bold tracking-wide">
                PDF
              </span>
              <span className="w-3 h-3 rounded-sm bg-slate-100 dark:bg-slate-700" />
            </div>
            <div className="space-y-1.5 my-auto">
              <div className="h-1.5 w-full rounded bg-slate-200 dark:bg-slate-600" />
              <div className="h-1.5 w-4/5 rounded bg-slate-200 dark:bg-slate-600" />
              <div className="h-1.5 w-3/5 rounded bg-slate-200/80 dark:bg-slate-600/80" />
            </div>
            <div className="text-[9px] font-mono text-slate-400 dark:text-slate-500 text-left">
              PAGE 01
            </div>
          </div>

          {/* Right Incoming PDF Form Sheet */}
          <div className="toolazon-loader-sheet-right absolute w-24 h-32 rounded-xl bg-white/95 dark:bg-slate-800/95 border border-slate-200 dark:border-slate-700 shadow-lg p-2.5 flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span
                className="px-1.5 py-0.5 rounded text-white font-mono text-[9px] font-bold tracking-wide"
                style={{ backgroundColor: themeColor }}
              >
                DOC
              </span>
              <FileText className="w-3 h-3 text-slate-400" />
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
            <div className="text-[9px] font-mono text-slate-400 dark:text-slate-500 text-right">
              PAGE 02
            </div>
          </div>

          {/* Center Hero PDF Document with Dog-Ear Fold & Optical Scan Beam */}
          <div className="toolazon-loader-sheet-center relative z-10 w-32 h-40 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-3 flex flex-col justify-between overflow-hidden">
            {/* Folded PDF Dog-Ear Corner */}
            <div className="absolute top-0 right-0 w-6 h-6 bg-slate-100 dark:bg-slate-800 border-b border-l border-slate-200 dark:border-slate-700 rounded-bl-lg" />

            {/* Top PDF File Badge */}
            <div className="flex items-center gap-1.5">
              <span className="px-2 py-0.5 rounded bg-red-600 text-white font-mono text-[10px] font-bold tracking-wider shadow-xs">
                PDF
              </span>
              <span className="text-[10px] font-medium text-slate-400 dark:text-slate-500">
                Ready
              </span>
            </div>

            {/* Structured Document Content Lines */}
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
            <div className="pt-1 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <svg
                viewBox="0 0 80 18"
                className="w-16 h-4 overflow-visible"
                fill="none"
              >
                <path
                  d="M2 13 C 10 3, 16 15, 24 8 C 31 2, 36 14, 46 9 C 54 5, 62 12, 76 7"
                  stroke={themeColor}
                  strokeWidth="2"
                  strokeLinecap="round"
                  className="toolazon-loader-signature-path"
                />
              </svg>
              <span className="text-[9px] font-mono tabular-nums text-slate-400">
                A4
              </span>
            </div>

            {/* Sweeping Optical Scan / OCR Laser Beam */}
            <div
              className="toolazon-loader-scan-beam absolute inset-x-0 h-8 pointer-events-none"
              style={{
                background: `linear-gradient(180deg, transparent 0%, color-mix(in srgb, ${themeColor} 22%, transparent) 55%, ${themeColor} 100%)`,
                borderBottom: `2px solid ${themeColor}`,
              }}
            />
          </div>
        </div>

        {/* Capability Sequence Row */}
        <div className="grid grid-cols-4 gap-2 w-full mb-5">
          {CAPABILITY_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = displayPercent >= item.minPct;
            return (
              <div
                key={item.label}
                className={`flex flex-col items-center gap-1.5 py-2 px-1 rounded-lg border transition-colors duration-300 ${
                  active
                    ? 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 shadow-xs'
                    : 'bg-transparent border-transparent text-slate-400 dark:text-slate-600'
                }`}
              >
                <Icon
                  className="w-4 h-4 transition-colors duration-300"
                  style={active ? { color: themeColor } : undefined}
                />
                <span className="text-[10px] font-medium leading-tight truncate max-w-full">
                  {item.label}
                </span>
              </div>
            );
          })}
        </div>

        {/* Stage Text & Tabular Progress Readout */}
        <div className="w-full space-y-2">
          <div className="flex items-center justify-between text-xs font-medium">
            <span className="text-slate-700 dark:text-slate-200 truncate pr-2">
              {currentStage.label}
            </span>
            <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
              {displayPercent}% · {remainingSeconds}s
            </span>
          </div>

          {/* Compositor-only Progress Bar (scaleX) */}
          <div className="w-full h-2 rounded-full bg-slate-200/90 dark:bg-slate-800 overflow-hidden">
            <div
              className="w-full h-full origin-left rounded-full will-change-transform"
              style={{
                transform: `scaleX(${Math.max(0.02, progress / 100)})`,
                background: `linear-gradient(90deg, ${themeColor}, #dc2626)`,
              }}
            />
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-1">
            100% Client-Side PDF Processing · Files Never Leave Your Browser
          </p>
        </div>
      </div>
    </div>
  );
};

export default ToolazonLoadingScreen;
