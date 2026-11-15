import React, { useState } from 'react';
import { ArrowLeft, Mail, Copy, Check, Send, Clock, ShieldCheck } from 'lucide-react';

interface ContactUsProps {
  onNavigate: (view: any) => void;
}

const SUPPORT_EMAIL = 'toolazon@gmail.com';

const ContactUs: React.FC<ContactUsProps> = ({ onNavigate }) => {
  const [copied, setCopied] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');

  const handleCopyEmail = () => {
    try {
      navigator.clipboard?.writeText(SUPPORT_EMAIL);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard errors in restricted contexts
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const mailSubject = encodeURIComponent(subject.trim() || 'Toolazon Support Request');
    const mailBody = encodeURIComponent(
      `Name: ${name.trim() || 'N/A'}\nReply Email: ${email.trim() || 'N/A'}\n\nMessage:\n${message.trim()}`
    );
    window.location.href = `mailto:${SUPPORT_EMAIL}?subject=${mailSubject}&body=${mailBody}`;
  };

  return (
    <div className="min-h-screen bg-transparent font-sans transition-colors">
      {/* Header */}
      <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-sm border-b border-gray-200/80 dark:border-slate-800 py-6 px-4 md:px-8">
        <div className="max-w-4xl mx-auto flex items-center gap-4">
          <button
            onClick={() => onNavigate('home')}
            className="p-2 hover:bg-gray-100 dark:hover:bg-slate-800 rounded-full text-gray-600 dark:text-gray-300 transition-colors"
            aria-label="Back to home"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="text-2xl font-bold text-gray-800 dark:text-white flex items-center gap-2">
            <Mail className="w-6 h-6 text-brand-500" />
            Contact Us
          </h1>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-4xl mx-auto px-4 py-12">
        <div className="bg-white/95 dark:bg-slate-900/90 rounded-xl shadow-sm border border-gray-200/75 dark:border-slate-800 p-8 md:p-12">
          <div className="prose prose-blue max-w-none text-gray-600 dark:text-gray-300 [&_h2]:text-gray-800 dark:[&_h2]:text-white">
            <p className="text-sm text-gray-400 dark:text-gray-500 mb-8">We're here to help</p>

            <section className="mb-8">
              <h2 className="text-xl font-bold text-gray-800 mb-4">1. Direct Email Support</h2>
              <p className="mb-4">
                Have questions, feedback, feature suggestions, or need help with any of our PDF tools? You can reach us directly by email anytime.
              </p>
              <div className="not-prose flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-xl bg-gray-50 dark:bg-slate-800/70 border border-gray-200 dark:border-slate-700">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-brand-100 dark:bg-brand-950/80 text-brand-600 dark:text-brand-400 flex items-center justify-center flex-shrink-0">
                    <Mail className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">
                      Support Email
                    </div>
                    <a
                      href={`mailto:${SUPPORT_EMAIL}`}
                      className="text-base font-bold text-brand-600 dark:text-brand-400 hover:underline"
                    >
                      {SUPPORT_EMAIL}
                    </a>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyEmail}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-green-500" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? 'Copied' : 'Copy Email'}
                  </button>
                  <a
                    href={`mailto:${SUPPORT_EMAIL}`}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-brand-500 hover:bg-brand-600 text-white transition-colors"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    Email Us
                  </a>
                </div>
              </div>
            </section>

            <section className="mb-8">
              <h2 className="text-xl font-bold text-gray-800 mb-4">2. Send Us a Message</h2>
              <p className="mb-4">
                Fill out the form below to open a pre-filled email to <strong>{SUPPORT_EMAIL}</strong> in your mail client.
              </p>
              <form onSubmit={handleSubmit} className="not-prose space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1.5">
                      Your Name
                    </label>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Jane Doe"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-gray-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1.5">
                      Your Email
                    </label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-gray-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1.5">
                    Subject
                  </label>
                  <input
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Question about a PDF tool, bug report, or feedback"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-gray-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1.5">
                    Message
                  </label>
                  <textarea
                    rows={5}
                    required
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="How can we help you?"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-gray-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500"
                  />
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg text-sm font-semibold bg-brand-500 hover:bg-brand-600 text-white transition-colors shadow-sm"
                >
                  <Send className="w-4 h-4" />
                  Send Message
                </button>
              </form>
            </section>

            <section className="mb-8">
              <h2 className="text-xl font-bold text-gray-800 mb-4">3. What to Include for Faster Support</h2>
              <ul className="list-disc pl-5 space-y-2 mb-4">
                <li>The name of the Toolazon PDF tool you were using (for example, Merge PDF, Compress PDF, or PDF Editor).</li>
                <li>Your browser and device type (such as Chrome on Windows, Safari on macOS, or mobile).</li>
                <li>A brief description of what you expected to happen and any error message you saw.</li>
              </ul>
            </section>

            <section>
              <h2 className="text-xl font-bold text-gray-800 mb-4">4. Response Time &amp; Privacy</h2>
              <div className="not-prose grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
                <div className="p-4 rounded-xl bg-gray-50 dark:bg-slate-800/60 border border-gray-200/80 dark:border-slate-700 flex items-start gap-3">
                  <Clock className="w-5 h-5 text-brand-500 flex-shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-sm font-bold text-gray-800 dark:text-white mb-1">Response Time</h3>
                    <p className="text-xs text-gray-600 dark:text-gray-400">
                      We review messages sent to {SUPPORT_EMAIL} regularly and aim to respond within 1–2 business days.
                    </p>
                  </div>
                </div>
                <div className="p-4 rounded-xl bg-gray-50 dark:bg-slate-800/60 border border-gray-200/80 dark:border-slate-700 flex items-start gap-3">
                  <ShieldCheck className="w-5 h-5 text-brand-500 flex-shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-sm font-bold text-gray-800 dark:text-white mb-1">Your Privacy</h3>
                    <p className="text-xs text-gray-600 dark:text-gray-400">
                      Please do not attach confidential PDF documents unless necessary; all Toolazon PDF processing happens directly in your browser.
                    </p>
                  </div>
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ContactUs;
