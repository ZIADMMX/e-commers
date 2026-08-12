import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';
import { publishOccupancyUpdate } from '@/lib/realtime';

const MAX_GYM_CAPACITY = Number(process.env.MAX_GYM_CAPACITY) || 150;

/**
 * محرك التكدس والسعة اللحظية وأوقات الذروة (Real-Time Gym Occupancy & Peak Hours API)
 */
export async function GET() {
  try {
    const session = await getAuthSession();
    if (!session) {
      return NextResponse.json({ error: 'غير مصرح للوصول (Unauthorized)' }, { status: 401 });
    }

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    // 1. حساب عدد الأعضاء الموجدين حالياً داخل الصالة (حضور بدون انصراف)
    const currentlyInsideCount = await prisma.attendance.count({
      where: {
        checkIn: { gte: todayStart },
        checkOut: null,
      },
    });

    // 2. حساب نسبة الإشغال اللحظية
    const occupancyRate = Math.min(
      100,
      Math.round((currentlyInsideCount / MAX_GYM_CAPACITY) * 100)
    );

    // 3. تحليل أوقات الذروة الإحصائية لليوم (Peak Hours Analytics)
    const todayAttendances = await prisma.attendance.findMany({
      where: { checkIn: { gte: todayStart } },
      select: { checkIn: true },
    });

    // تجميع الحضور حسب ساعات اليوم (00:00 إلى 23:00)
    const hourlyCounts = new Array(24).fill(0);
    todayAttendances.forEach((att) => {
      const hour = new Date(att.checkIn).getHours();
      hourlyCounts[hour]++;
    });

    const hourlyBreakdown = hourlyCounts.map((count, hour) => ({
      hour: `${hour.toString().padStart(2, '0')}:00`,
      count,
    }));

    // تحديد ساعة الذروة القصوى اليوم
    let maxHour = '18:00';
    let maxCount = 0;
    hourlyCounts.forEach((count, h) => {
      if (count > maxCount) {
        maxCount = count;
        maxHour = `${h.toString().padStart(2, '0')}:00`;
      }
    });

    const occupancyData = {
      currentlyInside: currentlyInsideCount,
      maxCapacity: MAX_GYM_CAPACITY,
      occupancyRate,
      status: occupancyRate >= 90 ? 'CRITICAL' : occupancyRate >= 70 ? 'HIGH' : 'NORMAL',
      peakHourToday: maxHour,
      peakHourCount: maxCount,
      hourlyBreakdown,
    };

    // بث تحديث التكدس اللحظي عبر Redis Pub/Sub
    publishOccupancyUpdate(occupancyData);

    return NextResponse.json(occupancyData);
  } catch (error) {
    console.error('خطأ في جلب بيانات التكدس اللحظية:', error);
    return NextResponse.json({ error: 'فشل في جلب إحصائيات التكدس اللحظية' }, { status: 500 });
  }
}
