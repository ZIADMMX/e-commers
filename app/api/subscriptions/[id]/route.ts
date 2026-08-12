import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';
import { updateSubscriptionSchema } from '@/lib/validations';

/**
 * جلب تفاصيل باقة اشتراك واحدة
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await getAuthSession();
    if (!session) {
      return NextResponse.json({ error: 'غير مصرح للوصول' }, { status: 401 });
    }

    const { id } = await params;
    const subscription = await prisma.subscription.findUnique({
      where: { id },
    });

    if (!subscription) {
      return NextResponse.json({ error: 'باقة الاشتراك غير موجودة' }, { status: 404 });
    }

    return NextResponse.json({ subscription });
  } catch (error) {
    console.error('فشل جلب باقة الاشتراك:', error);
    return NextResponse.json({ error: 'فشل في جلب تفاصيل باقة الاشتراك' }, { status: 500 });
  }
}

/**
 * تحديث بيانات أو أسعار أو مدة باقة الاشتراك (خاص بالآدمن ومدير النظام)
 */
export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await getAuthSession();
    if (!session || !['ADMIN', 'SUPER_ADMIN'].includes(session.role)) {
      return NextResponse.json(
        { error: 'غير مصرح لك بتعديل باقات الاشتراكات. فقط مدير النظام يمكنه ذلك.' },
        { status: 403 }
      );
    }

    const { id } = await params;
    const body = await req.json();
    const result = updateSubscriptionSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { error: 'بيانات التعديل غير صالحة', details: result.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const existing = await prisma.subscription.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: 'باقة الاشتراك غير موجودة' }, { status: 404 });
    }

    const updatedPlan = await prisma.subscription.update({
      where: { id },
      data: {
        ...result.data,
      },
    });

    return NextResponse.json({
      message: 'تم تحديث بيانات وسعر باقة الاشتراك بنجاح',
      subscription: updatedPlan,
    });
  } catch (error) {
    console.error('فشل تحديث باقة الاشتراك:', error);
    return NextResponse.json({ error: 'فشل في تحديث بيانات باقة الاشتراك' }, { status: 500 });
  }
}

/**
 * تعطيل أو حذف باقة اشتراك من القائمة النشطة (Soft Delete / Deactivate)
 */
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await getAuthSession();
    if (!session || !['ADMIN', 'SUPER_ADMIN'].includes(session.role)) {
      return NextResponse.json(
        { error: 'غير مصرح لك بحذف أو تعطيل باقة الاشتراك' },
        { status: 403 }
      );
    }

    const { id } = await params;
    const existing = await prisma.subscription.findUnique({ where: { id } });

    if (!existing) {
      return NextResponse.json({ error: 'باقة الاشتراك غير موجودة' }, { status: 404 });
    }

    await prisma.subscription.update({
      where: { id },
      data: { isActive: false },
    });

    return NextResponse.json({ message: 'تم إيقاف/تعطيل باقة الاشتراك من القائمة النشطة' });
  } catch (error) {
    console.error('فشل حذف باقة الاشتراك:', error);
    return NextResponse.json({ error: 'فشل في تعطيل باقة الاشتراك' }, { status: 500 });
  }
}
