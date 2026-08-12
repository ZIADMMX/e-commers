import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';

/**
 * نقطة الإحصائيات العامة والتحليلات الشاملة للوحة تحكم الأدمن (Dashboard Overview API)
 */
export async function GET() {
  try {
    // 1. فحص الصلاحية: متاح فقط للمدراء (ADMIN & SUPER_ADMIN)
    const session = await getAuthSession();
    if (!session || !['ADMIN', 'SUPER_ADMIN'].includes(session.role)) {
      return NextResponse.json(
        { error: 'غير مصرح لك بعرض لوحة الإحصائيات والتقارير' },
        { status: 403 }
      );
    }

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const sevenDaysFromNow = new Date();
    sevenDaysFromNow.setDate(sevenDaysFromNow.getDate() + 7);

    // 2. الاستعلامات التجميعية الفائقة الأداء متوازية (Parallel Queries)
    const [
      totalMembers,
      activeMembersCount,
      todayAttendanceCount,
      expiringSubscriptionsCount,
      lowStockProductsCount,
      totalPaymentAggregate,
      todayPaymentAggregate,
      revenueByCategory,
      revenueByMethod,
    ] = await Promise.all([
      prisma.member.count(),
      prisma.member.count({ where: { status: 'ACTIVE' } }),
      prisma.attendance.count({ where: { checkIn: { gte: todayStart } } }),
      prisma.memberSubscription.count({
        where: {
          status: 'ACTIVE',
          endDate: { gte: new Date(), lte: sevenDaysFromNow },
        },
      }),
      prisma.product.count({ where: { stock: { lte: 5 }, isAvailable: true } }),
      prisma.payment.aggregate({ _sum: { amount: true } }),
      prisma.payment.aggregate({
        where: { createdAt: { gte: todayStart } },
        _sum: { amount: true },
      }),
      prisma.payment.groupBy({
        by: ['category'],
        _sum: { amount: true },
      }),
      prisma.payment.groupBy({
        by: ['method'],
        _sum: { amount: true },
      }),
    ]);

    const grandTotalRevenue = Number(totalPaymentAggregate._sum.amount || 0);
    const grandTodayRevenue = Number(todayPaymentAggregate._sum.amount || 0);

    const categoriesFormatted = revenueByCategory.reduce(
      (acc, curr) => {
        acc[curr.category] = Number(curr._sum.amount || 0);
        return acc;
      },
      {} as Record<string, number>
    );

    const methodsFormatted = revenueByMethod.reduce(
      (acc, curr) => {
        acc[curr.method] = Number(curr._sum.amount || 0);
        return acc;
      },
      {} as Record<string, number>
    );

    return NextResponse.json({
      overview: {
        members: {
          total: totalMembers,
          active: activeMembersCount,
          inactive: totalMembers - activeMembersCount,
        },
        revenue: {
          grandTotal: grandTotalRevenue,
          todayTotal: grandTodayRevenue,
          byCategory: {
            subscriptions: categoriesFormatted.SUBSCRIPTION || 0,
            posSales: categoriesFormatted.POS_SALE || 0,
            walletTopups: categoriesFormatted.WALLET_TOPUP || 0,
            other: categoriesFormatted.OTHER || 0,
          },
          byMethod: {
            cash: methodsFormatted.CASH || 0,
            card: methodsFormatted.CARD || 0,
            wallet: methodsFormatted.WALLET || 0,
          },
        },
        attendance: {
          todayCount: todayAttendanceCount,
        },
        alerts: {
          expiringSubscriptions7Days: expiringSubscriptionsCount,
          lowStockProducts: lowStockProductsCount,
        },
      },
    });
  } catch (error) {
    console.error('خطأ في جلب إحصائيات لوحة التحكم:', error);
    return NextResponse.json({ error: 'فشل في جلب إحصائيات لوحة التحكم' }, { status: 500 });
  }
}
