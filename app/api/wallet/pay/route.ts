import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';
import { payWithWalletSchema } from '@/lib/validations';

export async function POST(req: Request) {
  try {
    // 1. Session Guard
    const session = await getAuthSession();
    if (!session) {
      return NextResponse.json({ error: 'غير مصرح للوصول (Unauthorized)' }, { status: 401 });
    }

    const body = await req.json();
    const result = payWithWalletSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { error: 'بيانات عملية الدفع غير صالحة', details: result.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { memberId, amount, type, description } = result.data;

    // 2. Fetch member's wallet
    const wallet = await prisma.wallet.findUnique({
      where: { memberId },
      include: { member: true },
    });

    if (!wallet) {
      return NextResponse.json({ error: 'محفظة العضو غير موجودة' }, { status: 404 });
    }

    // 3. Balance Check Guard
    const currentBalance = Number(wallet.balance);
    if (currentBalance < amount) {
      return NextResponse.json(
        {
          error: `رصيد المحفظة غير كافٍ. الرصيد الحالي (${currentBalance} ج.م) أقل من المبلغ المطلوب (${amount} ج.م)`,
          currentBalance,
          requiredAmount: amount,
        },
        { status: 400 }
      );
    }

    // 4. Atomic Transaction: Deduct Balance + Record Transaction
    const updatedWallet = await prisma.$transaction(async (tx) => {
      const newWallet = await tx.wallet.update({
        where: { id: wallet.id },
        data: {
          balance: {
            decrement: amount,
          },
        },
      });

      await tx.walletTransaction.create({
        data: {
          walletId: wallet.id,
          amount: amount,
          type: type,
          description: description || `عملية خصم من المحفظة بواسطة ${session.name}`,
        },
      });

      return newWallet;
    });

    return NextResponse.json({
      message: `تم الخصم من المحفظة بمبلغ ${amount} ج.م بنجاح`,
      wallet: {
        id: updatedWallet.id,
        memberId: updatedWallet.memberId,
        memberName: wallet.member.name,
        remainingBalance: updatedWallet.balance,
      },
    });
  } catch (error) {
    console.error('Wallet Payment Error:', error);
    return NextResponse.json({ error: 'فشل في عملية الخصم من المحفظة' }, { status: 500 });
  }
}
