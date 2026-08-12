'use client';

import React, { useState, useEffect } from 'react';
import { useTranslation } from '@/lib/i18n/context';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

interface Member {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  status: 'ACTIVE' | 'INACTIVE' | 'EXPIRED';
  qrCode: string;
  wallet?: { balance: number };
  createdAt: string;
}

export default function MembersPage() {
  const { t, locale } = useTranslation();
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  // Modals state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isTopupModalOpen, setIsTopupModalOpen] = useState(false);
  const [selectedMember, setSelectedMember] = useState<Member | null>(null);

  // Form State
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [topupAmount, setTopupAmount] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetchMembers();
  }, []);

  const fetchMembers = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/members');
      if (res.ok) {
        const data = await res.json();
        setMembers(data.members || []);
      }
    } catch (err) {
      console.error('Fetch members error:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateMember = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      const res = await fetch('/api/members', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, phone, email }),
      });

      if (res.ok) {
        setIsAddModalOpen(false);
        setName('');
        setPhone('');
        setEmail('');
        fetchMembers();
      } else {
        alert('فشل في إضافة العضو');
      }
    } catch (err) {
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  const handleTopupWallet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMember || !topupAmount) return;
    try {
      setSubmitting(true);
      const res = await fetch(`/api/wallet/topup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ memberId: selectedMember.id, amount: parseFloat(topupAmount) }),
      });

      if (res.ok) {
        setIsTopupModalOpen(false);
        setTopupAmount('');
        setSelectedMember(null);
        fetchMembers();
      } else {
        alert('فشل في عملية شحن المحفظة');
      }
    } catch (err) {
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  const filteredMembers = members.filter((m) => {
    const matchesSearch =
      m.name.toLowerCase().includes(search.toLowerCase()) ||
      (m.phone && m.phone.includes(search)) ||
      (m.qrCode && m.qrCode.toLowerCase().includes(search.toLowerCase()));

    const matchesStatus = statusFilter === 'ALL' || m.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 glass-card p-6 border-l-4 border-l-yellow-400">
        <div>
          <h1 className="text-2xl font-black text-white flex items-center gap-2 uppercase">
            <span>👥</span> {t('members.title')}
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            {locale === 'ar'
              ? 'إدارة بيانات الأعضاء وتوليد كروت الـ QR والمحافظ'
              : 'Manage member accounts, QR passes, & wallets'}
          </p>
        </div>

        <Button onClick={() => setIsAddModalOpen(true)}>➕ {t('members.addMember')}</Button>
      </div>

      {/* Filter & Search */}
      <div className="glass-card p-4 flex flex-col md:flex-row justify-between items-center gap-4">
        <div className="relative w-full md:w-80">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              locale === 'ar' ? 'بحث بالاسم، الهاتف، كود الـ QR...' : 'Search name, phone, QR...'
            }
            className="w-full bg-zinc-900 text-white placeholder-zinc-500 text-xs font-bold rounded-xl px-4 py-2.5 ps-10 border border-zinc-800 focus:outline-none focus:border-yellow-400 transition-all"
          />
          <span className="absolute start-3 top-2.5 text-zinc-500 text-xs">🔍</span>
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto">
          {['ALL', 'ACTIVE', 'INACTIVE', 'EXPIRED'].map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer ${
                statusFilter === st
                  ? 'bg-yellow-400 text-zinc-950 shadow-[0_0_15px_rgba(250,204,21,0.4)]'
                  : 'bg-zinc-900 text-zinc-400 hover:text-white border border-zinc-800'
              }`}
            >
              {st === 'ALL'
                ? locale === 'ar'
                  ? 'الكل'
                  : 'All'
                : st === 'ACTIVE'
                  ? t('common.active')
                  : st === 'INACTIVE'
                    ? t('common.inactive')
                    : t('common.expired')}
            </button>
          ))}
        </div>
      </div>

      {/* Members Data Table */}
      <div className="glass-card overflow-hidden border-t-2 border-t-yellow-400">
        <div className="overflow-x-auto">
          <table className="w-full text-start text-sm text-zinc-300">
            <thead className="bg-zinc-900 text-zinc-400 text-xs uppercase font-extrabold border-b border-zinc-800">
              <tr>
                <th className="py-3.5 px-4">{t('members.name')}</th>
                <th className="py-3.5 px-4">{t('members.phone')}</th>
                <th className="py-3.5 px-4">{t('members.qrCode')}</th>
                <th className="py-3.5 px-4">{t('common.status')}</th>
                <th className="py-3.5 px-4">{t('members.walletBalance')}</th>
                <th className="py-3.5 px-4 text-center">{t('common.actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/80">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-zinc-500 font-bold">
                    {t('common.loading')}
                  </td>
                </tr>
              ) : filteredMembers.length > 0 ? (
                filteredMembers.map((m) => (
                  <tr key={m.id} className="hover:bg-zinc-900/60 transition-colors">
                    <td className="py-3.5 px-4 font-black text-white">
                      <a
                        href={`/members/${m.id}`}
                        className="hover:text-yellow-400 transition-colors"
                      >
                        {m.name}
                      </a>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-zinc-400">
                      {m.phone || '-'}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-yellow-400">{m.qrCode}</td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`px-3 py-1 rounded-full text-[11px] font-black ${
                          m.status === 'ACTIVE'
                            ? 'bg-yellow-400/10 text-yellow-400 border border-yellow-400/40'
                            : 'bg-zinc-800 text-zinc-400'
                        }`}
                      >
                        {m.status === 'ACTIVE' ? t('common.active') : t('common.inactive')}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-black text-yellow-400">
                      {m.wallet?.balance || 0} {locale === 'ar' ? 'ج.م' : 'EGP'}
                    </td>
                    <td className="py-3.5 px-4 text-center flex items-center justify-center gap-2">
                      <button
                        onClick={() => {
                          setSelectedMember(m);
                          setIsTopupModalOpen(true);
                        }}
                        className="px-3 py-1 bg-yellow-400/10 hover:bg-yellow-400/20 text-yellow-400 border border-yellow-400/30 rounded-lg text-xs font-bold transition-all"
                      >
                        💳 {t('members.topupWallet')}
                      </button>
                      <a
                        href={`/members/${m.id}`}
                        className="px-3 py-1 bg-zinc-900 hover:bg-zinc-800 text-white border border-zinc-800 rounded-lg text-xs font-bold transition-all"
                      >
                        🎴 {t('members.viewCard')}
                      </a>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-zinc-500 font-bold">
                    {t('common.noData')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal 1: Add Member */}
      <Modal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        title={t('members.addMember')}
      >
        <form onSubmit={handleCreateMember} className="space-y-4">
          <Input
            label={t('members.name')}
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="أحمد محمود"
            icon="👤"
          />
          <Input
            label={t('members.phone')}
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="01012345678"
            icon="📱"
          />
          <Input
            label={t('members.email')}
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="member@signal.com"
            icon="✉️"
          />
          <div className="flex justify-end gap-3 pt-2 border-t border-zinc-800">
            <Button variant="secondary" onClick={() => setIsAddModalOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" isLoading={submitting}>
              {t('common.save')}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal 2: Wallet Top-Up */}
      <Modal
        isOpen={isTopupModalOpen}
        onClose={() => setIsTopupModalOpen(false)}
        title={`${t('members.topupWallet')} - ${selectedMember?.name || ''}`}
      >
        <form onSubmit={handleTopupWallet} className="space-y-4">
          <Input
            label="مبلغ الشحن (EGP)"
            type="number"
            required
            min="10"
            value={topupAmount}
            onChange={(e) => setTopupAmount(e.target.value)}
            placeholder="500"
            icon="💵"
          />
          <div className="flex justify-end gap-3 pt-2 border-t border-zinc-800">
            <Button variant="secondary" onClick={() => setIsTopupModalOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" isLoading={submitting}>
              ⚡ تأكيد الشحن
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
