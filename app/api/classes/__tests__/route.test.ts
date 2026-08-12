import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GET, POST } from '../route';
import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';

vi.mock('@/lib/prisma', () => ({
  prisma: {
    gymClass: {
      findMany: vi.fn(),
      create: vi.fn(),
    },
  },
}));

vi.mock('@/lib/auth', () => ({
  getAuthSession: vi.fn(),
}));

describe('GET /api/classes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 401 when unauthenticated', async () => {
    vi.mocked(getAuthSession).mockResolvedValue(null);
    const req = new NextRequest('http://localhost/api/classes');
    const response = await GET(req);
    expect(response.status).toBe(401);
  });

  it('returns formatted gym classes list when authenticated', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-1',
      email: 'rec@test.com',
      name: 'Rec',
      role: 'RECEPTIONIST',
    });

    const mockClasses = [
      {
        id: 'cls-1',
        title: 'حصة زومبا',
        trainer: { id: 't-1', name: 'الكابتن سارة', email: 'sara@test.com' },
        capacity: 20,
        _count: { bookings: 5 },
        startTime: new Date(),
        endTime: new Date(),
        location: 'قاعة 1',
        createdAt: new Date(),
      },
    ];
    vi.mocked(prisma.gymClass.findMany).mockResolvedValue(mockClasses as any);

    const req = new NextRequest('http://localhost/api/classes?status=upcoming');
    const response = await GET(req);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.classes[0].title).toBe('حصة زومبا');
    expect(data.classes[0].availableSpots).toBe(15);
  });
});

describe('POST /api/classes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 403 for non-authorized roles (e.g. CASHIER)', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-cashier',
      email: 'cashier@test.com',
      name: 'Cashier',
      role: 'CASHIER',
    });

    const req = new NextRequest('http://localhost/api/classes', {
      method: 'POST',
      body: JSON.stringify({ title: 'كروس فيت', capacity: 10 }),
    });

    const response = await POST(req);
    expect(response.status).toBe(403);
  });

  it('creates gym class when requested by ADMIN or TRAINER', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-trainer',
      email: 'trainer@test.com',
      name: 'Trainer',
      role: 'TRAINER',
    });

    const start = new Date(Date.now() + 3600000);
    const end = new Date(Date.now() + 7200000);

    const createdClass = {
      id: 'cls-new',
      title: 'حصة تمرين ضهر',
      capacity: 15,
      startTime: start,
      endTime: end,
      trainer: { id: 'usr-trainer', name: 'Trainer' },
    };
    vi.mocked(prisma.gymClass.create).mockResolvedValue(createdClass as any);

    const req = new NextRequest('http://localhost/api/classes', {
      method: 'POST',
      body: JSON.stringify({
        title: 'حصة تمرين ضهر',
        capacity: 15,
        startTime: start.toISOString(),
        endTime: end.toISOString(),
      }),
    });

    const response = await POST(req);
    const data = await response.json();

    expect(response.status).toBe(201);
    expect(data.class.title).toBe('حصة تمرين ضهر');
  });
});
