import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';
import { createSaleSchema } from '@/lib/validations';
import { publishNewSale } from '@/lib/realtime';

export async function GET(req: Request) {
  try {
    const session = await getAuthSession();
    if (!session) {
      return NextResponse.json({ error: 'غير مصرح للوصول (Unauthorized)' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const memberId = searchParams.get('memberId');
    const staffId = searchParams.get('staffId');
    const paymentMethod = searchParams.get('paymentMethod');

    const where: any = {};
    if (memberId) where.memberId = memberId;
    if (staffId) where.staffId = staffId;
    if (paymentMethod) where.paymentMethod = paymentMethod;

    const sales = await prisma.sale.findMany({
      where,
      include: {
        member: { select: { id: true, name: true, phone: true } },
        staff: { select: { id: true, name: true, role: true } },
        items: {
          include: {
            product: { select: { id: true, name: true, price: true, barcode: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    return NextResponse.json({ sales });
  } catch (error) {
    console.error('Fetch Sales Transactions Error:', error);
    return NextResponse.json({ error: 'فشل في جلب سجل المبيعات' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    // 1. Session Guard
    const session = await getAuthSession();
    if (!session) {
      return NextResponse.json({ error: 'غير مصرح للوصول (Unauthorized)' }, { status: 401 });
    }

    const body = await req.json();
    const result = createSaleSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { error: 'بيانات عملية البيع غير صالحة', details: result.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { memberId, paymentMethod, items } = result.data;

    if (paymentMethod === 'WALLET' && !memberId) {
      return NextResponse.json(
        { error: 'يلزم تحديد العضو عند اختيار الدفع بالمحفظة الإلكترونية' },
        { status: 400 }
      );
    }

    // 2. Fetch Products and Validate Stock
    const productIds = items.map((i) => i.productId);
    const products = await prisma.product.findMany({
      where: { id: { in: productIds } },
    });

    const productMap = new Map(products.map((p) => [p.id, p]));

    let calculatedTotal = 0;
    const saleItemsData: {
      productId: string;
      quantity: number;
      unitPrice: number;
      subtotal: number;
    }[] = [];

    for (const item of items) {
      const prod = productMap.get(item.productId);
      if (!prod || !prod.isAvailable) {
        return NextResponse.json(
          { error: `المنتج (${item.productId}) غير متوفر حالياً` },
          { status: 400 }
        );
      }

      if (prod.stock < item.quantity) {
        return NextResponse.json(
          { error: `الكمية المتاحة في المخزن للمنتج (${prod.name}) هي ${prod.stock} فقط` },
          { status: 400 }
        );
      }

      const unitPrice = Number(prod.price);
      const subtotal = unitPrice * item.quantity;
      calculatedTotal += subtotal;

      saleItemsData.push({
        productId: prod.id,
        quantity: item.quantity,
        unitPrice,
        subtotal,
      });
    }

    // 3. Wallet Balance Check if Payment Method is WALLET
    let memberWalletId: string | null = null;
    if (paymentMethod === 'WALLET' && memberId) {
      const member = await prisma.member.findUnique({
        where: { id: memberId },
        include: { wallet: true },
      });

      if (!member || !member.wallet) {
        return NextResponse.json({ error: 'العضو أو محفظته غير موجودة' }, { status: 404 });
      }

      const currentBalance = Number(member.wallet.balance);
      if (currentBalance < calculatedTotal) {
        return NextResponse.json(
          {
            error: `رصيد المحفظة غير كافٍ. الرصيد الحالي (${currentBalance} ج.م) أقل من إجمالي المبيعات (${calculatedTotal} ج.م)`,
            currentBalance,
            requiredAmount: calculatedTotal,
          },
          { status: 400 }
        );
      }

      memberWalletId = member.wallet.id;
    }

    // 4. Atomic Transaction: Update Stock (Race Condition Proof) + Create Sale + Deduct Wallet
    const sale = await prisma.$transaction(async (tx) => {
      // 4a. Deduct product stock with Atomic Guard (stock >= quantity)
      for (const item of items) {
        const updateStockResult = await tx.product.updateMany({
          where: {
            id: item.productId,
            stock: { gte: item.quantity }, // Atomic Row Guard: Direct DB evaluation prevents negative stock race conditions
          },
          data: {
            stock: {
              decrement: item.quantity,
            },
          },
        });

        if (updateStockResult.count === 0) {
          const prod = productMap.get(item.productId);
          throw new Error(`INSUFFICIENT_PRODUCT_STOCK:${prod?.name || item.productId}`);
        }
      }

      // 4b. Create Sale and SaleItems
      const createdSale = await tx.sale.create({
        data: {
          memberId: memberId || null,
          staffId: session.userId,
          totalAmount: calculatedTotal,
          paymentMethod,
          items: {
            create: saleItemsData.map((si) => ({
              productId: si.productId,
              quantity: si.quantity,
              unitPrice: si.unitPrice,
              subtotal: si.subtotal,
            })),
          },
        },
        include: {
          items: {
            include: {
              product: true,
            },
          },
        },
      });

      // 4c. Deduct from wallet if WALLET and link referenceId (Atomic Balance Guard)
      if (paymentMethod === 'WALLET' && memberWalletId) {
        const updateWalletResult = await tx.wallet.updateMany({
          where: {
            id: memberWalletId,
            balance: { gte: calculatedTotal }, // Atomic Guard: Ensures balance >= calculatedTotal at execution time
          },
          data: {
            balance: {
              decrement: calculatedTotal,
            },
          },
        });

        if (updateWalletResult.count === 0) {
          throw new Error('INSUFFICIENT_WALLET_BALANCE');
        }

        await tx.walletTransaction.create({
          data: {
            walletId: memberWalletId,
            amount: calculatedTotal,
            type: 'PURCHASE',
            referenceId: createdSale.id,
            description: `مشتريات من المتجر / POS (عملية بيع رقم: ${createdSale.id.slice(0, 8)})`,
          },
        });
      }

      // 4d. Atomic Central Ledger Entry (Payment Model)
      await tx.payment.create({
        data: {
          amount: calculatedTotal,
          method: paymentMethod,
          category: 'POS_SALE',
          memberId: memberId || null,
          staffId: session.userId,
          referenceId: createdSale.id,
          notes: `مشتريات من المتجر / POS (عملية بيع رقم: ${createdSale.id.slice(0, 8)})`,
        },
      });

      return createdSale;
    });

    // Broadcast Real-Time Sale Event to POS & Admin Rooms
    publishNewSale({
      saleId: sale.id,
      totalAmount: calculatedTotal,
      paymentMethod,
      staffId: session.userId,
      itemCount: sale.items?.length || 0,
      createdAt: sale.createdAt,
    });

    return NextResponse.json(
      {
        message: `تمت عملية البيع بمبلغ ${calculatedTotal} ج.م بنجاح عبر (${paymentMethod})`,
        sale,
      },
      { status: 201 }
    );
  } catch (error: any) {
    if (
      typeof error?.message === 'string' &&
      error.message.startsWith('INSUFFICIENT_PRODUCT_STOCK:')
    ) {
      const productName = error.message.split(':')[1];
      return NextResponse.json(
        {
          error: `عفواً، تم بيع نفاد الكمية المتاحة للمنتج (${productName}) بواسطة كاشير آخر في نفس اللحظة`,
        },
        { status: 400 }
      );
    }
    if (error?.message === 'INSUFFICIENT_WALLET_BALANCE') {
      return NextResponse.json(
        { error: 'رصيد المحفظة غير كافٍ لإتمام عملية الشراء' },
        { status: 400 }
      );
    }
    console.error('POS Sale Error:', error);
    return NextResponse.json({ error: 'فشل في إتمام عملية البيع' }, { status: 500 });
  }
}
