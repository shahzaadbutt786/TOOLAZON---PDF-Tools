import React from 'react';
import { ArrowRight, Globe, Layers, Lock, ShieldCheck } from 'lucide-react';
import InfoPageShell, { InfoPageSection } from './InfoPageShell';
import { View } from '../types';

interface AboutProps {
  onNavigate: (view: View) => void;
}

const SECTIONS: InfoPageSection[] = [
  { id: 'mission', label: 'Our Mission' },
  { id: 'how-it-works', label: 'How Toolazon Works' },
  { id: 'principles', label: 'Core Principles' },
  { id: 'suite', label: 'PDF Suite Overview' },
  { id: 'sustainability', label: 'Free Access & Transparency' },
];

const KEY_FACTS = [
  { value: '2013', label: 'Year Founded' },
  { value: '35+', label: 'Browser PDF Tools' },
  { value: '100%', label: 'Client-Side Processing' },
  { value: '20+', label: 'Supported Languages' },
];

const PRINCIPLES = [
  {
    index: '01.',
    title: 'Local-First Document Privacy',
    description:
      'Your PDF files are processed directly inside your browser memory using modern web engines. Confidential contracts, forms, and academic records never need to leave your device for everyday editing, merging, splitting, or conversion.',
  },
  {
    index: '02.',
    title: 'Zero Software Installation',
    description:
      'Toolazon works across Windows, macOS, Linux, iOS, and Android directly inside any modern browser without desktop installers, plugins, or mandatory sign-ups.',
  },
  {
    index: '03.',
    title: 'Focused Speed & Accuracy',
    description:
      'Every utility is engineered around a single clear workflow—combining fast client-side rendering, crisp layout fidelity, and straightforward controls without cluttered menus.',
  },
  {
    index: '04.',
    title: 'Accessible Across Languages',
    description:
      'We maintain localized interfaces in more than 20 languages along with light and dark reading themes so individuals and teams worldwide can work comfortably.',
  },
];

const About: React.FC<AboutProps> = ({ onNavigate }) => {
  return (
    <InfoPageShell
      currentView="about"
      onNavigate={onNavigate}
      category="Company & Publisher"
      title="About Toolazon"
      subtitle="An independent, browser-based PDF utility suite built to make everyday document tasks fast, private, and free for everyone."
      metaItems={['Founded 2013', 'Independent Publisher', 'Updated November 2026']}
      sections={SECTIONS}
    >
      <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
        {/* Mission & Key Metrics */}
        <section id="mission" className="pb-9 scroll-mt-24">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-4">Our Mission</h2>
          <div className="space-y-4 text-[15.5px] leading-[1.7] text-slate-600 dark:text-slate-300 max-w-[70ch]">
            <p>
              Toolazon was started in 2013 with a practical goal: to make reliable PDF editing, conversion, and document organization accessible in any web browser without expensive desktop licenses or complicated software installations.
            </p>
            <p>
              Whether you are a student combining lecture notes, a small business preparing client agreements, or an office team redacting sensitive pages before sharing, Toolazon provides clear, dependable tools that respect your time and your privacy.
            </p>
            <div className="mt-5 rounded-xl border border-slate-200/85 dark:border-slate-800 bg-slate-50/75 dark:bg-slate-950/50 p-4 text-sm">
              <strong className="text-slate-900 dark:text-white">Editorial &amp; Engineering Credentials:</strong>{' '}
              Maintained since 2013 by the Toolazon Document Engineering Team—software architects and web-security engineers specializing in client-side{' '}
              <a
                href="https://pdfa.org/"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
              >
                ISO 32000 PDF specification
              </a>{' '}
              parsing and{' '}
              <a
                href="https://developer.mozilla.org/en-US/docs/WebAssembly"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
              >
                WebAssembly document pipelines
              </a>
              . Every guide is authored, technical-reviewed, and verified against real browser output.
            </div>
          </div>

          <div className="mt-8 grid grid-cols-2 sm:grid-cols-4 gap-4">
            {KEY_FACTS.map((fact) => (
              <div
                key={fact.label}
                className="rounded-xl border border-slate-200/85 dark:border-slate-800 bg-slate-50/75 dark:bg-slate-950/50 p-4"
              >
                <div className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white tabular-nums">
                  {fact.value}
                </div>
                <div className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                  {fact.label}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="py-9 scroll-mt-24">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-4">
            How Toolazon Works
          </h2>
          <div className="space-y-4 text-[15.5px] leading-[1.7] text-slate-600 dark:text-slate-300 max-w-[70ch]">
            <p>
              Unlike traditional online converters that require uploading your documents to remote processing queues, Toolazon runs its core PDF operations locally inside your browser session.
            </p>
            <p>
              Because rendering, page reorganization, redaction, compression, and text annotation happen directly on your device, your documents stay under your control from start to finish. Optional features such as pinning favorite tools or saving theme preferences are stored locally in your browser or synced only if you choose to sign in.
            </p>
          </div>

          <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-xl border border-slate-200/85 dark:border-slate-800 p-4 flex items-start gap-3">
              <Lock className="w-4 h-4 text-brand-600 dark:text-brand-400 shrink-0 mt-1" />
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Private by Design</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  Files remain inside your local browser memory during processing.
                </p>
              </div>
            </div>
            <div className="rounded-xl border border-slate-200/85 dark:border-slate-800 p-4 flex items-start gap-3">
              <Layers className="w-4 h-4 text-brand-600 dark:text-brand-400 shrink-0 mt-1" />
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Full Document Control</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  You retain 100% ownership and copyright of every document you edit.
                </p>
              </div>
            </div>
            <div className="rounded-xl border border-slate-200/85 dark:border-slate-800 p-4 flex items-start gap-3">
              <Globe className="w-4 h-4 text-brand-600 dark:text-brand-400 shrink-0 mt-1" />
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Cross-Device Access</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  Works smoothly on desktop and mobile browsers without plugins.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Principles */}
        <section id="principles" className="py-9 scroll-mt-24">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-6">
            Core Engineering Principles
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {PRINCIPLES.map((item) => (
              <div
                key={item.index}
                className="rounded-xl border border-slate-200/85 dark:border-slate-800 p-5"
              >
                <div className="text-xs font-semibold text-brand-600 dark:text-brand-400 tabular-nums mb-1.5">
                  {item.index}
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white mb-2">
                  {item.title}
                </h3>
                <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* PDF Suite Overview */}
        <section id="suite" className="py-9 scroll-mt-24">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-4">
            What You Can Do With Toolazon
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm text-slate-600 dark:text-slate-300">
            <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-4">
              <h3 className="font-semibold text-slate-900 dark:text-white mb-1.5">Merge, Split &amp; Organize</h3>
              <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                Combine documents, alternate &amp; mix pages, extract ranges, split by file size or bookmarks, delete unwanted pages, insert blank sheets, and reorder layouts.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-4">
              <h3 className="font-semibold text-slate-900 dark:text-white mb-1.5">Edit, Sign &amp; Annotate</h3>
              <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                Add text, shapes, freehand signatures, highlights, images, Bates numbers, headers &amp; footers, watermarks, or inspect PDF metadata and word counts.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-4">
              <h3 className="font-semibold text-slate-900 dark:text-white mb-1.5">Convert &amp; OCR</h3>
              <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                Convert between PDF and Word, Excel, PowerPoint, JPG, Markdown, or plain text, extract embedded images, and run optical character recognition on scans.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-4">
              <h3 className="font-semibold text-slate-900 dark:text-white mb-1.5">Security &amp; Optimization</h3>
              <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                Compress file size, password-protect or unlock PDFs, permanently redact sensitive text, flatten interactive form fields, repair files, and compare revisions.
              </p>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <span>Explore All PDF Tools</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('privacy')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-brand-300 dark:hover:border-brand-700 text-slate-700 dark:text-slate-200 text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <ShieldCheck className="w-4 h-4 text-brand-600 dark:text-brand-400" />
              <span>Read Privacy Policy</span>
            </button>
          </div>
        </section>

        {/* Free Access & Ad Transparency */}
        <section id="sustainability" className="pt-9 scroll-mt-24">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-4">
            Free Access &amp; Advertising Transparency
          </h2>
          <div className="space-y-4 text-[15.5px] leading-[1.7] text-slate-600 dark:text-slate-300 max-w-[70ch]">
            <p>
              All core PDF tools on Toolazon are provided free of charge without artificial paywalls. To cover hosting, ongoing engineering, and infrastructure maintenance, Toolazon displays non-intrusive advertisements served through third-party partners such as Google AdSense.
            </p>
            <p>
              Advertisements never have access to the contents of PDF documents you open or edit in your browser. You can review how advertising cookies work and manage your preferences anytime on our{' '}
              <button
                type="button"
                onClick={() => onNavigate('privacy')}
                className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
              >
                Privacy Policy
              </button>{' '}
              and{' '}
              <button
                type="button"
                onClick={() => onNavigate('cookies')}
                className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
              >
                Cookies Policy
              </button>{' '}
              pages.
            </p>
          </div>
        </section>
      </div>
    </InfoPageShell>
  );
};

export default About;