import { describe, it, expect, vi, beforeEach } from 'vitest';
import { POST } from '../apply/route';
import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';

vi.mock('@/lib/prisma', () => ({
  prisma: {
    coupon: {
      findUnique: vi.fn(),
    },
  },
}));

vi.mock('@/lib/auth', () => ({
  getAuthSession: vi.fn(),
}));

describe('POST /api/coupons/apply', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 401 when session is missing / unauthenticated', async () => {
    vi.mocked(getAuthSession).mockResolvedValue(null);

    const req = new NextRequest('http://localhost/api/coupons/apply', {
      method: 'POST',
      body: JSON.stringify({ code: 'SUMMER2026', amount: 500 }),
    });

    const res = await POST(req);
    const data = await res.json();

    expect(res.status).toBe(401);
    expect(data.error).toBe('غير مصرح للوصول');
  });

  it('returns 400 on invalid payload schema', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({ userId: 'usr-1', role: 'ADMIN' } as any);

    const req = new NextRequest('http://localhost/api/coupons/apply', {
      method: 'POST',
      body: JSON.stringify({ code: '', amount: -100 }),
    });

    const res = await POST(req);
    const data = await res.json();

    expect(res.status).toBe(400);
    expect(data.error).toBe('بيانات الكوبون غير صالحة');
  });

  it('returns 404 when coupon does not exist or isActive is false', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({ userId: 'usr-1', role: 'ADMIN' } as any);
    vi.mocked(prisma.coupon.findUnique).mockResolvedValue(null);

    const req = new NextRequest('http://localhost/api/coupons/apply', {
      method: 'POST',
      body: JSON.stringify({ code: 'INVALID_CODE', amount: 200 }),
    });

    const res = await POST(req);
    const data = await res.json();

    expect(res.status).toBe(404);
    expect(data.error).toBe('كود الخصم غير صالح أو ملغى');
  });

  it('returns 400 when coupon is expired', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({ userId: 'usr-1', role: 'ADMIN' } as any);
    const pastDate = new Date(Date.now() - 86400000); // yesterday
    vi.mocked(prisma.coupon.findUnique).mockResolvedValue({
      code: 'EXPIRED20',
      isActive: true,
      expiresAt: pastDate,
      usedCount: 0,
      maxUses: 100,
      minOrderAmount: null,
      discountType: 'PERCENTAGE',
      discountValue: 20,
    } as any);

    const req = new NextRequest('http://localhost/api/coupons/apply', {
      method: 'POST',
      body: JSON.stringify({ code: 'EXPIRED20', amount: 500 }),
    });

    const res = await POST(req);
    const data = await res.json();

    expect(res.status).toBe(400);
    expect(data.error).toBe('انتهت صلاحية كود الخصم هذا');
  });

  it('returns 400 when usage limit is reached', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({ userId: 'usr-1', role: 'ADMIN' } as any);
    vi.mocked(prisma.coupon.findUnique).mockResolvedValue({
      code: 'MAXED10',
      isActive: true,
      expiresAt: null,
      usedCount: 10,
      maxUses: 10,
      minOrderAmount: null,
      discountType: 'FIXED',
      discountValue: 50,
    } as any);

    const req = new NextRequest('http://localhost/api/coupons/apply', {
      method: 'POST',
      body: JSON.stringify({ code: 'MAXED10', amount: 500 }),
    });

    const res = await POST(req);
    const data = await res.json();

    expect(res.status).toBe(400);
    expect(data.error).toBe('تم تجاوز الحد الأقصى لاستخدامات كود الخصم هذا');
  });

  it('returns 400 when order amount is less than minOrderAmount', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({ userId: 'usr-1', role: 'ADMIN' } as any);
    vi.mocked(prisma.coupon.findUnique).mockResolvedValue({
      code: 'MIN1000',
      isActive: true,
      expiresAt: null,
      usedCount: 1,
      maxUses: 100,
      minOrderAmount: 1000,
      discountType: 'PERCENTAGE',
      discountValue: 15,
    } as any);

    const req = new NextRequest('http://localhost/api/coupons/apply', {
      method: 'POST',
      body: JSON.stringify({ code: 'MIN1000', amount: 500 }),
    });

    const res = await POST(req);
    const data = await res.json();

    expect(res.status).toBe(400);
    expect(data.error).toContain('الحد الأدنى للاستفادة من الكوبون هو 1000');
  });

  it('calculates PERCENTAGE discount correctly and returns 200', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({ userId: 'usr-1', role: 'ADMIN' } as any);
    vi.mocked(prisma.coupon.findUnique).mockResolvedValue({
      code: 'PROMO20',
      isActive: true,
      expiresAt: null,
      usedCount: 5,
      maxUses: 100,
      minOrderAmount: 100,
      discountType: 'PERCENTAGE',
      discountValue: 20,
    } as any);

    const req = new NextRequest('http://localhost/api/coupons/apply', {
      method: 'POST',
      body: JSON.stringify({ code: 'PROMO20', amount: 1000 }),
    });

    const res = await POST(req);
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.valid).toBe(true);
    expect(data.discountAmount).toBe(200);
    expect(data.finalAmount).toBe(800);
  });

  it('calculates FIXED discount and prevents negative final amount', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({ userId: 'usr-1', role: 'ADMIN' } as any);
    vi.mocked(prisma.coupon.findUnique).mockResolvedValue({
      code: 'BIGDISCOUNT',
      isActive: true,
      expiresAt: null,
      usedCount: 0,
      maxUses: 5,
      minOrderAmount: 10,
      discountType: 'FIXED',
      discountValue: 300,
    } as any);

    const req = new NextRequest('http://localhost/api/coupons/apply', {
      method: 'POST',
      body: JSON.stringify({ code: 'BIGDISCOUNT', amount: 200 }),
    });

    const res = await POST(req);
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.valid).toBe(true);
    expect(data.discountAmount).toBe(200); // capped at amount
    expect(data.finalAmount).toBe(0); // never negative
  });
});
