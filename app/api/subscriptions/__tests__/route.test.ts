import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GET, POST } from '../route';
import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';

vi.mock('@/lib/prisma', () => ({
  prisma: {
    subscription: {
      findMany: vi.fn(),
      create: vi.fn(),
    },
  },
}));

vi.mock('@/lib/auth', () => ({
  getAuthSession: vi.fn(),
}));

describe('GET /api/subscriptions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 401 when unauthorized', async () => {
    vi.mocked(getAuthSession).mockResolvedValue(null);
    const response = await GET();
    expect(response.status).toBe(401);
  });

  it('returns active subscription plans when authenticated', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-1',
      email: 'user@test.com',
      name: 'User',
      role: 'RECEPTIONIST',
    });

    const mockPlans = [{ id: 'plan-1', name: 'اشتراك شهري', price: 500, durationDays: 30 }];
    vi.mocked(prisma.subscription.findMany).mockResolvedValue(mockPlans as any);

    const response = await GET();
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.subscriptions).toEqual(mockPlans);
  });
});

describe('POST /api/subscriptions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 403 when non-admin user tries to create plan', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-reception',
      email: 'rec@test.com',
      name: 'Reception',
      role: 'RECEPTIONIST',
    });

    const req = new NextRequest('http://localhost/api/subscriptions', {
      method: 'POST',
      body: JSON.stringify({ name: 'باقة ذهبية', durationDays: 90, price: 1200 }),
    });

    const response = await POST(req);
    expect(response.status).toBe(403);
  });

  it('creates subscription plan when requested by ADMIN', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-admin',
      email: 'admin@test.com',
      name: 'Admin',
      role: 'ADMIN',
    });

    const createdPlan = { id: 'plan-2', name: 'اشتراك سنوي', price: 5000, durationDays: 365 };
    vi.mocked(prisma.subscription.create).mockResolvedValue(createdPlan as any);

    const req = new NextRequest('http://localhost/api/subscriptions', {
      method: 'POST',
      body: JSON.stringify({ name: 'اشتراك سنوي', durationDays: 365, price: 5000 }),
    });

    const response = await POST(req);
    const data = await response.json();

    expect(response.status).toBe(201);
    expect(data.subscription).toEqual(createdPlan);
  });
});
