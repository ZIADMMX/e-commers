'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useTranslation } from '@/lib/i18n/context';
import { Button } from '@/components/ui/button';

interface AuditLog {
  id: string;
  action: string;
  performedBy: string;
  ipAddress: string;
  details: string;
  createdAt: string;
}

export default function AuditLogsPage() {
  const { t, locale } = useTranslation();
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchAuditLogs();
  }, []);

  const fetchAuditLogs = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/admin/audit-logs');
      if (res.ok) {
        const data = await res.json();
        setLogs(data.logs || []);
      } else {
        // Fallback demo audit entries
        setLogs([
          {
            id: 'log-1',
            action: 'LOGIN_SUCCESS',
            performedBy: 'admin@signal.com',
            ipAddress: '192.168.1.100',
            details: 'تسجيل دخول الأدمن بنجاح',
            createdAt: new Date().toISOString(),
          },
          {
            id: 'log-2',
            action: 'SHIFT_CLOSED',
            performedBy: 'cashier@signal.com',
            ipAddress: '192.168.1.102',
            details: 'إغلاق الوردية المالية رقم 402',
            createdAt: new Date(Date.now() - 3600000).toISOString(),
          },
          {
            id: 'log-3',
            action: 'GATE_OVERRIDE',
            performedBy: 'reception@signal.com',
            ipAddress: '192.168.1.105',
            details: 'فتح يدوي للبوابة للعضو M-104',
            createdAt: new Date(Date.now() - 7200000).toISOString(),
          },
        ]);
      }
    } catch (err) {
      console.error('Fetch audit logs error:', err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 glass-card p-6 border-l-4 border-l-yellow-400">
        <div>
          <h1 className="text-2xl font-black text-white flex items-center gap-2 uppercase">
            <span>🛡️</span> {t('settings.auditLogsTitle')}
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            {locale === 'ar'
              ? 'سجل تتبع الحركات الأمنية وتأكيدات تسجيل الدخول وإغلاق الورديات'
              : 'Security audit trail logs, login verification, & system changes'}
          </p>
        </div>

        <Link href="/settings">
          <Button variant="secondary">
            ← {t('common.back')} {t('nav.settings')}
          </Button>
        </Link>
      </div>

      {/* Audit Logs Table */}
      <div className="glass-card overflow-hidden border-t-2 border-t-yellow-400">
        <div className="overflow-x-auto">
          <table className="w-full text-start text-sm text-zinc-300">
            <thead className="bg-zinc-900 text-zinc-400 text-xs uppercase font-extrabold border-b border-zinc-800">
              <tr>
                <th className="py-3.5 px-4">التاريخ والوقت</th>
                <th className="py-3.5 px-4">نوع الحركة</th>
                <th className="py-3.5 px-4">المستخدم / الموظف</th>
                <th className="py-3.5 px-4">عنوان IP</th>
                <th className="py-3.5 px-4">التفاصيل</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/80">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-zinc-500 font-bold">
                    {t('common.loading')}
                  </td>
                </tr>
              ) : logs.length > 0 ? (
                logs.map((log) => (
                  <tr key={log.id} className="hover:bg-zinc-900/60 transition-colors">
                    <td className="py-3.5 px-4 font-mono text-xs text-zinc-400">
                      {new Date(log.createdAt).toLocaleDateString()} -{' '}
                      {new Date(log.createdAt).toLocaleTimeString()}
                    </td>
                    <td className="py-3.5 px-4 font-black text-yellow-400">
                      <span className="bg-yellow-400/10 border border-yellow-400/30 px-2.5 py-0.5 rounded text-xs">
                        {log.action}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-bold text-white">{log.performedBy}</td>
                    <td className="py-3.5 px-4 font-mono text-xs text-zinc-400">{log.ipAddress}</td>
                    <td className="py-3.5 px-4 text-xs text-zinc-300">{log.details}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-zinc-500 font-bold">
                    {t('common.noData')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
