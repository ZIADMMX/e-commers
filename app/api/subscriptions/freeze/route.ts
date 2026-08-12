import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';
import { freezeSubscriptionSchema } from '@/lib/validations';
import { addDays } from 'date-fns';

/**
 * محرك تجميد الاشتراكات وتمديد تواريخ النهاية أوتوماتيكياً (Subscription Freeze Engine)
 */
export async function POST(req: Request) {
  try {
    const session = await getAuthSession();
    if (!session || !['ADMIN', 'SUPER_ADMIN', 'CASHIER'].includes(session.role)) {
      return NextResponse.json({ error: 'غير مصرح لك بتجميد اشتراكات الأعضاء' }, { status: 403 });
    }

    const body = await req.json();
    const result = freezeSubscriptionSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { error: 'بيانات التجميد غير صالحة', details: result.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { memberSubscriptionId, daysCount, reason, startDate: reqStartDate } = result.data;

    // 1. البحث عن اشتراك العضو ومطابقة حالته
    const memberSub = await prisma.memberSubscription.findUnique({
      where: { id: memberSubscriptionId },
      include: { member: true, subscription: true },
    });

    if (!memberSub) {
      return NextResponse.json({ error: 'اشتراك العضو غير موجود' }, { status: 404 });
    }

    if (memberSub.status !== 'ACTIVE') {
      return NextResponse.json(
        { error: `لا يمكن تجميد هذا الاشتراك لأنه بحالة (${memberSub.status}) وليس نشطاً` },
        { status: 400 }
      );
    }

    const startDate = reqStartDate ? new Date(reqStartDate) : new Date();
    const freezeEndDate = addDays(startDate, daysCount);

    // 2. تمديد تاريخ نهاية الاشتراك الأصلي بنفس عدد أيام التجميد
    const newSubEndDate = addDays(new Date(memberSub.endDate), daysCount);

    // 3. تنفيذ العملية التجمعية (Atomic Transaction): إنشاء طلب التجميد وتحديث تمديد الاشتراك
    const [freezeRecord, updatedSub] = await prisma.$transaction([
      prisma.subscriptionFreeze.create({
        data: {
          memberSubscriptionId,
          startDate,
          endDate: freezeEndDate,
          daysCount,
          reason: reason || null,
          status: 'ACTIVE',
        },
      }),
      prisma.memberSubscription.update({
        where: { id: memberSubscriptionId },
        data: {
          status: 'FROZEN',
          endDate: newSubEndDate,
          notes: `تم تجميد الاشتراك لمدة ${daysCount} يوماً حتى ${freezeEndDate.toISOString().split('T')[0]}. تاريخ الانتهاء الجديد: ${newSubEndDate.toISOString().split('T')[0]}`,
        },
      }),
    ]);

    return NextResponse.json({
      message: `تم تجميد اشتراك العضو (${memberSub.member.name}) بنجاح لمدة ${daysCount} يوماً وتأجيل تاريخ النهاية`,
      freeze: freezeRecord,
      updatedSubscription: updatedSub,
    });
  } catch (error) {
    console.error('خطأ في تجميد الاشتراك:', error);
    return NextResponse.json({ error: 'فشل في تجميد الاشتراك' }, { status: 500 });
  }
}

/**
 * جلب سجل التجميدات السابقة والنشطة
 */
export async function GET(req: Request) {
  try {
    const session = await getAuthSession();
    if (!session) {
      return NextResponse.json({ error: 'غير مصرح للوصول' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const memberSubscriptionId = searchParams.get('memberSubscriptionId');

    const freezes = await prisma.subscriptionFreeze.findMany({
      where: memberSubscriptionId ? { memberSubscriptionId } : {},
      include: {
        memberSubscription: {
          include: {
            member: { select: { id: true, name: true, phone: true } },
            subscription: { select: { name: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json({ freezes });
  } catch (error) {
    console.error('جلب طلبات التجميد error:', error);
    return NextResponse.json({ error: 'فشل في جلب سجلات التجميد' }, { status: 500 });
  }
}
