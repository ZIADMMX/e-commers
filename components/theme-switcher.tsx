'use client';

import React from 'react';
import { useTheme } from '@/lib/theme/context';

export function ThemeSwitcher() {
  const { theme, toggleTheme } = useTheme();

  return (
    <button
      onClick={toggleTheme}
      type="button"
      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-zinc-900/90 dark:bg-zinc-800/90 text-yellow-400 border border-yellow-500/30 hover:border-yellow-400 transition-all shadow-md text-sm font-bold cursor-pointer"
      title={theme === 'dark' ? 'التحويل للوضع الفاتح (Light)' : 'التحويل للوضع الداكن (Dark)'}
    >
      {theme === 'dark' ? (
        <>
          <span className="text-base">☀️</span>
          <span className="text-xs text-zinc-200">Light</span>
        </>
      ) : (
        <>
          <span className="text-base">🌙</span>
          <span className="text-xs text-zinc-900 font-extrabold">Dark</span>
        </>
      )}
    </button>
  );
}
