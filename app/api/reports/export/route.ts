import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';
import { formatGymDate, formatGymTime } from '@/lib/dates';

/**
 * المحرك المالي لتصدير التقرير المالي بصيغة CSV المتوافقة تماماً مع Microsoft Excel واللغة العربية
 */
export async function GET(req: Request) {
  try {
    // 1. فحص الصلاحيات الأمني: يتاح للمدراء فقط (ADMIN & SUPER_ADMIN)
    const session = await getAuthSession();
    if (!session || !['ADMIN', 'SUPER_ADMIN'].includes(session.role)) {
      return NextResponse.json({ error: 'غير مصرح لك بتصدير التقارير المالية' }, { status: 403 });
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

    // 2. استعلام المعاملات المالية من دفتر الأستاذ العام (Payment Ledger)
    const payments = await prisma.payment.findMany({
      where: whereClause,
      include: {
        member: { select: { name: true, phone: true } },
        staff: { select: { name: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    // ترجمة قيم الـ Enums للغة العربية للتقرير
    const categoryMap: Record<string, string> = {
      SUBSCRIPTION: 'اشتراكات وتجديدات',
      POS_SALE: 'مبيعات المتجر / POS',
      WALLET_TOPUP: 'شحن محفظة',
      REFUND: 'استرداد أموال',
      OTHER: 'أخرى',
    };

    const methodMap: Record<string, string> = {
      CASH: 'نقداً (Cash)',
      CARD: 'بطاقة بانكية (Card)',
      WALLET: 'محفظة إلكترونية (Wallet)',
    };

    // عناوين أعمدة ملف الـ CSV باللغة العربية
    const headers = [
      'معرف العملية',
      'التاريخ',
      'الوقت',
      'المبلغ (ج.م)',
      'فئة المعاملة',
      'طريقة الدفع',
      'اسم العضو',
      'هاتف العضو',
      'الموظف المستلم',
      'الملاحظات / البيان',
    ];

    const csvRows = [headers.join(',')];

    for (const p of payments) {
      const row = [
        `"${p.id}"`,
        `"${formatGymDate(p.createdAt)}"`,
        `"${formatGymTime(p.createdAt)}"`,
        p.amount.toString(),
        `"${categoryMap[p.category] || p.category}"`,
        `"${methodMap[p.method] || p.method}"`,
        `"${p.member?.name || 'زائر / عام'}"`,
        `"${p.member?.phone || '-'}"`,
        `"${p.staff?.name || 'النظام'}"`,
        `"${(p.notes || '').replace(/"/g, '""')}"`,
      ];
      csvRows.push(row.join(','));
    }

    // إضافة وسم UTF-8 BOM لضمان العرض السليم 100% للغة العربية في Microsoft Excel
    const utf8BOM = '\uFEFF';
    const csvContent = utf8BOM + csvRows.join('\n');

    const fileName = `signal-financial-report-${new Date().toISOString().split('T')[0]}.csv`;

    return new Response(csvContent, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${fileName}"`,
      },
    });
  } catch (error) {
    console.error('خطأ أثناء تصدير تقرير CSV المالي:', error);
    return NextResponse.json({ error: 'فشل في تصدير التقرير المالي' }, { status: 500 });
  }
}
