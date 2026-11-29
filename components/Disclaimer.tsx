import React from 'react';
import { ExternalLink, FileWarning, Info, Scale, ShieldAlert } from 'lucide-react';
import InfoPageShell, { InfoPageSection } from './InfoPageShell';
import { View } from '../types';

interface DisclaimerProps {
  onNavigate: (view: View) => void;
}

const SECTIONS: InfoPageSection[] = [
  { id: 'general', label: 'General Disclaimer' },
  { id: 'client-side', label: 'Document Responsibility' },
  { id: 'professional', label: 'No Professional Advice' },
  { id: 'external-links', label: 'External Links' },
  { id: 'advertising', label: 'Advertising Disclosure' },
];

const Disclaimer: React.FC<DisclaimerProps> = ({ onNavigate }) => {
  return (
    <InfoPageShell
      currentView="disclaimer"
      onNavigate={onNavigate}
      category="Trust & Legal"
      title="Disclaimer"
      subtitle="Important disclosures regarding software accuracy, client-side PDF processing responsibility, external links, and advertising transparency on Toolazon."
      metaItems={['Effective Since 2013', 'Updated November 2026', 'Independent Publisher']}
      sections={SECTIONS}
    >
      <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
        {/* General Disclaimer */}
        <section id="general" className="pb-9 scroll-mt-24">
          <div className="flex items-center gap-2.5 mb-4">
            <Info className="w-5 h-5 text-brand-600 dark:text-brand-400 shrink-0" />
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">
              1. General Information &amp; Software Disclaimer
            </h2>
          </div>
          <div className="space-y-4 text-[15.5px] leading-[1.7] text-slate-600 dark:text-slate-300 max-w-[70ch]">
            <p>
              All PDF editing, conversion, compression, redaction, and inspection utilities on Toolazon are provided on an &ldquo;as is&rdquo; and &ldquo;as available&rdquo; basis for general productivity and informational purposes. While our engineering team maintains Toolazon tools according to the{' '}
              <a
                href="https://pdfa.org/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-brand-600 dark:text-brand-400 hover:underline"
              >
                <span>PDF Association &amp; ISO 32000 standards</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              , complex font encodings, scanned handwriting, or damaged source files may vary in rendered output.
            </p>
            <p>
              We recommend retaining a backup copy of every original document before applying permanent edits, compression, page deletion, or redaction.
            </p>
          </div>
        </section>

        {/* Client-Side Processing Responsibility */}
        <section id="client-side" className="py-9 scroll-mt-24">
          <div className="flex items-center gap-2.5 mb-4">
            <ShieldAlert className="w-5 h-5 text-brand-600 dark:text-brand-400 shrink-0" />
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">
              2. Client-Side Processing &amp; User Responsibility
            </h2>
          </div>
          <div className="space-y-4 text-[15.5px] leading-[1.7] text-slate-600 dark:text-slate-300 max-w-[70ch]">
            <p>
              Toolazon executes PDF tasks directly inside your web browser using client-side JavaScript and{' '}
              <a
                href="https://developer.mozilla.org/en-US/docs/WebAssembly"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-brand-600 dark:text-brand-400 hover:underline"
              >
                <span>WebAssembly web standards</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              . Because we do not transmit or inspect your files on remote servers, you remain solely responsible for verifying that you hold the necessary rights, licenses, and authorization to edit, unlock, convert, or distribute any document you process.
            </p>
            <p>
              Always inspect exported PDFs—particularly redacted documents, Bates-numbered exhibits, and barcodes—prior to filing or sharing externally.
            </p>
          </div>
        </section>

        {/* No Professional Advice */}
        <section id="professional" className="py-9 scroll-mt-24">
          <div className="flex items-center gap-2.5 mb-4">
            <Scale className="w-5 h-5 text-brand-600 dark:text-brand-400 shrink-0" />
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">
              3. No Legal, Financial, Tax, or Medical Advice
            </h2>
          </div>
          <div className="space-y-4 text-[15.5px] leading-[1.7] text-slate-600 dark:text-slate-300 max-w-[70ch]">
            <p>
              Guides, articles, and formatting tutorials published on Toolazon—including discussions of Bates numbering, digital signatures, redaction workflows, and document archiving—are strictly educational technical resources. Nothing on this website constitutes legal, compliance, tax, financial, or medical advice.
            </p>
            <p>
              Consult a qualified attorney, accountant, or compliance officer whenever preparing legally binding contracts, court exhibits, or regulated submissions.
            </p>
          </div>
        </section>

        {/* External Links Disclaimer */}
        <section id="external-links" className="py-9 scroll-mt-24">
          <div className="flex items-center gap-2.5 mb-4">
            <FileWarning className="w-5 h-5 text-brand-600 dark:text-brand-400 shrink-0" />
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">
              4. External Links &amp; Third-Party Resources
            </h2>
          </div>
          <div className="space-y-4 text-[15.5px] leading-[1.7] text-slate-600 dark:text-slate-300 max-w-[70ch]">
            <p>
              Toolazon may reference external documentation, technical specifications, and partner websites for user convenience. All outbound links open safely in a new browser tab, and Toolazon is not responsible for the content, availability, or privacy practices of external third-party websites.
            </p>
          </div>
        </section>

        {/* Advertising Disclosure */}
        <section id="advertising" className="pt-9 scroll-mt-24">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-4">
            5. Advertising &amp; Sponsored Content Disclosure
          </h2>
          <div className="space-y-4 text-[15.5px] leading-[1.7] text-slate-600 dark:text-slate-300 max-w-[70ch]">
            <p>
              To keep all PDF tools free for everyone, Toolazon displays advertisements served through Google AdSense. Sponsored ad placements never influence our tutorials or access local documents in your browser. Review{' '}
              <a
                href="https://policies.google.com/technologies/ads"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-brand-600 dark:text-brand-400 hover:underline"
              >
                <span>Google&apos;s Advertising &amp; Privacy overview</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>{' '}
              or read our{' '}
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
                onClick={() => onNavigate('terms')}
                className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
              >
                Terms &amp; Conditions
              </button>{' '}
              for complete details.
            </p>
          </div>
        </section>
      </div>
    </InfoPageShell>
  );
};

export default Disclaimer;
