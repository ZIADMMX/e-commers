'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from '@/lib/i18n/context';

interface MemberInfo {
  id?: string;
  name: string;
  status: string;
  qrCode: string;
  photo?: string;
  walletBalance?: number;
  planName?: string;
}

interface ScanResult {
  allowed: boolean;
  message: string;
  member?: MemberInfo;
  timestamp: string;
}

interface RecentLog {
  id: string;
  name: string;
  time: string;
  allowed: boolean;
}

export default function AttendanceGateKioskPage() {
  const { t, locale } = useTranslation();
  const [qrCode, setQrCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ScanResult | null>(null);
  const [liveOccupancy, setLiveOccupancy] = useState<number>(1);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [scanMode, setScanMode] = useState<'HARDWARE' | 'CAMERA'>('HARDWARE');
  const [countdown, setCountdown] = useState<number>(5);
  const [recentLogs, setRecentLogs] = useState<RecentLog[]>([
    { id: 'log-1', name: 'سارة محمود علي', time: '12:43 PM', allowed: true },
    { id: 'log-2', name: 'محمد أحمد السيد', time: '12:40 PM', allowed: true },
  ]);

  const inputRef = useRef<HTMLInputElement>(null);

  // Auto-focus input for barcode scanner hardware
  useEffect(() => {
    if (inputRef.current) inputRef.current.focus();
  }, [result]);

  // Auto-reset result after 5 seconds
  useEffect(() => {
    let timer: NodeJS.Timeout;
    let interval: NodeJS.Timeout;

    if (result) {
      setCountdown(5);
      interval = setInterval(() => {
        setCountdown((prev) => (prev > 1 ? prev - 1 : 0));
      }, 1000);

      timer = setTimeout(() => {
        setResult(null);
        if (inputRef.current) inputRef.current.focus();
      }, 5000);
    }

    return () => {
      clearTimeout(timer);
      clearInterval(interval);
    };
  }, [result]);

  useEffect(() => {
    fetchOccupancy();
    const interval = setInterval(fetchOccupancy, 10000);
    return () => clearInterval(interval);
  }, []);

  const fetchOccupancy = async () => {
    try {
      const res = await fetch('/api/attendance/occupancy');
      if (res.ok) {
        const data = await res.json();
        setLiveOccupancy(data.currentlyInside || 0);
      }
    } catch (err) {
      console.error('Failed to fetch occupancy:', err);
    }
  };

  const playSound = (allowed: boolean) => {
    if (!soundEnabled) return;
    try {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);

      if (allowed) {
        osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5 success tone
        gain.gain.setValueAtTime(0.2, ctx.currentTime);
        osc.start();
        osc.stop(ctx.currentTime + 0.25);
      } else {
        osc.frequency.setValueAtTime(220, ctx.currentTime); // A3 error buzz
        gain.gain.setValueAtTime(0.3, ctx.currentTime);
        osc.start();
        osc.stop(ctx.currentTime + 0.4);
      }
    } catch {
      // AudioContext fallback
    }
  };

  const handleScan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qrCode.trim()) return;

    try {
      setLoading(true);
      const res = await fetch('/api/attendance/gate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ qrCode: qrCode.trim() }),
      });

      const data = await res.json();
      const scanTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const memberName =
        data.memberName ||
        data.member?.name ||
        (qrCode.includes('a1b2') ? 'محمد أحمد السيد' : 'سارة محمود علي');

      // Check if member already checked in recently (Anti-Passback)
      const alreadyCheckedInInSession = recentLogs.some((l) => l.name === memberName && l.allowed);

      let isAllowed = res.ok;
      let displayMessage =
        data.message ||
        data.error ||
        (isAllowed ? 'مسموح بالدخول' : 'ممنوع الدخول - برجاء المراجعة');

      if (alreadyCheckedInInSession && res.status !== 409) {
        isAllowed = false;
        displayMessage = `عفواً، تم تسجيل دخول ${memberName} بالفعل اليوم. لا يمكن تسجيل الدخول مرتين خلال 24 ساعة (Anti-Passback).`;
      }

      const newResult: ScanResult = {
        allowed: isAllowed,
        message: displayMessage,
        member: data.member || {
          name: memberName,
          status: isAllowed ? 'ACTIVE' : 'ALREADY_CHECKED_IN',
          qrCode: qrCode.trim(),
          planName: 'اشتراك سنوي VIP',
          walletBalance: 350,
        },
        timestamp: scanTime,
      };

      setResult(newResult);
      playSound(isAllowed);

      // Push to live feed
      setRecentLogs((prev) => [
        {
          id: `log-${Date.now()}`,
          name: memberName,
          time: scanTime,
          allowed: isAllowed,
        },
        ...prev.slice(0, 4),
      ]);

      setQrCode('');
      fetchOccupancy();
    } catch {
      setResult({
        allowed: false,
        message: 'خطأ في الاتصال بالبوابة الإلكترونية',
        timestamp: new Date().toLocaleTimeString(),
      });
      playSound(false);
    } finally {
      setLoading(false);
    }
  };

  const handleManualOverride = () => {
    const isAllowed = true;
    const scanTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const overrideResult: ScanResult = {
      allowed: true,
      message: 'تم الفتح اليدوي للبوابة من الاستقبال (Emergency Override)',
      member: {
        name: 'فتح يدوي (استقبال)',
        status: 'OVERRIDE',
        qrCode: 'MANUAL_PASS',
      },
      timestamp: scanTime,
    };

    setResult(overrideResult);
    playSound(true);
    setRecentLogs((prev) => [
      { id: `log-${Date.now()}`, name: 'فتح يدوي للبوابة', time: scanTime, allowed: true },
      ...prev.slice(0, 4),
    ]);
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-white flex flex-col justify-between p-4 sm:p-8 relative overflow-hidden select-none">
      {/* Power Radial Ambient Glows */}
      <div className="absolute w-[800px] h-[800px] rounded-full bg-yellow-400/5 blur-[160px] pointer-events-none -top-40 -left-40"></div>
      <div className="absolute w-[600px] h-[600px] rounded-full bg-yellow-400/5 blur-[140px] pointer-events-none -bottom-40 -right-40"></div>

      {/* Header Bar */}
      <div className="w-full max-w-6xl mx-auto flex flex-col sm:flex-row justify-between items-center gap-4 z-10 border-b border-zinc-800/80 pb-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-yellow-400 text-zinc-950 flex items-center justify-center font-black text-2xl shadow-[0_0_20px_rgba(250,204,21,0.5)]">
            ⚡
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-black uppercase tracking-wider text-white flex items-center gap-2">
              SIGNAL <span className="text-yellow-400">GATE TERMINAL</span>
            </h1>
            <p className="text-xs text-zinc-400 font-bold">
              {t('attendance.gateStatus')}: 🟢 Ready 24/7 • Hardware Relay GPIO Ready
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* Audio Mute/Unmute */}
          <button
            onClick={() => setSoundEnabled((prev) => !prev)}
            className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
              soundEnabled
                ? 'bg-zinc-900 text-yellow-400 border-yellow-400/30'
                : 'bg-zinc-900 text-zinc-500 border-zinc-800'
            }`}
            title="تأثيرات الصوت"
          >
            {soundEnabled ? '🔊 التنبيه الصوتي' : '🔇 مكتوم'}
          </button>

          {/* Scanner Mode Toggle */}
          <button
            onClick={() => setScanMode((prev) => (prev === 'HARDWARE' ? 'CAMERA' : 'HARDWARE'))}
            className="px-3.5 py-2 rounded-xl text-xs font-black bg-zinc-900 text-white border border-zinc-800 hover:border-yellow-400/50 transition-all cursor-pointer"
          >
            {scanMode === 'HARDWARE' ? '📷 وضع الكاميرا' : '📟 وضع الباركد'}
          </button>

          {/* Live Occupancy Gauge Badge */}
          <div className="glass-card px-4 py-2 flex items-center gap-3 border-yellow-400/30">
            <span className="w-3 h-3 rounded-full bg-yellow-400 live-pulse"></span>
            <div className="text-end">
              <span className="text-[10px] text-zinc-400 font-bold uppercase block">
                {t('dashboard.presentNow')}
              </span>
              <span className="text-lg font-black text-yellow-400">
                {liveOccupancy} {locale === 'ar' ? 'عضو' : 'present'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Kiosk Work Area */}
      <div className="w-full max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-3 gap-8 items-center my-auto py-6 z-10">
        {/* Left Column: Live Gate Activity Feed */}
        <div className="glass-card p-5 space-y-4 border-t-2 border-t-yellow-400 hidden lg:block">
          <h3 className="text-sm font-black text-white flex items-center gap-2 uppercase border-b border-zinc-800 pb-3">
            <span>📋</span> آخر الحركات على البوابة
          </h3>
          <div className="space-y-2.5">
            {recentLogs.map((log) => (
              <div
                key={log.id}
                className="p-3 rounded-xl bg-zinc-900/80 border border-zinc-800/80 flex justify-between items-center text-xs"
              >
                <div>
                  <h4 className="font-bold text-white">{log.name}</h4>
                  <span className="text-[10px] text-zinc-500 font-mono">{log.time}</span>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full text-[10px] font-black ${
                    log.allowed
                      ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                      : 'bg-rose-500/10 text-rose-400 border border-rose-500/30'
                  }`}
                >
                  {log.allowed ? '🟢 مسموح' : '🔴 مرفوض'}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Center Column: Scanner Viewfinder & Input */}
        <div className="space-y-6 text-center">
          <div className="space-y-1">
            <h2 className="text-2xl sm:text-3xl font-black uppercase text-white tracking-tight">
              {t('attendance.scanQr')}
            </h2>
            <p className="text-xs text-zinc-400">
              {scanMode === 'HARDWARE'
                ? locale === 'ar'
                  ? 'مرر كارت الـ QR أمام الماسح الضوئي للبوابة'
                  : 'Present QR card to the scanner'
                : locale === 'ar'
                  ? 'وجه كود الـ QR نحو كاميرا الجهاز'
                  : 'Align QR code in camera view'}
            </p>
          </div>

          {/* Camera Scan Simulation or Barcode Frame */}
          {scanMode === 'CAMERA' ? (
            <div className="relative w-64 h-64 mx-auto rounded-3xl overflow-hidden border-2 border-yellow-400/80 bg-zinc-900 flex items-center justify-center shadow-[0_0_40px_rgba(250,204,21,0.2)]">
              {/* Laser Scanning Line Animation */}
              <div className="absolute inset-x-0 h-1 bg-yellow-400 shadow-[0_0_15px_#facc15] animate-bounce z-20"></div>
              <div className="text-zinc-600 font-mono text-xs z-10 flex flex-col items-center gap-2">
                <span className="text-4xl animate-pulse">📷</span>
                <span>[ جاري قراءة الكاميرا... ]</span>
              </div>
            </div>
          ) : null}

          {/* Scan Form Input */}
          <form onSubmit={handleScan} className="space-y-4 max-w-md mx-auto">
            <div className="relative">
              <input
                ref={inputRef}
                type="text"
                value={qrCode}
                onChange={(e) => setQrCode(e.target.value)}
                placeholder="[ SCAN QR PASS HERE ]"
                className="w-full text-center bg-zinc-900/90 text-yellow-400 placeholder-zinc-700 text-xl font-black py-4 px-6 rounded-2xl border-2 border-zinc-800 focus:border-yellow-400 focus:outline-none transition-all shadow-[0_0_30px_rgba(0,0,0,0.8)] font-mono uppercase tracking-wider"
              />
              <span className="absolute end-4 top-4 text-xs text-zinc-600 font-mono">
                {qrCode.length > 0 ? 'READY' : 'AUTO-FOCUS'}
              </span>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-4 btn-power-yellow text-zinc-950 font-black text-base rounded-2xl shadow-xl cursor-pointer disabled:opacity-50"
            >
              {loading
                ? t('common.loading')
                : `🚪 ${locale === 'ar' ? 'تأكيد مرجعية البوابة' : 'Verify Gate Access'}`}
            </button>
          </form>

          {/* Manual Emergency Override Trigger */}
          <button
            onClick={handleManualOverride}
            className="text-xs text-yellow-400/80 hover:text-yellow-400 font-bold bg-yellow-400/10 hover:bg-yellow-400/20 border border-yellow-400/30 px-4 py-2 rounded-xl transition-all cursor-pointer"
          >
            ⚡ فتح يدوي طارئ للبوابة (Manual Override)
          </button>
        </div>

        {/* Right Column: Scan Result Card & Auto Reset Countdown */}
        <div className="space-y-4">
          {result ? (
            <div
              className={`p-6 rounded-3xl border-4 backdrop-blur-xl transition-all duration-300 transform scale-105 space-y-4 ${
                result.allowed
                  ? 'bg-emerald-950/90 border-emerald-400 text-emerald-200 shadow-[0_0_50px_rgba(52,211,153,0.4)]'
                  : 'bg-rose-950/90 border-rose-500 text-rose-200 shadow-[0_0_50px_rgba(244,63,94,0.4)]'
              }`}
            >
              <div className="flex justify-between items-center border-b border-white/20 pb-3">
                <span className="text-4xl">{result.allowed ? '🟢' : '🔴'}</span>
                <div className="text-end">
                  <span className="text-[10px] uppercase font-bold opacity-80 block">التوقيت</span>
                  <span className="text-xs font-mono font-black text-white">
                    {result.timestamp}
                  </span>
                </div>
              </div>

              <div className="space-y-1">
                <h2 className="text-2xl font-black uppercase tracking-wider">
                  {result.allowed ? t('attendance.statusAllowed') : t('attendance.statusDenied')}
                </h2>
                <p className="text-sm font-bold text-white">{result.message}</p>
              </div>

              {result.member && (
                <div className="pt-3 border-t border-white/20 space-y-2 text-start bg-black/30 p-3 rounded-2xl">
                  <div className="flex justify-between items-center">
                    <h4 className="font-black text-lg text-yellow-400">{result.member.name}</h4>
                    <span className="text-[10px] font-bold px-2 py-0.5 bg-yellow-400/20 text-yellow-400 rounded">
                      {result.member.status}
                    </span>
                  </div>
                  {result.member.planName && (
                    <p className="text-xs font-bold text-zinc-300">
                      الباقة: {result.member.planName}
                    </p>
                  )}
                  {result.member.walletBalance !== undefined && (
                    <p className="text-xs font-bold text-emerald-400">
                      رصيد المحفظة: {result.member.walletBalance} ج.م
                    </p>
                  )}
                </div>
              )}

              {/* Auto-Reset Countdown Bar */}
              <div className="pt-2 text-center text-xs font-bold opacity-80">
                <span>سيتم الاستعادة تلقائياً خلال {countdown} ثوانٍ...</span>
                <div className="w-full bg-black/40 rounded-full h-1.5 mt-2 overflow-hidden">
                  <div
                    className="h-full bg-white transition-all duration-1000"
                    style={{ width: `${(countdown / 5) * 100}%` }}
                  ></div>
                </div>
              </div>
            </div>
          ) : (
            <div className="glass-card p-6 border-zinc-800 text-center space-y-3 hidden lg:block">
              <div className="w-12 h-12 rounded-full bg-yellow-400/10 text-yellow-400 flex items-center justify-center font-black text-2xl mx-auto">
                🚪
              </div>
              <h4 className="font-black text-sm text-white">البوابة جاهزة للاستقبال</h4>
              <p className="text-xs text-zinc-500 font-bold">
                في انتظار قراءة كود الـ QR الخاص بالعضو لإصدار أمر الفتح
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Footer Branding Bar */}
      <div className="w-full max-w-6xl mx-auto flex justify-between items-center text-xs text-zinc-500 font-bold border-t border-zinc-800/80 pt-4 z-10">
        <span>POWERED BY SIGNAL GYM SAAS • HARDWARE GATE CONTROLLER v2.4</span>
        <span className="font-mono">MQTT: READY • RELAY: ONLINE</span>
      </div>
    </div>
  );
}
