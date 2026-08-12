'use client';

import React from 'react';

interface OccupancyDataProps {
  currentlyInside: number;
  maxCapacity: number;
  occupancyRate: number;
  hourlyBreakdown?: { hour: string; count: number }[];
}

export function OccupancyChart({ data }: { data?: OccupancyDataProps }) {
  const inside = data?.currentlyInside || 0;
  const maxCap = data?.maxCapacity || 150;
  const rate = data?.occupancyRate || Math.round((inside / maxCap) * 100);
  const hourly = data?.hourlyBreakdown || [
    { hour: '08:00', count: 12 },
    { hour: '10:00', count: 25 },
    { hour: '12:00', count: 18 },
    { hour: '14:00', count: 32 },
    { hour: '16:00', count: 55 },
    { hour: '18:00', count: 85 },
    { hour: '20:00', count: 60 },
    { hour: '22:00', count: 30 },
  ];

  const maxCount = Math.max(1, ...hourly.map((h) => h.count));

  return (
    <div className="glass-card p-6 space-y-6 border-t-2 border-t-yellow-400">
      <div className="flex justify-between items-center border-b border-zinc-800 pb-4">
        <div>
          <h3 className="text-lg font-black text-white flex items-center gap-2 uppercase tracking-wide">
            <span>🏋️</span> التكدس والإشغال اللحظي
          </h3>
          <p className="text-xs text-zinc-400 mt-0.5">
            معدل الحضور والإشغال الحالي للصالة الرياضية
          </p>
        </div>
        <span className="text-xs px-3 py-1 rounded-full font-black bg-yellow-400 text-zinc-950">
          {rate > 85 ? 'HIGH CAPACITY' : 'NORMAL'}
        </span>
      </div>

      {/* Progress Capacity Bar */}
      <div className="space-y-2 text-center">
        <div className="flex justify-between items-baseline text-xs font-bold text-zinc-400">
          <span>
            الموجودين حالياً: <strong className="text-yellow-400 text-base">{inside}</strong>
          </span>
          <span>السعة الكلية: {maxCap}</span>
        </div>
        <div className="w-full bg-zinc-900 rounded-full h-4 overflow-hidden border border-zinc-800 p-0.5">
          <div
            className="h-full rounded-full bg-yellow-400 transition-all duration-500 shadow-[0_0_15px_rgba(250,204,21,0.6)]"
            style={{ width: `${Math.min(100, rate)}%` }}
          ></div>
        </div>
      </div>

      {/* Hourly Bar Breakdown Visualizer */}
      <div className="space-y-2">
        <h4 className="text-xs font-black text-zinc-400 uppercase">توزيع الحضور على ساعات اليوم</h4>
        <div className="h-36 flex items-end justify-between gap-1.5 pt-4 px-2">
          {hourly.map((item, idx) => {
            const hPercent = Math.max(10, Math.round((item.count / maxCount) * 100));
            return (
              <div key={idx} className="flex-1 flex flex-col items-center gap-1.5 group">
                <span className="text-[10px] text-yellow-400 font-black opacity-0 group-hover:opacity-100 transition-opacity">
                  {item.count}
                </span>
                <div
                  className="w-full bg-yellow-400/80 hover:bg-yellow-400 rounded-t transition-all"
                  style={{ height: `${hPercent}%` }}
                ></div>
                <span className="text-[9px] text-zinc-400 font-bold">{item.hour}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
