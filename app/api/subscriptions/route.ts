import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';
import { createSubscriptionSchema } from '@/lib/validations';

export async function GET() {
  try {
    const session = await getAuthSession();
    if (!session) {
      return NextResponse.json({ error: 'غير مصرح للوصول (Unauthorized)' }, { status: 401 });
    }

    const subscriptions = await prisma.subscription.findMany({
      where: { isActive: true },
      orderBy: { price: 'asc' },
    });

    return NextResponse.json({ subscriptions });
  } catch (error) {
    console.error('Fetch Subscriptions Error:', error);
    return NextResponse.json({ error: 'Failed to fetch subscription plans' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    // 1. Broken Access Control & RBAC Check: Only Admins can create subscription plans
    const session = await getAuthSession();
    if (!session || !['ADMIN', 'SUPER_ADMIN'].includes(session.role)) {
      return NextResponse.json(
        { error: 'غير مصرح لك بإضافة خطط اشتراك جديدة. فقط مدير النظام يمكنه ذلك.' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const result = createSubscriptionSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { error: 'بيانات غير صالحة', details: result.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { name, durationDays, price, description } = result.data;

    const newPlan = await prisma.subscription.create({
      data: {
        name,
        durationDays: Number(durationDays),
        price: Number(price),
        description: description || null,
      },
    });

    return NextResponse.json(
      { message: 'تم إنشاء خطة الاشتراك بنجاح', subscription: newPlan },
      { status: 201 }
    );
  } catch (error) {
    console.error('Create Subscription Error:', error);
    return NextResponse.json({ error: 'Failed to create subscription plan' }, { status: 500 });
  }
}
