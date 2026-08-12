import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';

export async function GET(req: Request) {
  try {
    const session = await getAuthSession();
    if (!session) {
      return NextResponse.json({ error: 'غير مصرح للوصول' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const startDateParam = searchParams.get('startDate');
    const endDateParam = searchParams.get('endDate');

    const startDate = startDateParam
      ? new Date(startDateParam)
      : new Date(new Date().setDate(new Date().getDate() - 7));
    const endDate = endDateParam ? new Date(endDateParam) : new Date();

    const attendances = await prisma.attendance.findMany({
      where: {
        checkIn: { gte: startDate, lte: endDate },
      },
      include: {
        member: {
          select: {
            id: true,
            name: true,
            phone: true,
            qrCode: true,
          },
        },
      },
      orderBy: { checkIn: 'desc' },
    });

    // Calculate hourly peak distribution (00:00 - 23:00)
    const hourlyPeakDistribution: Record<number, number> = {};
    for (let hour = 0; hour < 24; hour++) {
      hourlyPeakDistribution[hour] = 0;
    }

    attendances.forEach((att) => {
      const hour = new Date(att.checkIn).getHours();
      hourlyPeakDistribution[hour] = (hourlyPeakDistribution[hour] || 0) + 1;
    });

    return NextResponse.json({
      period: {
        startDate,
        endDate,
      },
      totalCheckIns: attendances.length,
      hourlyPeakDistribution,
      attendances: attendances.slice(0, 100),
    });
  } catch (error) {
    console.error('Fetch Attendance Reports Error:', error);
    return NextResponse.json({ error: 'فشل في جلب تقارير الحضور' }, { status: 500 });
  }
}
