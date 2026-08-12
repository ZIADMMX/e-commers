import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GET } from '../route';
import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';

vi.mock('@/lib/prisma', () => ({
  prisma: {
    user: { findMany: vi.fn() },
    member: { findMany: vi.fn() },
    subscription: { findMany: vi.fn() },
    memberSubscription: { findMany: vi.fn() },
    product: { findMany: vi.fn() },
    category: { findMany: vi.fn() },
    sale: { findMany: vi.fn() },
    payment: { findMany: vi.fn() },
    coupon: { findMany: vi.fn() },
  },
}));

vi.mock('@/lib/auth', () => ({
  getAuthSession: vi.fn(),
}));

describe('GET /api/admin/backup', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 403 when session is missing or user role is ADMIN (Must be SUPER_ADMIN)', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({ userId: 'u-admin', role: 'ADMIN' } as any);

    const res = await GET();
    const data = await res.json();

    expect(res.status).toBe(403);
    expect(data.error).toContain('SUPER_ADMIN Only');
  });

  it('returns JSON backup file payload for SUPER_ADMIN users', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'u-super',
      email: 'superadmin@signal.com',
      role: 'SUPER_ADMIN',
    } as any);

    vi.mocked(prisma.user.findMany).mockResolvedValue([{ id: 'u-1', name: 'Super Admin' }] as any);
    vi.mocked(prisma.member.findMany).mockResolvedValue([{ id: 'm-1', name: 'Member 1' }] as any);
    vi.mocked(prisma.subscription.findMany).mockResolvedValue([]);
    vi.mocked(prisma.memberSubscription.findMany).mockResolvedValue([]);
    vi.mocked(prisma.product.findMany).mockResolvedValue([]);
    vi.mocked(prisma.category.findMany).mockResolvedValue([]);
    vi.mocked(prisma.sale.findMany).mockResolvedValue([]);
    vi.mocked(prisma.payment.findMany).mockResolvedValue([]);
    vi.mocked(prisma.coupon.findMany).mockResolvedValue([]);

    const res = await GET();

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('application/json');
    expect(res.headers.get('content-disposition')).toContain(
      'attachment; filename="signal-db-backup-'
    );

    const jsonText = await res.text();
    const parsed = JSON.parse(jsonText);

    expect(parsed.system).toBe('Signal Gym SaaS');
    expect(parsed.version).toBe('1.0.0');
    expect(parsed.exportedBy).toBe('superadmin@signal.com');
    expect(parsed.data.users).toHaveLength(1);
    expect(parsed.data.members).toHaveLength(1);
  });

  it('returns 500 when database fails during backup creation', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'u-super',
      role: 'SUPER_ADMIN',
    } as any);

    vi.mocked(prisma.user.findMany).mockRejectedValue(new Error('Fatal DB failure'));

    const res = await GET();
    const data = await res.json();

    expect(res.status).toBe(500);
    expect(data.error).toBe('فشل في إنشاء النسخة الاحتياطية');
  });
});
