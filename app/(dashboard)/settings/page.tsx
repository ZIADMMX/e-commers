'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useTranslation } from '@/lib/i18n/context';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export default function SettingsPage() {
  const { t, locale } = useTranslation();
  const [gymName, setGymName] = useState('Signal Power Gym');
  const [openTime, setOpenTime] = useState('06:00');
  const [closeTime, setCloseTime] = useState('23:59');
  const [mqttBroker, setMqttBroker] = useState('mqtt://hardware.signal.internal');
  const [relayPin, setRelayPin] = useState('GPIO_18');
  const [saving, setSaving] = useState(false);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      await new Promise((resolve) => setTimeout(resolve, 800));
      alert('🎉 تم حفظ الإعدادات بنجاح!');
    } finally {
      setSaving(false);
    }
  };

  const handleCloseShift = async () => {
    if (
      confirm(
        locale === 'ar'
          ? 'هل أنت متأكد من إغلاق الوردية المالية الحالية وطباعة تقرير التصفية؟'
          : 'Close financial shift & print summary report?'
      )
    ) {
      alert('🎉 تم إغلاق الوردية وتصفية الخزينة بنجاح!');
    }
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 glass-card p-6 border-l-4 border-l-yellow-400">
        <div>
          <h1 className="text-2xl font-black text-white flex items-center gap-2 uppercase">
            <span>⚙️</span> {t('settings.title')}
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            {locale === 'ar'
              ? 'إعدادات الجيم، مواعيد العمل، الورديات المالية، وربط البوابات'
              : 'Gym settings, operating hours, shift closure, & hardware gates'}
          </p>
        </div>

        <Link href="/settings/audit-logs">
          <Button variant="outline">🛡️ {t('settings.auditLogsTitle')}</Button>
        </Link>
      </div>

      <form onSubmit={handleSaveSettings} className="space-y-6">
        {/* Gym General Settings */}
        <Card className="space-y-4">
          <h3 className="text-lg font-black text-white flex items-center gap-2 border-b border-zinc-800 pb-3">
            <span>🏢</span> {t('settings.gymName')}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="اسم المنشأة"
              value={gymName}
              onChange={(e) => setGymName(e.target.value)}
              icon="🏋️"
            />
            <Input label="العملة الرسمية" value="جنيه مصري (EGP)" disabled icon="💵" />
          </div>
        </Card>

        {/* Operating Hours & Shift Management */}
        <Card className="space-y-4">
          <h3 className="text-lg font-black text-white flex items-center gap-2 border-b border-zinc-800 pb-3">
            <span>🕒</span> {t('settings.operatingHours')}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label={t('settings.openTime')}
              type="time"
              value={openTime}
              onChange={(e) => setOpenTime(e.target.value)}
              icon="🌅"
            />
            <Input
              label={t('settings.closeTime')}
              type="time"
              value={closeTime}
              onChange={(e) => setCloseTime(e.target.value)}
              icon="🌃"
            />
          </div>

          <div className="pt-4 border-t border-zinc-800 flex justify-between items-center">
            <div>
              <h4 className="font-bold text-sm text-white">{t('settings.shiftClosure')}</h4>
              <p className="text-xs text-zinc-400">تصفية إيرادات الكاشير وإغلاق وردية اليوم</p>
            </div>
            <Button type="button" variant="danger" onClick={handleCloseShift}>
              🔒 إغلاق الوردية الآن
            </Button>
          </div>
        </Card>

        {/* Gate Hardware Integration (MQTT / Relay Pin) */}
        <Card className="space-y-4">
          <h3 className="text-lg font-black text-white flex items-center gap-2 border-b border-zinc-800 pb-3">
            <span>🚪</span> {t('settings.gateHardware')}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="عنوان خادم الـ MQTT"
              value={mqttBroker}
              onChange={(e) => setMqttBroker(e.target.value)}
              icon="🌐"
            />
            <Input
              label={t('settings.relayPin')}
              value={relayPin}
              onChange={(e) => setRelayPin(e.target.value)}
              icon="⚡"
            />
          </div>
        </Card>

        <div className="flex justify-end">
          <Button type="submit" isLoading={saving} size="lg">
            💾 {t('common.save')} الإعدادات
          </Button>
        </div>
      </form>
    </div>
  );
}
