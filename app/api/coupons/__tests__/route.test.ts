import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GET, POST } from '../route';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';

vi.mock('@/lib/prisma', () => ({
  prisma: {
    coupon: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
    },
  },
}));

vi.mock('@/lib/auth', () => ({
  getAuthSession: vi.fn(),
}));

describe('GET /api/coupons', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 401 for unauthorized session', async () => {
    vi.mocked(getAuthSession).mockResolvedValue(null);
    const response = await GET();
    expect(response.status).toBe(401);
  });

  it('returns coupons list for valid admin session', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-1',
      email: 'admin@signal.com',
      name: 'Admin',
      role: 'ADMIN',
    });

    const couponsMock = [{ id: 'c-1', code: 'SUMMER20', discountValue: 20 }];
    vi.mocked(prisma.coupon.findMany).mockResolvedValue(couponsMock as any);

    const response = await GET();
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.coupons).toEqual(couponsMock);
  });
});

describe('POST /api/coupons', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 403 when non-admin user attempts to create coupon', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-3',
      email: 'cashier@signal.com',
      name: 'Cashier',
      role: 'CASHIER',
    });

    const req = new Request('http://localhost/api/coupons', {
      method: 'POST',
      body: JSON.stringify({ code: 'DISCOUNT', discountValue: 10 }),
    });

    const response = await POST(req);
    expect(response.status).toBe(403);
  });

  it('returns 400 when coupon code already exists', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-1',
      email: 'admin@signal.com',
      name: 'Admin',
      role: 'ADMIN',
    });

    vi.mocked(prisma.coupon.findUnique).mockResolvedValue({ id: 'c-old', code: 'PROMO100' } as any);

    const req = new Request('http://localhost/api/coupons', {
      method: 'POST',
      body: JSON.stringify({ code: 'PROMO100', discountValue: 50 }),
    });

    const response = await POST(req);
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.error).toContain('موجود بالفعل');
  });

  it('creates coupon successfully and returns 201', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-1',
      email: 'admin@signal.com',
      name: 'Admin',
      role: 'ADMIN',
    });

    vi.mocked(prisma.coupon.findUnique).mockResolvedValue(null);
    const createdCoupon = { id: 'c-new', code: 'WELCOME2026', discountValue: 15 };
    vi.mocked(prisma.coupon.create).mockResolvedValue(createdCoupon as any);

    const req = new Request('http://localhost/api/coupons', {
      method: 'POST',
      body: JSON.stringify({ code: 'WELCOME2026', discountValue: 15 }),
    });

    const response = await POST(req);
    const data = await response.json();

    expect(response.status).toBe(201);
    expect(data.coupon).toEqual(createdCoupon);
  });
});
