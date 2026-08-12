import { describe, it, expect, vi, beforeEach } from 'vitest';
import { POST } from '../check-out/route';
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
      findFirst: vi.fn(),
      update: vi.fn(),
    },
  },
}));

vi.mock('@/lib/auth', () => ({
  getAuthSession: vi.fn(),
}));

vi.mock('@/lib/realtime', () => ({
  publishCheckOut: vi.fn(),
}));

describe('POST /api/attendance/check-out', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 401 when unauthenticated', async () => {
    vi.mocked(getAuthSession).mockResolvedValue(null);
    const req = new NextRequest('http://localhost/api/attendance/check-out', {
      method: 'POST',
      body: JSON.stringify({ memberId: 'mem-1' }),
    });

    const response = await POST(req);
    expect(response.status).toBe(401);
  });

  it('returns 400 when memberId and qrCode are both missing', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-1',
      email: 'rec@test.com',
      name: 'Rec',
      role: 'RECEPTIONIST',
    });

    const req = new NextRequest('http://localhost/api/attendance/check-out', {
      method: 'POST',
      body: JSON.stringify({ notes: 'no member specified' }),
    });

    const response = await POST(req);
    expect(response.status).toBe(400);
  });

  it('returns 404 if member is not found', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-1',
      email: 'rec@test.com',
      name: 'Rec',
      role: 'RECEPTIONIST',
    });
    vi.mocked(prisma.member.findUnique).mockResolvedValue(null);

    const req = new NextRequest('http://localhost/api/attendance/check-out', {
      method: 'POST',
      body: JSON.stringify({ memberId: 'non-existent' }),
    });

    const response = await POST(req);
    expect(response.status).toBe(404);
  });

  it('returns 400 if member has no active open check-in session', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-1',
      email: 'rec@test.com',
      name: 'Rec',
      role: 'RECEPTIONIST',
    });
    vi.mocked(prisma.member.findUnique).mockResolvedValue({
      id: 'mem-1',
      name: 'محمد علي',
    } as any);
    vi.mocked(prisma.attendance.findFirst).mockResolvedValue(null);

    const req = new NextRequest('http://localhost/api/attendance/check-out', {
      method: 'POST',
      body: JSON.stringify({ memberId: 'mem-1' }),
    });

    const response = await POST(req);
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.error).toContain('لا يوجد سجِل دخول مفتوح');
  });

  it('updates attendance record with checkOut timestamp and duration successfully', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-1',
      email: 'rec@test.com',
      name: 'Rec',
      role: 'RECEPTIONIST',
    });
    vi.mocked(prisma.member.findUnique).mockResolvedValue({
      id: 'mem-1',
      name: 'محمد علي',
    } as any);

    const checkInDate = new Date(Date.now() - 90 * 60 * 1000); // 90 mins ago
    vi.mocked(prisma.attendance.findFirst).mockResolvedValue({
      id: 'att-open-1',
      memberId: 'mem-1',
      checkIn: checkInDate,
      checkOut: null,
    } as any);

    const checkOutDate = new Date();
    vi.mocked(prisma.attendance.update).mockResolvedValue({
      id: 'att-open-1',
      memberId: 'mem-1',
      checkIn: checkInDate,
      checkOut: checkOutDate,
    } as any);

    const req = new NextRequest('http://localhost/api/attendance/check-out', {
      method: 'POST',
      body: JSON.stringify({ memberId: 'mem-1' }),
    });

    const response = await POST(req);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.message).toContain('تم تسجيل الخروج بنجاح');
    expect(data.summary.durationMinutes).toBeGreaterThanOrEqual(89);
  });
});
