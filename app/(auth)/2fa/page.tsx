'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useTranslation } from '@/lib/i18n/context';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

export default function TwoFactorAuthPage() {
  const { t } = useTranslation();
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    try {
      setLoading(true);
      const res = await fetch('/api/auth/2fa/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: code.trim() }),
      });

      if (res.ok) {
        window.location.href = '/';
      } else {
        const data = await res.json();
        setError(data.error || 'كود التحقق غير صحيح');
      }
    } catch {
      setError('حدث خطأ في الاتصال بالسيرفر');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="glass-card p-8 space-y-6 border-t-4 border-t-yellow-400 text-center">
      <div className="w-14 h-14 rounded-2xl bg-yellow-400/10 border border-yellow-400/40 text-yellow-400 flex items-center justify-center font-black text-3xl mx-auto shadow-[0_0_20px_rgba(250,204,21,0.3)]">
        🛡️
      </div>

      <div className="space-y-1">
        <h1 className="text-2xl font-black uppercase tracking-tight text-white">
          {t('auth.twoFactorTitle')}
        </h1>
        <p className="text-xs text-zinc-400">{t('auth.enterCode')}</p>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs font-bold">
          {error}
        </div>
      )}

      <form onSubmit={handleVerify} className="space-y-4">
        <Input
          type="text"
          maxLength={6}
          required
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="123456"
          className="text-center text-xl tracking-[0.5em] font-mono"
        />

        <Button type="submit" isLoading={loading} className="w-full">
          🔑 {t('auth.verify')}
        </Button>
      </form>

      <div className="pt-4 border-t border-zinc-800 text-xs text-zinc-400">
        <Link href="/login" className="hover:text-yellow-400 transition-colors">
          ← {t('common.back')} {t('auth.title')}
        </Link>
      </div>
    </div>
  );
}
