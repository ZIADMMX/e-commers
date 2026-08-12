import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';
import { createCouponSchema } from '@/lib/validations';

/**
 * محرك الكوبونات والخصومات الديناميكية (Coupons & Discounts Engine API)
 */
export async function GET() {
  try {
    const session = await getAuthSession();
    if (!session || !['ADMIN', 'SUPER_ADMIN', 'CASHIER'].includes(session.role)) {
      return NextResponse.json({ error: 'غير مصرح للوصول' }, { status: 401 });
    }

    const coupons = await prisma.coupon.findMany({
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json({ coupons });
  } catch (error) {
    console.error('خطأ في جلب الكوبونات:', error);
    return NextResponse.json({ error: 'فشل في جلب قائمة الكوبونات' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const session = await getAuthSession();
    if (!session || !['ADMIN', 'SUPER_ADMIN'].includes(session.role)) {
      return NextResponse.json({ error: 'غير مصرح لك بإنشاء كوبونات خصم جديدة' }, { status: 403 });
    }

    const body = await req.json();
    const result = createCouponSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { error: 'بيانات الكوبون غير صالحة', details: result.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { code, discountType, discountValue, maxUses, minOrderAmount, expiresAt } = result.data;

    // فحص عدم تكرار كود الخصم
    const existing = await prisma.coupon.findUnique({ where: { code } });
    if (existing) {
      return NextResponse.json(
        { error: `كود الخصم (${code}) موجود بالفعل في النظام` },
        { status: 400 }
      );
    }

    const newCoupon = await prisma.coupon.create({
      data: {
        code,
        discountType,
        discountValue,
        maxUses,
        minOrderAmount: minOrderAmount || null,
        expiresAt: expiresAt ? new Date(expiresAt) : null,
        isActive: true,
      },
    });

    return NextResponse.json(
      { message: `تم إنشاء كوبون الخصم (${code}) بنجاح`, coupon: newCoupon },
      { status: 201 }
    );
  } catch (error) {
    console.error('خطأ في إنشاء الكوبون:', error);
    return NextResponse.json({ error: 'فشل في إنشاء كوبون الخصم' }, { status: 500 });
  }
}
