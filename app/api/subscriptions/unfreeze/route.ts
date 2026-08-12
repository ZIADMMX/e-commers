import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';
import { unfreezeSubscriptionSchema } from '@/lib/validations';

/**
 * استئناف وإلغاء تجميد الاشتراك وإعادته للحالة النشطة (Unfreeze Subscription API)
 */
export async function POST(req: Request) {
  try {
    const session = await getAuthSession();
    if (!session || !['ADMIN', 'SUPER_ADMIN', 'CASHIER'].includes(session.role)) {
      return NextResponse.json({ error: 'غير مصرح لك بإلغاء تجميد الاشتراك' }, { status: 403 });
    }

    const body = await req.json();
    const result = unfreezeSubscriptionSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { error: 'بيانات إلغاء التجميد غير صالحة', details: result.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { freezeId } = result.data;

    const freezeRecord = await prisma.subscriptionFreeze.findUnique({
      where: { id: freezeId },
      include: { memberSubscription: { include: { member: true } } },
    });

    if (!freezeRecord) {
      return NextResponse.json({ error: 'سجل التجميد غير موجود' }, { status: 404 });
    }

    if (freezeRecord.status !== 'ACTIVE') {
      return NextResponse.json({ error: 'طلب التجميد هذا غير نشط بالفعل' }, { status: 400 });
    }

    // تحديث سجل التجميد ليصبح مكتظلاً وإعادة الاشتراك إلى ACTIVE
    const [updatedFreeze, updatedSub] = await prisma.$transaction([
      prisma.subscriptionFreeze.update({
        where: { id: freezeId },
        data: { status: 'COMPLETED' },
      }),
      prisma.memberSubscription.update({
        where: { id: freezeRecord.memberSubscriptionId },
        data: { status: 'ACTIVE' },
      }),
    ]);

    return NextResponse.json({
      message: `تم إلغاء تجميد اشتراك العضو (${freezeRecord.memberSubscription.member.name}) وإعادته للعمل بنجاح`,
      freeze: updatedFreeze,
      subscription: updatedSub,
    });
  } catch (error) {
    console.error('خطأ في استئناف الاشتراك:', error);
    return NextResponse.json({ error: 'فشل في استئناف الاشتراك' }, { status: 500 });
  }
}
