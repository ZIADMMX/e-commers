'use client';

import React from 'react';
import { useTranslation } from '@/lib/i18n/context';
import { ThemeSwitcher } from '@/components/theme-switcher';
import { LanguageSwitcher } from '@/components/language-switcher';
import { useAuth } from '@/hooks/use-auth';

export function Navbar({ onMenuToggle }: { onMenuToggle?: () => void }) {
  const { t, locale } = useTranslation();
  const { user, logout } = useAuth();

  const userInitial = user?.name ? user.name.substring(0, 2).toUpperCase() : 'SA';
  const userName = user?.name || 'Super Admin';
  const userEmail = user?.email || 'admin@signal.com';
  const userRole = user?.role || 'SUPER_ADMIN';

  const roleTitleMap: Record<string, { ar: string; en: string }> = {
    SUPER_ADMIN: { ar: 'صاحب الجيم (SuperAdmin)', en: 'Super Admin (Owner)' },
    ADMIN: { ar: 'صاحب الجيم / المدير', en: 'Gym Admin' },
    MANAGER: { ar: 'مدير الفرع', en: 'Branch Manager' },
    CASHIER: { ar: 'كاشير الاستقبال', en: 'Reception Cashier' },
    TRAINER: { ar: 'المدرب (Trainer)', en: 'Fitness Trainer' },
    STAFF: { ar: 'موظف النظام', en: 'Staff Member' },
  };

  const roleDisplay = roleTitleMap[userRole]?.[locale === 'ar' ? 'ar' : 'en'] || userRole;

  return (
    <header className="h-16 border-b border-zinc-800/80 bg-zinc-950/80 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between sticky top-0 z-30">
      <div className="flex items-center gap-3">
        {/* Mobile Sidebar Hamburger Toggle */}
        <button
          onClick={onMenuToggle}
          className="lg:hidden p-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-yellow-400 focus:outline-none"
        >
          ☰
        </button>

        {/* Search Input */}
        <div className="relative w-48 sm:w-72">
          <input
            type="text"
            placeholder={t('common.search')}
            className="w-full bg-zinc-900/90 text-zinc-200 placeholder-zinc-500 text-xs font-bold rounded-xl px-4 py-2.5 ps-10 border border-zinc-800 focus:outline-none focus:border-yellow-400/60 transition-all"
          />
          <span className="absolute start-3 top-2.5 text-zinc-500 text-xs">🔍</span>
        </div>
      </div>

      {/* Controls & Profile Badge */}
      <div className="flex items-center gap-3 sm:gap-4">
        <ThemeSwitcher />
        <LanguageSwitcher />

        {/* User Profile Badge with Role Title */}
        <div className="flex items-center gap-3 ps-3 border-s border-zinc-800">
          <div className="w-9 h-9 rounded-xl bg-yellow-400/10 border border-yellow-400/40 text-yellow-400 flex items-center justify-center font-black text-xs">
            {userInitial}
          </div>
          <div className="hidden sm:block text-start">
            <h4 className="text-xs font-black text-white leading-tight flex items-center gap-1">
              <span>{userName}</span>
              <span className="text-[9px] px-1.5 py-0.5 rounded bg-yellow-400/20 text-yellow-400 font-bold">
                {roleDisplay}
              </span>
            </h4>
            <span className="text-[10px] text-zinc-400 font-bold block">{userEmail}</span>
          </div>
        </div>

        {/* Logout Button */}
        <button
          onClick={logout}
          className="p-2 sm:px-3 sm:py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30 hover:border-rose-500/60 transition-all cursor-pointer flex items-center gap-1.5 text-xs font-black"
          title={locale === 'ar' ? 'تسجيل الخروج من النظام' : 'Logout from system'}
        >
          <span>🚪</span>
          <span className="hidden sm:inline">{locale === 'ar' ? 'تسجيل خروج' : 'Logout'}</span>
        </button>
      </div>
    </header>
  );
}
