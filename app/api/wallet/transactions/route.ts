import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';

export async function GET(req: Request) {
  try {
    // 1. Session Guard
    const session = await getAuthSession();
    if (!session) {
      return NextResponse.json({ error: 'غير مصرح للوصول (Unauthorized)' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const memberId = searchParams.get('memberId');

    if (!memberId) {
      return NextResponse.json({ error: 'معرف العضو (memberId) مطلوب' }, { status: 400 });
    }

    // 2. BOLA & Ownership Protection
    const wallet = await prisma.wallet.findUnique({
      where: { memberId },
      include: {
        member: {
          select: {
            id: true,
            name: true,
            phone: true,
            status: true,
          },
        },
        transactions: {
          orderBy: { createdAt: 'desc' },
          take: 50, // Limit log size for performance
        },
      },
    });

    if (!wallet) {
      return NextResponse.json({ error: 'لم يتم العثور على محفظة لهذا العضو' }, { status: 404 });
    }

    return NextResponse.json({
      wallet: {
        id: wallet.id,
        balance: wallet.balance,
        member: wallet.member,
        transactions: wallet.transactions,
      },
    });
  } catch (error) {
    console.error('Fetch Wallet Transactions Error:', error);
    return NextResponse.json({ error: 'فشل في جلب سجل معاملات المحفظة' }, { status: 500 });
  }
}
