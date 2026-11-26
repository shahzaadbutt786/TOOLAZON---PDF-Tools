import React, { useState } from 'react';
import { AlertCircle, Check, Clock, Copy, Mail, Send, ShieldCheck } from 'lucide-react';
import InfoPageShell, { InfoPageSection } from './InfoPageShell';
import { View } from '../types';

interface ContactUsProps {
  onNavigate: (view: View) => void;
}

const SUPPORT_EMAIL = 'toolazon@gmail.com';

const SECTIONS: InfoPageSection[] = [
  { id: 'direct-contact', label: 'Direct Email Support' },
  { id: 'inquiry-form', label: 'Send an Inquiry' },
  { id: 'helpful-details', label: 'Troubleshooting Tips' },
  { id: 'response-policy', label: 'Response & Privacy' },
];

const TOPICS = [
  'Technical Support',
  'Bug Report',
  'Privacy & Data Request',
  'Advertising & Partnerships',
  'Feature Suggestion',
];

const ContactUs: React.FC<ContactUsProps> = ({ onNavigate }) => {
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [topic, setTopic] = useState(TOPICS[0]);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submittedPayload, setSubmittedPayload] = useState<{
    mailtoUrl: string;
    plainText: string;
  } | null>(null);

  const handleCopyEmail = () => {
    try {
      navigator.clipboard?.writeText(SUPPORT_EMAIL);
      setCopiedEmail(true);
      window.setTimeout(() => setCopiedEmail(false), 2200);
    } catch {
      // Ignore clipboard errors in restricted contexts
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedEmail = email.trim();
    const trimmedMessage = message.trim();

    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Please enter a valid reply email address or leave it blank.');
      return;
    }

    if (trimmedMessage.length < 10) {
      setError('Please include a brief message (at least 10 characters) so we can assist you.');
      return;
    }

    const formattedSubject = `[${topic}] ${subject.trim() || 'Toolazon Support Inquiry'}`;
    const plainText = [
      `To: ${SUPPORT_EMAIL}`,
      `Topic: ${topic}`,
      `Name: ${name.trim() || 'Not provided'}`,
      `Reply Email: ${trimmedEmail || 'Not provided'}`,
      `Subject: ${formattedSubject}`,
      '',
      trimmedMessage,
    ].join('\n');

    const mailtoUrl = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(
      formattedSubject
    )}&body=${encodeURIComponent(plainText)}`;

    setSubmittedPayload({ mailtoUrl, plainText });
    window.location.href = mailtoUrl;
  };

  const handleCopyPreparedMessage = () => {
    if (!submittedPayload) return;
    try {
      navigator.clipboard?.writeText(submittedPayload.plainText);
      setCopiedSummary(true);
      window.setTimeout(() => setCopiedSummary(false), 2200);
    } catch {
      // Ignore clipboard errors in restricted contexts
    }
  };

  return (
    <InfoPageShell
      currentView="contact"
      onNavigate={onNavigate}
      category="Publisher & Support"
      title="Contact Us"
      subtitle="Reach the Toolazon team directly for technical support, privacy or GDPR inquiries, copyright notices, or advertising questions."
      metaItems={['Email: toolazon@gmail.com', 'Typical Reply: 1–2 Business Days']}
      sections={SECTIONS}
    >
      <div className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
        {/* Direct Contact Box */}
        <section id="direct-contact" className="pb-9 scroll-mt-24">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-3">
            1. Direct Email Support
          </h2>
          <p className="text-[15.5px] leading-[1.7] text-slate-600 dark:text-slate-300 max-w-[70ch] mb-6">
            We handle all product questions, privacy requests (GDPR / CCPA), DMCA notices, and partnership inquiries through our dedicated support mailbox.
          </p>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-10 h-10 rounded-lg bg-brand-100 dark:bg-brand-950/80 text-brand-600 dark:text-brand-400 flex items-center justify-center shrink-0">
                <Mail className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Official Support &amp; Publisher Email
                </div>
                <a
                  href={`mailto:${SUPPORT_EMAIL}`}
                  className="text-base font-bold text-brand-600 dark:text-brand-400 hover:underline break-all"
                >
                  {SUPPORT_EMAIL}
                </a>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={handleCopyEmail}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-brand-300 dark:hover:border-brand-700 transition-colors whitespace-nowrap shrink-0"
              >
                {copiedEmail ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedEmail ? 'Email Copied' : 'Copy Address'}</span>
              </button>
              <a
                href={`mailto:${SUPPORT_EMAIL}`}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-brand-600 hover:bg-brand-700 text-white transition-colors whitespace-nowrap shrink-0"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>Open Email App</span>
              </a>
            </div>
          </div>
        </section>

        {/* Interactive Message Composer */}
        <section id="inquiry-form" className="py-9 scroll-mt-24">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-3">
            2. Send an Inquiry
          </h2>
          <p className="text-[15.5px] leading-[1.7] text-slate-600 dark:text-slate-300 max-w-[70ch] mb-6">
            Select a topic and compose your message below. Submitting prepares a pre-addressed email to{' '}
            <strong className="text-slate-900 dark:text-white">{SUPPORT_EMAIL}</strong> and provides a one-click copy option if you prefer webmail.
          </p>

          <form onSubmit={handleSubmit} className="space-y-5" noValidate>
            <div>
              <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                Inquiry Topic
              </span>
              <div className="flex flex-wrap gap-2">
                {TOPICS.map((item) => {
                  const selected = topic === item;
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setTopic(item)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                        selected
                          ? 'bg-brand-600 border-brand-600 text-white'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-brand-300 dark:hover:border-brand-700'
                      }`}
                    >
                      {item}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="contact-name"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Your Name
                </label>
                <input
                  id="contact-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex Morgan"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500"
                />
              </div>

              <div>
                <label
                  htmlFor="contact-email"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Reply Email
                </label>
                <input
                  id="contact-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="contact-subject"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Subject
              </label>
              <input
                id="contact-subject"
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Tool name, feature question, or policy inquiry"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500"
              />
            </div>

            <div>
              <label
                htmlFor="contact-message"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Message
              </label>
              <textarea
                id="contact-message"
                rows={5}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Describe how we can help you..."
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-lg border border-rose-200 dark:border-rose-900/80 bg-rose-50 dark:bg-rose-950/50 px-4 py-3 flex items-start gap-2.5 text-xs text-rose-700 dark:text-rose-300"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold bg-brand-600 hover:bg-brand-700 text-white transition-colors whitespace-nowrap shrink-0"
              >
                <Send className="w-4 h-4" />
                <span>Prepare Email Inquiry</span>
              </button>
            </div>
          </form>

          {submittedPayload && (
            <div className="mt-6 rounded-xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/75 dark:bg-emerald-950/35 p-5">
              <div className="flex items-start gap-3">
                <Check className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Your inquiry is ready to send
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    If your default mail app did not open automatically, click <strong>Open Mail App</strong> below or copy the formatted message and send it to <strong>{SUPPORT_EMAIL}</strong>.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2.5">
                    <a
                      href={submittedPayload.mailtoUrl}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>Open Mail App</span>
                    </a>
                    <button
                      type="button"
                      onClick={handleCopyPreparedMessage}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:border-brand-300 transition-colors whitespace-nowrap shrink-0"
                    >
                      {copiedSummary ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedSummary ? 'Message Copied' : 'Copy Message Text'}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Troubleshooting Details */}
        <section id="helpful-details" className="py-9 scroll-mt-24">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-3">
            3. Helpful Details for Faster Support
          </h2>
          <ul className="list-disc pl-5 space-y-2 text-[15px] leading-relaxed text-slate-600 dark:text-slate-300 max-w-[70ch]">
            <li>The specific Toolazon utility you were using (for example, PDF Editor, Merge PDF, or Compress PDF).</li>
            <li>Your browser and operating system (for example, Chrome on Windows 11, Safari on macOS, or mobile Chrome).</li>
            <li>Steps to reproduce the issue and any on-screen error message, without sending sensitive personal files.</li>
          </ul>
        </section>

        {/* Response Time & Privacy */}
        <section id="response-policy" className="pt-9 scroll-mt-24">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-4">
            4. Response Schedule &amp; Data Privacy
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200/85 dark:border-slate-800 p-4 flex items-start gap-3">
              <Clock className="w-5 h-5 text-brand-600 dark:text-brand-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-1">
                  1–2 Business Day Response
                </h3>
                <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  Messages sent to {SUPPORT_EMAIL} are reviewed regularly. Privacy and copyright takedown requests are prioritized promptly.
                </p>
              </div>
            </div>
            <div className="rounded-xl border border-slate-200/85 dark:border-slate-800 p-4 flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-brand-600 dark:text-brand-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-1">
                  Privacy Notice
                </h3>
                <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  Email details are used solely to reply to your inquiry. Review our{' '}
                  <button
                    type="button"
                    onClick={() => onNavigate('privacy')}
                    className="font-semibold text-brand-600 dark:text-brand-400 hover:underline"
                  >
                    Privacy Policy
                  </button>{' '}
                  for full data handling practices.
                </p>
              </div>
            </div>
          </div>
        </section>
      </div>
    </InfoPageShell>
  );
};

export default ContactUs;
