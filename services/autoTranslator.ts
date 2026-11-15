import { LanguageCode } from '../types';
import { TRANS_DICT, LANGUAGES } from '../translations';

const GOOGLE_LANG_MAP: Record<LanguageCode, string> = {
  en: 'en',
  es: 'es',
  ar: 'ar',
  id: 'id',
  de: 'de',
  fr: 'fr',
  it: 'it',
  pt: 'pt',
  ru: 'ru',
  ja: 'ja',
  ko: 'ko',
  zh: 'zh-CN',
  'zh-TW': 'zh-TW',
  nl: 'nl',
  pl: 'pl',
  tr: 'tr',
  ro: 'ro',
  vi: 'vi',
  th: 'th',
  sv: 'sv',
  no: 'no',
  fi: 'fi',
  da: 'da',
  hu: 'hu',
  cs: 'cs',
  sk: 'sk',
  bg: 'bg',
  hr: 'hr',
  sr: 'sr',
  uk: 'uk',
  el: 'el',
  he: 'he',
  ca: 'ca',
  hi: 'hi',
  bn: 'bn',
  ur: 'ur',
  fa: 'fa',
  pa: 'pa',
  mr: 'mr',
  te: 'te',
  ta: 'ta',
  gu: 'gu',
  ne: 'ne',
  ms: 'ms',
  tl: 'tl',
  sw: 'sw',
  af: 'af',
};

const RTL_LANGS = new Set<LanguageCode>(['ar', 'ur', 'fa', 'he']);

const STORAGE_PREFIX = 'toolazon_i18n_v1_';

const EXCLUDED_SELECTOR =
  'script, style, noscript, svg, canvas, code, pre, kbd, samp, [data-no-translate="true"], .notranslate, [contenteditable="true"]';

const TEXT_EXCLUDED_SELECTOR = `${EXCLUDED_SELECTOR}, textarea, input`;

const TRANSLATED_ATTRS = ['placeholder', 'title', 'aria-label'] as const;

const LANGUAGE_NAMES = new Set(LANGUAGES.map((l) => l.name.toLowerCase()));

const EXACT_SKIP = new Set([
  'toolazon',
  'pdf',
  'jpg',
  'jpeg',
  'png',
  'webp',
  'bmp',
  'gif',
  'tiff',
  'tif',
  'xls',
  'xlsx',
  'csv',
  'doc',
  'docx',
  'ppt',
  'pptx',
  'html',
  'htm',
  'txt',
  'zip',
  'xml',
  'ocr',
  'url',
  'urls',
  'dpi',
  'rgb',
  'cmyk',
  'a3',
  'a4',
  'a5',
  'a6',
  'b4',
  'b5',
  'px',
  'pt',
  'mm',
  'cm',
  'in',
  'kb',
  'mb',
  'gb',
  'ok',
  'pro',
  'free',
  'helvetica',
  'times roman',
  'times new roman',
  'courier',
  'courier new',
  'arial',
  'inter',
  'roboto',
  'georgia',
  'ctrl+z',
  'ctrl+y',
  'ctrl+f',
  'ifirmware hub',
  'invoice pro app',
  'deen academy',
  'onesoft shop',
  't',
]);

// Build reverse English -> target lookup from TRANS_DICT
const staticDictCache = new Map<LanguageCode, Map<string, string>>();
const targetValuesCache = new Map<LanguageCode, Set<string>>();

function getTargetValues(lang: LanguageCode): Set<string> {
  let set = targetValuesCache.get(lang);
  if (set) return set;

  set = new Set<string>();
  const enDict = TRANS_DICT.en;
  const targetDict = TRANS_DICT[lang];
  if (targetDict) {
    for (const key of Object.keys(enDict)) {
      const enVal = enDict[key];
      const trVal = targetDict[key];
      if (trVal && trVal !== enVal) {
        set.add(trVal);
      }
    }
  }
  targetValuesCache.set(lang, set);
  return set;
}

function getStaticMap(lang: LanguageCode): Map<string, string> {
  let map = staticDictCache.get(lang);
  if (map) return map;

  map = new Map<string, string>();
  const enDict = TRANS_DICT.en;
  const targetDict = TRANS_DICT[lang];
  if (targetDict) {
    for (const key of Object.keys(enDict)) {
      const enVal = enDict[key];
      const trVal = targetDict[key];
      if (enVal && trVal && trVal !== enVal) {
        map.set(enVal, trVal);
        map.set(enVal.toLowerCase(), trVal);
      }
    }
  }
  staticDictCache.set(lang, map);
  return map;
}

// Persistent & in-memory translation cache per language
const runtimeCache = new Map<LanguageCode, Map<string, string>>();
const loadedStorageLangs = new Set<LanguageCode>();
const inFlightTexts = new Map<LanguageCode, Set<string>>();
const failedCooldown = new Map<LanguageCode, Map<string, number>>();

function ensureCacheLoaded(lang: LanguageCode): Map<string, string> {
  let map = runtimeCache.get(lang);
  if (!map) {
    map = new Map<string, string>();
    runtimeCache.set(lang, map);
  }
  if (!loadedStorageLangs.has(lang)) {
    loadedStorageLangs.add(lang);
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${lang}`);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') {
            for (const [k, v] of Object.entries(parsed)) {
              if (typeof v === 'string' && v.length > 0) {
                map.set(k, v);
              }
            }
          }
        }
      }
    } catch {
      // Ignore storage read errors
    }
  }
  return map;
}

function persistCache(lang: LanguageCode) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const map = runtimeCache.get(lang);
    if (!map || map.size === 0) return;

    const entries = Array.from(map.entries());
    // Keep cache bounded so localStorage stays lean
    const sliced = entries.length > 2500 ? entries.slice(entries.length - 2500) : entries;
    const obj: Record<string, string> = {};
    for (const [k, v] of sliced) {
      obj[k] = v;
    }
    window.localStorage.setItem(`${STORAGE_PREFIX}${lang}`, JSON.stringify(obj));
  } catch {
    // Ignore quota/storage errors
  }
}

export function shouldSkipText(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (trimmed.length === 1 && !/\p{L}/u.test(trimmed)) return true;
  // Must contain at least one letter
  if (!/\p{L}/u.test(trimmed)) return true;

  const lower = trimmed.toLowerCase();
  if (EXACT_SKIP.has(lower)) return true;
  if (LANGUAGE_NAMES.has(lower)) return true;

  // Skip URLs, emails, hex colors, file names with extensions
  if (/^(https?:\/\/|www\.|mailto:|#[0-9a-f]{3,8}$)/i.test(trimmed)) return true;
  if (/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(trimmed)) return true;
  if (/\.(pdf|jpe?g|png|webp|bmp|gif|tiff?|xlsx?|csv|docx?|pptx?|html?|txt|zip|xml)$/i.test(trimmed)) return true;
  // Skip code-like identifiers such as "unique_name" or "font-bold"
  if (/^[a-z0-9]+(_[a-z0-9]+)+$/i.test(trimmed)) return true;

  return false;
}

function splitLeadTrail(raw: string): { lead: string; core: string; trail: string } {
  const wsMatch = raw.match(/^(\s*)(.*?)(\s*)$/s);
  const leadWs = wsMatch ? wsMatch[1] : '';
  let core = wsMatch ? wsMatch[2] : raw;
  const trailWs = wsMatch ? wsMatch[3] : '';

  let leadExtra = '';
  let trailExtra = '';

  // Strip unbalanced leading closing punctuations left by JSX interpolations, e.g. ") - Drag to reorder" or "):"
  const leadPunct = core.match(/^(\)+(?:\s*[-–—:|/,]\s*|\s+))/);
  if (leadPunct && !core.includes('(')) {
    leadExtra = leadPunct[1];
    core = core.slice(leadExtra.length);
  }

  // Strip trailing unbalanced opening paren left before JSX interpolation, e.g. "Selected Files (" or "Files ("
  const trailParen = core.match(/(\s*\()$/);
  if (trailParen && !core.includes(')')) {
    trailExtra = trailParen[1];
    core = core.slice(0, core.length - trailExtra.length);
  }

  return {
    lead: leadWs + leadExtra,
    core,
    trail: trailExtra + trailWs,
  };
}

export function lookupCachedTranslation(lang: LanguageCode, core: string): string | null {
  if (lang === 'en') return core;

  const staticMap = getStaticMap(lang);
  const exactStatic = staticMap.get(core) || staticMap.get(core.toLowerCase());
  if (exactStatic) return exactStatic;

  const cache = ensureCacheLoaded(lang);
  const exact = cache.get(core);
  if (exact) return exact;

  // Dynamic count patterns fallback for offline speed, e.g. "Page 1", "4 Sites"
  return null;
}

async function fetchSingleTranslation(lang: LanguageCode, text: string): Promise<string | null> {
  const tl = GOOGLE_LANG_MAP[lang] || lang;
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=${encodeURIComponent(
    tl
  )}&dt=t&q=${encodeURIComponent(text)}`;

  const res = await fetch(url);
  if (!res.ok) return null;
  const data = await res.json();
  if (!Array.isArray(data?.[0])) return null;
  const translated = data[0].map((seg: any) => (typeof seg?.[0] === 'string' ? seg[0] : '')).join('').trim();
  return translated || null;
}

async function fetchBatchTranslation(lang: LanguageCode, items: string[]): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  if (items.length === 0) return result;

  if (items.length === 1) {
    try {
      const tr = await fetchSingleTranslation(lang, items[0]);
      if (tr) result.set(items[0], tr);
    } catch {
      // ignore network error
    }
    return result;
  }

  const DELIM = '\n@@@\n';
  const tl = GOOGLE_LANG_MAP[lang] || lang;
  const joined = items.join(DELIM);

  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=${encodeURIComponent(
      tl
    )}&dt=t&q=${encodeURIComponent(joined)}`;
    const res = await fetch(url);
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data?.[0])) {
        const combined = data[0].map((seg: any) => (typeof seg?.[0] === 'string' ? seg[0] : '')).join('');
        const parts = combined.split(/\s*@\s*@\s*@\s*/);
        if (parts.length === items.length) {
          for (let i = 0; i < items.length; i++) {
            const val = parts[i].trim();
            if (val) result.set(items[i], val);
          }
          return result;
        }
      }
    }
  } catch {
    // Fallback below
  }

  // Safe individual fallback when batch delimiter count doesn't match 1:1
  const CONCURRENCY = 5;
  for (let i = 0; i < items.length; i += CONCURRENCY) {
    const slice = items.slice(i, i + CONCURRENCY);
    const settled = await Promise.all(
      slice.map(async (item) => {
        try {
          const tr = await fetchSingleTranslation(lang, item);
          return { item, tr };
        } catch {
          return { item, tr: null };
        }
      })
    );
    for (const { item, tr } of settled) {
      if (tr) result.set(item, tr);
    }
  }

  return result;
}

interface TextState {
  enRaw: string;
  enCore: string;
  lead: string;
  trail: string;
  outRaw: string;
}

interface AttrState {
  enRaw: string;
  enCore: string;
  lead: string;
  trail: string;
  outRaw: string;
}

export class DomTranslator {
  private currentLang: LanguageCode = 'en';
  private textStates = new WeakMap<Text, TextState>();
  private attrStates = new WeakMap<Element, Record<string, AttrState>>();
  private observer: MutationObserver | null = null;
  private isApplying = false;
  private pendingApply = false;
  private pendingFetchQueue = new Set<string>();
  private fetchTimer: number | null = null;
  private activeRequests = 0;

  public start(initialLang: LanguageCode) {
    this.currentLang = initialLang;
    if (typeof document === 'undefined' || !document.body) return;

    this.ensureObserver();
    this.applyLanguage(initialLang);
  }

  public stop() {
    if (this.observer) {
      this.observer.disconnect();
      this.observer = null;
    }
    if (this.fetchTimer !== null) {
      window.clearTimeout(this.fetchTimer);
      this.fetchTimer = null;
    }
  }

  public setLanguage(lang: LanguageCode) {
    this.currentLang = lang;
    this.pendingFetchQueue.clear();
    if (this.fetchTimer !== null) {
      window.clearTimeout(this.fetchTimer);
      this.fetchTimer = null;
    }
    this.applyLanguage(lang);
  }

  private ensureObserver() {
    if (this.observer || typeof document === 'undefined' || !document.body) return;

    this.observer = new MutationObserver((mutations) => {
      if (this.isApplying) return;

      let needsScan = false;

      for (const m of mutations) {
        if (m.type === 'characterData') {
          const tNode = m.target as Text;
          const prev = this.textStates.get(tNode);
          const now = tNode.nodeValue ?? '';
          if (!prev || now !== prev.outRaw) {
            needsScan = true;
            break;
          }
        } else if (m.type === 'attributes') {
          const el = m.target as Element;
          const attrName = m.attributeName;
          if (attrName) {
            const attrs = this.attrStates.get(el);
            const prev = attrs?.[attrName];
            const now = el.getAttribute(attrName) ?? '';
            if (!prev || now !== prev.outRaw) {
              needsScan = true;
              break;
            }
          }
        } else if (m.type === 'childList' && m.addedNodes.length > 0) {
          needsScan = true;
          break;
        }
      }

      if (needsScan && !this.pendingApply) {
        this.pendingApply = true;
        queueMicrotask(() => {
          this.pendingApply = false;
          this.applyLanguage(this.currentLang);
        });
      }
    });

    this.observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: [...TRANSLATED_ATTRS],
    });
  }

  private isTextNodeExcluded(node: Text): boolean {
    const parent = node.parentElement;
    if (!parent) return true;
    return Boolean(parent.closest(TEXT_EXCLUDED_SELECTOR));
  }

  private isElementAttrsExcluded(el: Element): boolean {
    return Boolean(el.closest(EXCLUDED_SELECTOR));
  }

  private applyLanguage(lang: LanguageCode) {
    if (typeof document === 'undefined' || !document.body) return;

    // Update <html lang> and RTL direction cleanly
    document.documentElement.lang = lang;
    document.documentElement.dir = RTL_LANGS.has(lang) ? 'rtl' : 'ltr';

    this.isApplying = true;
    try {
      const walker = document.createTreeWalker(
        document.body,
        NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT
      );

      let node: Node | null = walker.currentNode;
      while (node) {
        if (node.nodeType === Node.TEXT_NODE) {
          this.processTextNode(node as Text, lang);
        } else if (node.nodeType === Node.ELEMENT_NODE) {
          this.processElementAttrs(node as Element, lang);
        }
        node = walker.nextNode();
      }
    } finally {
      this.isApplying = false;
    }

    if (lang !== 'en' && this.pendingFetchQueue.size > 0) {
      this.scheduleBatchFetch(lang);
    }
  }

  private processTextNode(tNode: Text, lang: LanguageCode) {
    if (this.isTextNodeExcluded(tNode)) return;

    const currentVal = tNode.nodeValue ?? '';
    let state = this.textStates.get(tNode);

    if (!state) {
      const parts = splitLeadTrail(currentVal);
      if (shouldSkipText(parts.core)) return;
      state = {
        enRaw: currentVal,
        enCore: parts.core,
        lead: parts.lead,
        trail: parts.trail,
        outRaw: currentVal,
      };
      this.textStates.set(tNode, state);
    } else if (currentVal !== state.outRaw) {
      // React updated the Text node with fresh source text
      const parts = splitLeadTrail(currentVal);
      if (shouldSkipText(parts.core)) {
        this.textStates.delete(tNode);
        return;
      }
      state.enRaw = currentVal;
      state.enCore = parts.core;
      state.lead = parts.lead;
      state.trail = parts.trail;
      state.outRaw = currentVal;
    }

    if (lang === 'en') {
      if (currentVal !== state.enRaw) {
        tNode.nodeValue = state.enRaw;
        state.outRaw = state.enRaw;
      }
      return;
    }

    if (getTargetValues(lang).has(state.enCore)) {
      state.outRaw = currentVal;
      return;
    }

    const translated = lookupCachedTranslation(lang, state.enCore);
    if (translated) {
      const targetRaw = `${state.lead}${translated}${state.trail}`;
      if (currentVal !== targetRaw) {
        tNode.nodeValue = targetRaw;
      }
      state.outRaw = targetRaw;
    } else {
      // Restore English source cleanly if switching directly between two non-English languages
      if (currentVal !== state.enRaw) {
        tNode.nodeValue = state.enRaw;
        state.outRaw = state.enRaw;
      }
      this.enqueueFetch(lang, state.enCore);
    }
  }

  private processElementAttrs(el: Element, lang: LanguageCode) {
    if (this.isElementAttrsExcluded(el)) return;

    let attrs = this.attrStates.get(el);

    for (const attrName of TRANSLATED_ATTRS) {
      const currentVal = el.getAttribute(attrName);
      if (currentVal === null) continue;

      let state = attrs?.[attrName];
      if (!state) {
        const parts = splitLeadTrail(currentVal);
        if (shouldSkipText(parts.core)) continue;
        if (!attrs) {
          attrs = {};
          this.attrStates.set(el, attrs);
        }
        state = {
          enRaw: currentVal,
          enCore: parts.core,
          lead: parts.lead,
          trail: parts.trail,
          outRaw: currentVal,
        };
        attrs[attrName] = state;
      } else if (currentVal !== state.outRaw) {
        const parts = splitLeadTrail(currentVal);
        if (shouldSkipText(parts.core)) {
          delete attrs![attrName];
          continue;
        }
        state.enRaw = currentVal;
        state.enCore = parts.core;
        state.lead = parts.lead;
        state.trail = parts.trail;
        state.outRaw = currentVal;
      }

      if (lang === 'en') {
        if (currentVal !== state.enRaw) {
          el.setAttribute(attrName, state.enRaw);
          state.outRaw = state.enRaw;
        }
        continue;
      }

      if (getTargetValues(lang).has(state.enCore)) {
        state.outRaw = currentVal;
        continue;
      }

      const translated = lookupCachedTranslation(lang, state.enCore);
      if (translated) {
        const targetRaw = `${state.lead}${translated}${state.trail}`;
        if (currentVal !== targetRaw) {
          el.setAttribute(attrName, targetRaw);
        }
        state.outRaw = targetRaw;
      } else {
        if (currentVal !== state.enRaw) {
          el.setAttribute(attrName, state.enRaw);
          state.outRaw = state.enRaw;
        }
        this.enqueueFetch(lang, state.enCore);
      }
    }
  }

  private enqueueFetch(lang: LanguageCode, core: string) {
    const activeSet = inFlightTexts.get(lang);
    if (activeSet?.has(core)) return;

    const failMap = failedCooldown.get(lang);
    const failedAt = failMap?.get(core);
    if (failedAt && Date.now() - failedAt < 60_000) return;

    this.pendingFetchQueue.add(core);
  }

  private scheduleBatchFetch(lang: LanguageCode) {
    if (this.fetchTimer !== null) return;
    this.fetchTimer = window.setTimeout(() => {
      this.fetchTimer = null;
      this.flushFetchQueue(lang);
    }, 50);
  }

  private async flushFetchQueue(lang: LanguageCode) {
    if (lang === 'en' || lang !== this.currentLang) {
      this.pendingFetchQueue.clear();
      return;
    }

    const all = Array.from(this.pendingFetchQueue);
    this.pendingFetchQueue.clear();
    if (all.length === 0) return;

    let activeSet = inFlightTexts.get(lang);
    if (!activeSet) {
      activeSet = new Set<string>();
      inFlightTexts.set(lang, activeSet);
    }

    const toFetch = all.filter((text) => {
      if (lookupCachedTranslation(lang, text)) return false;
      if (activeSet!.has(text)) return false;
      return true;
    });

    if (toFetch.length === 0) return;
    for (const item of toFetch) activeSet.add(item);

    // Split into safe URL-length chunks
    const batches: string[][] = [];
    let current: string[] = [];
    let currentLen = 0;

    for (const item of toFetch) {
      const itemLen = encodeURIComponent(item).length;
      if (current.length >= 15 || (current.length > 0 && currentLen + itemLen > 1200)) {
        batches.push(current);
        current = [];
        currentLen = 0;
      }
      current.push(item);
      currentLen += itemLen + 12;
    }
    if (current.length > 0) batches.push(current);

    const cache = ensureCacheLoaded(lang);

    const runBatch = async (batch: string[]) => {
      this.activeRequests++;
      try {
        const translatedMap = await fetchBatchTranslation(lang, batch);
        let updated = false;
        let failMap = failedCooldown.get(lang);

        for (const src of batch) {
          activeSet!.delete(src);
          const tr = translatedMap.get(src);
          if (tr) {
            cache.set(src, tr);
            updated = true;
          } else {
            if (!failMap) {
              failMap = new Map<string, number>();
              failedCooldown.set(lang, failMap);
            }
            failMap.set(src, Date.now());
          }
        }

        if (updated) {
          persistCache(lang);
          if (this.currentLang === lang) {
            this.applyLanguage(lang);
          }
        }
      } finally {
        this.activeRequests--;
      }
    };

    // Execute up to 3 batches concurrently
    const BATCH_CONCURRENCY = 3;
    for (let i = 0; i < batches.length; i += BATCH_CONCURRENCY) {
      if (this.currentLang !== lang) break;
      await Promise.all(batches.slice(i, i + BATCH_CONCURRENCY).map(runBatch));
    }
  }
}

export const domTranslator = new DomTranslator();
