export const ADMIN_NOTIFICATION_EMAIL = 'toolazon@gmail.com';
export const BOOTSTRAPPED_ADMIN_EMAILS = ['toolazon@gmail.com', 'islam4evergreen@gmail.com'];

export const TOOLAZON_APPS_SCRIPT_CODE = `// Paste into https://script.google.com under toolazon@gmail.com
// Deploy -> New deployment -> Web app -> Execute as: Me -> Who has access: Anyone

function doGet() {
  return ContentService
    .createTextOutput(JSON.stringify({ ok: true, service: 'Toolazon Mailer Active' }))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  try {
    var raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    var data = JSON.parse(raw);
    var userEmail = String(data.userEmail || '').trim();
    var userName = String(data.userName || 'Toolazon User').trim();
    var adminEmail = 'toolazon@gmail.com';
    var provider = String(data.provider || 'email').trim();
    var siteOrigin = String(data.siteOrigin || 'Toolazon Blogger').trim();
    var uid = String(data.uid || '').trim();
    var timestamp = String(data.timestamp || new Date().toISOString());

    if (!userEmail || userEmail.indexOf('@') === -1) {
      return ContentService
        .createTextOutput(JSON.stringify({ ok: false, error: 'Missing valid userEmail' }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    var safeName = escapeHtml_(userName);
    var safeEmail = escapeHtml_(userEmail);
    var safeOrigin = escapeHtml_(siteOrigin);
    var safeProvider = escapeHtml_(provider);
    var safeUid = escapeHtml_(uid);

    // 1. Send Welcome Email to Registered User
    MailApp.sendEmail({
      to: userEmail,
      name: 'Toolazon PDF Tools',
      subject: 'Welcome to Toolazon — Your PDF Tools Account is Ready',
      htmlBody:
        '<div style="font-family:Arial,sans-serif;max-width:580px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:14px;color:#0f172a;">' +
        '<h2 style="color:#9333ea;margin-top:0;">Welcome to Toolazon, ' + safeName + '!</h2>' +
        '<p style="font-size:15px;line-height:1.6;">Thank you for registering on Toolazon PDF Tools (' + safeOrigin + '). Your account (<strong>' + safeEmail + '</strong>) is now active.</p>' +
        '<p style="font-size:14px;color:#475569;">You can merge, split, compress, edit, convert, OCR, and sign PDF documents online with your favorite pinned tools synced automatically.</p>' +
        '<p style="font-size:12px;color:#64748b;margin-top:24px;">Need help? Contact toolazon@gmail.com</p>' +
        '</div>'
    });

    // 2. Send New User Notification Email to toolazon@gmail.com
    MailApp.sendEmail({
      to: adminEmail,
      name: 'Toolazon Registration Bot',
      subject: 'New Toolazon User Registered: ' + userEmail,
      htmlBody:
        '<div style="font-family:Arial,sans-serif;max-width:580px;margin:0 auto;padding:20px;border:1px solid #e2e8f0;border-radius:12px;">' +
        '<h3 style="color:#9333ea;margin-top:0;">New Registration Alert</h3>' +
        '<p><strong>Name:</strong> ' + safeName + '</p>' +
        '<p><strong>Email:</strong> ' + safeEmail + '</p>' +
        '<p><strong>Auth Provider:</strong> ' + safeProvider + '</p>' +
        '<p><strong>UID:</strong> ' + safeUid + '</p>' +
        '<p><strong>Website / Blogger URL:</strong> ' + safeOrigin + '</p>' +
        '<p><strong>Time:</strong> ' + escapeHtml_(timestamp) + '</p>' +
        '</div>'
    });

    return ContentService
      .createTextOutput(JSON.stringify({ ok: true, userEmailSent: true, adminEmailSent: true }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: false, error: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function escapeHtml_(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}`;

export type EmailDispatchStatus =
  | 'sent_apps_script'
  | 'sent_smtp'
  | 'needs_setup'
  | 'failed';

export interface EmailDispatchResult {
  ok: boolean;
  status: EmailDispatchStatus;
  message: string;
}

export function isValidAppsScriptUrl(url: string): boolean {
  return (
    typeof url === 'string' &&
    url.length <= 500 &&
    /^https:\/\/script\.google\.com\/macros\/s\/[a-zA-Z0-9_\-]+\/exec/i.test(url.trim())
  );
}

export interface WelcomeDispatchInput {
  userName: string;
  userEmail: string;
  uid: string;
  provider: 'password' | 'google.com';
  appsScriptWebhookUrl?: string;
}

export async function dispatchWelcomeEmails(
  input: WelcomeDispatchInput
): Promise<EmailDispatchResult> {
  const siteOrigin =
    typeof window !== 'undefined' && window.location
      ? window.location.origin || window.location.href
      : 'Toolazon Web';

  const envWebhookUrl =
    typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_APPS_SCRIPT_WEBHOOK_URL
      ? String((import.meta as any).env.VITE_APPS_SCRIPT_WEBHOOK_URL).trim()
      : '';

  const webhookUrl = (input.appsScriptWebhookUrl || envWebhookUrl || '').trim();

  // 1. Try direct Google Apps Script webhook (works everywhere including Blogger & Standalone HTML)
  if (isValidAppsScriptUrl(webhookUrl)) {
    const payload = JSON.stringify({
      action: 'welcome_email',
      userName: input.userName,
      userEmail: input.userEmail,
      adminEmail: ADMIN_NOTIFICATION_EMAIL,
      uid: input.uid,
      provider: input.provider,
      siteOrigin,
      timestamp: new Date().toISOString(),
    });

    try {
      const response = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: payload,
      });

      const text = await response.text();
      try {
        const parsed = JSON.parse(text);
        if (parsed && parsed.ok === false) {
          return {
            ok: false,
            status: 'failed',
            message: parsed.error || 'Apps Script mailer returned an error.',
          };
        }
      } catch {
        // Ignore parse error if HTML/text returned with HTTP 200
      }

      if (response.ok) {
        return {
          ok: true,
          status: 'sent_apps_script',
          message: `Welcome email sent to ${input.userEmail} and notification sent to ${ADMIN_NOTIFICATION_EMAIL}.`,
        };
      }
    } catch {
      // Apps Script redirects sometimes block CORS reads cleanly in browser; retry with no-cors on Blogger/browser
      try {
        await fetch(webhookUrl, {
          method: 'POST',
          mode: 'no-cors',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: payload,
        });
        return {
          ok: true,
          status: 'sent_apps_script',
          message: `Welcome email request dispatched to ${input.userEmail} and ${ADMIN_NOTIFICATION_EMAIL}.`,
        };
      } catch (err) {
        return {
          ok: false,
          status: 'failed',
          message: err instanceof Error ? err.message : 'Failed to reach Apps Script mailer.',
        };
      }
    }
  }

  // 2. Fallback to Node /api/auth/welcome-email when running on HTTP/HTTPS Node host
  const isHttpProtocol =
    typeof window !== 'undefined' &&
    window.location &&
    (window.location.protocol === 'http:' || window.location.protocol === 'https:');
  const isBloggerHost =
    typeof window !== 'undefined' &&
    window.location &&
    /\.blogspot\.com$/i.test(window.location.hostname);

  if (isHttpProtocol && !isBloggerHost) {
    try {
      const res = await fetch('/api/auth/welcome-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userName: input.userName,
          userEmail: input.userEmail,
          uid: input.uid,
          provider: input.provider,
          siteOrigin,
          appsScriptUrl: webhookUrl,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.ok) {
          return {
            ok: true,
            status: data.channel === 'apps_script' ? 'sent_apps_script' : 'sent_smtp',
            message: `Welcome email sent to ${input.userEmail} and notification sent to ${ADMIN_NOTIFICATION_EMAIL}.`,
          };
        }
        if (data.configured === false) {
          return {
            ok: false,
            status: 'needs_setup',
            message:
              'Account created! To enable live email delivery, configure your Google Apps Script Mailer URL in Admin Email Setup or SMTP in .env.',
          };
        }
        return {
          ok: false,
          status: 'failed',
          message: data.error || 'Email delivery failed on server.',
        };
      }
    } catch {
      // Static hosts (like custom Blogger domain without Node) won't have /api/auth/welcome-email
    }
  }

  return {
    ok: false,
    status: 'needs_setup',
    message:
      'Account created! Connect your Google Apps Script Mailer URL in Admin Email Setup (or SMTP on Node server) to send automatic welcome emails to users and toolazon@gmail.com.',
  };
}
