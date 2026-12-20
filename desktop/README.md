# Toolazon Desktop Installer (Electron)

This folder packages **Toolazon PDF Tools** as a real installable desktop app (`.exe` setup wizard for Windows, `.dmg` for macOS, and `.AppImage` / `.deb` for Linux) with local offline PDF libraries bundled inside.

## Option A — Build on Your Computer

1. Make sure **Node.js 20+** is installed.
2. From the project root folder, install web dependencies and build the app:
   ```bash
   npm install
   npx vite build
   ```
3. Move into `desktop/`, install Electron dependencies, and build your installer:
   ```bash
   cd desktop
   npm install
   npm run dist:win     # Windows Setup (.exe)
   # or:
   npm run dist:mac     # macOS (.dmg)
   npm run dist:linux   # Linux (.AppImage & .deb)
   ```
4. Find the finished installer inside `desktop/release/` (for example `Toolazon-Setup-1.0.0.exe`).

## Option B — Build Automatically on GitHub (No Local Setup)

1. Push this repository to GitHub.
2. Open **Actions → Build Desktop Installers → Run workflow**.
3. Download the generated **Windows `.exe`**, **macOS `.dmg`**, and **Linux `.AppImage` / `.deb`** installers from the workflow artifacts.

## What's Included

- **Offline-ready PDF engine**: `pdf.js` (+ local worker), `pdf-lib`, `jszip`, `xlsx`, `jspdf`, `jspdf-autotable`, `html2canvas`, and `tesseract.js` are copied from `node_modules/` into the installer.
- **Standalone window**: Runs via an internal `127.0.0.1` server (no browser address bar, no port conflicts, single-instance lock, clean ad-free view).
- **Icons included**: Multi-resolution Windows `build/icon.ico` (16–256px) and `build/icon.png` (512px).
- **Note on online features**: Local PDF tools work offline. Features requiring external servers (cloud AI OCR or the contact email API) need an internet connection or a hosted backend URL.
