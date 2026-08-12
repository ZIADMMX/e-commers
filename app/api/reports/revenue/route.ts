import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';

/**
 * محرك التحيليات المالية وتقارير الإيرادات المتقدمة (Financial Analytics API)
 * يدعم التصفية حسب التاريخ، الموظف، فئة العملية، وطريقة الدفع مع حساب الاتجاهات اليومية (Daily Trends)
 */
export async function GET(req: Request) {
  try {
    // 1. فحص صلاحيات الوصول: متاح فقط للمدراء (ADMIN & SUPER_ADMIN)
    const session = await getAuthSession();
    if (!session || !['ADMIN', 'SUPER_ADMIN'].includes(session.role)) {
      return NextResponse.json(
        { error: 'غير مصرح بعرض تقارير الإيرادات الممالية' },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const startDateParam = searchParams.get('startDate');
    const endDateParam = searchParams.get('endDate');
    const categoryParam = searchParams.get('category');
    const methodParam = searchParams.get('method');
    const staffIdParam = searchParams.get('staffId');

    const startDate = startDateParam
      ? new Date(startDateParam)
      : new Date(new Date().setDate(new Date().getDate() - 30));
    const endDate = endDateParam ? new Date(endDateParam) : new Date();

    const whereClause: any = {
      createdAt: { gte: startDate, lte: endDate },
    };

    if (categoryParam) {
      whereClause.category = categoryParam;
    }
    if (methodParam) {
      whereClause.method = methodParam;
    }
    if (staffIdParam) {
      whereClause.staffId = staffIdParam;
    }

    // 2. الاستعلام المتوازي لرفع الأداء والحصول على التحليلات المالية المجمعة
    const [payments, totalAggregate, categoryBreakdown, methodBreakdown, staffBreakdown] =
      await Promise.all([
        prisma.payment.findMany({
          where: whereClause,
          include: {
            member: { select: { id: true, name: true, phone: true } },
            staff: { select: { id: true, name: true, role: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 200,
        }),
        prisma.payment.aggregate({
          where: whereClause,
          _sum: { amount: true },
          _avg: { amount: true },
          _count: { id: true },
        }),
        prisma.payment.groupBy({
          by: ['category'],
          where: whereClause,
          _sum: { amount: true },
          _count: { id: true },
        }),
        prisma.payment.groupBy({
          by: ['method'],
          where: whereClause,
          _sum: { amount: true },
          _count: { id: true },
        }),
        prisma.payment.groupBy({
          by: ['staffId'],
          where: whereClause,
          _sum: { amount: true },
          _count: { id: true },
        }),
      ]);

    const totalRevenue = Number(totalAggregate._sum.amount || 0);
    const totalTransactions = totalAggregate._count.id || 0;
    const averageTransaction = Number(totalAggregate._avg.amount || 0);

    // تجميع الإيرادات حسب الفئة
    const categoriesFormatted = categoryBreakdown.reduce(
      (acc, curr) => {
        acc[curr.category] = {
          total: Number(curr._sum.amount || 0),
          count: curr._count.id,
        };
        return acc;
      },
      {} as Record<string, { total: number; count: number }>
    );

    // تجميع الإيرادات حسب طريقة الدفع
    const methodsFormatted = methodBreakdown.reduce(
      (acc, curr) => {
        acc[curr.method] = {
          total: Number(curr._sum.amount || 0),
          count: curr._count.id,
        };
        return acc;
      },
      {} as Record<string, { total: number; count: number }>
    );

    // تجميع الرسم البياني اليومي للإيرادات (Daily Revenue Trend)
    const dailyMap = new Map<string, number>();
    payments.forEach((p) => {
      const dateKey = p.createdAt.toISOString().split('T')[0];
      const currentVal = dailyMap.get(dateKey) || 0;
      dailyMap.set(dateKey, currentVal + Number(p.amount));
    });

    const dailyTrends = Array.from(dailyMap.entries()).map(([date, revenue]) => ({
      date,
      revenue,
    }));

    return NextResponse.json({
      period: {
        startDate,
        endDate,
      },
      summary: {
        totalRevenue,
        totalTransactions,
        averageTransaction: Math.round(averageTransaction * 100) / 100,
        byCategory: {
          subscriptions: categoriesFormatted.SUBSCRIPTION || { total: 0, count: 0 },
          posSales: categoriesFormatted.POS_SALE || { total: 0, count: 0 },
          walletTopups: categoriesFormatted.WALLET_TOPUP || { total: 0, count: 0 },
          refunds: categoriesFormatted.REFUND || { total: 0, count: 0 },
          other: categoriesFormatted.OTHER || { total: 0, count: 0 },
        },
        byMethod: {
          cash: methodsFormatted.CASH || { total: 0, count: 0 },
          card: methodsFormatted.CARD || { total: 0, count: 0 },
          wallet: methodsFormatted.WALLET || { total: 0, count: 0 },
        },
      },
      dailyTrends,
      recentPayments: payments,
    });
  } catch (error) {
    console.error('خطأ في جلب تقارير الإيرادات المالية:', error);
    return NextResponse.json(
      { error: 'فشل في جلب تقارير الإيرادات والتحليلات المالية' },
      { status: 500 }
    );
  }
}
