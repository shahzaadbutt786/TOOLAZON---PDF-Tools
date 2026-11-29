import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

export interface CookieConsentPreferences {
  version: number;
  essential: true;
  analytics: boolean;
  advertising: boolean;
  updatedAt: string;
}

interface CookieConsentContextValue {
  consent: CookieConsentPreferences | null;
  hasResponded: boolean;
  gpcEnabled: boolean;
  preferencesOpen: boolean;
  acceptAll: () => void;
  rejectNonEssential: () => void;
  savePreferences: (prefs: { analytics: boolean; advertising: boolean }) => void;
  openPreferences: () => void;
  closePreferences: () => void;
  resetConsent: () => void;
}

export const COOKIE_CONSENT_STORAGE_KEY = 'toolazon_cookie_consent_v1';
const COOKIE_CONSENT_COOKIE_NAME = 'toolazon_consent';
const CONSENT_SCHEMA_VERSION = 1;

const CookieConsentContext = createContext<CookieConsentContextValue | undefined>(undefined);

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    adsbygoogle?: unknown[] & { requestNonPersonalizedAds?: 0 | 1 };
    __toolazonConsent?: CookieConsentPreferences;
  }
}

function detectGlobalPrivacyControl(): boolean {
  try {
    const nav = window.navigator as Navigator & { globalPrivacyControl?: boolean };
    return Boolean(nav && nav.globalPrivacyControl === true);
  } catch {
    return false;
  }
}

function readStoredConsent(): CookieConsentPreferences | null {
  try {
    const raw = window.localStorage?.getItem(COOKIE_CONSENT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CookieConsentPreferences>;
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      typeof parsed.analytics === 'boolean' &&
      typeof parsed.advertising === 'boolean'
    ) {
      return {
        version: Number(parsed.version) || CONSENT_SCHEMA_VERSION,
        essential: true,
        analytics: parsed.analytics,
        advertising: parsed.advertising,
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
      };
    }
  } catch {
    // Ignore storage read errors in restricted contexts
  }
  return null;
}

function persistConsent(prefs: CookieConsentPreferences): void {
  try {
    window.localStorage?.setItem(COOKIE_CONSENT_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage write errors on opaque origins
  }
  try {
    if (typeof document !== 'undefined' && window.location?.protocol !== 'file:') {
      const value = encodeURIComponent(
        `v=${prefs.version}&a=${prefs.analytics ? 1 : 0}&ad=${prefs.advertising ? 1 : 0}`
      );
      const secureFlag = window.location?.protocol === 'https:' ? '; Secure' : '';
      document.cookie = `${COOKIE_CONSENT_COOKIE_NAME}=${value}; path=/; max-age=31536000; SameSite=Lax${secureFlag}`;
    }
  } catch {
    // Ignore cookie errors in sandboxed iframes
  }
}

function clearPersistedConsent(): void {
  try {
    window.localStorage?.removeItem(COOKIE_CONSENT_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
  try {
    if (typeof document !== 'undefined' && window.location?.protocol !== 'file:') {
      document.cookie = `${COOKIE_CONSENT_COOKIE_NAME}=; path=/; max-age=0; SameSite=Lax`;
    }
  } catch {
    // Ignore cookie errors
  }
}

export function syncGoogleConsentMode(prefs: {
  analytics: boolean;
  advertising: boolean;
}): void {
  if (typeof window === 'undefined') return;
  try {
    window.dataLayer = window.dataLayer || [];
    if (typeof window.gtag !== 'function') {
      window.gtag = (...args: unknown[]) => {
        window.dataLayer?.push(args);
      };
    }

    const adStatus = prefs.advertising ? 'granted' : 'denied';
    const analyticsStatus = prefs.analytics ? 'granted' : 'denied';

    window.gtag('consent', 'update', {
      ad_storage: adStatus,
      ad_user_data: adStatus,
      ad_personalization: adStatus,
      analytics_storage: analyticsStatus,
      functionality_storage: 'granted',
      personalization_storage: 'granted',
      security_storage: 'granted',
    });

    window.gtag('set', 'ads_data_redaction', !prefs.advertising);

    const ads = (window.adsbygoogle = window.adsbygoogle || []);
    ads.requestNonPersonalizedAds = prefs.advertising ? 0 : 1;
  } catch {
    // Never let third-party ad consent hooks interrupt PDF tools
  }
}

export const CookieConsentProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [gpcEnabled] = useState<boolean>(() => detectGlobalPrivacyControl());
  const [consent, setConsent] = useState<CookieConsentPreferences | null>(() => readStoredConsent());
  const [preferencesOpen, setPreferencesOpen] = useState(false);

  useEffect(() => {
    const active = consent || {
      version: CONSENT_SCHEMA_VERSION,
      essential: true as const,
      analytics: false,
      advertising: false,
      updatedAt: new Date().toISOString(),
    };
    window.__toolazonConsent = active;
    syncGoogleConsentMode(active);
    window.dispatchEvent(
      new CustomEvent('toolazon:cookie-consent-updated', { detail: active })
    );
  }, [consent]);

  const commitPreferences = useCallback(
    (analytics: boolean, advertising: boolean) => {
      const next: CookieConsentPreferences = {
        version: CONSENT_SCHEMA_VERSION,
        essential: true,
        analytics,
        advertising,
        updatedAt: new Date().toISOString(),
      };
      persistConsent(next);
      setConsent(next);
      setPreferencesOpen(false);
    },
    []
  );

  const acceptAll = useCallback(() => {
    commitPreferences(true, true);
  }, [commitPreferences]);

  const rejectNonEssential = useCallback(() => {
    commitPreferences(false, false);
  }, [commitPreferences]);

  const savePreferences = useCallback(
    (prefs: { analytics: boolean; advertising: boolean }) => {
      commitPreferences(Boolean(prefs.analytics), Boolean(prefs.advertising));
    },
    [commitPreferences]
  );

  const openPreferences = useCallback(() => {
    setPreferencesOpen(true);
  }, []);

  const closePreferences = useCallback(() => {
    setPreferencesOpen(false);
  }, []);

  const resetConsent = useCallback(() => {
    clearPersistedConsent();
    setConsent(null);
    setPreferencesOpen(false);
  }, []);

  return (
    <CookieConsentContext.Provider
      value={{
        consent,
        hasResponded: consent !== null,
        gpcEnabled,
        preferencesOpen,
        acceptAll,
        rejectNonEssential,
        savePreferences,
        openPreferences,
        closePreferences,
        resetConsent,
      }}
    >
      {children}
    </CookieConsentContext.Provider>
  );
};

export function useCookieConsent(): CookieConsentContextValue {
  const ctx = useContext(CookieConsentContext);
  if (!ctx) {
    throw new Error('useCookieConsent must be used within CookieConsentProvider');
  }
  return ctx;
}
