import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GET } from '../dashboard/route';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';

vi.mock('@/lib/prisma', () => ({
  prisma: {
    member: {
      count: vi.fn(),
    },
    attendance: {
      count: vi.fn(),
    },
    memberSubscription: {
      count: vi.fn(),
    },
    product: {
      count: vi.fn(),
    },
    payment: {
      aggregate: vi.fn(),
      groupBy: vi.fn(),
    },
  },
}));

vi.mock('@/lib/auth', () => ({
  getAuthSession: vi.fn(),
}));

describe('GET /api/reports/dashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 403 for non-admin role (e.g. RECEPTIONIST)', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-rec',
      email: 'rec@test.com',
      name: 'Receptionist',
      role: 'RECEPTIONIST',
    });

    const response = await GET();
    expect(response.status).toBe(403);
  });

  it('returns aggregated analytics overview for ADMIN', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-admin',
      email: 'admin@test.com',
      name: 'Admin',
      role: 'ADMIN',
    });

    vi.mocked(prisma.member.count)
      .mockResolvedValueOnce(100) // total
      .mockResolvedValueOnce(80); // active

    vi.mocked(prisma.attendance.count).mockResolvedValue(25);
    vi.mocked(prisma.memberSubscription.count).mockResolvedValue(5);
    vi.mocked(prisma.product.count).mockResolvedValue(2);

    vi.mocked(prisma.payment.aggregate)
      .mockResolvedValueOnce({ _sum: { amount: 50000 } } as any) // grandTotal
      .mockResolvedValueOnce({ _sum: { amount: 3500 } } as any); // todayTotal

    vi.mocked(prisma.payment.groupBy)
      .mockResolvedValueOnce([
        { category: 'SUBSCRIPTION', _sum: { amount: 40000 } },
        { category: 'POS_SALE', _sum: { amount: 10000 } },
      ] as any)
      .mockResolvedValueOnce([
        { method: 'CASH', _sum: { amount: 30000 } },
        { method: 'CARD', _sum: { amount: 20000 } },
      ] as any);

    const response = await GET();
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.overview.members.total).toBe(100);
    expect(data.overview.members.active).toBe(80);
    expect(data.overview.revenue.grandTotal).toBe(50000);
    expect(data.overview.revenue.todayTotal).toBe(3500);
    expect(data.overview.revenue.byCategory.subscriptions).toBe(40000);
  });
});
