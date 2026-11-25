import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';
import nodemailer from 'nodemailer';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

if (fs.existsSync(path.join(__dirname, '.env'))) {
  try {
    process.loadEnvFile(path.join(__dirname, '.env'));
  } catch {
    // Ignore malformed .env load errors in managed environments
  }
}

const PORT = Number(process.env.PORT) || 3000;
const ADMIN_EMAIL = process.env.ADMIN_NOTIFICATION_EMAIL || 'toolazon@gmail.com';
const isProduction = process.env.NODE_ENV === 'production';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254;
}

function isValidHttpsAppsScriptUrl(url: string): boolean {
  return (
    typeof url === 'string' &&
    url.length <= 500 &&
    /^https:\/\/script\.google\.com\/macros\/s\/[a-zA-Z0-9_\-]+\/exec/i.test(url.trim())
  );
}

interface WelcomeEmailPayload {
  userName: string;
  userEmail: string;
  uid: string;
  provider: string;
  siteOrigin: string;
  appsScriptUrl?: string;
}

async function sendViaSmtp(payload: WelcomeEmailPayload): Promise<{
  ok: boolean;
  userEmailSent: boolean;
  adminEmailSent: boolean;
  error?: string;
}> {
  const smtpUser = (process.env.SMTP_USER || '').trim();
  const smtpPass = (process.env.SMTP_PASS || '').trim();
  const smtpHost = (process.env.SMTP_HOST || 'smtp.gmail.com').trim();
  const smtpPort = Number(process.env.SMTP_PORT) || 465;
  const smtpSecure = process.env.SMTP_SECURE ? process.env.SMTP_SECURE !== 'false' : smtpPort === 465;
  const fromHeader = (process.env.SMTP_FROM || `Toolazon PDF Tools <${smtpUser}>`).trim();

  const transporter = nodemailer.createTransport({
    host: smtpHost,
    port: smtpPort,
    secure: smtpSecure,
    auth: {
      user: smtpUser,
      pass: smtpPass,
    },
  });

  const safeName = escapeHtml(payload.userName || 'there');
  const safeEmail = escapeHtml(payload.userEmail);
  const safeOrigin = escapeHtml(payload.siteOrigin || 'Toolazon');
  const safeProvider = escapeHtml(payload.provider || 'email');
  const safeUid = escapeHtml(payload.uid || 'n/a');
  const registeredAt = new Date().toUTCString();

  const userHtml = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:580px;margin:0 auto;padding:24px;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;color:#0f172a;">
      <div style="margin-bottom:20px;">
        <span style="display:inline-block;padding:8px 14px;border-radius:10px;background:#9333ea;color:#ffffff;font-weight:800;font-size:18px;letter-spacing:-0.02em;">Toolazon</span>
      </div>
      <h1 style="font-size:22px;margin:0 0 12px 0;color:#0f172a;">Welcome to Toolazon, ${safeName}!</h1>
      <p style="font-size:15px;line-height:1.6;color:#334155;margin:0 0 16px 0;">
        Your Toolazon PDF Tools account (<strong>${safeEmail}</strong>) is now active. You can merge, split, edit, compress, convert, and sign PDF documents right from your browser with your pinned favorite tools synced automatically.
      </p>
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px;margin:20px 0;font-size:13px;color:#475569;">
        <div><strong>Account Email:</strong> ${safeEmail}</div>
        <div style="margin-top:6px;"><strong>Sign-in Method:</strong> ${safeProvider}</div>
        <div style="margin-top:6px;"><strong>Registered On:</strong> ${escapeHtml(registeredAt)}</div>
      </div>
      <p style="font-size:13px;color:#64748b;margin:20px 0 0 0;">
        Thank you for choosing Toolazon. Need help? Reply to this email or reach us at ${escapeHtml(ADMIN_EMAIL)}.
      </p>
    </div>
  `;

  const adminHtml = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:580px;margin:0 auto;padding:24px;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;color:#0f172a;">
      <h2 style="font-size:18px;margin:0 0 12px 0;color:#9333ea;">New User Registration on Toolazon</h2>
      <p style="font-size:14px;color:#334155;margin:0 0 16px 0;">
        A new user just registered on Toolazon (${safeOrigin}).
      </p>
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px;font-size:13px;color:#1e293b;line-height:1.7;">
        <div><strong>Name:</strong> ${safeName}</div>
        <div><strong>Email:</strong> ${safeEmail}</div>
        <div><strong>User ID:</strong> ${safeUid}</div>
        <div><strong>Provider:</strong> ${safeProvider}</div>
        <div><strong>Site Origin:</strong> ${safeOrigin}</div>
        <div><strong>Timestamp:</strong> ${escapeHtml(registeredAt)}</div>
      </div>
    </div>
  `;

  const [userResult, adminResult] = await Promise.allSettled([
    transporter.sendMail({
      from: fromHeader,
      to: payload.userEmail,
      subject: 'Welcome to Toolazon — Your PDF Tools Account is Ready',
      text: `Welcome to Toolazon, ${payload.userName || 'there'}!\n\nYour Toolazon PDF Tools account (${payload.userEmail}) is ready. Registered from: ${payload.siteOrigin || 'Toolazon'}.\n\nQuestions? Contact ${ADMIN_EMAIL}.`,
      html: userHtml,
    }),
    transporter.sendMail({
      from: fromHeader,
      to: ADMIN_EMAIL,
      subject: `New Toolazon Registration: ${payload.userEmail}`,
      text: `New user registered on Toolazon:\n\nName: ${payload.userName}\nEmail: ${payload.userEmail}\nUID: ${payload.uid}\nProvider: ${payload.provider}\nSite: ${payload.siteOrigin}\nTime: ${registeredAt}`,
      html: adminHtml,
    }),
  ]);

  const userEmailSent = userResult.status === 'fulfilled';
  const adminEmailSent = adminResult.status === 'fulfilled';

  if (!userEmailSent || !adminEmailSent) {
    const errors = [
      userResult.status === 'rejected' ? `User email: ${String(userResult.reason)}` : null,
      adminResult.status === 'rejected' ? `Admin email: ${String(adminResult.reason)}` : null,
    ].filter(Boolean);
    return {
      ok: false,
      userEmailSent,
      adminEmailSent,
      error: errors.join('; '),
    };
  }

  return { ok: true, userEmailSent: true, adminEmailSent: true };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    const smtpConfigured = Boolean((process.env.SMTP_USER || '').trim() && (process.env.SMTP_PASS || '').trim());
    const appsScriptConfigured = isValidHttpsAppsScriptUrl(process.env.VITE_APPS_SCRIPT_WEBHOOK_URL || '');
    res.json({
      ok: true,
      smtpConfigured,
      appsScriptConfigured,
      adminEmail: ADMIN_EMAIL,
    });
  });

  const pickNewestFile = (candidates: string[]): string | undefined => {
    let newestPath: string | undefined;
    let newestMtime = -1;
    for (const candidate of candidates) {
      if (!fs.existsSync(candidate)) continue;
      try {
        const stat = fs.statSync(candidate);
        if (stat.isFile() && stat.mtimeMs >= newestMtime) {
          newestMtime = stat.mtimeMs;
          newestPath = candidate;
        }
      } catch {
        // Ignore stat error
      }
    }
    return newestPath;
  };

  const findBloggerHtmlTarget = () =>
    pickNewestFile([
      path.join(__dirname, 'dist', 'toolazon-blogger.html'),
      path.join(__dirname, 'public', 'toolazon-blogger.html'),
      path.join(__dirname, 'toolazon-blogger.html'),
      path.join(__dirname, 'dist', 'toolazon-standalone.html'),
      path.join(__dirname, 'public', 'toolazon-standalone.html'),
      path.join(__dirname, 'toolazon-standalone.html'),
    ]);

  const sendBloggerHtmlDownload = (res: Response, asAttachment: boolean) => {
    const target = findBloggerHtmlTarget();
    if (!target) {
      res.status(404).json({ error: 'Blogger HTML file not found. Run build first.' });
      return;
    }
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('Content-Type', asAttachment ? 'application/octet-stream' : 'text/html; charset=utf-8');
    if (asAttachment) {
      res.setHeader('Content-Disposition', 'attachment; filename="toolazon-blogger.html"');
    }
    res.sendFile(target);
  };

  app.get('/blogger-download', (_req: Request, res: Response) => {
    const target = findBloggerHtmlTarget();
    if (!target) {
      res.status(404).send('Blogger HTML file not found. Please run build first.');
      return;
    }
    const stat = fs.statSync(target);
    const sizeKb = (stat.size / 1024).toFixed(1);
    const updatedAt = stat.mtime.toUTCString();
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Toolazon Blogger HTML Export</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #0f172a; color: #f8fafc; margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 24px; }
    .card { max-width: 500px; width: 100%; background: #1e293b; border: 1px solid #334155; border-radius: 16px; padding: 28px; box-shadow: 0 20px 50px rgba(0,0,0,0.4); }
    h1 { font-size: 20px; margin: 0 0 8px; }
    p { font-size: 14px; color: #cbd5e1; line-height: 1.5; margin: 0 0 18px; }
    .meta { font-size: 12px; color: #94a3b8; background: #0f172a; border: 1px solid #334155; border-radius: 10px; padding: 12px; margin-bottom: 18px; }
    .btns { display: flex; gap: 10px; flex-wrap: wrap; }
    button { cursor: pointer; border: 0; border-radius: 10px; padding: 12px 18px; font-size: 14px; font-weight: 600; transition: opacity .15s; }
    button:hover { opacity: .92; }
    .primary { background: #7c3aed; color: #fff; flex: 1; }
    .secondary { background: #334155; color: #f8fafc; }
    #status { margin-top: 14px; font-size: 13px; color: #34d399; min-height: 18px; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Toolazon Blogger Standalone HTML</h1>
    <p>Your standalone <code>toolazon-blogger.html</code> bundle is ready.</p>
    <div class="meta">
      <div><strong>File:</strong> toolazon-blogger.html</div>
      <div><strong>Size:</strong> ${sizeKb} KB</div>
      <div><strong>Built:</strong> ${escapeHtml(updatedAt)}</div>
    </div>
    <div class="btns">
      <button class="primary" id="dlBtn">Download toolazon-blogger.html</button>
      <button class="secondary" id="copyBtn">Copy HTML</button>
    </div>
    <div id="status">Starting download...</div>
  </div>
  <script>
    const statusEl = document.getElementById('status');
    let cachedText = null;
    async function fetchHtml() {
      if (cachedText) return cachedText;
      const res = await fetch('/api/download-blogger-html', { credentials: 'include', cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      cachedText = await res.text();
      return cachedText;
    }
    async function triggerDownload() {
      try {
        statusEl.style.color = '#94a3b8';
        statusEl.textContent = 'Preparing toolazon-blogger.html...';
        const text = await fetchHtml();
        const blob = new Blob([text], { type: 'text/html;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'toolazon-blogger.html';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
        statusEl.style.color = '#34d399';
        statusEl.textContent = 'Downloaded toolazon-blogger.html!';
      } catch (err) {
        statusEl.style.color = '#f87171';
        statusEl.textContent = 'Download failed: ' + (err && err.message ? err.message : err);
      }
    }
    document.getElementById('dlBtn').addEventListener('click', triggerDownload);
    document.getElementById('copyBtn').addEventListener('click', async () => {
      try {
        statusEl.style.color = '#94a3b8';
        statusEl.textContent = 'Copying HTML...';
        const text = await fetchHtml();
        await navigator.clipboard.writeText(text);
        statusEl.style.color = '#34d399';
        statusEl.textContent = 'Copied full HTML to clipboard!';
      } catch (err) {
        statusEl.style.color = '#f87171';
        statusEl.textContent = 'Copy failed: ' + (err && err.message ? err.message : err);
      }
    });
    triggerDownload();
  </script>
</body>
</html>`);
  });

  app.get('/api/download-blogger-html', (_req: Request, res: Response) => {
    sendBloggerHtmlDownload(res, true);
  });

  app.get('/toolazon-blogger.html', (req: Request, res: Response) => {
    const wantsDownload = req.query.download === '1' || req.query.download === 'true';
    sendBloggerHtmlDownload(res, wantsDownload);
  });

  app.get('/toolazon-standalone.html', (req: Request, res: Response) => {
    const wantsDownload = req.query.download === '1' || req.query.download === 'true';
    sendBloggerHtmlDownload(res, wantsDownload);
  });

  app.get('/api/download-blogger-xml', (_req: Request, res: Response) => {
    const target = pickNewestFile([
      path.join(__dirname, 'dist', 'toolazon-blogger-theme.xml'),
      path.join(__dirname, 'public', 'toolazon-blogger-theme.xml'),
      path.join(__dirname, 'blogger-template.xml'),
    ]);
    if (!target) {
      res.status(404).json({ error: 'Blogger XML file not found. Run build first.' });
      return;
    }
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.download(target, 'toolazon-blogger-theme.xml');
  });

  app.post('/api/auth/welcome-email', async (req: Request, res: Response) => {
    try {
      const body = req.body || {};
      const userName = String(body.userName || 'Toolazon User').trim().slice(0, 100);
      const userEmail = String(body.userEmail || '').trim();
      const uid = String(body.uid || '').trim().slice(0, 128);
      const provider = String(body.provider || 'password').trim().slice(0, 40);
      const siteOrigin = String(body.siteOrigin || '').trim().slice(0, 300);
      const appsScriptUrl = String(body.appsScriptUrl || process.env.VITE_APPS_SCRIPT_WEBHOOK_URL || '').trim();

      if (!isValidEmail(userEmail)) {
        res.status(400).json({ ok: false, error: 'Invalid registered user email address.' });
        return;
      }

      const payload: WelcomeEmailPayload = {
        userName,
        userEmail,
        uid,
        provider,
        siteOrigin,
        appsScriptUrl,
      };

      const hasSmtp = Boolean((process.env.SMTP_USER || '').trim() && (process.env.SMTP_PASS || '').trim());
      if (hasSmtp) {
        const smtpResult = await sendViaSmtp(payload);
        if (smtpResult.ok) {
          res.json({
            ok: true,
            configured: true,
            channel: 'smtp',
            userEmailSent: true,
            adminEmailSent: true,
            adminEmail: ADMIN_EMAIL,
          });
          return;
        }
        res.status(502).json({
          ok: false,
          configured: true,
          channel: 'smtp',
          userEmailSent: smtpResult.userEmailSent,
          adminEmailSent: smtpResult.adminEmailSent,
          error: smtpResult.error || 'Failed to deliver SMTP welcome emails.',
        });
        return;
      }

      if (isValidHttpsAppsScriptUrl(appsScriptUrl)) {
        const upstream = await fetch(appsScriptUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            action: 'welcome_email',
            userName,
            userEmail,
            adminEmail: ADMIN_EMAIL,
            uid,
            provider,
            siteOrigin,
            timestamp: new Date().toISOString(),
          }),
        });

        const text = await upstream.text();
        let parsed: Record<string, unknown> = {};
        try {
          parsed = JSON.parse(text);
        } catch {
          // Non-JSON response from Apps Script
        }

        if (upstream.ok && (parsed.ok === undefined || parsed.ok === true)) {
          res.json({
            ok: true,
            configured: true,
            channel: 'apps_script',
            userEmailSent: true,
            adminEmailSent: true,
            adminEmail: ADMIN_EMAIL,
          });
          return;
        }

        res.status(502).json({
          ok: false,
          configured: true,
          channel: 'apps_script',
          error: (typeof parsed.error === 'string' && parsed.error) || `Apps Script returned HTTP ${upstream.status}`,
        });
        return;
      }

      res.json({
        ok: false,
        configured: false,
        channel: 'needs_setup',
        adminEmail: ADMIN_EMAIL,
        message: 'Configure SMTP in .env or save your Google Apps Script Mailer URL in Admin Email Setup to send live emails.',
      });
    } catch (error) {
      res.status(500).json({
        ok: false,
        error: error instanceof Error ? error.message : 'Unexpected email server error.',
      });
    }
  });

  app.post('/api/ai/chat', async (req: Request, res: Response) => {
    try {
      const message = String(req.body?.message || '').trim().slice(0, 4000);
      if (!message) {
        res.status(400).json({ error: 'Message is required.' });
        return;
      }

      const apiKey = (process.env.GEMINI_API_KEY || process.env.API_KEY || '').trim();
      if (!apiKey) {
        res.status(503).json({
          error: 'Gemini API key is not configured on the server.',
        });
        return;
      }

      const ai = new GoogleGenAI({ apiKey });
      const response = await ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: message,
        config: {
          systemInstruction: `You are a helpful assistant for the Toolazon PDF tools website. 
          Your goal is to help users find the right PDF tool for their needs or explain how to use specific PDF features.
          Be concise, friendly, and guide them to the specific tools mentioned in the context if possible.
          The available tools categories are: Merge, Split, Edit & Sign, Compress, Security, Convert.
          If a user asks how to do something, explain the steps briefly and mention which tool to use.`,
        },
      });

      res.json({ text: response.text || "I'm sorry, I couldn't generate a response." });
    } catch (error) {
      console.error('Gemini API Error:', error);
      res.status(500).json({
        error: 'I encountered an error while processing your request. Please try again later.',
      });
    }
  });

  if (isProduction && fs.existsSync(path.join(__dirname, 'dist'))) {
    app.use(express.static(path.join(__dirname, 'dist')));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      res.sendFile(path.join(__dirname, 'dist', 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false, allowedHosts: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Toolazon server running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
