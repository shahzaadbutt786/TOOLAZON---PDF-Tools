import React, { createContext, useContext, useState, useEffect, useMemo, useRef } from 'react';
import { ToolItem } from '../types';
import { getCanonicalToolId, getToolItemById } from '../utils/toolNavigation';
import { useAuth } from './AuthContext';

interface FavoritesContextType {
  favoriteIds: string[];
  favoriteTools: ToolItem[];
  isFavorite: (toolId: string) => boolean;
  toggleFavorite: (toolId: string) => void;
  clearFavorites: () => void;
}

const FAVORITES_STORAGE_KEY = 'toolazon_favorite_tools_v1';

const FavoritesContext = createContext<FavoritesContextType | undefined>(undefined);

function sanitizeFavoriteIds(rawList: unknown): string[] {
  if (!Array.isArray(rawList)) return [];
  const seen = new Set<string>();
  const cleaned: string[] = [];

  for (const entry of rawList) {
    if (typeof entry !== 'string') continue;
    const canonical = getCanonicalToolId(entry);
    if (!seen.has(canonical) && getToolItemById(canonical)) {
      seen.add(canonical);
      cleaned.push(canonical);
      if (cleaned.length >= 40) break;
    }
  }
  return cleaned;
}

function loadInitialFavorites(): string[] {
  try {
    if (typeof window !== 'undefined' && 'localStorage' in window) {
      const raw = window.localStorage.getItem(FAVORITES_STORAGE_KEY);
      if (raw) {
        return sanitizeFavoriteIds(JSON.parse(raw));
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return [];
}

export const FavoritesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, profile, syncFavoritesToCloud } = useAuth();
  const [favoriteIds, setFavoriteIds] = useState<string[]>(loadInitialFavorites);
  const syncedUidRef = useRef<string | null>(null);

  useEffect(() => {
    try {
      if (typeof window !== 'undefined' && 'localStorage' in window) {
        window.localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(favoriteIds));
      }
    } catch {
      // Ignore storage write errors
    }
  }, [favoriteIds]);

  // Reset initial-merge tracker on sign out
  useEffect(() => {
    if (!user) {
      syncedUidRef.current = null;
    }
  }, [user]);

  // Merge cloud favorites once when user profile loads
  useEffect(() => {
    if (!user || !profile) return;
    if (syncedUidRef.current === user.uid) return;
    syncedUidRef.current = user.uid;

    const cloudFavorites = sanitizeFavoriteIds(profile.favorites);
    setFavoriteIds((localCurrent) => {
      const merged = sanitizeFavoriteIds([...cloudFavorites, ...localCurrent]);
      if (
        merged.length !== cloudFavorites.length ||
        merged.some((id, idx) => id !== cloudFavorites[idx])
      ) {
        void syncFavoritesToCloud(merged);
      }
      return merged;
    });
  }, [user, profile, syncFavoritesToCloud]);

  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === FAVORITES_STORAGE_KEY) {
        try {
          setFavoriteIds(e.newValue ? sanitizeFavoriteIds(JSON.parse(e.newValue)) : []);
        } catch {
          // Ignore malformed storage events
        }
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const favoriteSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);

  const favoriteTools = useMemo(() => {
    return favoriteIds
      .map((id) => getToolItemById(id))
      .filter((item): item is ToolItem => Boolean(item));
  }, [favoriteIds]);

  const isFavorite = (toolId: string): boolean => {
    return favoriteSet.has(getCanonicalToolId(toolId));
  };

  const toggleFavorite = (toolId: string) => {
    const canonical = getCanonicalToolId(toolId);
    if (!getToolItemById(canonical)) return;

    setFavoriteIds((prev) => {
      const next = prev.includes(canonical)
        ? prev.filter((id) => id !== canonical)
        : [...prev, canonical].slice(0, 40);
      if (user) {
        void syncFavoritesToCloud(next);
      }
      return next;
    });
  };

  const clearFavorites = () => {
    setFavoriteIds([]);
    if (user) {
      void syncFavoritesToCloud([]);
    }
  };

  return (
    <FavoritesContext.Provider
      value={{
        favoriteIds,
        favoriteTools,
        isFavorite,
        toggleFavorite,
        clearFavorites,
      }}
    >
      {children}
    </FavoritesContext.Provider>
  );
};

export const useFavorites = () => {
  const ctx = useContext(FavoritesContext);
  if (!ctx) {
    throw new Error('useFavorites must be used within a FavoritesProvider');
  }
  return ctx;
};
