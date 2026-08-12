'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useTranslation } from '@/lib/i18n/context';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

export default function RegisterPage() {
  const { t, locale } = useTranslation();
  const [gymName, setGymName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    try {
      setLoading(true);
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ gymName, email, password }),
      });

      if (res.ok) {
        window.location.href = '/login';
      } else {
        const data = await res.json();
        setError(data.error || 'فشل في إنشاء الحساب');
      }
    } catch {
      setError('حدث خطأ في الاتصال بالسيرفر');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="glass-card p-8 space-y-6 border-t-4 border-t-yellow-400">
      <div className="text-center space-y-2">
        <div className="w-14 h-14 rounded-2xl bg-yellow-400 text-zinc-950 flex items-center justify-center font-black text-3xl mx-auto shadow-[0_0_25px_rgba(250,204,21,0.5)]">
          🏋️
        </div>
        <h1 className="text-2xl font-black uppercase tracking-tight text-white">
          {t('auth.registerTitle')}
        </h1>
        <p className="text-xs text-zinc-400">انضم لنظام إدارة الجيم الذكي الأحدث</p>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs font-bold text-center">
          {error}
        </div>
      )}

      <form onSubmit={handleRegister} className="space-y-4">
        <Input
          label={locale === 'ar' ? 'اسم المنشأة / الجيم' : 'Facility Name'}
          type="text"
          required
          value={gymName}
          onChange={(e) => setGymName(e.target.value)}
          placeholder="Power Signal Gym"
          icon="🏢"
        />

        <Input
          label={t('auth.email')}
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="owner@signal.com"
          icon="✉️"
        />

        <Input
          label={t('auth.password')}
          type="password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="••••••••"
          icon="🔒"
        />

        <Button type="submit" isLoading={loading} className="w-full">
          ✨ {locale === 'ar' ? 'إنشاء حساب جديد' : 'Register Gym'}
        </Button>
      </form>

      <div className="pt-4 border-t border-zinc-800 text-center text-xs text-zinc-400">
        <span>{locale === 'ar' ? 'لديك حساب بالفعل؟' : 'Already have an account?'} </span>
        <Link href="/login" className="hover:text-yellow-400 font-bold transition-colors">
          {t('auth.loginBtn')}
        </Link>
      </div>
    </div>
  );
}
