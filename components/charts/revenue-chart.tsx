'use client';

import React from 'react';

interface RevenueChartProps {
  data?: {
    byCategory?: { subscriptions: number; posSales: number; walletTopups: number };
    dailyTrends?: { date: string; revenue: number }[];
  };
}

export function RevenueChart({ data }: RevenueChartProps) {
  const subs = data?.byCategory?.subscriptions || 18500;
  const pos = data?.byCategory?.posSales || 4200;
  const wallet = data?.byCategory?.walletTopups || 6800;
  const total = subs + pos + wallet;

  const subsPercent = total > 0 ? Math.round((subs / total) * 100) : 0;
  const posPercent = total > 0 ? Math.round((pos / total) * 100) : 0;
  const walletPercent = total > 0 ? Math.round((wallet / total) * 100) : 0;

  return (
    <div className="glass-card p-6 space-y-6 border-t-2 border-t-yellow-400">
      <div className="flex justify-between items-center border-b border-zinc-800 pb-4">
        <div>
          <h3 className="text-lg font-black text-white flex items-center gap-2 uppercase tracking-wide">
            <span>📈</span> تحليل وتوزيع الإيرادات
          </h3>
          <p className="text-xs text-zinc-400 mt-0.5">توزيع المبيعات والاشتراكات وشحن المحافظ</p>
        </div>
        <span className="text-xs font-black text-yellow-400 border border-yellow-400/30 px-3 py-1 rounded-full bg-yellow-400/10">
          إجمالي الإيرادات: {total.toLocaleString()} ج.م
        </span>
      </div>

      {/* Segmented Distribution Bar */}
      <div className="space-y-3">
        <div className="w-full bg-zinc-900 rounded-full h-4 flex overflow-hidden border border-zinc-800 p-0.5">
          <div
            title={`اشتراكات ${subsPercent}%`}
            className="bg-yellow-400 h-full transition-all duration-500"
            style={{ width: `${subsPercent}%` }}
          ></div>
          <div
            title={`POS ${posPercent}%`}
            className="bg-zinc-100 h-full transition-all duration-500"
            style={{ width: `${posPercent}%` }}
          ></div>
          <div
            title={`محفظة ${walletPercent}%`}
            className="bg-amber-600 h-full transition-all duration-500"
            style={{ width: `${walletPercent}%` }}
          ></div>
        </div>

        {/* Legend */}
        <div className="grid grid-cols-3 gap-2 text-center text-xs pt-2">
          <div className="bg-zinc-900 p-2.5 rounded-xl border border-zinc-800">
            <span className="inline-block w-2.5 h-2.5 rounded-full bg-yellow-400 me-1"></span>
            <span className="text-zinc-400 font-bold">الاشتراكات</span>
            <div className="font-black text-yellow-400 mt-1">{subs.toLocaleString()} ج.م</div>
          </div>
          <div className="bg-zinc-900 p-2.5 rounded-xl border border-zinc-800">
            <span className="inline-block w-2.5 h-2.5 rounded-full bg-zinc-100 me-1"></span>
            <span className="text-zinc-400 font-bold">مبيعات POS</span>
            <div className="font-black text-white mt-1">{pos.toLocaleString()} ج.م</div>
          </div>
          <div className="bg-zinc-900 p-2.5 rounded-xl border border-zinc-800">
            <span className="inline-block w-2.5 h-2.5 rounded-full bg-amber-600 me-1"></span>
            <span className="text-zinc-400 font-bold">شحن محفظة</span>
            <div className="font-black text-amber-500 mt-1">{wallet.toLocaleString()} ج.م</div>
          </div>
        </div>
      </div>
    </div>
  );
}
