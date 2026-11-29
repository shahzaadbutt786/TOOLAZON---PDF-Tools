import React, { useState } from 'react';
import { Check, ExternalLink, RotateCcw, SlidersHorizontal } from 'lucide-react';
import InfoPageShell, { InfoPageSection } from './InfoPageShell';
import { useCookieConsent } from '../contexts/CookieConsentContext';
import { View } from '../types';

interface CookiesPolicyProps {
  onNavigate: (view: View) => void;
}

const SECTIONS: InfoPageSection[] = [
  { id: 'what-are-cookies', label: '1. What Are Cookies & Storage?' },
  { id: 'cookie-categories', label: '2. Cookie & Storage Categories' },
  { id: 'adsense-cookies', label: '3. Google AdSense & Advertising' },
  { id: 'manage-preferences', label: '4. Manage Local Preferences' },
  { id: 'browser-guides', label: '5. Browser & Ad Opt-Out Links' },
];

const COOKIE_TABLE = [
  {
    category: 'Essential & UI Preferences',
    provider: 'Toolazon (First-Party)',
    purpose:
      'Remembers light/dark mode, accent theme color, selected display language, and recent session tool shortcuts.',
    retention: 'Persistent / Session',
  },
  {
    category: 'Analytics & Performance',
    provider: 'Google Analytics',
    purpose:
      'Measures aggregated page views, tool popularity, and site reliability without reading your PDF contents.',
    retention: 'Up to 24 months',
  },
  {
    category: 'Advertising & Personalization',
    provider: 'Google AdSense / DoubleClick',
    purpose:
      'Delivers advertisements, caps ad frequency, detects invalid traffic, and (with consent) personalizes relevant ads.',
    retention: 'Up to 13–24 months',
  },
];

const BROWSER_GUIDES = [
  {
    name: 'Google Chrome',
    label: 'Clear, allow, and manage cookies in Chrome',
    url: 'https://support.google.com/chrome/answer/95647',
  },
  {
    name: 'Microsoft Edge',
    label: 'Delete and manage cookies in Microsoft Edge',
    url: 'https://support.microsoft.com/en-us/microsoft-edge/delete-cookies-in-microsoft-edge-63947406-40ac-c3b8-57b9-2a946a29ae09',
  },
  {
    name: 'Mozilla Firefox',
    label: 'Clear cookies and site data in Firefox',
    url: 'https://support.mozilla.org/en-US/kb/clear-cookies-and-site-data-firefox',
  },
  {
    name: 'Apple Safari',
    label: 'Manage cookies and website data in Safari on Mac',
    url: 'https://support.apple.com/guide/safari/manage-cookies-and-website-data-sfri11471/mac',
  },
];

const CookiesPolicy: React.FC<CookiesPolicyProps> = ({ onNavigate }) => {
  const [clearedNotice, setClearedNotice] = useState(false);
  const { consent, hasResponded, openPreferences } = useCookieConsent();

  const handleClearLocalStorage = () => {
    try {
      const keysToClear = ['toolazon_recent_tools', 'toolazon_gsc_code'];
      keysToClear.forEach((k) => {
        window.localStorage?.removeItem(k);
        window.sessionStorage?.removeItem(k);
      });
      setClearedNotice(true);
      window.setTimeout(() => setClearedNotice(false), 3000);
    } catch {
      setClearedNotice(true);
    }
  };

  return (
    <InfoPageShell
      currentView="cookies"
      onNavigate={onNavigate}
      category="Transparency & Consent"
      title="Cookies Policy"
      subtitle="Details on how Toolazon uses browser storage, analytics cookies, and Google AdSense advertising cookies—and how you control them."
      metaItems={['Last Updated: November 26, 2026', 'Covers AdSense & Browser Storage']}
      sections={SECTIONS}
    >
      <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80 text-[15.5px] leading-[1.7] text-slate-600 dark:text-slate-300">
        {/* 1. What Are Cookies */}
        <section id="what-are-cookies" className="pb-8 scroll-mt-24 max-w-[70ch]">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-3">
            1. What Are Cookies &amp; Local Storage?
          </h2>
          <p className="mb-3">
            Cookies are small text files placed on your browser by websites you visit. Modern web apps like Toolazon also use browser <code className="text-xs px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">localStorage</code> and <code className="text-xs px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">sessionStorage</code> to remember your interface preferences locally without transmitting unnecessary data across the network.
          </p>
          <p>
            No cookie or browser storage item used on Toolazon ever reads or stores the contents of PDF documents you edit in your browser.
          </p>
        </section>

        {/* 2. Cookie Categories Table */}
        <section id="cookie-categories" className="py-8 scroll-mt-24">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-3">
            2. Categories of Cookies &amp; Storage Used
          </h2>
          <p className="mb-5 max-w-[70ch]">
            Below is a breakdown of the cookies and local storage technologies that may operate when you access Toolazon:
          </p>

          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-950/80 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200">
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Provider</th>
                  <th className="py-3 px-4">Purpose</th>
                  <th className="py-3 px-4 whitespace-nowrap">Typical Duration</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
                {COOKIE_TABLE.map((row) => (
                  <tr key={row.category} className="align-top">
                    <td className="py-3.5 px-4 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                      {row.category}
                    </td>
                    <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {row.provider}
                    </td>
                    <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300 min-w-[240px]">
                      {row.purpose}
                    </td>
                    <td className="py-3.5 px-4 text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                      {row.retention}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* 3. Google AdSense & Third-Party Cookies */}
        <section id="adsense-cookies" className="py-8 scroll-mt-24 max-w-[70ch]">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-3">
            3. Google AdSense &amp; Third-Party Advertising Cookies
          </h2>
          <p className="mb-3">
            Toolazon partners with <strong className="text-slate-900 dark:text-white">Google AdSense</strong> to fund free access to all PDF tools. Google and its certified third-party ad vendors may place cookies on your browser to:
          </p>
          <ul className="list-disc pl-5 space-y-2 mb-4">
            <li>Serve advertisements based on your prior visits to Toolazon or other websites.</li>
            <li>Measure ad performance, prevent repeated identical ads (frequency capping), and protect against invalid traffic or click fraud.</li>
            <li>Respect your regional consent choices (such as EEA/UK GDPR consent or US state privacy signals).</li>
          </ul>
          <p>
            You can opt out of Google&apos;s personalized advertising cookies anytime via{' '}
            <a
              href="https://adssettings.google.com"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
            >
              Google Ads Settings
            </a>{' '}
            or visit{' '}
            <a
              href="https://optout.networkadvertising.org/"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
            >
              Network Advertising Initiative Opt-Out
            </a>{' '}
            and{' '}
            <a
              href="https://www.aboutads.info/choices/"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
            >
              AboutAds.info
            </a>
            .
          </p>
        </section>

        {/* 4. Interactive Local Preference Control */}
        <section id="manage-preferences" className="py-8 scroll-mt-24 max-w-[70ch]">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-3">
            4. Manage Local Toolazon Preferences
          </h2>
          <p className="mb-4">
            You can clear recent-tool session history stored by Toolazon directly below, or configure your web browser to block or delete third-party cookies automatically.
          </p>

          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Google AdSense &amp; Analytics Consent Preferences
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {hasResponded ? (
                    <>
                      Essential: <strong className="text-slate-700 dark:text-slate-200">Active</strong> · Analytics:{' '}
                      <strong className="text-slate-700 dark:text-slate-200">
                        {consent?.analytics ? 'Allowed' : 'Blocked'}
                      </strong>{' '}
                      · AdSense Personalization:{' '}
                      <strong className="text-slate-700 dark:text-slate-200">
                        {consent?.advertising ? 'Allowed' : 'Non-Personalized'}
                      </strong>
                    </>
                  ) : (
                    'No optional consent saved yet. Non-essential analytics and personalized ad cookies are currently denied.'
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={openPreferences}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-brand-600 hover:bg-brand-700 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Manage Cookie Consent</span>
              </button>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Reset Recent Tool Session History
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Clears locally saved recent-tool shortcuts from this browser session.
                </p>
              </div>
              <button
                type="button"
                onClick={handleClearLocalStorage}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-brand-300 dark:hover:border-brand-700 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
              >
                {clearedNotice ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>Session History Cleared</span>
                  </>
                ) : (
                  <>
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Clear Session History</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </section>

        {/* 5. Browser Guides */}
        <section id="browser-guides" className="pt-8 scroll-mt-24 max-w-[70ch]">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-3">
            5. Browser Cookie Controls &amp; Contact
          </h2>
          <p className="mb-4">
            Please note that disabling essential browser storage may prevent Toolazon from remembering your selected language or theme mode. To manage cookies at the browser level, consult your browser&apos;s official documentation:
          </p>

          <ul className="space-y-2.5 mb-6">
            {BROWSER_GUIDES.map((guide) => (
              <li key={guide.name} className="text-sm">
                <span className="font-semibold text-slate-800 dark:text-slate-200">{guide.name}: </span>
                <a
                  href={guide.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-brand-600 dark:text-brand-400 hover:underline"
                >
                  <span>{guide.label}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </li>
            ))}
          </ul>

          <p>
            For questions regarding cookies or consent, review our{' '}
            <button
              type="button"
              onClick={() => onNavigate('privacy')}
              className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
            >
              Privacy Policy
            </button>{' '}
            or contact{' '}
            <a
              href="mailto:toolazon@gmail.com"
              className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
            >
              toolazon@gmail.com
            </a>
            .
          </p>
        </section>
      </div>
    </InfoPageShell>
  );
};

export default CookiesPolicy;