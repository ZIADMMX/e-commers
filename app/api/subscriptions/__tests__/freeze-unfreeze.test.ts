import { describe, it, expect, vi, beforeEach } from 'vitest';
import { POST as FreezePOST, GET as FreezeGET } from '../freeze/route';
import { POST as UnfreezePOST } from '../unfreeze/route';
import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';

vi.mock('@/lib/prisma', () => ({
  prisma: {
    memberSubscription: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    subscriptionFreeze: {
      create: vi.fn(),
      findUnique: vi.fn(),
      findMany: vi.fn(),
      update: vi.fn(),
    },
    $transaction: vi.fn(),
  },
}));

vi.mock('@/lib/auth', () => ({
  getAuthSession: vi.fn(),
}));

describe('Subscriptions Freeze and Unfreeze API Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('POST /api/subscriptions/freeze', () => {
    it('returns 403 when session is missing or user does not have STAFF/ADMIN role', async () => {
      vi.mocked(getAuthSession).mockResolvedValue({ userId: 'usr-mem', role: 'MEMBER' } as any);

      const req = new NextRequest('http://localhost/api/subscriptions/freeze', {
        method: 'POST',
        body: JSON.stringify({ memberSubscriptionId: 'sub-1', daysCount: 7 }),
      });

      const res = await FreezePOST(req);
      const data = await res.json();

      expect(res.status).toBe(403);
      expect(data.error).toContain('غير مصرح لك بتجميد اشتراكات الأعضاء');
    });

    it('returns 400 when freeze payload is invalid', async () => {
      vi.mocked(getAuthSession).mockResolvedValue({ userId: 'usr-admin', role: 'ADMIN' } as any);

      const req = new NextRequest('http://localhost/api/subscriptions/freeze', {
        method: 'POST',
        body: JSON.stringify({ memberSubscriptionId: '', daysCount: -5 }),
      });

      const res = await FreezePOST(req);
      const data = await res.json();

      expect(res.status).toBe(400);
      expect(data.error).toBe('بيانات التجميد غير صالحة');
    });

    it('returns 404 when member subscription does not exist', async () => {
      vi.mocked(getAuthSession).mockResolvedValue({ userId: 'usr-admin', role: 'ADMIN' } as any);
      vi.mocked(prisma.memberSubscription.findUnique).mockResolvedValue(null);

      const req = new NextRequest('http://localhost/api/subscriptions/freeze', {
        method: 'POST',
        body: JSON.stringify({ memberSubscriptionId: 'sub-nonexistent', daysCount: 14 }),
      });

      const res = await FreezePOST(req);
      const data = await res.json();

      expect(res.status).toBe(404);
      expect(data.error).toBe('اشتراك العضو غير موجود');
    });

    it('returns 400 when member subscription status is not ACTIVE', async () => {
      vi.mocked(getAuthSession).mockResolvedValue({ userId: 'usr-admin', role: 'ADMIN' } as any);
      vi.mocked(prisma.memberSubscription.findUnique).mockResolvedValue({
        id: 'sub-frozen',
        status: 'FROZEN',
        endDate: new Date('2026-12-31'),
        member: { name: 'Ali' },
      } as any);

      const req = new NextRequest('http://localhost/api/subscriptions/freeze', {
        method: 'POST',
        body: JSON.stringify({ memberSubscriptionId: 'sub-frozen', daysCount: 14 }),
      });

      const res = await FreezePOST(req);
      const data = await res.json();

      expect(res.status).toBe(400);
      expect(data.error).toContain('لا يمكن تجميد هذا الاشتراك لأنه بحالة (FROZEN)');
    });

    it('freezes subscription atomically and postpones subscription end date', async () => {
      vi.mocked(getAuthSession).mockResolvedValue({ userId: 'usr-admin', role: 'ADMIN' } as any);
      const mockSub = {
        id: 'sub-active',
        status: 'ACTIVE',
        endDate: new Date('2026-10-01'),
        member: { id: 'm-1', name: 'Ziad Mohamed' },
        subscription: { name: 'VIP Gold' },
      };
      vi.mocked(prisma.memberSubscription.findUnique).mockResolvedValue(mockSub as any);

      const mockFreezeRecord = { id: 'frz-1', status: 'ACTIVE', daysCount: 10 };
      const mockUpdatedSub = { ...mockSub, status: 'FROZEN' };

      vi.mocked(prisma.$transaction).mockResolvedValue([mockFreezeRecord, mockUpdatedSub] as any);

      const req = new NextRequest('http://localhost/api/subscriptions/freeze', {
        method: 'POST',
        body: JSON.stringify({
          memberSubscriptionId: 'sub-active',
          daysCount: 10,
          reason: 'Travel',
        }),
      });

      const res = await FreezePOST(req);
      const data = await res.json();

      expect(res.status).toBe(200);
      expect(data.message).toContain('تم تجميد اشتراك العضو (Ziad Mohamed)');
      expect(data.freeze.id).toBe('frz-1');
      expect(prisma.$transaction).toHaveBeenCalled();
    });
  });

  describe('GET /api/subscriptions/freeze', () => {
    it('returns 401 when user session is missing', async () => {
      vi.mocked(getAuthSession).mockResolvedValue(null);

      const req = new NextRequest('http://localhost/api/subscriptions/freeze');
      const res = await FreezeGET(req);
      const data = await res.json();

      expect(res.status).toBe(401);
      expect(data.error).toBe('غير مصرح للوصول');
    });

    it('returns freeze records for authenticated users', async () => {
      vi.mocked(getAuthSession).mockResolvedValue({ userId: 'usr-admin', role: 'ADMIN' } as any);
      const mockFreezes = [{ id: 'frz-1', daysCount: 7 }];
      vi.mocked(prisma.subscriptionFreeze.findMany).mockResolvedValue(mockFreezes as any);

      const req = new NextRequest(
        'http://localhost/api/subscriptions/freeze?memberSubscriptionId=sub-1'
      );
      const res = await FreezeGET(req);
      const data = await res.json();

      expect(res.status).toBe(200);
      expect(data.freezes).toEqual(mockFreezes);
    });
  });

  describe('POST /api/subscriptions/unfreeze', () => {
    it('returns 403 when session role is not allowed', async () => {
      vi.mocked(getAuthSession).mockResolvedValue({ userId: 'usr-mem', role: 'MEMBER' } as any);

      const req = new NextRequest('http://localhost/api/subscriptions/unfreeze', {
        method: 'POST',
        body: JSON.stringify({ freezeId: 'frz-1' }),
      });

      const res = await UnfreezePOST(req);
      const data = await res.json();

      expect(res.status).toBe(403);
      expect(data.error).toContain('غير مصرح لك بإلغاء تجميد الاشتراك');
    });

    it('returns 404 when freeze record does not exist', async () => {
      vi.mocked(getAuthSession).mockResolvedValue({ userId: 'usr-admin', role: 'ADMIN' } as any);
      vi.mocked(prisma.subscriptionFreeze.findUnique).mockResolvedValue(null);

      const req = new NextRequest('http://localhost/api/subscriptions/unfreeze', {
        method: 'POST',
        body: JSON.stringify({ freezeId: 'nonexistent-freeze' }),
      });

      const res = await UnfreezePOST(req);
      const data = await res.json();

      expect(res.status).toBe(404);
      expect(data.error).toBe('سجل التجميد غير موجود');
    });

    it('returns 400 when freeze status is not ACTIVE', async () => {
      vi.mocked(getAuthSession).mockResolvedValue({ userId: 'usr-admin', role: 'ADMIN' } as any);
      vi.mocked(prisma.subscriptionFreeze.findUnique).mockResolvedValue({
        id: 'frz-done',
        status: 'COMPLETED',
        memberSubscription: { member: { name: 'Kareem' } },
      } as any);

      const req = new NextRequest('http://localhost/api/subscriptions/unfreeze', {
        method: 'POST',
        body: JSON.stringify({ freezeId: 'frz-done' }),
      });

      const res = await UnfreezePOST(req);
      const data = await res.json();

      expect(res.status).toBe(400);
      expect(data.error).toBe('طلب التجميد هذا غير نشط بالفعل');
    });

    it('unfreezes subscription and returns 200 on valid request', async () => {
      vi.mocked(getAuthSession).mockResolvedValue({ userId: 'usr-admin', role: 'ADMIN' } as any);
      vi.mocked(prisma.subscriptionFreeze.findUnique).mockResolvedValue({
        id: 'frz-active',
        status: 'ACTIVE',
        memberSubscriptionId: 'sub-1',
        memberSubscription: { member: { name: 'Kareem Mohamed' } },
      } as any);

      const mockUpdatedFreeze = { id: 'frz-active', status: 'COMPLETED' };
      const mockUpdatedSub = { id: 'sub-1', status: 'ACTIVE' };
      vi.mocked(prisma.$transaction).mockResolvedValue([mockUpdatedFreeze, mockUpdatedSub] as any);

      const req = new NextRequest('http://localhost/api/subscriptions/unfreeze', {
        method: 'POST',
        body: JSON.stringify({ freezeId: 'frz-active' }),
      });

      const res = await UnfreezePOST(req);
      const data = await res.json();

      expect(res.status).toBe(200);
      expect(data.message).toContain('تم إلغاء تجميد اشتراك العضو (Kareem Mohamed)');
      expect(data.subscription.status).toBe('ACTIVE');
      expect(prisma.$transaction).toHaveBeenCalled();
    });
  });
});
