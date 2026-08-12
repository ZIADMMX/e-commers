import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GET, POST } from '../route';
import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';

vi.mock('@/lib/prisma', () => ({
  prisma: {
    sale: {
      findMany: vi.fn(),
    },
    product: {
      findMany: vi.fn(),
    },
    member: {
      findUnique: vi.fn(),
    },
    $transaction: vi.fn(),
  },
}));

vi.mock('@/lib/auth', () => ({
  getAuthSession: vi.fn(),
}));

vi.mock('@/lib/realtime', () => ({
  publishNewSale: vi.fn(),
}));

describe('GET /api/sales', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 401 when unauthenticated', async () => {
    vi.mocked(getAuthSession).mockResolvedValue(null);
    const req = new NextRequest('http://localhost/api/sales');
    const response = await GET(req);
    expect(response.status).toBe(401);
  });

  it('returns sales history list with filters applied when authenticated', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-1',
      email: 'cashier@test.com',
      name: 'Cashier',
      role: 'CASHIER',
    });

    const mockSales = [{ id: 'sale-1', totalAmount: 150, paymentMethod: 'CASH' }];
    vi.mocked(prisma.sale.findMany).mockResolvedValue(mockSales as any);

    const req = new NextRequest(
      'http://localhost/api/sales?memberId=mem-1&staffId=usr-1&paymentMethod=CASH'
    );
    const response = await GET(req);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.sales).toEqual(mockSales);
    expect(prisma.sale.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          memberId: 'mem-1',
          staffId: 'usr-1',
          paymentMethod: 'CASH',
        },
      })
    );
  });

  it('returns 500 when GET query throws an exception', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-1',
      email: 'cashier@test.com',
      name: 'Cashier',
      role: 'CASHIER',
    });
    vi.mocked(prisma.sale.findMany).mockRejectedValue(new Error('DB Error'));

    const req = new NextRequest('http://localhost/api/sales');
    const response = await GET(req);
    const data = await response.json();

    expect(response.status).toBe(500);
    expect(data.error).toBe('فشل في جلب سجل المبيعات');
  });
});

describe('POST /api/sales', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 401 when unauthenticated', async () => {
    vi.mocked(getAuthSession).mockResolvedValue(null);
    const req = new NextRequest('http://localhost/api/sales', {
      method: 'POST',
      body: JSON.stringify({ paymentMethod: 'CASH', items: [{ productId: 'p-1', quantity: 1 }] }),
    });

    const response = await POST(req);
    expect(response.status).toBe(401);
  });

  it('returns 400 on invalid payload schema', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-cashier',
      email: 'cashier@test.com',
      name: 'Cashier',
      role: 'CASHIER',
    });

    const req = new NextRequest('http://localhost/api/sales', {
      method: 'POST',
      body: JSON.stringify({ items: [] }),
    });

    const response = await POST(req);
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.error).toContain('غير صالحة');
  });

  it('returns 400 when payment method is WALLET but memberId is missing', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-cashier',
      email: 'cashier@test.com',
      name: 'Cashier',
      role: 'CASHIER',
    });

    const req = new NextRequest('http://localhost/api/sales', {
      method: 'POST',
      body: JSON.stringify({
        paymentMethod: 'WALLET',
        items: [{ productId: 'p-1', quantity: 1 }],
      }),
    });

    const response = await POST(req);
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.error).toContain('يلزم تحديد العضو عند اختيار الدفع بالمحفظة');
  });

  it('returns 400 when product is unavailable or not found', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-cashier',
      email: 'cashier@test.com',
      name: 'Cashier',
      role: 'CASHIER',
    });

    vi.mocked(prisma.product.findMany).mockResolvedValue([
      { id: 'p-1', name: 'منتج غير متاح', price: 50, stock: 10, isAvailable: false },
    ] as any);

    const req = new NextRequest('http://localhost/api/sales', {
      method: 'POST',
      body: JSON.stringify({
        paymentMethod: 'CASH',
        items: [{ productId: 'p-1', quantity: 1 }],
      }),
    });

    const response = await POST(req);
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.error).toContain('غير متوفر حالياً');
  });

  it('returns 400 if requested quantity exceeds product stock', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-cashier',
      email: 'cashier@test.com',
      name: 'Cashier',
      role: 'CASHIER',
    });

    vi.mocked(prisma.product.findMany).mockResolvedValue([
      { id: 'p-1', name: 'مشروب طاقة', price: 50, stock: 1, isAvailable: true },
    ] as any);

    const req = new NextRequest('http://localhost/api/sales', {
      method: 'POST',
      body: JSON.stringify({
        paymentMethod: 'CASH',
        items: [{ productId: 'p-1', quantity: 5 }],
      }),
    });

    const response = await POST(req);
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.error).toContain('الكمية المتاحة في المخزن');
  });

  it('returns 404 when paying with WALLET and member/wallet does not exist', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-cashier',
      email: 'cashier@test.com',
      name: 'Cashier',
      role: 'CASHIER',
    });

    vi.mocked(prisma.product.findMany).mockResolvedValue([
      { id: 'p-1', name: 'مشروب طاقة', price: 50, stock: 20, isAvailable: true },
    ] as any);

    vi.mocked(prisma.member.findUnique).mockResolvedValue(null);

    const req = new NextRequest('http://localhost/api/sales', {
      method: 'POST',
      body: JSON.stringify({
        memberId: 'mem-nonexistent',
        paymentMethod: 'WALLET',
        items: [{ productId: 'p-1', quantity: 1 }],
      }),
    });

    const response = await POST(req);
    const data = await response.json();

    expect(response.status).toBe(404);
    expect(data.error).toContain('العضو أو محفظته غير موجودة');
  });

  it('returns 400 when member wallet balance is less than sales total', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-cashier',
      email: 'cashier@test.com',
      name: 'Cashier',
      role: 'CASHIER',
    });

    vi.mocked(prisma.product.findMany).mockResolvedValue([
      { id: 'p-1', name: 'معدات', price: 500, stock: 20, isAvailable: true },
    ] as any);

    vi.mocked(prisma.member.findUnique).mockResolvedValue({
      id: 'mem-1',
      wallet: { id: 'w-1', balance: 100 },
    } as any);

    const req = new NextRequest('http://localhost/api/sales', {
      method: 'POST',
      body: JSON.stringify({
        memberId: 'mem-1',
        paymentMethod: 'WALLET',
        items: [{ productId: 'p-1', quantity: 1 }],
      }),
    });

    const response = await POST(req);
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.error).toContain('رصيد المحفظة غير كافٍ');
    expect(data.currentBalance).toBe(100);
    expect(data.requiredAmount).toBe(500);
  });

  it('completes sale transaction successfully when stock is available (CASH)', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-cashier',
      email: 'cashier@test.com',
      name: 'Cashier',
      role: 'CASHIER',
    });

    vi.mocked(prisma.product.findMany).mockResolvedValue([
      { id: 'p-1', name: 'مشروب طاقة', price: 50, stock: 20, isAvailable: true },
    ] as any);

    const createdSale = {
      id: 'sale-100',
      totalAmount: 100,
      paymentMethod: 'CASH',
      createdAt: new Date(),
      items: [{ productId: 'p-1', quantity: 2 }],
    };

    vi.mocked(prisma.$transaction).mockImplementation(async (callback: any) => {
      const txMock = {
        product: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
        sale: { create: vi.fn().mockResolvedValue(createdSale) },
        payment: { create: vi.fn().mockResolvedValue({}) },
      };
      return callback(txMock);
    });

    const req = new NextRequest('http://localhost/api/sales', {
      method: 'POST',
      body: JSON.stringify({
        paymentMethod: 'CASH',
        items: [{ productId: 'p-1', quantity: 2 }],
      }),
    });

    const response = await POST(req);
    const data = await response.json();

    expect(response.status).toBe(201);
    expect(data.message).toContain('تمت عملية البيع');
    expect(data.sale.id).toBe('sale-100');
  });

  it('completes sale transaction successfully with WALLET payment', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-cashier',
      email: 'cashier@test.com',
      name: 'Cashier',
      role: 'CASHIER',
    });

    vi.mocked(prisma.product.findMany).mockResolvedValue([
      { id: 'p-1', name: 'مكمل غذائي', price: 200, stock: 10, isAvailable: true },
    ] as any);

    vi.mocked(prisma.member.findUnique).mockResolvedValue({
      id: 'mem-wallet',
      wallet: { id: 'w-100', balance: 1000 },
    } as any);

    const createdSale = {
      id: 'sale-wallet-1',
      totalAmount: 200,
      paymentMethod: 'WALLET',
      createdAt: new Date(),
      items: [{ productId: 'p-1', quantity: 1 }],
    };

    vi.mocked(prisma.$transaction).mockImplementation(async (callback: any) => {
      const txMock = {
        product: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
        sale: { create: vi.fn().mockResolvedValue(createdSale) },
        wallet: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
        walletTransaction: { create: vi.fn().mockResolvedValue({}) },
        payment: { create: vi.fn().mockResolvedValue({}) },
      };
      return callback(txMock);
    });

    const req = new NextRequest('http://localhost/api/sales', {
      method: 'POST',
      body: JSON.stringify({
        memberId: 'mem-wallet',
        paymentMethod: 'WALLET',
        items: [{ productId: 'p-1', quantity: 1 }],
      }),
    });

    const response = await POST(req);
    const data = await response.json();

    expect(response.status).toBe(201);
    expect(data.message).toContain('WALLET');
  });

  it('handles stock race condition (INSUFFICIENT_PRODUCT_STOCK)', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-cashier',
      email: 'cashier@test.com',
      name: 'Cashier',
      role: 'CASHIER',
    });

    vi.mocked(prisma.product.findMany).mockResolvedValue([
      { id: 'p-1', name: 'بروتين بار', price: 30, stock: 5, isAvailable: true },
    ] as any);

    vi.mocked(prisma.$transaction).mockImplementation(async (callback: any) => {
      const txMock = {
        product: { updateMany: vi.fn().mockResolvedValue({ count: 0 }) },
      };
      return callback(txMock);
    });

    const req = new NextRequest('http://localhost/api/sales', {
      method: 'POST',
      body: JSON.stringify({
        paymentMethod: 'CASH',
        items: [{ productId: 'p-1', quantity: 1 }],
      }),
    });

    const response = await POST(req);
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.error).toContain('بواسطة كاشير آخر في نفس اللحظة');
  });

  it('handles wallet balance race condition (INSUFFICIENT_WALLET_BALANCE)', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-cashier',
      email: 'cashier@test.com',
      name: 'Cashier',
      role: 'CASHIER',
    });

    vi.mocked(prisma.product.findMany).mockResolvedValue([
      { id: 'p-1', name: 'مشروب', price: 40, stock: 10, isAvailable: true },
    ] as any);

    vi.mocked(prisma.member.findUnique).mockResolvedValue({
      id: 'mem-1',
      wallet: { id: 'w-1', balance: 500 },
    } as any);

    vi.mocked(prisma.$transaction).mockImplementation(async (callback: any) => {
      const txMock = {
        product: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
        sale: { create: vi.fn().mockResolvedValue({ id: 'sale-race', items: [] }) },
        wallet: { updateMany: vi.fn().mockResolvedValue({ count: 0 }) },
      };
      return callback(txMock);
    });

    const req = new NextRequest('http://localhost/api/sales', {
      method: 'POST',
      body: JSON.stringify({
        memberId: 'mem-1',
        paymentMethod: 'WALLET',
        items: [{ productId: 'p-1', quantity: 1 }],
      }),
    });

    const response = await POST(req);
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.error).toContain('رصيد المحفظة غير كافٍ لإتمام عملية الشراء');
  });

  it('handles stock race condition fallback when product is missing in map', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-cashier',
      email: 'cashier@test.com',
      name: 'Cashier',
      role: 'CASHIER',
    });

    vi.mocked(prisma.product.findMany).mockResolvedValue([
      { id: 'p-unknown', name: '', price: 30, stock: 5, isAvailable: true },
    ] as any);

    vi.mocked(prisma.$transaction).mockImplementation(async (callback: any) => {
      const txMock = {
        product: { updateMany: vi.fn().mockResolvedValue({ count: 0 }) },
      };
      return callback(txMock);
    });

    const req = new NextRequest('http://localhost/api/sales', {
      method: 'POST',
      body: JSON.stringify({
        paymentMethod: 'CASH',
        items: [{ productId: 'p-unknown', quantity: 1 }],
      }),
    });

    const response = await POST(req);
    const data = await response.json();

    expect(response.status).toBe(400);
  });

  it('returns 201 even if sale items array is undefined during broadcast', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-cashier',
      email: 'cashier@test.com',
      name: 'Cashier',
      role: 'CASHIER',
    });

    vi.mocked(prisma.product.findMany).mockResolvedValue([
      { id: 'p-1', name: 'منتج بدون عناصر', price: 10, stock: 5, isAvailable: true },
    ] as any);

    const saleWithoutItems = {
      id: 'sale-no-items',
      totalAmount: 10,
      paymentMethod: 'CASH',
      createdAt: new Date(),
      items: undefined,
    };

    vi.mocked(prisma.$transaction).mockImplementation(async (callback: any) => {
      const txMock = {
        product: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
        sale: { create: vi.fn().mockResolvedValue(saleWithoutItems) },
        payment: { create: vi.fn().mockResolvedValue({}) },
      };
      return callback(txMock);
    });

    const req = new NextRequest('http://localhost/api/sales', {
      method: 'POST',
      body: JSON.stringify({
        paymentMethod: 'CASH',
        items: [{ productId: 'p-1', quantity: 1 }],
      }),
    });

    const response = await POST(req);
    expect(response.status).toBe(201);
  });

  it('returns 500 when an unexpected internal error occurs during sale', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-cashier',
      email: 'cashier@test.com',
      name: 'Cashier',
      role: 'CASHIER',
    });

    vi.mocked(prisma.product.findMany).mockRejectedValue(new Error('Fatal DB Crash'));

    const req = new NextRequest('http://localhost/api/sales', {
      method: 'POST',
      body: JSON.stringify({
        paymentMethod: 'CASH',
        items: [{ productId: 'p-1', quantity: 1 }],
      }),
    });

    const response = await POST(req);
    const data = await response.json();

    expect(response.status).toBe(500);
    expect(data.error).toBe('فشل في إتمام عملية البيع');
  });
});
