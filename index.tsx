import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';

if (typeof window !== 'undefined' && (window as any).tailwind) {
  (window as any).tailwind.config = {
    darkMode: 'class',
    theme: {
      extend: {
        colors: {
          brand: {
            50: 'var(--brand-50, #faf5ff)',
            100: 'var(--brand-100, #f3e8ff)',
            200: 'var(--brand-200, #e9d5ff)',
            300: 'var(--brand-300, #d8b4fe)',
            400: 'var(--brand-400, #c084fc)',
            500: 'var(--brand-500, #9333ea)',
            600: 'var(--brand-600, #7e22ce)',
            700: 'var(--brand-700, #6b21a8)',
            800: 'var(--brand-800, #581c87)',
            900: 'var(--brand-900, #3b0764)',
            950: 'var(--brand-950, #2e1065)',
          },
        },
      },
    },
  };
}

let isMounted = false;

const initApp = () => {
  if (isMounted) return;
  const rootElement = document.getElementById('root');
  if (!rootElement) {
    // Retry in 50ms if DOM element is not yet attached
    setTimeout(initApp, 50);
    return;
  }
  isMounted = true;
  try {
    const root = createRoot(rootElement);
    root.render(
      <React.StrictMode>
        <App />
      </React.StrictMode>
    );
  } catch (err: any) {
    console.error("Failed to render Toolazon React application:", err);
    rootElement.innerHTML = `
      <div style="padding:24px; text-align:center; font-family:sans-serif; color:#dc2626;">
        <h3 style="font-size:18px; font-weight:bold; margin-bottom:8px;">Application Launch Error</h3>
        <p style="font-size:14px; color:#4b5563;">${err && err.message ? err.message : String(err)}</p>
      </div>
    `;
  }
};

// Listen for DOM readiness or mount immediately if already interactive/complete
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp);
}
// Also trigger mount immediately if root is already parsed
initApp();