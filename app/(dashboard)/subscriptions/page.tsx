'use client';

import React, { useState, useEffect } from 'react';
import { useTranslation } from '@/lib/i18n/context';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';

interface Plan {
  id: string;
  name: string;
  price: number;
  durationDays: number;
  sessionLimit: number | null;
  activeCount?: number;
}

export default function SubscriptionsPage() {
  const { t, locale } = useTranslation();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);

  // Modals state
  const [isPlanModalOpen, setIsPlanModalOpen] = useState(false);
  const [isFreezeModalOpen, setIsFreezeModalOpen] = useState(false);

  // New Plan form state
  const [planName, setPlanName] = useState('');
  const [price, setPrice] = useState('');
  const [durationDays, setDurationDays] = useState('30');
  const [sessionLimit, setSessionLimit] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Freeze form state
  const [memberId, setMemberId] = useState('');
  const [freezeDays, setFreezeDays] = useState('7');

  useEffect(() => {
    fetchPlans();
  }, []);

  const fetchPlans = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/subscriptions/plans');
      if (res.ok) {
        const data = await res.json();
        setPlans(data.plans || []);
      }
    } catch (err) {
      console.error('Fetch plans error:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      const res = await fetch('/api/subscriptions/plans', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: planName,
          price: parseFloat(price),
          durationDays: parseInt(durationDays),
          sessionLimit: sessionLimit ? parseInt(sessionLimit) : null,
        }),
      });

      if (res.ok) {
        setIsPlanModalOpen(false);
        setPlanName('');
        setPrice('');
        fetchPlans();
      } else {
        alert('فشل في إضافة الباقة');
      }
    } catch (err) {
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleFreezeSubscription = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      const res = await fetch('/api/subscriptions/freeze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          memberId,
          freezeDays: parseInt(freezeDays),
        }),
      });

      if (res.ok) {
        setIsFreezeModalOpen(false);
        setMemberId('');
        alert('🎉 تم تجميد الاشتراك بنجاح!');
      } else {
        const errData = await res.json();
        alert(`❌ ${errData.error || 'فشل في التجميد'}`);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 glass-card p-6 border-l-4 border-l-yellow-400">
        <div>
          <h1 className="text-2xl font-black text-white flex items-center gap-2 uppercase">
            <span>💳</span> {t('subscriptions.title')}
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            {locale === 'ar'
              ? 'إدارة باقات العضوية، الأسعار، ومحرك التجميد المؤقت'
              : 'Manage membership packages, pricing, & freeze engine'}
          </p>
        </div>

        <div className="flex gap-3">
          <Button variant="outline" onClick={() => setIsFreezeModalOpen(true)}>
            🧊 {t('subscriptions.freezeEngine')}
          </Button>
          <Button onClick={() => setIsPlanModalOpen(true)}>➕ {t('subscriptions.addPlan')}</Button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
        <Card className="text-start">
          <span className="text-xs text-zinc-400 font-bold uppercase">
            {t('subscriptions.mrr')}
          </span>
          <h2 className="text-3xl font-black text-yellow-400 mt-1">48,500 EGP</h2>
          <span className="text-[10px] text-zinc-500 font-bold">
            الإيراد الشهري المتكرر من الباقات
          </span>
        </Card>

        <Card className="text-start">
          <span className="text-xs text-zinc-400 font-bold uppercase">
            {t('subscriptions.activeSubscriptions')}
          </span>
          <h2 className="text-3xl font-black text-white mt-1">142 عضو</h2>
          <span className="text-[10px] text-emerald-400 font-bold">اشتراكات سارية حتى اليوم</span>
        </Card>

        <Card className="text-start">
          <span className="text-xs text-zinc-400 font-bold uppercase">اشتراكات مجمدة (Frozen)</span>
          <h2 className="text-3xl font-black text-amber-500 mt-1">8 أعضاء</h2>
          <span className="text-[10px] text-zinc-500 font-bold">تجميد مؤقت لظروف السفر/المرض</span>
        </Card>
      </div>

      {/* Plans Catalog Cards */}
      <div className="space-y-4">
        <h3 className="text-lg font-black text-white uppercase tracking-wider flex items-center gap-2">
          <span>📦</span> باقات الاشتراك المتاحة
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {loading ? (
            <div className="col-span-full py-12 text-center text-zinc-500 font-bold glass-card">
              {t('common.loading')}
            </div>
          ) : plans.length > 0 ? (
            plans.map((p) => (
              <Card key={p.id} hoverable className="space-y-4 flex flex-col justify-between">
                <div>
                  <div className="flex justify-between items-start">
                    <h4 className="font-black text-lg text-white">{p.name}</h4>
                    <span className="bg-yellow-400/10 text-yellow-400 border border-yellow-400/40 text-xs px-2.5 py-0.5 rounded-full font-bold">
                      {p.durationDays} يوم
                    </span>
                  </div>
                  <div className="text-3xl font-black text-yellow-400 mt-3">
                    {p.price} <span className="text-xs text-zinc-400 font-bold">ج.م</span>
                  </div>
                  <p className="text-xs text-zinc-400 mt-2 font-bold">
                    جلسات التمكين: {p.sessionLimit ? `${p.sessionLimit} حصة` : 'مفتوح (Un-limited)'}
                  </p>
                </div>

                <div className="pt-3 border-t border-zinc-800 flex justify-between items-center text-xs">
                  <span className="text-zinc-500 font-bold">المشتركين الحاليين:</span>
                  <span className="font-black text-white">{p.activeCount || 0} عضو</span>
                </div>
              </Card>
            ))
          ) : (
            <div className="col-span-full py-12 text-center text-zinc-500 font-bold glass-card">
              لا توجد باقات معرفة حتى الآن
            </div>
          )}
        </div>
      </div>

      {/* Modal 1: Create Plan */}
      <Modal
        isOpen={isPlanModalOpen}
        onClose={() => setIsPlanModalOpen(false)}
        title={t('subscriptions.addPlan')}
      >
        <form onSubmit={handleCreatePlan} className="space-y-4">
          <Input
            label={t('subscriptions.planName')}
            required
            value={planName}
            onChange={(e) => setPlanName(e.target.value)}
            placeholder="باقة الذهب السنوية - VIP"
            icon="🏷️"
          />
          <Input
            label={t('subscriptions.price')}
            type="number"
            required
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            placeholder="1500"
            icon="💵"
          />
          <Input
            label={t('subscriptions.durationDays')}
            type="number"
            required
            value={durationDays}
            onChange={(e) => setDurationDays(e.target.value)}
            placeholder="30"
            icon="📅"
          />
          <Input
            label={t('subscriptions.sessionLimit')}
            type="number"
            value={sessionLimit}
            onChange={(e) => setSessionLimit(e.target.value)}
            placeholder="اتركه فارغاً إذا كانت غير محدودة"
            icon="🔢"
          />
          <div className="flex justify-end gap-3 pt-2 border-t border-zinc-800">
            <Button variant="secondary" onClick={() => setIsPlanModalOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" isLoading={submitting}>
              {t('common.save')}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal 2: Freeze Engine */}
      <Modal
        isOpen={isFreezeModalOpen}
        onClose={() => setIsFreezeModalOpen(false)}
        title={t('subscriptions.freezeEngine')}
      >
        <form onSubmit={handleFreezeSubscription} className="space-y-4">
          <Input
            label="معرف العضو أو كود الـ QR"
            required
            value={memberId}
            onChange={(e) => setMemberId(e.target.value)}
            placeholder="M-1002"
            icon="👤"
          />
          <Input
            label={t('subscriptions.freezeDays')}
            type="number"
            required
            min="1"
            max="60"
            value={freezeDays}
            onChange={(e) => setFreezeDays(e.target.value)}
            placeholder="7"
            icon="🧊"
          />
          <div className="flex justify-end gap-3 pt-2 border-t border-zinc-800">
            <Button variant="secondary" onClick={() => setIsFreezeModalOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" isLoading={submitting}>
              🧊 {t('subscriptions.applyFreeze')}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
