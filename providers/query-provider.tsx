'use client';

import React, { createContext, useContext, useState, ReactNode } from 'react';

interface CacheContextType {
  dataCache: Record<string, any>;
  setCache: (key: string, data: any) => void;
  clearCache: (key?: string) => void;
}

const CacheContext = createContext<CacheContextType | undefined>(undefined);

export function QueryProvider({ children }: { children: ReactNode }) {
  const [dataCache, setDataCache] = useState<Record<string, any>>({});

  const setCache = (key: string, data: any) => {
    setDataCache((prev) => ({ ...prev, [key]: data }));
  };

  const clearCache = (key?: string) => {
    if (key) {
      setDataCache((prev) => {
        const copy = { ...prev };
        delete copy[key];
        return copy;
      });
    } else {
      setDataCache({});
    }
  };

  return (
    <CacheContext.Provider value={{ dataCache, setCache, clearCache }}>
      {children}
    </CacheContext.Provider>
  );
}

export function useQueryCache() {
  const context = useContext(CacheContext);
  if (!context) {
    throw new Error('useQueryCache must be used within QueryProvider');
  }
  return context;
}
