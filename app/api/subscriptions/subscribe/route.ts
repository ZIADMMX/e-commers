import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';
import { subscribeMemberSchema } from '@/lib/validations';
import { calculateSubscriptionEndDate } from '@/lib/dates';

export async function POST(req: Request) {
  try {
    // 1. Session Guard
    const session = await getAuthSession();
    if (!session) {
      return NextResponse.json({ error: 'غير مصرح للوصول (Unauthorized)' }, { status: 401 });
    }

    const body = await req.json();
    const result = subscribeMemberSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { error: 'بيانات الاشتراك غير صالحة', details: result.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { memberId, subscriptionId, paymentMethod, notes } = result.data;

    // 2. Fetch Member & Subscription Plan
    const member = await prisma.member.findUnique({
      where: { id: memberId },
      include: { wallet: true },
    });

    if (!member) {
      return NextResponse.json({ error: 'العضو غير موجود' }, { status: 404 });
    }

    const plan = await prisma.subscription.findUnique({
      where: { id: subscriptionId },
    });

    if (!plan || !plan.isActive) {
      return NextResponse.json({ error: 'خطة الاشتراك غير متوفرة أو غير نشطة' }, { status: 404 });
    }

    const planPrice = Number(plan.price);

    // 3. Pre-check Wallet existence if payment method is WALLET
    if (paymentMethod === 'WALLET' && !member.wallet) {
      return NextResponse.json({ error: 'العضو لا يملك محفظة إلكترونية' }, { status: 400 });
    }

    // 4. Calculate End Date using date-fns
    const startDate = new Date();
    const endDate = calculateSubscriptionEndDate(startDate, plan.durationDays);

    // 5. Atomic Transaction: Race-Condition Safe Wallet Deduction + Subscription Creation + Central Ledger Entry
    try {
      const newSubscription = await prisma.$transaction(async (tx) => {
        // 5a. Expire previous active subscriptions for clean state
        await tx.memberSubscription.updateMany({
          where: { memberId, status: 'ACTIVE' },
          data: { status: 'EXPIRED' },
        });

        // 5b. Create Member Subscription Record with staff Audit Log (createdByUserId)
        const sub = await tx.memberSubscription.create({
          data: {
            memberId,
            subscriptionId,
            createdByUserId: session.userId,
            startDate,
            endDate,
            paidAmount: planPrice,
            notes: notes || `طريقة الدفع: ${paymentMethod}`,
          },
          include: {
            subscription: true,
            member: true,
            createdByUser: {
              select: { id: true, name: true, role: true },
            },
          },
        });

        // 5c. Atomic Race-Condition Safe Wallet Deduction (PostgreSQL Row Lock)
        if (paymentMethod === 'WALLET' && member.wallet) {
          const updateResult = await tx.wallet.updateMany({
            where: {
              id: member.wallet.id,
              balance: { gte: planPrice }, // Atomic Guard: Ensures balance >= planPrice at execution time
            },
            data: {
              balance: {
                decrement: planPrice,
              },
            },
          });

          if (updateResult.count === 0) {
            throw new Error('INSUFFICIENT_WALLET_BALANCE');
          }

          // Record Wallet Transaction with referenceId audit traceability
          await tx.walletTransaction.create({
            data: {
              walletId: member.wallet.id,
              amount: planPrice,
              type: 'SUBSCRIPTION_PAYMENT',
              referenceId: sub.id,
              description: `اشتراك في خطة: ${plan.name}`,
            },
          });
        }

        // 5d. Atomic Central Ledger Entry (Payment Model)
        await tx.payment.create({
          data: {
            amount: planPrice,
            method: paymentMethod,
            category: 'SUBSCRIPTION',
            memberId,
            staffId: session.userId,
            referenceId: sub.id,
            notes: `اشتراك في خطة: ${plan.name}`,
          },
        });

        return sub;
      });

      return NextResponse.json(
        {
          message: `تم التجديد/الاشتراك في خطة (${plan.name}) بنجاح عبر (${paymentMethod}) بواسطة ${session.name}`,
          subscription: newSubscription,
        },
        { status: 201 }
      );
    } catch (txError: any) {
      if (txError.message === 'INSUFFICIENT_WALLET_BALANCE') {
        return NextResponse.json(
          { error: `رصيد المحفظة غير كافٍ لإتمام عملية الاشتراك (${planPrice} ج.م)` },
          { status: 400 }
        );
      }
      throw txError;
    }
  } catch (error) {
    console.error('Subscribe Member Error:', error);
    return NextResponse.json({ error: 'فشل في إتمام عملية الاشتراك' }, { status: 500 });
  }
}
