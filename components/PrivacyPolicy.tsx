import React from 'react';
import { ExternalLink, Lock } from 'lucide-react';
import InfoPageShell, { InfoPageSection } from './InfoPageShell';
import { View } from '../types';

interface PrivacyPolicyProps {
  onNavigate: (view: View) => void;
}

const SECTIONS: InfoPageSection[] = [
  { id: 'overview', label: '1. Overview & Commitment' },
  { id: 'document-privacy', label: '2. Client-Side File Privacy' },
  { id: 'information-collected', label: '3. Information We Collect' },
  { id: 'google-adsense', label: '4. Google AdSense & Ad Cookies' },
  { id: 'third-party-services', label: '5. Analytics & Infrastructure' },
  { id: 'regional-rights', label: '6. GDPR & CCPA Privacy Rights' },
  { id: 'children-updates', label: '7. Children, Retention & Contact' },
];

const PrivacyPolicy: React.FC<PrivacyPolicyProps> = ({ onNavigate }) => {
  return (
    <InfoPageShell
      currentView="privacy"
      onNavigate={onNavigate}
      category="Privacy & Compliance"
      title="Privacy Policy"
      subtitle="Clear disclosures on how Toolazon processes PDFs locally in your browser, handles optional preferences, and complies with Google AdSense advertising policies."
      metaItems={['Last Updated: November 26, 2026', 'GDPR & CCPA Aligned']}
      sections={SECTIONS}
    >
      <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80 text-[15.5px] leading-[1.7] text-slate-600 dark:text-slate-300">
        {/* 1. Overview */}
        <section id="overview" className="pb-8 scroll-mt-24 max-w-[70ch]">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-3">
            1. Overview &amp; Commitment
          </h2>
          <p>
            At Toolazon, protecting your privacy is foundational to how we design every PDF tool. This Privacy Policy explains what data is (and is not) processed when you visit Toolazon, how third-party advertising partners such as Google AdSense use cookies, and how you can manage your privacy preferences.
          </p>
        </section>

        {/* 2. Client-Side Document Privacy */}
        <section id="document-privacy" className="py-8 scroll-mt-24 max-w-[70ch]">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-3">
            2. Client-Side PDF Processing &amp; File Security
          </h2>
          <p className="mb-4">
            Toolazon is built to run PDF operations locally inside your web browser:
          </p>
          <ul className="list-disc pl-5 space-y-2 mb-5">
            <li>
              <strong className="text-slate-900 dark:text-white">No Document Uploads:</strong> When you merge, split, compress, edit, redact, protect, or convert PDF files, the file bytes are processed inside your browser memory on your device—not uploaded to or stored on remote Toolazon file servers.
            </li>
            <li>
              <strong className="text-slate-900 dark:text-white">Encrypted Delivery:</strong> The Toolazon web application is delivered over HTTPS (TLS encryption) to safeguard application assets in transit.
            </li>
            <li>
              <strong className="text-slate-900 dark:text-white">Complete Ownership:</strong> We never inspect, index, sell, or claim ownership over your documents. You retain full copyright and ownership of every file you process.
            </li>
          </ul>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 p-4 flex items-start gap-3">
            <Lock className="w-5 h-5 text-brand-600 dark:text-brand-400 shrink-0 mt-0.5" />
            <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300 m-0">
              Your document content stays on your device. Closing or reloading the browser tab clears temporary in-memory file data automatically.
            </p>
          </div>
        </section>

        {/* 3. Information We Collect */}
        <section id="information-collected" className="py-8 scroll-mt-24 max-w-[70ch]">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-3">
            3. Information We Collect
          </h2>
          <p className="mb-3">
            While we do not upload your PDF files, we process limited technical and preference information needed to operate the site reliably:
          </p>
          <ul className="list-disc pl-5 space-y-2">
            <li>
              <strong className="text-slate-900 dark:text-white">Browser Preferences:</strong> Interface settings such as light/dark theme, accent color, selected language, and recently used tools are stored locally in your browser via <code className="text-xs px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">localStorage</code> or <code className="text-xs px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800">sessionStorage</code>.
            </li>
            <li>
              <strong className="text-slate-900 dark:text-white">Optional Account &amp; Ratings Data:</strong> If you optionally sign in or submit a tool rating, only your account identifier, display name/email, and pinned favorite tool list or aggregate rating count are stored via Firebase Authentication and Cloud Firestore.
            </li>
            <li>
              <strong className="text-slate-900 dark:text-white">Support Communications:</strong> If you email us at <a href="mailto:toolazon@gmail.com" className="text-brand-600 dark:text-brand-400 font-semibold hover:underline">toolazon@gmail.com</a>, we retain your message and email address solely to respond to your request.
            </li>
            <li>
              <strong className="text-slate-900 dark:text-white">Aggregated Usage &amp; Log Data:</strong> Standard web request telemetry (such as browser type, device viewport, referring URL, approximate region, and pages visited) may be logged by hosting and analytics tools to maintain uptime and prevent abuse.
            </li>
          </ul>
        </section>

        {/* 4. Google AdSense & Advertising Cookies */}
        <section id="google-adsense" className="py-8 scroll-mt-24 max-w-[70ch]">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-3">
            4. Google AdSense &amp; Third-Party Advertising Cookies
          </h2>
          <p className="mb-3">
            Toolazon uses <strong className="text-slate-900 dark:text-white">Google AdSense</strong> to display advertisements that keep our tools free. Please note the following required disclosures:
          </p>
          <ul className="list-disc pl-5 space-y-2.5 mb-5">
            <li>
              Third-party vendors, including <strong className="text-slate-900 dark:text-white">Google</strong>, use cookies (and similar identifiers) to serve ads based on a user&apos;s prior visits to Toolazon or other websites on the Internet.
            </li>
            <li>
              Google&apos;s use of advertising cookies enables it and its partners to serve ads to you based on your visit to Toolazon and/or other sites across the web.
            </li>
            <li>
              In regions requiring consent (such as the EEA, UK, and Switzerland), personalized ads are only served if you grant consent; otherwise, Google serves non-personalized ads using contextual signals and technical cookies for frequency capping and fraud prevention.
            </li>
          </ul>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              How to Opt Out of Personalized Advertising
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              You may opt out of personalized advertising or manage third-party vendor cookies at any time using these official tools:
            </p>
            <ul className="space-y-2 text-sm">
              <li>
                <a
                  href="https://adssettings.google.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                >
                  <span>Google Ads Settings (adssettings.google.com)</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </li>
              <li>
                <a
                  href="https://www.aboutads.info/choices/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                >
                  <span>Digital Advertising Alliance Opt-Out (aboutads.info/choices)</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </li>
              <li>
                <a
                  href="https://www.youronlinechoices.eu/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                >
                  <span>European Interactive Digital Advertising Alliance (youronlinechoices.eu)</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </li>
            </ul>
          </div>
        </section>

        {/* 5. Third-Party Services */}
        <section id="third-party-services" className="py-8 scroll-mt-24 max-w-[70ch]">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-3">
            5. Analytics, CDN Libraries &amp; Third-Party Providers
          </h2>
          <p className="mb-3">
            Toolazon relies on trusted infrastructure and service providers to deliver reliable performance:
          </p>
          <ul className="list-disc pl-5 space-y-2 mb-3">
            <li>
              <strong className="text-slate-900 dark:text-white">Google Analytics &amp; AdSense:</strong> Used for aggregated traffic insights and advertising delivery as described above and in our{' '}
              <button
                type="button"
                onClick={() => onNavigate('cookies')}
                className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
              >
                Cookies Policy
              </button>
              . Learn more at{' '}
              <a
                href="https://policies.google.com/technologies/partner-sites"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
              >
                How Google uses data when you use our partners&apos; sites
              </a>
              .
            </li>
            <li>
              <strong className="text-slate-900 dark:text-white">Google Cloud / Firebase:</strong> Used to host application services and store optional user favorites or tool ratings.
            </li>
          </ul>
        </section>

        {/* 6. GDPR & CCPA Rights */}
        <section id="regional-rights" className="py-8 scroll-mt-24 max-w-[70ch]">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-3">
            6. Regional Privacy Rights (GDPR / EEA / UK &amp; CCPA / CPRA)
          </h2>
          <div className="space-y-4">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white mb-1.5">
                European Economic Area (EEA) &amp; UK Residents (GDPR)
              </h3>
              <p>
                Under the General Data Protection Regulation, you have the right to access, rectify, export, restrict, or erase personal data we hold about you, and to withdraw consent for non-essential analytics or personalized advertising cookies at any time.
              </p>
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white mb-1.5">
                California Residents (CCPA / CPRA)
              </h3>
              <p>
                Toolazon does not sell personal information or uploaded documents for monetary compensation. Where third-party advertising cookies may qualify as &ldquo;sharing&rdquo; for cross-context behavioral advertising, California residents may opt out via Google Ads Settings, browser Global Privacy Control (GPC) signals, or our Cookies Policy controls.
              </p>
            </div>
          </div>
        </section>

        {/* 7. Children, Retention & Contact */}
        <section id="children-updates" className="pt-8 scroll-mt-24 max-w-[70ch]">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-3">
            7. Children&apos;s Privacy, Policy Updates &amp; Contact
          </h2>
          <p className="mb-3">
            Toolazon is a general-audience productivity utility and is not directed at children under the age of 13 (or 16 in the EEA). We do not knowingly collect personal information from children.
          </p>
          <p className="mb-3">
            We may update this Privacy Policy periodically to reflect regulatory guidance or product updates. Revisions become effective when published on this page.
          </p>
          <p>
            To exercise any privacy right or ask questions about this Privacy Policy, email{' '}
            <a
              href="mailto:toolazon@gmail.com"
              className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
            >
              toolazon@gmail.com
            </a>{' '}
            or reach us via{' '}
            <button
              type="button"
              onClick={() => onNavigate('contact')}
              className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
            >
              Contact Us
            </button>
            .
          </p>
        </section>
      </div>
    </InfoPageShell>
  );
};

export default PrivacyPolicy;