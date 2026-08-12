import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';
import { topUpWalletSchema } from '@/lib/validations';
import { publishWalletTopup } from '@/lib/realtime';

export async function POST(req: Request) {
  try {
    // 1. Session & Role Guard: Staff Authentication Required
    const session = await getAuthSession();
    if (!session) {
      return NextResponse.json({ error: 'غير مصرح للوصول (Unauthorized)' }, { status: 401 });
    }

    const body = await req.json();
    const result = topUpWalletSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { error: 'بيانات شحن المحفظة غير صالحة', details: result.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { memberId, amount, description } = result.data;

    // 2. Fetch or create member's wallet
    const member = await prisma.member.findUnique({
      where: { id: memberId },
      include: { wallet: true },
    });

    if (!member) {
      return NextResponse.json({ error: 'العضو غير موجود' }, { status: 404 });
    }

    let wallet = member.wallet;
    if (!wallet) {
      wallet = await prisma.wallet.create({
        data: {
          memberId: member.id,
          balance: 0.0,
        },
      });
    }

    // 3. Atomic Transaction: Increase Balance + Record Wallet Transaction + Central Payment Ledger
    const updatedWallet = await prisma.$transaction(async (tx) => {
      const newWallet = await tx.wallet.update({
        where: { id: wallet.id },
        data: {
          balance: {
            increment: amount,
          },
        },
      });

      const walletTx = await tx.walletTransaction.create({
        data: {
          walletId: wallet.id,
          amount: amount,
          type: 'TOPUP',
          description: description || `شحن رصيد بواسطة ${session.name}`,
        },
      });

      // Atomic Central Ledger Entry (Payment Model)
      await tx.payment.create({
        data: {
          amount,
          method: 'CASH',
          category: 'WALLET_TOPUP',
          memberId: member.id,
          staffId: session.userId,
          referenceId: walletTx.id,
          notes: description || `شحن رصيد رصيد محفظة العضو ${member.name}`,
        },
      });

      return newWallet;
    });

    // Real-time broadcast
    publishWalletTopup({
      memberId: member.id,
      memberName: member.name,
      amount,
      newBalance: updatedWallet.balance,
      staffId: session.userId,
    });

    return NextResponse.json({
      message: `تم شحن رصيد المحفظة بمبلغ ${amount} ج.م بنجاح`,
      wallet: {
        id: updatedWallet.id,
        memberId: updatedWallet.memberId,
        memberName: member.name,
        newBalance: updatedWallet.balance,
      },
    });
  } catch (error) {
    console.error('Wallet Topup Error:', error);
    return NextResponse.json({ error: 'فشل في عملية شحن المحفظة' }, { status: 500 });
  }
}
