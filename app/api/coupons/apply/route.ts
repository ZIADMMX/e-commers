import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';
import { applyCouponSchema } from '@/lib/validations';

/**
 * فحص وتطبيق كوبون الخصم وحساب القيمة النهائية (Validate & Apply Coupon API)
 */
export async function POST(req: Request) {
  try {
    const session = await getAuthSession();
    if (!session) {
      return NextResponse.json({ error: 'غير مصرح للوصول' }, { status: 401 });
    }

    const body = await req.json();
    const result = applyCouponSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { error: 'بيانات الكوبون غير صالحة', details: result.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { code, amount } = result.data;

    // 1. البحث عن الكوبون
    const coupon = await prisma.coupon.findUnique({
      where: { code },
    });

    if (!coupon || !coupon.isActive) {
      return NextResponse.json({ error: 'كود الخصم غير صالح أو ملغى' }, { status: 404 });
    }

    // 2. فحص تاريخ الصلاحية
    if (coupon.expiresAt && new Date() > new Date(coupon.expiresAt)) {
      return NextResponse.json({ error: 'انتهت صلاحية كود الخصم هذا' }, { status: 400 });
    }

    // 3. فحص الحد الأقصى للاستخدامات
    if (coupon.usedCount >= coupon.maxUses) {
      return NextResponse.json(
        { error: 'تم تجاوز الحد الأقصى لاستخدامات كود الخصم هذا' },
        { status: 400 }
      );
    }

    // 4. فحص الحد الأدنى لمبلغ الطلب
    if (coupon.minOrderAmount && amount < Number(coupon.minOrderAmount)) {
      return NextResponse.json(
        { error: `الحد الأدنى للاستفادة من الكوبون هو ${coupon.minOrderAmount} ج.م` },
        { status: 400 }
      );
    }

    // 5. حساب قيمة الخصم والمبلغ النهائي
    let discountAmount = 0;
    const discountVal = Number(coupon.discountValue);

    if (coupon.discountType === 'PERCENTAGE') {
      discountAmount = (amount * discountVal) / 100;
    } else {
      discountAmount = discountVal;
    }

    // الحماية من الخصم السلبي
    discountAmount = Math.min(amount, Math.max(0, discountAmount));
    const finalAmount = Math.max(0, amount - discountAmount);

    return NextResponse.json({
      valid: true,
      code: coupon.code,
      discountType: coupon.discountType,
      discountValue: discountVal,
      originalAmount: amount,
      discountAmount: Math.round(discountAmount * 100) / 100,
      finalAmount: Math.round(finalAmount * 100) / 100,
      message: `تم تطبيق الخصم بنجاح 🎉 (خصم: ${Math.round(discountAmount * 100) / 100} ج.م)`,
    });
  } catch (error) {
    console.error('خطأ في تطبيق الكوبون:', error);
    return NextResponse.json({ error: 'فشل في التحقق من كود الخصم' }, { status: 500 });
  }
}
