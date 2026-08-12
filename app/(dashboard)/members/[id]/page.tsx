'use client';

import React, { useState, useEffect, use } from 'react';
import { useTranslation } from '@/lib/i18n/context';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

interface MemberDetail {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  status: string;
  qrCode: string;
  wallet?: { balance: number };
  subscriptions?: Array<{
    id: string;
    startDate: string;
    endDate: string;
    status: string;
    plan?: { name: string; price: number };
  }>;
  attendanceLogs?: Array<{
    id: string;
    checkIn: string;
    allowed: boolean;
  }>;
}

export default function MemberProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = use(params);
  const { t, locale } = useTranslation();
  const [member, setMember] = useState<MemberDetail | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchMemberDetail();
  }, [resolvedParams.id]);

  const fetchMemberDetail = async () => {
    try {
      setLoading(true);
      const res = await fetch(`/api/members/${resolvedParams.id}`);
      if (res.ok) {
        const data = await res.json();
        setMember(data.member);
      }
    } catch (err) {
      console.error('Fetch member detail error:', err);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="py-20 text-center text-zinc-400 font-bold max-w-4xl mx-auto">
        {t('common.loading')}
      </div>
    );
  }

  if (!member) {
    return (
      <div className="py-20 text-center text-rose-400 font-bold max-w-4xl mx-auto">
        لم يتم العثور على العضو المطلوب
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Header Profile Card */}
      <Card className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
        <div className="flex items-center gap-4">
          <div className="w-20 h-20 rounded-2xl bg-yellow-400 text-zinc-950 flex items-center justify-center font-black text-3xl shadow-[0_0_25px_rgba(250,204,21,0.5)]">
            👤
          </div>
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-black text-white">{member.name}</h1>
              <span className="bg-yellow-400/10 text-yellow-400 border border-yellow-400/40 text-xs px-3 py-0.5 rounded-full font-bold">
                {member.status}
              </span>
            </div>
            <p className="text-xs text-zinc-400 font-mono mt-1">
              📱 {member.phone || 'بدون رقم'} • ✉️ {member.email || 'بدون إيميل'}
            </p>
            <p className="text-xs font-mono text-yellow-400 font-bold mt-1">
              QR PASS ID: {member.qrCode}
            </p>
          </div>
        </div>

        {/* Quick Wallet Stats */}
        <div className="bg-zinc-900/90 p-4 rounded-2xl border border-zinc-800 text-end w-full md:w-auto">
          <span className="text-xs text-zinc-400 font-bold uppercase block">
            {t('members.walletBalance')}
          </span>
          <span className="text-3xl font-black text-yellow-400">
            {member.wallet?.balance || 0} {locale === 'ar' ? 'ج.م' : 'EGP'}
          </span>
        </div>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Active Subscriptions Card */}
        <Card className="space-y-4">
          <h3 className="text-lg font-black text-white flex items-center gap-2 border-b border-zinc-800 pb-3">
            <span>💳</span> الاشتراك الحالي والباقات
          </h3>
          {member.subscriptions && member.subscriptions.length > 0 ? (
            member.subscriptions.map((sub) => (
              <div
                key={sub.id}
                className="p-4 rounded-xl bg-zinc-900 border border-zinc-800 space-y-2"
              >
                <div className="flex justify-between items-center">
                  <h4 className="font-bold text-sm text-yellow-400">
                    {sub.plan?.name || 'باقة لياقة'}
                  </h4>
                  <span className="text-xs font-bold px-2 py-0.5 bg-yellow-400/10 text-yellow-400 rounded">
                    {sub.status}
                  </span>
                </div>
                <p className="text-xs text-zinc-400">
                  تاريخ الانتهاء:{' '}
                  {new Date(sub.endDate).toLocaleDateString(locale === 'ar' ? 'ar-EG' : 'en-US')}
                </p>
              </div>
            ))
          ) : (
            <p className="text-xs text-zinc-500 font-bold py-4 text-center">
              لا توجد اشتراكات سارية حالياً
            </p>
          )}
        </Card>

        {/* Attendance Log Card */}
        <Card className="space-y-4">
          <h3 className="text-lg font-black text-white flex items-center gap-2 border-b border-zinc-800 pb-3">
            <span>🚪</span> سجل الحضور على البوابة
          </h3>
          <div className="space-y-2 max-h-60 overflow-y-auto">
            {member.attendanceLogs && member.attendanceLogs.length > 0 ? (
              member.attendanceLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex justify-between items-center p-3 rounded-xl bg-zinc-900 border border-zinc-800 text-xs"
                >
                  <span className="font-bold text-zinc-300">
                    {new Date(log.checkIn).toLocaleDateString()} -{' '}
                    {new Date(log.checkIn).toLocaleTimeString()}
                  </span>
                  <span
                    className={
                      log.allowed ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'
                    }
                  >
                    {log.allowed ? '🟢 مسموح' : '🔴 مرفوض'}
                  </span>
                </div>
              ))
            ) : (
              <p className="text-xs text-zinc-500 font-bold py-4 text-center">
                لا يوجد سجل حضور مسجل
              </p>
            )}
          </div>
        </Card>
      </div>

      <div className="flex justify-end">
        <a href="/members">
          <Button variant="secondary">← {t('common.back')} لجدول الأعضاء</Button>
        </a>
      </div>
    </div>
  );
}
