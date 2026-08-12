'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import { ar } from './dictionaries/ar';
import { en } from './dictionaries/en';

export type Locale = 'ar' | 'en';
export type Direction = 'rtl' | 'ltr';

interface LanguageContextType {
  locale: Locale;
  dir: Direction;
  setLocale: (locale: Locale) => void;
  t: (path: string) => string;
  dictionary: typeof ar;
}

const dictionaries = { ar, en };

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

const LOCALE_COOKIE = 'signal_locale';

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>('ar');

  useEffect(() => {
    // 1. قراءة اللغة المحفوظة مسبقاً في الكوكيز أو localStorage
    const savedLocale = (localStorage.getItem(LOCALE_COOKIE) ||
      document.cookie
        .split('; ')
        .find((row) => row.startsWith(`${LOCALE_COOKIE}=`))
        ?.split('=')[1]) as Locale | undefined;

    if (savedLocale === 'ar' || savedLocale === 'en') {
      setLocaleState(savedLocale);
      updateDocumentDirection(savedLocale);
    } else {
      updateDocumentDirection('ar');
    }
  }, []);

  const updateDocumentDirection = (loc: Locale) => {
    const direction = loc === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.dir = direction;
    document.documentElement.lang = loc;
  };

  const setLocale = (newLocale: Locale) => {
    setLocaleState(newLocale);
    localStorage.setItem(LOCALE_COOKIE, newLocale);
    document.cookie = `${LOCALE_COOKIE}=${newLocale}; path=/; max-age=31536000; SameSite=Lax`;
    updateDocumentDirection(newLocale);
  };

  const t = (path: string): string => {
    const keys = path.split('.');
    let current: any = dictionaries[locale];

    for (const key of keys) {
      if (current && typeof current === 'object' && key in current) {
        current = current[key];
      } else {
        return path; // إرجاع المفتاح الأصلي في حال عدم وجود الترجمة
      }
    }

    return typeof current === 'string' ? current : path;
  };

  const dir: Direction = locale === 'ar' ? 'rtl' : 'ltr';

  return (
    <LanguageContext.Provider
      value={{
        locale,
        dir,
        setLocale,
        t,
        dictionary: dictionaries[locale],
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useTranslation() {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error('useTranslation must be used within a LanguageProvider');
  }
  return context;
}
