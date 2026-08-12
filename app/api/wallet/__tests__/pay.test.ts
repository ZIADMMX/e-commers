import { describe, it, expect, vi, beforeEach } from 'vitest';
import { POST } from '../pay/route';
import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';

vi.mock('@/lib/prisma', () => ({
  prisma: {
    wallet: {
      findUnique: vi.fn(),
    },
    $transaction: vi.fn(),
  },
}));

vi.mock('@/lib/auth', () => ({
  getAuthSession: vi.fn(),
}));

describe('POST /api/wallet/pay', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 401 when unauthenticated', async () => {
    vi.mocked(getAuthSession).mockResolvedValue(null);
    const req = new NextRequest('http://localhost/api/wallet/pay', {
      method: 'POST',
      body: JSON.stringify({ memberId: 'mem-1', amount: 100, type: 'PURCHASE' }),
    });

    const response = await POST(req);
    expect(response.status).toBe(401);
  });

  it('returns 404 if member wallet is not found', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-1',
      email: 'cashier@test.com',
      name: 'Cashier',
      role: 'CASHIER',
    });
    vi.mocked(prisma.wallet.findUnique).mockResolvedValue(null);

    const req = new NextRequest('http://localhost/api/wallet/pay', {
      method: 'POST',
      body: JSON.stringify({ memberId: 'mem-no-wallet', amount: 50, type: 'PURCHASE' }),
    });

    const response = await POST(req);
    expect(response.status).toBe(404);
  });

  it('returns 400 when wallet balance is insufficient', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-1',
      email: 'cashier@test.com',
      name: 'Cashier',
      role: 'CASHIER',
    });
    vi.mocked(prisma.wallet.findUnique).mockResolvedValue({
      id: 'w-1',
      memberId: 'mem-1',
      balance: 30,
      member: { name: 'عضو محفظة صغيرة' },
    } as any);

    const req = new NextRequest('http://localhost/api/wallet/pay', {
      method: 'POST',
      body: JSON.stringify({ memberId: 'mem-1', amount: 100, type: 'PURCHASE' }),
    });

    const response = await POST(req);
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.error).toContain('رصيد المحفظة غير كافٍ');
  });

  it('returns 400 when request body fails schema validation', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-1',
      email: 'cashier@test.com',
      name: 'Cashier',
      role: 'CASHIER',
    });

    const req = new NextRequest('http://localhost/api/wallet/pay', {
      method: 'POST',
      body: JSON.stringify({ memberId: '', amount: -50, type: 'INVALID_TYPE' }),
    });

    const response = await POST(req);
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.error).toBe('بيانات عملية الدفع غير صالحة');
  });

  it('deducts balance and records transaction successfully', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-1',
      email: 'cashier@test.com',
      name: 'Cashier',
      role: 'CASHIER',
    });
    vi.mocked(prisma.wallet.findUnique).mockResolvedValue({
      id: 'w-1',
      memberId: 'mem-1',
      balance: 500,
      member: { name: 'عضو محفظة كبيرة' },
    } as any);

    const updatedWalletMock = { id: 'w-1', memberId: 'mem-1', balance: 350 };
    vi.mocked(prisma.$transaction).mockImplementation(async (callback: any) => {
      const txMock = {
        wallet: { update: vi.fn().mockResolvedValue(updatedWalletMock) },
        walletTransaction: { create: vi.fn().mockResolvedValue({}) },
      };
      return callback(txMock);
    });

    const req = new NextRequest('http://localhost/api/wallet/pay', {
      method: 'POST',
      body: JSON.stringify({ memberId: 'mem-1', amount: 150, type: 'PURCHASE' }),
    });

    const response = await POST(req);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.message).toContain('تم الخصم من المحفظة');
    expect(data.wallet.remainingBalance).toBe(350);
  });

  it('returns 500 when an unexpected server error occurs', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-1',
      email: 'cashier@test.com',
      name: 'Cashier',
      role: 'CASHIER',
    });
    vi.mocked(prisma.wallet.findUnique).mockRejectedValue(new Error('Fatal DB Crash'));

    const req = new NextRequest('http://localhost/api/wallet/pay', {
      method: 'POST',
      body: JSON.stringify({ memberId: 'mem-1', amount: 50, type: 'PURCHASE' }),
    });

    const response = await POST(req);
    const data = await response.json();

    expect(response.status).toBe(500);
    expect(data.error).toBe('فشل في عملية الخصم من المحفظة');
  });
});
