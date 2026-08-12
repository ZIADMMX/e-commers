'use client';

import React, { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';

interface QrCardData {
  member: {
    id: string;
    name: string;
    phone?: string;
    status: string;
  };
  qrCodeUuid: string;
  qrDataUrl: string;
  payload: string;
}

export default function MemberQrCardPage() {
  const params = useParams();
  const id = params?.id as string;

  const [data, setData] = useState<QrCardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!id) return;

    fetch(`/api/members/${id}/qr`)
      .then((res) => {
        if (!res.ok) throw new Error('فشل في جلب بيانات بطاقة العضو');
        return res.json();
      })
      .then((resData) => {
        setData(resData);
      })
      .catch((err) => {
        setError(err.message || 'حدث خطأ أثناء تحميل الكارت');
      })
      .finally(() => {
        setLoading(false);
      });
  }, [id]);

  if (loading) {
    return (
      <div
        className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6 dir-rtl"
        dir="rtl"
      >
        <div className="animate-spin w-8 h-8 border-4 border-emerald-500 border-t-transparent rounded-full"></div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div
        className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6 dir-rtl"
        dir="rtl"
      >
        <div className="bg-rose-950/40 border border-rose-800 text-rose-200 p-6 rounded-xl text-center max-w-md">
          <h2 className="text-xl font-bold mb-2">⚠️ خطأ</h2>
          <p>{error || 'العضو غير موجود'}</p>
        </div>
      </div>
    );
  }

  return (
    <div
      className="min-h-screen bg-slate-950 text-slate-100 p-6 flex flex-col items-center justify-center gap-6 dir-rtl"
      dir="rtl"
    >
      {/* Printable Digital Gym Card Container */}
      <div className="print-area bg-gradient-to-br from-slate-900 via-slate-950 to-slate-900 border-2 border-emerald-500/50 p-8 rounded-2xl shadow-2xl w-full max-w-md flex flex-col items-center gap-6 relative overflow-hidden">
        {/* Decorative Badge */}
        <div className="absolute -top-12 -right-12 w-32 h-32 bg-emerald-500/10 rounded-full blur-2xl pointer-events-none"></div>

        {/* Card Header */}
        <div className="text-center">
          <span className="text-xs uppercase tracking-widest text-emerald-400 font-bold block mb-1">
            Signal Gym SaaS
          </span>
          <h1 className="text-2xl font-black text-slate-100">{data.member.name}</h1>
          <p className="text-xs text-slate-400 font-mono mt-1">
            {data.member.phone || 'بدون رقم هاتف'}
          </p>
        </div>

        {/* High-Resolution QR Code */}
        <div className="bg-white p-4 rounded-xl shadow-inner border border-slate-700">
          <img
            src={data.qrDataUrl}
            alt={`QR Code for ${data.member.name}`}
            className="w-56 h-56 object-contain"
          />
        </div>

        {/* UUID Footer */}
        <div className="text-center font-mono text-xs text-slate-500 bg-slate-950/80 px-4 py-2 rounded-lg border border-slate-800 w-full truncate">
          ID: {data.qrCodeUuid}
        </div>
      </div>

      {/* Action Controls */}
      <div className="flex gap-4">
        <button
          onClick={() => window.print()}
          className="bg-emerald-600 hover:bg-emerald-500 text-slate-950 font-bold px-6 py-2.5 rounded-lg shadow-lg transition flex items-center gap-2"
        >
          🖨️ طباعة بطاقة العضوية
        </button>
        <a
          href={data.qrDataUrl}
          download={`qr-${data.member.name}.png`}
          className="bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold px-6 py-2.5 rounded-lg border border-slate-700 transition"
        >
          ⬇️ تحميل الـ QR كـ صورة
        </a>
      </div>
    </div>
  );
}
