import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';
import { formatGymDate } from '@/lib/dates';

/**
 * المحرك الآمن لإنشاء وتنزيل نسخة احتياطية لكافة بيانات النظام بصيغة JSON المحصنة (Automated Database Backup Engine)
 */
export async function GET() {
  try {
    // 1. فحص الصلاحيات الصارم: متاح فقط للـ SUPER_ADMIN
    const session = await getAuthSession();
    if (!session || session.role !== 'SUPER_ADMIN') {
      return NextResponse.json(
        { error: 'غير مصرح لك بتنزيل النسخ الاحتياطية لقاعدة البيانات (SUPER_ADMIN Only)' },
        { status: 403 }
      );
    }

    // 2. تجميع كائنات قاعدة البيانات بحرص
    const [
      users,
      members,
      subscriptions,
      memberSubscriptions,
      products,
      categories,
      sales,
      payments,
      coupons,
    ] = await Promise.all([
      prisma.user.findMany({
        select: { id: true, name: true, email: true, role: true, isActive: true, createdAt: true },
      }),
      prisma.member.findMany({
        include: { wallet: true },
      }),
      prisma.subscription.findMany(),
      prisma.memberSubscription.findMany(),
      prisma.product.findMany(),
      prisma.category.findMany(),
      prisma.sale.findMany({ include: { items: true } }),
      prisma.payment.findMany(),
      prisma.coupon.findMany(),
    ]);

    const backupPayload = {
      system: 'Signal Gym SaaS',
      version: '1.0.0',
      exportedAt: new Date().toISOString(),
      exportedBy: session.email,
      data: {
        users,
        members,
        subscriptions,
        memberSubscriptions,
        products,
        categories,
        sales,
        payments,
        coupons,
      },
    };

    const fileName = `signal-db-backup-${new Date().toISOString().split('T')[0]}.json`;
    const jsonContent = JSON.stringify(backupPayload, null, 2);

    return new Response(jsonContent, {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="${fileName}"`,
      },
    });
  } catch (error) {
    console.error('خطأ في إنشاء النسخة الاحتياطية:', error);
    return NextResponse.json({ error: 'فشل في إنشاء النسخة الاحتياطية' }, { status: 500 });
  }
}
