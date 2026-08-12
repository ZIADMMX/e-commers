import { describe, it, expect, vi, beforeEach } from 'vitest';
import { POST, DELETE } from '../[id]/book/route';
import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';

vi.mock('@/lib/prisma', () => ({
  prisma: {
    member: {
      findUnique: vi.fn(),
    },
    gymClass: {
      findUnique: vi.fn(),
    },
    classBooking: {
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
  },
}));

vi.mock('@/lib/auth', () => ({
  getAuthSession: vi.fn(),
}));

describe('POST /api/classes/[id]/book', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 401 when unauthenticated', async () => {
    vi.mocked(getAuthSession).mockResolvedValue(null);
    const req = new NextRequest('http://localhost/api/classes/cls-1/book', {
      method: 'POST',
      body: JSON.stringify({ memberId: 'mem-1' }),
    });

    const response = await POST(req, { params: Promise.resolve({ id: 'cls-1' }) });
    expect(response.status).toBe(401);
  });

  it('returns 404 if member does not exist', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-1',
      email: 'rec@test.com',
      name: 'Rec',
      role: 'RECEPTIONIST',
    });
    vi.mocked(prisma.member.findUnique).mockResolvedValue(null);

    const req = new NextRequest('http://localhost/api/classes/cls-1/book', {
      method: 'POST',
      body: JSON.stringify({ memberId: 'non-existent' }),
    });

    const response = await POST(req, { params: Promise.resolve({ id: 'cls-1' }) });
    expect(response.status).toBe(404);
  });

  it('returns 400 when class is full to capacity', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-1',
      email: 'rec@test.com',
      name: 'Rec',
      role: 'RECEPTIONIST',
    });

    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 10);

    vi.mocked(prisma.member.findUnique).mockResolvedValue({
      id: 'mem-1',
      name: 'علي',
      status: 'ACTIVE',
      subscriptions: [{ endDate: futureDate }],
    } as any);

    const start = new Date(Date.now() + 3600000);
    vi.mocked(prisma.gymClass.findUnique).mockResolvedValue({
      id: 'cls-1',
      capacity: 5,
      startTime: start,
      _count: { bookings: 5 },
    } as any);

    const req = new NextRequest('http://localhost/api/classes/cls-1/book', {
      method: 'POST',
      body: JSON.stringify({ memberId: 'mem-1' }),
    });

    const response = await POST(req, { params: Promise.resolve({ id: 'cls-1' }) });
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.error).toContain('اكتمل العدد');
  });

  it('books class successfully when valid', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-1',
      email: 'rec@test.com',
      name: 'Rec',
      role: 'RECEPTIONIST',
    });

    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 10);

    vi.mocked(prisma.member.findUnique).mockResolvedValue({
      id: 'mem-1',
      name: 'علي حسن',
      status: 'ACTIVE',
      subscriptions: [{ endDate: futureDate }],
    } as any);

    const start = new Date(Date.now() + 3600000);
    vi.mocked(prisma.gymClass.findUnique).mockResolvedValue({
      id: 'cls-1',
      title: 'حصة لياقة',
      capacity: 10,
      startTime: start,
      _count: { bookings: 2 },
    } as any);

    vi.mocked(prisma.classBooking.findFirst).mockResolvedValue(null);
    vi.mocked(prisma.classBooking.create).mockResolvedValue({
      id: 'book-1',
      classId: 'cls-1',
      memberId: 'mem-1',
      status: 'CONFIRMED',
    } as any);

    const req = new NextRequest('http://localhost/api/classes/cls-1/book', {
      method: 'POST',
      body: JSON.stringify({ memberId: 'mem-1' }),
    });

    const response = await POST(req, { params: Promise.resolve({ id: 'cls-1' }) });
    const data = await response.json();

    expect(response.status).toBe(201);
    expect(data.message).toContain('تم حجز مكان بنجاح');
  });
});

describe('DELETE /api/classes/[id]/book', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('cancels class booking successfully', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-1',
      email: 'rec@test.com',
      name: 'Rec',
      role: 'RECEPTIONIST',
    });

    vi.mocked(prisma.classBooking.findFirst).mockResolvedValue({
      id: 'book-1',
      status: 'CONFIRMED',
    } as any);

    const req = new NextRequest('http://localhost/api/classes/cls-1/book?memberId=mem-1', {
      method: 'DELETE',
    });

    const response = await DELETE(req, { params: Promise.resolve({ id: 'cls-1' }) });
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.message).toBe('تم إلغاء الحجز بنجاح');
  });
});
