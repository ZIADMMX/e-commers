'use client';

import React, { useEffect, useState } from 'react';
import { useTranslation } from '@/lib/i18n/context';
import { useAuth } from '@/hooks/use-auth';
import { OccupancyChart } from '@/components/charts/occupancy-chart';
import { RevenueChart } from '@/components/charts/revenue-chart';

interface OverviewData {
  members: { total: number; active: number; inactive: number };
  revenue: {
    grandTotal: number;
    todayTotal: number;
    byCategory: { subscriptions: number; posSales: number; walletTopups: number; other: number };
    byMethod: { cash: number; card: number; wallet: number };
  };
  attendance: { todayCount: number };
  alerts: { expiringSubscriptions7Days: number; lowStockProducts: number };
}

interface OccupancyData {
  currentlyInside: number;
  maxCapacity: number;
  occupancyRate: number;
  hourlyBreakdown: { hour: string; count: number }[];
}

export default function AdminDashboardPage() {
  const { t, locale } = useTranslation();
  const { user } = useAuth();
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [occupancy, setOccupancy] = useState<OccupancyData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const canViewFinancials =
    !user || user.role === 'SUPER_ADMIN' || user.role === 'ADMIN' || user.role === 'MANAGER';

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      const [resOverview, resOccupancy] = await Promise.all([
        fetch('/api/reports/dashboard'),
        fetch('/api/attendance/occupancy'),
      ]);

      if (resOverview.ok) {
        const data = await resOverview.json();
        setOverview(data.overview);
      }
      if (resOccupancy.ok) {
        const data = await resOccupancy.json();
        setOccupancy(data);
      }
    } catch (err) {
      console.error('Dashboard fetch error:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
    const interval = setInterval(fetchDashboardData, 30000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="space-y-8 max-w-7xl mx-auto">
      {/* Header Banner */}
      <header className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 glass-card p-6 border-l-4 border-l-yellow-400">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white uppercase flex items-center gap-2">
              <span className="text-yellow-400">⚡</span> {t('dashboard.title')}
            </h1>
            <span className="flex items-center gap-1.5 bg-yellow-400/10 border border-yellow-400/40 text-yellow-400 text-xs px-3 py-1 rounded-full font-bold">
              <span className="w-2 h-2 rounded-full bg-yellow-400 live-pulse"></span>
              LIVE POWER
            </span>
          </div>
          <p className="text-zinc-400 text-sm mt-1">{t('common.appSubtitle')}</p>
        </div>

        <button
          onClick={fetchDashboardData}
          className="px-4 py-2.5 bg-zinc-900 text-zinc-100 hover:text-yellow-400 border border-zinc-700 hover:border-yellow-400/50 text-xs font-bold rounded-xl transition-all cursor-pointer shadow-sm"
        >
          🔄 {locale === 'ar' ? 'تحديث البيانات' : 'Refresh Data'}
        </button>
      </header>

      {/* KPI Cards Grid */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        {/* Today's Revenue (Financial Protection) */}
        {canViewFinancials ? (
          <div className="glass-card glass-card-hover p-6 border-t-2 border-t-yellow-400">
            <div className="flex justify-between items-start">
              <div>
                <p className="text-zinc-400 text-xs font-bold uppercase tracking-wider">
                  {t('dashboard.todayRevenue')}
                </p>
                <h2 className="text-3xl font-black text-yellow-400 mt-2">
                  {loading
                    ? '...'
                    : `${(overview?.revenue.todayTotal || 0).toLocaleString()} ${locale === 'ar' ? 'ج.م' : 'EGP'}`}
                </h2>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-yellow-400/10 border border-yellow-400/30 flex items-center justify-center text-yellow-400 text-2xl font-black">
                ⚡
              </div>
            </div>
          </div>
        ) : (
          <div className="glass-card glass-card-hover p-6 border-t-2 border-t-yellow-400">
            <div className="flex justify-between items-start">
              <div>
                <p className="text-zinc-400 text-xs font-bold uppercase tracking-wider">
                  حصص التمارين اليوم
                </p>
                <h2 className="text-3xl font-black text-yellow-400 mt-2">4 حصص</h2>
              </div>
              <div className="w-12 h-12 rounded-2xl bg-yellow-400/10 border border-yellow-400/30 flex items-center justify-center text-yellow-400 text-2xl font-black">
                🏋️‍♂️
              </div>
            </div>
          </div>
        )}

        {/* Active Members */}
        <div className="glass-card glass-card-hover p-6 border-t-2 border-t-yellow-400">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-zinc-400 text-xs font-bold uppercase tracking-wider">
                {t('dashboard.activeMembers')}
              </p>
              <h2 className="text-3xl font-black text-white mt-2">
                {loading ? '...' : overview?.members.active || 0}
              </h2>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-zinc-800 border border-zinc-700 flex items-center justify-center text-yellow-400 text-2xl">
              👥
            </div>
          </div>
        </div>

        {/* Present Now */}
        <div className="glass-card glass-card-hover p-6 border-t-2 border-t-yellow-400">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-zinc-400 text-xs font-bold uppercase tracking-wider">
                {t('dashboard.presentNow')}
              </p>
              <h2 className="text-3xl font-black text-yellow-400 mt-2">
                {loading ? '...' : occupancy?.currentlyInside || 0}
              </h2>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-yellow-400/10 border border-yellow-400/30 flex items-center justify-center text-yellow-400 text-2xl">
              🏋️
            </div>
          </div>
        </div>

        {/* Expiring Subscriptions */}
        <div className="glass-card glass-card-hover p-6 border-t-2 border-t-yellow-400">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-zinc-400 text-xs font-bold uppercase tracking-wider">
                {t('dashboard.expiringSoon')}
              </p>
              <h2 className="text-3xl font-black text-white mt-2">
                {loading ? '...' : overview?.alerts.expiringSubscriptions7Days || 0}
              </h2>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-zinc-800 border border-zinc-700 flex items-center justify-center text-yellow-400 text-2xl">
              ⚠️
            </div>
          </div>
        </div>
      </section>

      {/* Visual Analytics Charts Grid */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <OccupancyChart data={occupancy || undefined} />
        {canViewFinancials ? (
          <RevenueChart data={{ byCategory: overview?.revenue.byCategory }} />
        ) : (
          <div className="glass-card p-6 border-t-2 border-t-yellow-400 flex flex-col justify-center items-center text-center space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-yellow-400/10 border border-yellow-400/30 text-yellow-400 flex items-center justify-center text-3xl font-black">
              🛡️
            </div>
            <h3 className="text-lg font-black text-white">البيانات المالية محمية</h3>
            <p className="text-xs text-zinc-400 max-w-sm">
              عرض إحصائيات الأرباح والمصروفات مقتصر على حسابات الأدمن وصاحب الجيم فقط (Role
              Protected).
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
