import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';
import nodemailer from 'nodemailer';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { applySeoToHtmlTemplate, generateXmlSitemap, resolveViewFromSlug } from './utils/toolSeo.ts';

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
  app.use(express.json({ limit: '20mb' }));

  const baseCspDirectives = [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "form-action 'self'",
    "script-src 'self' 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' blob: https://cdn.tailwindcss.com https://cdnjs.cloudflare.com https://unpkg.com https://cdn.jsdelivr.net https://pagead2.googlesyndication.com https://partner.googleadservices.com https://tpc.googlesyndication.com https://www.googletagmanager.com https://www.google-analytics.com https://ssl.google-analytics.com https://www.gstatic.com https://apis.google.com https://aistudiocdn.com https://esm.sh https://ep2.adtrafficquality.google https://googleads.g.doubleclick.net https://adservice.google.com https://fundingchoicesmessages.google.com https://www.google.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.tailwindcss.com https://www.gstatic.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "img-src 'self' data: blob: https:",
    "media-src 'self' data: blob:",
    "connect-src 'self' data: blob: https://cdnjs.cloudflare.com https://unpkg.com https://cdn.jsdelivr.net https://tessdata.projectnaptha.com https://raw.githubusercontent.com https://esm.sh https://aistudiocdn.com https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com https://*.googlesyndication.com https://*.doubleclick.net https://*.adtrafficquality.google https://*.googleadservices.com https://adservice.google.com https://fundingchoicesmessages.google.com https://translate.googleapis.com https://script.google.com https://script.googleusercontent.com https://*.googleapis.com https://*.gstatic.com wss://*.firebaseio.com",
    "worker-src 'self' blob: https://cdnjs.cloudflare.com https://unpkg.com https://cdn.jsdelivr.net",
    "child-src 'self' blob: https://googleads.g.doubleclick.net https://tpc.googlesyndication.com https://ep2.adtrafficquality.google https://fundingchoicesmessages.google.com",
    "frame-src 'self' blob: https://googleads.g.doubleclick.net https://*.safeframe.googlesyndication.com https://tpc.googlesyndication.com https://www.google.com https://ep2.adtrafficquality.google https://accounts.google.com https://fundingchoicesmessages.google.com https://*.blogger.com https://*.blogspot.com",
    "frame-ancestors 'self' https://aistudio.google.com https://*.google.com https://*.blogger.com https://*.blogspot.com",
  ];

  app.use((req: Request, res: Response, next) => {
    const forwardedProto = (req.headers['x-forwarded-proto'] as string)?.split(',')[0]?.trim().toLowerCase();
    const hostHeader = (req.headers['x-forwarded-host'] as string)?.split(',')[0]?.trim() || req.get('host') || '';
    const isLocalOrPreviewHost =
      /^(localhost|127\.\d+\.\d+\.\d+|0\.0\.0\.0|\[::1\]|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?$/i.test(hostHeader) ||
      /\.run\.app$/i.test(hostHeader.split(':')[0]);

    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');

    if (
      isProduction &&
      forwardedProto === 'http' &&
      !isLocalOrPreviewHost &&
      hostHeader &&
      (req.method === 'GET' || req.method === 'HEAD')
    ) {
      res.redirect(301, `https://${hostHeader}${req.originalUrl}`);
      return;
    }

    const isHttps = req.secure || forwardedProto === 'https';
    const cspPolicy = isHttps
      ? [...baseCspDirectives, 'upgrade-insecure-requests'].join('; ')
      : baseCspDirectives.join('; ');

    res.setHeader('Content-Security-Policy', cspPolicy);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    next();
  });

  const getRequestOrigin = (req: Request): string => {
    const proto = (req.headers['x-forwarded-proto'] as string)?.split(',')[0]?.trim() || req.protocol || 'http';
    const host = (req.headers['x-forwarded-host'] as string)?.split(',')[0]?.trim() || req.get('host') || `localhost:${PORT}`;
    return `${proto}://${host}`;
  };

  app.get('/sitemap.xml', (req: Request, res: Response) => {
    const rawOrigin = typeof req.query?.origin === 'string' ? req.query.origin.trim() : '';
    const customOrigin = /^https?:\/\/[a-z0-9.-]+(:\d{1,5})?$/i.test(rawOrigin) ? rawOrigin : '';
    const origin = customOrigin || getRequestOrigin(req);
    const xml = generateXmlSitemap(origin);
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.status(200).send(xml);
  });

  app.get('/robots.txt', (req: Request, res: Response) => {
    const origin = getRequestOrigin(req);
    const robots = [
      'User-agent: *',
      'Allow: /',
      'Disallow: /api/',
      'Disallow: /blogger-download',
      `Sitemap: ${origin}/sitemap.xml`,
      '',
    ].join('\n');
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.status(200).send(robots);
  });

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

  const findBloggerHtmlTarget = () => {
    const preferredDist = [
      path.join(__dirname, 'dist', 'toolazon-blogger.html'),
      path.join(__dirname, 'dist', 'toolazon-standalone.html'),
    ];
    for (const candidate of preferredDist) {
      try {
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
          return candidate;
        }
      } catch {
        // Ignore stat error
      }
    }
    return pickNewestFile([
      path.join(__dirname, 'public', 'toolazon-blogger.html'),
      path.join(__dirname, 'toolazon-blogger.html'),
      path.join(__dirname, 'public', 'toolazon-standalone.html'),
      path.join(__dirname, 'toolazon-standalone.html'),
    ]);
  };

  const sendBloggerHtmlDownload = (res: Response, asAttachment: boolean) => {
    const target = findBloggerHtmlTarget();
    if (!target) {
      res.status(404).json({ error: 'Blogger HTML file not found. Run build first.' });
      return;
    }
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (asAttachment) {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.download(target, 'toolazon-blogger.html', (err) => {
        if (err && !res.headersSent) {
          res.status(500).json({ error: 'Failed to stream toolazon-blogger.html' });
        }
      });
      return;
    }
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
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
    .card { max-width: 540px; width: 100%; background: #1e293b; border: 1px solid #334155; border-radius: 16px; padding: 28px; box-shadow: 0 20px 50px rgba(0,0,0,0.4); }
    h1 { font-size: 20px; margin: 0 0 8px; }
    p { font-size: 14px; color: #cbd5e1; line-height: 1.5; margin: 0 0 18px; }
    .meta { font-size: 12px; color: #94a3b8; background: #0f172a; border: 1px solid #334155; border-radius: 10px; padding: 12px; margin-bottom: 18px; line-height: 1.6; }
    .btns { display: flex; gap: 10px; flex-wrap: wrap; }
    button, a.btn { cursor: pointer; border: 0; border-radius: 10px; padding: 12px 18px; font-size: 14px; font-weight: 600; transition: opacity .15s; text-decoration: none; display: inline-flex; align-items: center; justify-content: center; }
    button:hover, a.btn:hover { opacity: .92; }
    .primary { background: #7c3aed; color: #fff; flex: 1; min-width: 210px; }
    .secondary { background: #334155; color: #f8fafc; }
    #status { margin-top: 14px; font-size: 13px; color: #cbd5e1; min-height: 18px; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Toolazon Blogger Standalone HTML</h1>
    <p>Your standalone <code>toolazon-blogger.html</code> bundle (with AdSense <code>ca-pub-1735499213598296</code>) is ready.</p>
    <div class="meta">
      <div><strong>File:</strong> toolazon-blogger.html</div>
      <div><strong>Size:</strong> ${sizeKb} KB</div>
      <div><strong>Built:</strong> ${escapeHtml(updatedAt)}</div>
    </div>
    <div class="btns">
      <a class="btn primary" id="directBtn" href="/api/download-blogger-html" download="toolazon-blogger.html">Download toolazon-blogger.html</a>
      <button type="button" class="secondary" id="copyBtn">Copy HTML</button>
      <button type="button" class="secondary" id="txtBtn">Download .txt</button>
      <button type="button" class="secondary" id="viewBtn">View HTML Code</button>
    </div>
    <div id="status">Click "Download toolazon-blogger.html" to save the file.</div>
    <div id="codeWrap" style="display:none;margin-top:14px;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
        <span style="font-size:12px;color:#cbd5e1;font-weight:600;">Select &amp; copy full HTML:</span>
        <button type="button" class="secondary" id="selectAllBtn" style="padding:6px 12px;font-size:12px;">Select All</button>
      </div>
      <textarea id="codeBox" readonly style="width:100%;height:220px;box-sizing:border-box;background:#0f172a;color:#cbd5e1;border:1px solid #334155;border-radius:10px;padding:10px;font-family:monospace;font-size:11px;"></textarea>
    </div>
  </div>
  <script>
    const statusEl = document.getElementById('status');
    const codeWrap = document.getElementById('codeWrap');
    const codeBox = document.getElementById('codeBox');
    let cachedHtml = null;
    async function loadHtml() {
      if (cachedHtml) return cachedHtml;
      const res = await fetch('/api/download-blogger-html?t=' + Date.now(), { credentials: 'include', cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const text = await res.text();
      if (text.includes('__SECURE-aistudio_auth_flow')) {
        throw new Error('Preview session expired. Open this page from inside the app preview footer ("Download Blogger HTML").');
      }
      cachedHtml = text;
      return text;
    }
    async function showCodeBox() {
      const text = await loadHtml();
      codeBox.value = text;
      codeWrap.style.display = 'block';
      codeBox.focus();
      codeBox.select();
      return text;
    }
    document.getElementById('viewBtn').addEventListener('click', async () => {
      if (codeWrap.style.display === 'block') {
        codeWrap.style.display = 'none';
        return;
      }
      statusEl.style.color = '#cbd5e1';
      statusEl.textContent = 'Loading HTML code...';
      try {
        const text = await showCodeBox();
        statusEl.style.color = '#34d399';
        statusEl.textContent = 'Loaded ' + (text.length / 1024).toFixed(1) + ' KB. Press Ctrl+C / Cmd+C to copy.';
      } catch (err) {
        statusEl.style.color = '#f87171';
        statusEl.textContent = err && err.message ? err.message : String(err);
      }
    });
    document.getElementById('selectAllBtn').addEventListener('click', () => {
      codeBox.focus();
      codeBox.select();
      codeBox.setSelectionRange(0, codeBox.value.length);
    });
    document.getElementById('copyBtn').addEventListener('click', async () => {
      statusEl.style.color = '#cbd5e1';
      statusEl.textContent = 'Copying HTML...';
      try {
        const text = await loadHtml();
        let copied = false;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          try {
            await navigator.clipboard.writeText(text);
            copied = true;
          } catch (e) {
            copied = false;
          }
        }
        if (!copied) {
          const ta = document.createElement('textarea');
          ta.value = text;
          ta.setAttribute('readonly', '');
          ta.style.position = 'fixed';
          ta.style.top = '0';
          ta.style.left = '0';
          ta.style.width = '1px';
          ta.style.height = '1px';
          ta.style.opacity = '0.01';
          document.body.appendChild(ta);
          ta.focus();
          ta.select();
          ta.setSelectionRange(0, text.length);
          try {
            copied = document.execCommand('copy');
          } catch (e) {
            copied = false;
          }
          ta.remove();
        }
        if (copied) {
          statusEl.style.color = '#34d399';
          statusEl.textContent = 'Copied full HTML (' + (text.length / 1024).toFixed(1) + ' KB) to clipboard!';
        } else {
          await showCodeBox();
          statusEl.style.color = '#fbbf24';
          statusEl.textContent = 'Clipboard blocked — click "Select All" below and press Ctrl+C / Cmd+C.';
        }
      } catch (err) {
        statusEl.style.color = '#f87171';
        statusEl.textContent = 'Copy failed: ' + (err && err.message ? err.message : err);
      }
    });
    document.getElementById('txtBtn').addEventListener('click', async () => {
      statusEl.style.color = '#cbd5e1';
      statusEl.textContent = 'Preparing .txt download...';
      try {
        const text = await loadHtml();
        const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'toolazon-blogger-html.txt';
        document.body.appendChild(a);
        a.click();
        setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 1000);
        statusEl.style.color = '#34d399';
        statusEl.textContent = 'Downloaded toolazon-blogger-html.txt!';
      } catch (err) {
        statusEl.style.color = '#f87171';
        statusEl.textContent = 'Download failed: ' + (err && err.message ? err.message : err);
      }
    });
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

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });
      const systemInstruction = `You are a helpful assistant for the Toolazon PDF tools website.
          Your goal is to help users find the right PDF tool for their needs or explain how to use specific PDF features.
          Be concise, friendly, and guide them to the specific tools mentioned in the context if possible.
          The available tools categories are: Merge, Split, Edit & Sign, Compress, Security, Convert.
          If a user asks how to do something, explain the steps briefly and mention which tool to use.`;

      let response;
      try {
        response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: message,
          config: { systemInstruction },
        });
      } catch (primaryErr: any) {
        const st = Number(primaryErr?.status || primaryErr?.code || 0);
        const msg = String(primaryErr?.message || primaryErr || '');
        if (st === 429 || st === 503 || /RESOURCE_EXHAUSTED|UNAVAILABLE/i.test(msg)) {
          response = await ai.models.generateContent({
            model: 'gemini-3.1-flash-lite',
            contents: message,
            config: { systemInstruction },
          });
        } else {
          throw primaryErr;
        }
      }

      res.json({ text: response.text || "I'm sorry, I couldn't generate a response." });
    } catch (error: any) {
      const status = Number(error?.status || error?.code || 0);
      if (status === 429 || status === 503) {
        console.warn(`Gemini Chat API transient limit (${status})`);
        res.status(status).json({
          error:
            status === 429
              ? 'Free tier quota limit reached (429). Please check Settings > Secrets to use a billing-enabled key.'
              : 'Service is experiencing high demand (503). Please try again shortly.',
        });
        return;
      }
      console.error('Gemini API Error:', error?.message || error);
      res.status(500).json({
        error: 'I encountered an error while processing your request. Please try again later.',
      });
    }
  });

  app.post('/api/image-to-text', async (req: Request, res: Response) => {
    try {
      const apiKey = (process.env.GEMINI_API_KEY || process.env.API_KEY || '').trim();
      if (!apiKey) {
        res.status(503).json({
          code: 'MISSING_API_KEY',
          error: 'Gemini API key is not configured on the server. Please check Settings > Secrets.',
        });
        return;
      }

      const rawBase64 = typeof req.body?.imageBase64 === 'string' ? req.body.imageBase64.trim() : '';
      const rawMime = typeof req.body?.mimeType === 'string' ? req.body.mimeType.trim().toLowerCase() : 'image/png';
      const action =
        req.body?.action === 'detect'
          ? 'detect'
          : req.body?.action === 'analyze'
            ? 'analyze'
            : 'extract';
      const languageHint =
        typeof req.body?.languageHint === 'string' ? req.body.languageHint.trim().slice(0, 64) : 'auto';

      const base64Data = rawBase64.replace(/^data:[^;]+;base64,/i, '').replace(/\s+/g, '');
      if (!base64Data || base64Data.length > 20 * 1024 * 1024) {
        res.status(400).json({
          code: 'INVALID_IMAGE',
          error: 'Please provide a valid image payload under 15 MB.',
        });
        return;
      }

      const allowedMimes = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif']);
      const normalizedMime = rawMime === 'image/jpg' ? 'image/jpeg' : allowedMimes.has(rawMime) ? rawMime : 'image/png';

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const imagePart = {
        inlineData: {
          mimeType: normalizedMime,
          data: base64Data,
        },
      };

      const generateWithModelFallback = async (
        buildParams: (model: 'gemini-4-hydrogen' | 'gemini-3.1-flash-lite') => Parameters<typeof ai.models.generateContent>[0]
      ) => {
        const callWithRetry = async (model: 'gemini-4-hydrogen' | 'gemini-3.1-flash-lite') => {
          let lastErr: unknown;
          for (let attempt = 0; attempt < 2; attempt++) {
            try {
              return { resp: await ai.models.generateContent(buildParams(model)), model };
            } catch (err: any) {
              lastErr = err;
              const status = Number(err?.status || err?.code || 0);
              const msg = String(err?.message || err || '');
              if (status === 400 || status === 401 || status === 403 || status === 404 || status === 429 || /RESOURCE_EXHAUSTED/i.test(msg)) {
                throw err;
              }
              if (attempt < 1) {
                await new Promise((r) => setTimeout(r, 450));
              }
            }
          }
          throw lastErr;
        };

        try {
          return await callWithRetry('gemini-4-hydrogen');
        } catch (err: any) {
          const status = Number(err?.status || err?.code || 0);
          const msg = String(err?.message || err || '');
          if (status === 429 || status === 503 || /RESOURCE_EXHAUSTED|UNAVAILABLE|high demand/i.test(msg)) {
            return await callWithRetry('gemini-3.1-flash-lite');
          }
          throw err;
        }
      };

      if (action === 'detect') {
        const { resp: detectResp, model: usedModel } = await generateWithModelFallback((model) => ({
          model,
          contents: {
            parts: [
              imagePart,
              {
                text:
                  'Inspect this image carefully. Does it contain ANY readable text, characters, numbers, words, printed documents, UI text, signage, labels, or handwriting? Set hasText=true if any readable text is present, or hasText=false if the image contains no text at all.',
              },
            ],
          },
          config: {
            systemInstruction:
              'You are a precision visual text detector. Reply strictly in JSON matching the schema. Only mark hasText=true when actual readable text characters exist in the image.',
            thinkingConfig: {
              thinkingLevel: model === 'gemini-4-hydrogen' ? ThinkingLevel.LOW : ThinkingLevel.MINIMAL,
            },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                hasText: {
                  type: Type.BOOLEAN,
                  description: 'True if the image contains readable text; false if there is no text.',
                },
                detectedLanguage: {
                  type: Type.STRING,
                  description: 'Primary language/script seen in the image, or "None" if no text.',
                },
                summary: {
                  type: Type.STRING,
                  description: 'Short 1-sentence note describing whether text is present.',
                },
              },
              required: ['hasText', 'detectedLanguage', 'summary'],
            },
          },
        }));

        const parsed = JSON.parse((detectResp.text ?? '{}').trim() || '{}');
        res.json({
          hasText: Boolean(parsed.hasText),
          detectedLanguage: typeof parsed.detectedLanguage === 'string' ? parsed.detectedLanguage : 'Auto',
          summary: typeof parsed.summary === 'string' ? parsed.summary : '',
          engine: usedModel,
        });
        return;
      }

      const langClause =
        languageHint && languageHint.toLowerCase() !== 'auto'
          ? ` Expected primary language hint: ${languageHint}.`
          : '';

      const { resp: extractResp, model: usedExtractModel } = await generateWithModelFallback((model) => ({
        model,
        contents: {
          parts: [
            imagePart,
            {
              text: `Step 1: Inspect the image strictly to verify whether it contains ANY readable printed text, UI labels, signage, numbers, or handwriting. If it contains NO text at all, set hasText=false, text="", detectedLanguage="None". Step 2: Only if readable text exists, set hasText=true and transcribe ALL visible text verbatim.${langClause} Double-check every word, number, symbol, punctuation mark, email, URL, and line break so there are zero spelling mistakes or omitted characters.`,
            },
          ],
        },
        config: {
          systemInstruction:
            'You are a high-precision OCR inspection and transcription engine. First verify whether actual readable text exists—never guess or invent text on pure photos, landscapes, blank frames, or textures without lettering. When readable text exists, transcribe with 100% fidelity—preserve exact spelling, casing, numbers, punctuation, symbols, lists, and paragraph breaks in natural reading order with zero typos.',
          thinkingConfig: {
            thinkingLevel: model === 'gemini-4-hydrogen' ? ThinkingLevel.LOW : ThinkingLevel.MINIMAL,
          },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              hasText: {
                type: Type.BOOLEAN,
                description: 'True if readable text was found in the image, false otherwise.',
              },
              text: {
                type: Type.STRING,
                description: 'Exact verbatim extracted text preserving original line breaks and spelling, or empty string if hasText=false.',
              },
              detectedLanguage: {
                type: Type.STRING,
                description: 'Detected language(s) of the extracted text, or "None" if no text.',
              },
            },
            required: ['hasText', 'text', 'detectedLanguage'],
          },
        },
      }));

      const parsedExtract = JSON.parse((extractResp.text ?? '{}').trim() || '{}');
      const extracted = typeof parsedExtract.text === 'string' ? parsedExtract.text.trim() : '';
      const hasText = Boolean(parsedExtract.hasText) && extracted.length > 0;

      res.json({
        hasText,
        text: hasText ? extracted : '',
        detectedLanguage: hasText
          ? typeof parsedExtract.detectedLanguage === 'string'
            ? parsedExtract.detectedLanguage
            : 'Auto'
          : 'None',
        engine: usedExtractModel,
      });
    } catch (error: any) {
      const rawMsg = String(error?.message || error || 'Failed to analyze image.');
      const status = Number(error?.status || error?.code || 0);
      if (status === 403 || status === 400 || /PERMISSION_DENIED|API_KEY_INVALID/i.test(rawMsg)) {
        console.warn('Image-to-Text API key rejected:', status || rawMsg.slice(0, 120));
        res.status(status === 400 ? 400 : 403).json({
          code: 'API_KEY_ERROR',
          error: 'API key error detected. Please check or select your Gemini API key in the Settings > Secrets panel.',
        });
        return;
      }
      if (status === 429 || /RESOURCE_EXHAUSTED/i.test(rawMsg)) {
        console.warn('Image-to-Text quota exhausted (429) on free tier models.');
        res.status(429).json({
          code: 'QUOTA_EXCEEDED',
          error: 'Gemini Free Tier daily quota reached (429). Please select a billing-enabled API key in Settings > Secrets, or run Local Browser OCR below.',
        });
        return;
      }
      if (status === 404 || /NOT_FOUND/i.test(rawMsg)) {
        console.warn('Image-to-Text model not found (404):', rawMsg.slice(0, 140));
        res.status(404).json({
          code: 'MODEL_NOT_FOUND',
          error: 'Requested vision model was not found. Please verify model configuration.',
        });
        return;
      }
      if (status === 503 || /UNAVAILABLE|high demand/i.test(rawMsg)) {
        console.warn('Image-to-Text temporary high demand (503).');
        res.status(503).json({
          code: 'SERVICE_UNAVAILABLE',
          error: 'Vision service is experiencing temporary high demand (503). Please retry or run Local Browser OCR below.',
        });
        return;
      }
      console.error('Image-to-Text Gemini API Error:', rawMsg.slice(0, 220));
      res.status(500).json({
        code: 'UPSTREAM_ERROR',
        error: 'Unable to extract text right now. Please try again.',
      });
    }
  });

  const resolveRequestView = (req: Request) => {
    const qTool = typeof req.query?.tool === 'string' ? req.query.tool : null;
    const fromQuery = resolveViewFromSlug(qTool);
    if (fromQuery) return fromQuery;
    const fromPath = resolveViewFromSlug(req.path);
    return fromPath || 'home';
  };

  if (isProduction && fs.existsSync(path.join(__dirname, 'dist'))) {
    app.use(express.static(path.join(__dirname, 'dist'), { index: false }));
    app.get('/{*splat}', (req: Request, res: Response) => {
      const distIndex = path.join(__dirname, 'dist', 'index.html');
      try {
        const html = fs.readFileSync(distIndex, 'utf8');
        const view = resolveRequestView(req);
        const enriched = applySeoToHtmlTemplate(html, view, getRequestOrigin(req));
        res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').send(enriched);
      } catch {
        res.sendFile(distIndex);
      }
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false, allowedHosts: true },
      appType: 'spa',
    });

    app.use(async (req, res, next) => {
      const reqPath = req.path || '/';
      const accept = String(req.headers.accept || '');
      const hasFileExt = /\.[a-z0-9]{1,12}$/i.test(reqPath);
      const isInternalVite =
        reqPath.startsWith('/@') ||
        reqPath.startsWith('/api/') ||
        reqPath.startsWith('/node_modules/') ||
        reqPath.startsWith('/components/') ||
        reqPath.startsWith('/contexts/') ||
        reqPath.startsWith('/utils/') ||
        reqPath.startsWith('/services/') ||
        reqPath === '/blogger-download';

      const wantsHtml = !accept || accept.includes('text/html') || accept.includes('*/*');
      if (req.method === 'GET' && !hasFileExt && !isInternalVite && wantsHtml) {
        try {
          const template = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
          const transformed = await vite.transformIndexHtml(req.originalUrl, template);
          const view = resolveRequestView(req);
          const enriched = applySeoToHtmlTemplate(transformed, view, getRequestOrigin(req));
          res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').end(enriched);
          return;
        } catch (err) {
          vite.ssrFixStacktrace(err as Error);
          next(err);
          return;
        }
      }
      next();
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
