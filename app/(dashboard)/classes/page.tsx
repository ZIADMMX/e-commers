'use client';

import React, { useState, useEffect } from 'react';
import { useTranslation } from '@/lib/i18n/context';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { Input } from '@/components/ui/input';

interface GymClass {
  id: string;
  name: string;
  instructor: string;
  capacity: number;
  bookedCount?: number;
  scheduleTime: string;
}

export default function ClassesPage() {
  const { t, locale } = useTranslation();
  const [classes, setClasses] = useState<GymClass[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Form state
  const [className, setClassName] = useState('');
  const [instructor, setInstructor] = useState('');
  const [capacity, setCapacity] = useState('20');
  const [scheduleTime, setScheduleTime] = useState('Daily 18:00');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetchClasses();
  }, []);

  const fetchClasses = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/classes');
      if (res.ok) {
        const data = await res.json();
        setClasses(data.classes || []);
      }
    } catch (err) {
      console.error('Fetch classes error:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateClass = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      const res = await fetch('/api/classes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: className,
          instructor,
          capacity: parseInt(capacity),
          scheduleTime,
        }),
      });

      if (res.ok) {
        setIsModalOpen(false);
        setClassName('');
        setInstructor('');
        fetchClasses();
      } else {
        alert('فشل في إضافة الحصة');
      }
    } catch (err) {
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 glass-card p-6 border-l-4 border-l-yellow-400">
        <div>
          <h1 className="text-2xl font-black text-white flex items-center gap-2 uppercase">
            <span>🏋️</span> {t('classes.title')}
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            {locale === 'ar'
              ? 'جدول الحصص والتمارين الجماعية وحجوزات الأعضاء'
              : 'Group workout schedules, instructors, & seat bookings'}
          </p>
        </div>

        <Button onClick={() => setIsModalOpen(true)}>➕ {t('classes.addClass')}</Button>
      </div>

      {/* Class Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {loading ? (
          <div className="col-span-full py-12 text-center text-zinc-500 font-bold glass-card">
            {t('common.loading')}
          </div>
        ) : classes.length > 0 ? (
          classes.map((c) => {
            const booked = c.bookedCount || 0;
            const percent = Math.min(100, Math.round((booked / c.capacity) * 100));

            return (
              <Card key={c.id} hoverable className="space-y-4 flex flex-col justify-between">
                <div>
                  <div className="flex justify-between items-start">
                    <h3 className="font-black text-lg text-white">{c.name}</h3>
                    <span className="bg-yellow-400/10 text-yellow-400 border border-yellow-400/40 text-xs px-2.5 py-0.5 rounded-full font-bold">
                      {c.scheduleTime}
                    </span>
                  </div>
                  <p className="text-xs font-bold text-zinc-400 mt-2">
                    المدرب: <strong className="text-white">{c.instructor}</strong>
                  </p>
                </div>

                <div className="space-y-2">
                  <div className="flex justify-between items-center text-xs font-bold text-zinc-400">
                    <span>
                      المقاعد المحجوزة: {booked} / {c.capacity}
                    </span>
                    <span className="text-yellow-400 font-black">{percent}%</span>
                  </div>
                  <div className="w-full bg-zinc-900 rounded-full h-3 overflow-hidden border border-zinc-800 p-0.5">
                    <div
                      className="h-full rounded-full bg-yellow-400 transition-all duration-300"
                      style={{ width: `${percent}%` }}
                    ></div>
                  </div>
                  <Button className="w-full mt-2" size="sm">
                    🎟️ {t('classes.bookNow')}
                  </Button>
                </div>
              </Card>
            );
          })
        ) : (
          <div className="col-span-full py-12 text-center text-zinc-500 font-bold glass-card">
            لا توجد حصص رياضية مضافة حتى الآن
          </div>
        )}
      </div>

      {/* Add Class Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={t('classes.addClass')}
      >
        <form onSubmit={handleCreateClass} className="space-y-4">
          <Input
            label={t('classes.className')}
            required
            value={className}
            onChange={(e) => setClassName(e.target.value)}
            placeholder="تمارين الزومبا / CrossFit"
            icon="🏋️"
          />
          <Input
            label={t('classes.instructor')}
            required
            value={instructor}
            onChange={(e) => setInstructor(e.target.value)}
            placeholder="كابتن كابوريا"
            icon="🧢"
          />
          <Input
            label={t('classes.capacity')}
            type="number"
            required
            value={capacity}
            onChange={(e) => setCapacity(e.target.value)}
            placeholder="25"
            icon="👥"
          />
          <Input
            label={t('classes.scheduleTime')}
            required
            value={scheduleTime}
            onChange={(e) => setScheduleTime(e.target.value)}
            placeholder="يومياً 07:00 مساءً"
            icon="🕒"
          />
          <div className="flex justify-end gap-3 pt-2 border-t border-zinc-800">
            <Button variant="secondary" onClick={() => setIsModalOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" isLoading={submitting}>
              {t('common.save')}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
