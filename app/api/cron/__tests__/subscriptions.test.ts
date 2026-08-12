import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GET, POST } from '../subscriptions/route';
import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { redis, redisPublisher } from '@/lib/redis';

vi.mock('@/lib/prisma', () => ({
  prisma: {
    memberSubscription: {
      findMany: vi.fn(),
      updateMany: vi.fn(),
      findFirst: vi.fn(),
    },
    member: {
      update: vi.fn(),
    },
  },
}));

vi.mock('@/lib/redis', () => ({
  redis: {
    del: vi.fn(),
  },
  redisPublisher: {
    publish: vi.fn(),
  },
}));

describe('GET / POST /api/cron/subscriptions', () => {
  const originalEnv = process.env.NODE_ENV;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 401 Unauthorized in production when CRON_SECRET is missing or incorrect', async () => {
    (process.env as Record<string, string>).NODE_ENV = 'production';

    const req = new NextRequest('http://localhost/api/cron/subscriptions', {
      headers: { authorization: 'Bearer wrong_secret' },
    });

    const res = await GET(req);
    const data = await res.json();

    expect(res.status).toBe(401);
    expect(data.error).toContain('غير مصرح لطلب العمليات المجدولة');

    (process.env as Record<string, string>).NODE_ENV = originalEnv;
  });

  it('authorizes when correct secret is provided via query parameter or Bearer header', async () => {
    const req = new NextRequest(
      'http://localhost/api/cron/subscriptions?secret=signal_cron_secret_token_2026'
    );
    vi.mocked(prisma.memberSubscription.findMany).mockResolvedValue([]);

    const res = await GET(req);
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.success).toBe(true);
    expect(data.message).toBe('لا توجد اشتراكات جديدة منتهية الصلاحية اليوم');
  });

  it('processes expired subscriptions batch, updates member status, clears Redis, and publishes admin notification', async () => {
    const mockExpiredSubs = [
      { id: 'sub-exp-1', memberId: 'm-1', member: { id: 'm-1', name: 'Omar' } },
      { id: 'sub-exp-2', memberId: 'm-2', member: { id: 'm-2', name: 'Sara' } },
    ];

    vi.mocked(prisma.memberSubscription.findMany).mockResolvedValue(mockExpiredSubs as any);
    vi.mocked(prisma.memberSubscription.updateMany).mockResolvedValue({ count: 2 } as any);
    vi.mocked(prisma.memberSubscription.findFirst).mockResolvedValue(null); // No other active subscriptions
    vi.mocked(prisma.member.update).mockResolvedValue({ id: 'm-1', status: 'INACTIVE' } as any);
    vi.mocked(redis.del).mockResolvedValue(1 as any);
    vi.mocked(redisPublisher.publish).mockResolvedValue(1 as any);

    const req = new NextRequest(
      'http://localhost/api/cron/subscriptions?secret=signal_cron_secret_token_2026'
    );
    const res = await POST(req);
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.success).toBe(true);
    expect(data.expiredSubscriptionsCount).toBe(2);
    expect(data.updatedMembersCount).toBe(2);

    expect(prisma.memberSubscription.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['sub-exp-1', 'sub-exp-2'] } },
      data: { status: 'EXPIRED' },
    });

    expect(prisma.member.update).toHaveBeenCalledTimes(2);
    expect(redis.del).toHaveBeenCalledWith('member:m-1');
    expect(redisPublisher.publish).toHaveBeenCalledWith(
      'gym:admin',
      expect.objectContaining({
        event: 'cron:subscriptions_expired',
      })
    );
  });

  it('handles Redis error gracefully without failing the entire batch process (Resilience)', async () => {
    const mockExpiredSubs = [
      { id: 'sub-exp-1', memberId: 'm-1', member: { id: 'm-1', name: 'Omar' } },
    ];

    vi.mocked(prisma.memberSubscription.findMany).mockResolvedValue(mockExpiredSubs as any);
    vi.mocked(prisma.memberSubscription.updateMany).mockResolvedValue({ count: 1 } as any);
    vi.mocked(prisma.memberSubscription.findFirst).mockResolvedValue(null);
    vi.mocked(prisma.member.update).mockResolvedValue({ id: 'm-1', status: 'INACTIVE' } as any);

    // Simulate Redis failure
    vi.mocked(redis.del).mockRejectedValue(new Error('Redis connection lost'));
    vi.mocked(redisPublisher.publish).mockRejectedValue(new Error('Redis pubsub failed'));

    const req = new NextRequest(
      'http://localhost/api/cron/subscriptions?secret=signal_cron_secret_token_2026'
    );
    const res = await GET(req);
    const data = await res.json();

    // Process still completes successfully!
    expect(res.status).toBe(200);
    expect(data.success).toBe(true);
    expect(data.expiredSubscriptionsCount).toBe(1);
  });

  it('returns 500 when database operation throws an unexpected error', async () => {
    vi.mocked(prisma.memberSubscription.findMany).mockRejectedValue(new Error('DB Fatal Error'));

    const req = new NextRequest(
      'http://localhost/api/cron/subscriptions?secret=signal_cron_secret_token_2026'
    );
    const res = await GET(req);
    const data = await res.json();

    expect(res.status).toBe(500);
    expect(data.error).toContain('حدث خطأ أثناء معالجة المهمة المجدولة للاشتراكات');
  });
});
