import { describe, it, expect, vi, beforeEach } from 'vitest';
import { POST } from '../check-in/route';
import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';

vi.mock('@/lib/prisma', () => ({
  prisma: {
    member: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
    },
    attendance: {
      create: vi.fn(),
    },
  },
}));

vi.mock('@/lib/auth', () => ({
  getAuthSession: vi.fn(),
}));

vi.mock('@/lib/realtime', () => ({
  publishCheckIn: vi.fn(),
}));

describe('POST /api/attendance/check-in', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 401 when unauthenticated', async () => {
    vi.mocked(getAuthSession).mockResolvedValue(null);
    const req = new NextRequest('http://localhost/api/attendance/check-in', {
      method: 'POST',
      body: JSON.stringify({ memberId: 'mem-1' }),
    });

    const response = await POST(req);
    expect(response.status).toBe(401);
  });

  it('returns 400 when missing both memberId and qrCode', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-1',
      email: 'rec@test.com',
      name: 'Rec',
      role: 'RECEPTIONIST',
    });

    const req = new NextRequest('http://localhost/api/attendance/check-in', {
      method: 'POST',
      body: JSON.stringify({ notes: 'no identifier' }),
    });

    const response = await POST(req);
    expect(response.status).toBe(400);
  });

  it('returns 404 when member is not found', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-1',
      email: 'rec@test.com',
      name: 'Rec',
      role: 'RECEPTIONIST',
    });
    vi.mocked(prisma.member.findUnique).mockResolvedValue(null);

    const req = new NextRequest('http://localhost/api/attendance/check-in', {
      method: 'POST',
      body: JSON.stringify({ memberId: 'non-existent-member' }),
    });

    const response = await POST(req);
    expect(response.status).toBe(404);
  });

  it('returns 400 when member status is not ACTIVE', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-1',
      email: 'rec@test.com',
      name: 'Rec',
      role: 'RECEPTIONIST',
    });
    vi.mocked(prisma.member.findUnique).mockResolvedValue({
      id: 'mem-frozen',
      name: 'عضو مجمد',
      status: 'FROZEN',
      attendances: [],
      subscriptions: [],
    } as any);

    const req = new NextRequest('http://localhost/api/attendance/check-in', {
      method: 'POST',
      body: JSON.stringify({ memberId: 'mem-frozen' }),
    });

    const response = await POST(req);
    expect(response.status).toBe(400);
  });

  it('returns 403 when active subscription is missing or expired', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-1',
      email: 'rec@test.com',
      name: 'Rec',
      role: 'RECEPTIONIST',
    });
    vi.mocked(prisma.member.findUnique).mockResolvedValue({
      id: 'mem-no-sub',
      name: 'عضو بلا اشتراك',
      status: 'ACTIVE',
      attendances: [],
      subscriptions: [],
    } as any);

    const req = new NextRequest('http://localhost/api/attendance/check-in', {
      method: 'POST',
      body: JSON.stringify({ memberId: 'mem-no-sub' }),
    });

    const response = await POST(req);
    const data = await response.json();

    expect(response.status).toBe(403);
    expect(data.error).toContain('لا يوجد اشتراك نشط');
  });

  it('registers check-in successfully for valid active member and subscription', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-1',
      email: 'rec@test.com',
      name: 'Rec',
      role: 'RECEPTIONIST',
    });

    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 30);

    vi.mocked(prisma.member.findUnique).mockResolvedValue({
      id: 'mem-active',
      name: 'أحمد محمود',
      phone: '01012345678',
      gender: 'MALE',
      status: 'ACTIVE',
      wallet: { balance: 250 },
      subscriptions: [
        {
          id: 'sub-1',
          endDate: futureDate,
          subscription: { name: 'VIP Gold' },
        },
      ],
      attendances: [],
    } as any);

    vi.mocked(prisma.attendance.create).mockResolvedValue({
      id: 'att-1',
      memberId: 'mem-active',
      checkIn: new Date(),
    } as any);

    const req = new NextRequest('http://localhost/api/attendance/check-in', {
      method: 'POST',
      body: JSON.stringify({ memberId: 'mem-active', notes: 'حضور يومي' }),
    });

    const response = await POST(req);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.message).toContain('تم تسجيل الحضور بنجاح');
    expect(data.member.name).toBe('أحمد محمود');
  });
});
