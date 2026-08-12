import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GET } from '../revenue/route';
import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';

vi.mock('@/lib/prisma', () => ({
  prisma: {
    payment: {
      findMany: vi.fn(),
      aggregate: vi.fn(),
      groupBy: vi.fn(),
    },
  },
}));

vi.mock('@/lib/auth', () => ({
  getAuthSession: vi.fn(),
}));

describe('GET /api/reports/revenue', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 403 when session is missing or user role is not ADMIN/SUPER_ADMIN', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({ userId: 'u-1', role: 'MEMBER' } as any);

    const req = new NextRequest('http://localhost/api/reports/revenue');
    const res = await GET(req);
    const data = await res.json();

    expect(res.status).toBe(403);
    expect(data.error).toBe('غير مصرح بعرض تقارير الإيرادات الممالية');
  });

  it('returns financial analytics summary, category/method breakdowns, and daily trends', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({ userId: 'u-admin', role: 'ADMIN' } as any);

    const date1 = new Date('2026-08-10T10:00:00Z');
    const date2 = new Date('2026-08-11T12:00:00Z');

    vi.mocked(prisma.payment.findMany).mockResolvedValue([
      { id: 'p-1', amount: 300, createdAt: date1 },
      { id: 'p-2', amount: 200, createdAt: date1 },
      { id: 'p-3', amount: 500, createdAt: date2 },
    ] as any);

    vi.mocked(prisma.payment.aggregate).mockResolvedValue({
      _sum: { amount: 1000 },
      _avg: { amount: 333.33 },
      _count: { id: 3 },
    } as any);

    vi.mocked(prisma.payment.groupBy)
      .mockResolvedValueOnce([
        { category: 'SUBSCRIPTION', _sum: { amount: 800 }, _count: { id: 2 } },
        { category: 'POS_SALE', _sum: { amount: 200 }, _count: { id: 1 } },
      ] as any) // categoryBreakdown
      .mockResolvedValueOnce([
        { method: 'CASH', _sum: { amount: 500 }, _count: { id: 2 } },
        { method: 'CARD', _sum: { amount: 500 }, _count: { id: 1 } },
      ] as any) // methodBreakdown
      .mockResolvedValueOnce([
        { staffId: 'st-1', _sum: { amount: 1000 }, _count: { id: 3 } },
      ] as any); // staffBreakdown

    const req = new NextRequest(
      'http://localhost/api/reports/revenue?startDate=2026-08-01&endDate=2026-08-11'
    );
    const res = await GET(req);
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.summary.totalRevenue).toBe(1000);
    expect(data.summary.totalTransactions).toBe(3);
    expect(data.summary.averageTransaction).toBe(333.33);
    expect(data.summary.byCategory.subscriptions.total).toBe(800);
    expect(data.summary.byCategory.posSales.total).toBe(200);
    expect(data.summary.byMethod.cash.total).toBe(500);
    expect(data.dailyTrends).toHaveLength(2);
  });

  it('returns 500 when database throws an exception', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({ userId: 'u-admin', role: 'SUPER_ADMIN' } as any);
    vi.mocked(prisma.payment.findMany).mockRejectedValue(new Error('DB Error'));

    const req = new NextRequest('http://localhost/api/reports/revenue');
    const res = await GET(req);
    const data = await res.json();

    expect(res.status).toBe(500);
    expect(data.error).toBe('فشل في جلب تقارير الإيرادات والتحليلات المالية');
  });
});
