'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslation } from '@/lib/i18n/context';
import { useAuth } from '@/hooks/use-auth';

interface NavItem {
  key: string;
  href: string;
  icon: string;
  allowedRoles?: string[];
}

const navItems: NavItem[] = [
  {
    key: 'nav.dashboard',
    href: '/',
    icon: '📊',
    allowedRoles: ['SUPER_ADMIN', 'ADMIN', 'MANAGER'],
  },
  {
    key: 'nav.attendance',
    href: '/attendance',
    icon: '🚪',
    allowedRoles: ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'CASHIER', 'TRAINER', 'STAFF'],
  },
  {
    key: 'nav.members',
    href: '/members',
    icon: '👥',
    allowedRoles: ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'CASHIER'],
  },
  {
    key: 'nav.subscriptions',
    href: '/subscriptions',
    icon: '💳',
    allowedRoles: ['SUPER_ADMIN', 'ADMIN', 'MANAGER'],
  },
  {
    key: 'nav.pos',
    href: '/pos',
    icon: '🛒',
    allowedRoles: ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'CASHIER'],
  },
  {
    key: 'nav.inventory',
    href: '/inventory',
    icon: '📦',
    allowedRoles: ['SUPER_ADMIN', 'ADMIN', 'MANAGER'],
  },
  {
    key: 'nav.classes',
    href: '/classes',
    icon: '🏋️',
    allowedRoles: ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'TRAINER', 'STAFF'],
  },
  { key: 'nav.settings', href: '/settings', icon: '⚙️', allowedRoles: ['SUPER_ADMIN', 'ADMIN'] },
  {
    key: 'nav.auditLogs',
    href: '/settings/audit-logs',
    icon: '🛡️',
    allowedRoles: ['SUPER_ADMIN', 'ADMIN'],
  },
];

export function Sidebar({ isOpen = false, onClose }: { isOpen?: boolean; onClose?: () => void }) {
  const pathname = usePathname();
  const { t, locale } = useTranslation();
  const { user, logout } = useAuth();

  const currentRole = user?.role || 'SUPER_ADMIN';

  // Filter items based on user role (RBAC Security)
  const filteredNavItems = navItems.filter((item) => {
    if (!item.allowedRoles) return true;
    return item.allowedRoles.includes(currentRole);
  });

  return (
    <>
      {/* Mobile Backdrop Overlay */}
      {isOpen && (
        <div
          onClick={onClose}
          className="fixed inset-0 bg-black/70 backdrop-blur-sm z-40 lg:hidden"
        />
      )}

      <aside
        className={`w-64 bg-zinc-950 border-e border-zinc-800 flex flex-col justify-between h-screen fixed lg:sticky top-0 z-50 transition-transform duration-300 ${
          isOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        {/* Brand Header */}
        <div>
          <div className="p-6 border-b border-zinc-800/80 flex items-center justify-between">
            <Link href="/" onClick={onClose} className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-yellow-400 text-zinc-950 flex items-center justify-center font-black text-xl shadow-[0_0_15px_rgba(250,204,21,0.5)]">
                ⚡
              </div>
              <div>
                <h2 className="font-black text-lg text-white tracking-wider uppercase">
                  SIGNAL GYM
                </h2>
                <p className="text-[10px] text-yellow-400 font-bold tracking-widest">
                  POWER SAAS PLATFORM
                </p>
              </div>
            </Link>
            {onClose && (
              <button onClick={onClose} className="lg:hidden text-zinc-400 hover:text-white p-1">
                ✕
              </button>
            )}
          </div>

          {/* Navigation Links (RBAC Filtered) */}
          <nav className="p-4 space-y-1 overflow-y-auto max-h-[calc(100vh-240px)]">
            {filteredNavItems.map((item) => {
              const isActive =
                pathname === item.href || (item.href !== '/' && pathname.startsWith(item.href));

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onClose}
                  className={`flex items-center justify-between px-4 py-2.5 rounded-xl text-xs font-extrabold transition-all group ${
                    isActive
                      ? 'bg-yellow-400 text-zinc-950 shadow-[0_0_20px_rgba(250,204,21,0.3)]'
                      : 'text-zinc-400 hover:text-white hover:bg-zinc-900/80'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="text-base group-hover:scale-110 transition-transform">
                      {item.icon}
                    </span>
                    <span>{t(item.key)}</span>
                  </div>
                  {isActive && <span className="w-2 h-2 rounded-full bg-zinc-950"></span>}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Footer Active Status & Logout Button */}
        <div className="p-4 border-t border-zinc-800/80 space-y-3">
          <div className="bg-zinc-900/90 rounded-2xl p-3 border border-yellow-500/20 text-center space-y-1">
            <span className="inline-block text-[10px] font-black px-2 py-0.5 rounded-full bg-yellow-400 text-zinc-950">
              ROLE: {currentRole}
            </span>
            <p className="text-[10px] text-zinc-400 font-medium">
              {locale === 'ar' ? 'صلاحيات الوصول مفعلة' : 'RBAC Protection Active'}
            </p>
          </div>

          {/* Sidebar Logout Button */}
          <button
            onClick={logout}
            className="w-full py-2.5 px-4 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30 hover:border-rose-500/60 font-black text-xs transition-all cursor-pointer flex items-center justify-center gap-2"
          >
            <span>🚪</span>
            <span>{locale === 'ar' ? 'تسجيل الخروج' : 'Logout'}</span>
          </button>
        </div>
      </aside>
    </>
  );
}
