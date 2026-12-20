export type DesktopPlatformId = 'windows' | 'macos' | 'linux';

export interface DesktopDownloadItem {
  id: DesktopPlatformId;
  name: string;
  fileLabel: string;
  req: string;
  url: string;
}

const GH_RUN = 'https://github.com/shahzaadbutt786/TOOLAZON---PDF-Tools/actions/runs/50608831256/artifacts/';

export const DESKTOP_APP_VERSION = '1.0.0';

// Update these URLs here whenever you publish a new desktop build or GitHub Release.
export const DESKTOP_DOWNLOADS: DesktopDownloadItem[] = [
  {
    id: 'windows',
    name: 'Windows',
    fileLabel: `Setup .exe · v${DESKTOP_APP_VERSION}`,
    req: 'Windows 10 / 11 (x64)',
    url: `${GH_RUN}17359481113`,
  },
  {
    id: 'macos',
    name: 'macOS',
    fileLabel: `DMG · v${DESKTOP_APP_VERSION}`,
    req: 'Apple Silicon & Intel',
    url: `${GH_RUN}17359261810`,
  },
  {
    id: 'linux',
    name: 'Ubuntu / Linux',
    fileLabel: `AppImage & .deb · v${DESKTOP_APP_VERSION}`,
    req: 'Ubuntu / Debian (x64)',
    url: `${GH_RUN}17358459945`,
  },
];
