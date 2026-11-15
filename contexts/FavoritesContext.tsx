import React, { createContext, useContext, useState, useEffect, useMemo } from 'react';
import { ToolItem } from '../types';
import { getCanonicalToolId, getToolItemById } from '../utils/toolNavigation';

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
  const [favoriteIds, setFavoriteIds] = useState<string[]>(loadInitialFavorites);

  useEffect(() => {
    try {
      if (typeof window !== 'undefined' && 'localStorage' in window) {
        window.localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(favoriteIds));
      }
    } catch {
      // Ignore storage write errors
    }
  }, [favoriteIds]);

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
      return next;
    });
  };

  const clearFavorites = () => {
    setFavoriteIds([]);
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
