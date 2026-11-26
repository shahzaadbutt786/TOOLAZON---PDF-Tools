import React from 'react';
import InfoPageShell, { InfoPageSection } from './InfoPageShell';
import { View } from '../types';

interface TermsOfUseProps {
  onNavigate: (view: View) => void;
}

const SECTIONS: InfoPageSection[] = [
  { id: 'acceptance', label: '1. Acceptance of Terms' },
  { id: 'service', label: '2. Description of Service' },
  { id: 'privacy-processing', label: '3. Local Processing & Privacy' },
  { id: 'acceptable-use', label: '4. Acceptable Use & Copyright' },
  { id: 'intellectual-property', label: '5. Intellectual Property' },
  { id: 'advertising', label: '6. Advertising & Third-Party Links' },
  { id: 'liability', label: '7. Warranties & Liability' },
  { id: 'changes-law', label: '8. Updates, Law & Contact' },
];

const TermsOfUse: React.FC<TermsOfUseProps> = ({ onNavigate }) => {
  return (
    <InfoPageShell
      currentView="terms"
      onNavigate={onNavigate}
      category="Legal Agreement"
      title="Terms & Conditions"
      subtitle="These Terms & Conditions (Terms of Use) govern your access to and use of the Toolazon web application and PDF utilities."
      metaItems={['Effective: November 26, 2026', 'Applies to All Visitors']}
      sections={SECTIONS}
    >
      <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80 text-[15.5px] leading-[1.7] text-slate-600 dark:text-slate-300">
        <section id="acceptance" className="pb-8 scroll-mt-24 max-w-[70ch]">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-3">
            1. Acceptance of Terms
          </h2>
          <p className="mb-3">
            By accessing or using Toolazon ("the Service"), you agree to be bound by these Terms &amp; Conditions, together with our{' '}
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
            </button>
            . If you do not agree with any part of these terms, please discontinue using the Service.
          </p>
        </section>

        <section id="service" className="py-8 scroll-mt-24 max-w-[70ch]">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-3">
            2. Description of Service
          </h2>
          <p className="mb-3">
            Toolazon provides browser-based utilities to merge, split, compress, edit, convert, inspect, redact, protect, and organize PDF documents. The Service is made available free of charge for lawful personal, educational, and commercial workflows on an "as is" and "as available" basis.
          </p>
          <p>
            You are responsible for maintaining backup copies of your original files before editing, redacting, compressing, or converting them in your browser.
          </p>
        </section>

        <section id="privacy-processing" className="py-8 scroll-mt-24 max-w-[70ch]">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-3">
            3. Local Browser Processing &amp; Data Handling
          </h2>
          <p className="mb-3">
            Core document operations on Toolazon execute directly inside your local web browser rather than uploading your PDF documents to remote processing servers:
          </p>
          <ul className="list-disc pl-5 space-y-2">
            <li>Connections to the Toolazon website are encrypted over HTTPS.</li>
            <li>Document files opened in Toolazon tools remain in your browser memory and are cleared when you close or reload the page.</li>
            <li>Optional account sign-in or rating submissions are governed strictly by our Privacy Policy.</li>
          </ul>
        </section>

        <section id="acceptable-use" className="py-8 scroll-mt-24 max-w-[70ch]">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-3">
            4. Acceptable Use &amp; Copyright Compliance
          </h2>
          <p className="mb-3">
            You agree to use Toolazon only for lawful purposes and in compliance with all applicable copyright, privacy, and intellectual property laws. You must not use the Service to:
          </p>
          <ul className="list-disc pl-5 space-y-2">
            <li>Process, distribute, or bypass protections on copyrighted material without authorization from the rights holder.</li>
            <li>Create, modify, or transmit unlawful, fraudulent, defamatory, or malicious content.</li>
            <li>Attempt to disrupt, scrape, overload, reverse engineer, or gain unauthorized access to Toolazon infrastructure or advertising systems.</li>
            <li>Engage in automated ad clicking, invalid traffic generation, or interference with display advertisements.</li>
          </ul>
        </section>

        <section id="intellectual-property" className="py-8 scroll-mt-24 max-w-[70ch]">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-3">
            5. Intellectual Property Rights
          </h2>
          <p className="mb-3">
            <strong className="text-slate-900 dark:text-white">Your Documents:</strong> Toolazon claims no ownership or license over any PDF files, images, text, or output documents you process using the Service. You retain 100% of all copyrights and proprietary rights to your content.
          </p>
          <p>
            <strong className="text-slate-900 dark:text-white">Toolazon Platform:</strong> The Toolazon name, visual design, interface layout, documentation, and underlying software remain the property of Toolazon and its licensors and may not be copied or redistributed without permission.
          </p>
        </section>

        <section id="advertising" className="py-8 scroll-mt-24 max-w-[70ch]">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-3">
            6. Third-Party Advertising &amp; External Links
          </h2>
          <p className="mb-3">
            To keep Toolazon free for all users, pages on the site may display advertisements provided by third-party networks, including Google AdSense, as well as links to external resources or browser help guides.
          </p>
          <p>
            Toolazon does not endorse and is not responsible for the content, privacy practices, products, or accuracy of external websites or third-party advertisements. Interactions with third-party advertisers are solely between you and the respective advertiser.
          </p>
        </section>

        <section id="liability" className="py-8 scroll-mt-24 max-w-[70ch]">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-3">
            7. Disclaimer of Warranties &amp; Limitation of Liability
          </h2>
          <p className="mb-3">
            Toolazon makes no warranties, express or implied, that the Service will be uninterrupted, error-free, or compatible with every malformed or non-standard PDF file.
          </p>
          <p>
            To the maximum extent permitted by applicable law, Toolazon and its operators shall not be liable for any indirect, incidental, special, consequential, or punitive damages, or any loss of data, profits, or business interruption arising out of your use of or inability to use the Service.
          </p>
        </section>

        <section id="changes-law" className="pt-8 scroll-mt-24 max-w-[70ch]">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-3">
            8. Modifications, Governing Law &amp; Contact
          </h2>
          <p className="mb-3">
            We may update these Terms &amp; Conditions or modify individual tools from time to time. Changes take effect once posted on this page with an updated effective date. Continued use of Toolazon after updates constitutes acceptance of the revised terms.
          </p>
          <p>
            Questions regarding these Terms &amp; Conditions or copyright notices may be sent to{' '}
            <a
              href="mailto:toolazon@gmail.com"
              className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
            >
              toolazon@gmail.com
            </a>{' '}
            or via our{' '}
            <button
              type="button"
              onClick={() => onNavigate('contact')}
              className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
            >
              Contact Us
            </button>{' '}
            page.
          </p>
        </section>
      </div>
    </InfoPageShell>
  );
};

export default TermsOfUse;