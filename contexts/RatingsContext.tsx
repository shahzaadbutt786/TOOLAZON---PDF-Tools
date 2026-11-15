import React, { createContext, useContext, useState, useEffect } from 'react';
import { View } from '../types';
import { isToolView } from '../utils/toolNavigation';

export interface ToolRatingRecord {
  sum: number;
  count: number;
  userRating?: number;
}

export interface ToolAggregateRating {
  average: number;
  count: number;
  userRating?: number;
}

interface RatingsContextType {
  submitRating: (view: View, stars: number) => void;
  clearUserRating: (view: View) => void;
  getToolRating: (view: View) => ToolAggregateRating;
}

const RATINGS_STORAGE_KEY = 'toolazon_tool_ratings_v1';

const RatingsContext = createContext<RatingsContextType | undefined>(undefined);

function loadInitialRatings(): Record<string, ToolRatingRecord> {
  try {
    if (typeof window !== 'undefined' && 'localStorage' in window) {
      const raw = window.localStorage.getItem(RATINGS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          const cleaned: Record<string, ToolRatingRecord> = {};
          for (const [key, val] of Object.entries(parsed)) {
            if (
              isToolView(key) &&
              val &&
              typeof val === 'object' &&
              typeof (val as any).sum === 'number' &&
              typeof (val as any).count === 'number' &&
              (val as any).count >= 0 &&
              (val as any).sum >= 0
            ) {
              const userRating = (val as any).userRating;
              cleaned[key] = {
                sum: (val as any).sum,
                count: (val as any).count,
                userRating:
                  typeof userRating === 'number' && userRating >= 1 && userRating <= 5
                    ? userRating
                    : undefined,
              };
            }
          }
          return cleaned;
        }
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return {};
}

export const RatingsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [ratingsMap, setRatingsMap] = useState<Record<string, ToolRatingRecord>>(loadInitialRatings);

  useEffect(() => {
    try {
      if (typeof window !== 'undefined' && 'localStorage' in window) {
        window.localStorage.setItem(RATINGS_STORAGE_KEY, JSON.stringify(ratingsMap));
      }
    } catch {
      // Ignore storage write errors
    }
  }, [ratingsMap]);

  const submitRating = (view: View, stars: number) => {
    if (!isToolView(view)) return;
    const clampedStars = Math.min(5, Math.max(1, Math.round(stars)));

    setRatingsMap((prev) => {
      const existing = prev[view] || { sum: 0, count: 0 };
      let nextSum: number;
      let nextCount: number;

      if (typeof existing.userRating === 'number' && existing.count > 0) {
        nextSum = Math.max(0, existing.sum - existing.userRating + clampedStars);
        nextCount = existing.count;
      } else {
        nextSum = existing.sum + clampedStars;
        nextCount = existing.count + 1;
      }

      return {
        ...prev,
        [view]: {
          sum: nextSum,
          count: nextCount,
          userRating: clampedStars,
        },
      };
    });
  };

  const clearUserRating = (view: View) => {
    if (!isToolView(view)) return;
    setRatingsMap((prev) => {
      const existing = prev[view];
      if (!existing || typeof existing.userRating !== 'number') return prev;
      const nextCount = Math.max(0, existing.count - 1);
      const nextSum = nextCount === 0 ? 0 : Math.max(0, existing.sum - existing.userRating);
      return {
        ...prev,
        [view]: {
          sum: nextSum,
          count: nextCount,
          userRating: undefined,
        },
      };
    });
  };

  const getToolRating = (view: View): ToolAggregateRating => {
    const entry = ratingsMap[view];
    if (!entry || entry.count <= 0) {
      return { average: 0, count: 0, userRating: undefined };
    }
    return {
      average: entry.sum / entry.count,
      count: entry.count,
      userRating: entry.userRating,
    };
  };

  return (
    <RatingsContext.Provider value={{ submitRating, clearUserRating, getToolRating }}>
      {children}
    </RatingsContext.Provider>
  );
};

export const useRatings = () => {
  const ctx = useContext(RatingsContext);
  if (!ctx) {
    throw new Error('useRatings must be used within a RatingsProvider');
  }
  return ctx;
};
