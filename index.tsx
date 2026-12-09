import React from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';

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