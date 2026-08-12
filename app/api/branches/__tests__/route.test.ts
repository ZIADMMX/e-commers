import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GET, POST } from '../route';
import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';
import { isProTierEnabled } from '@/lib/feature-guard';

vi.mock('@/lib/prisma', () => ({
  prisma: {
    branch: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
    },
  },
}));

vi.mock('@/lib/auth', () => ({
  getAuthSession: vi.fn(),
}));

vi.mock('@/lib/feature-guard', () => ({
  isProTierEnabled: vi.fn(),
}));

describe('GET /api/branches', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 403 when pro tier features are disabled', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-1',
      email: 'user@test.com',
      name: 'User',
      role: 'ADMIN',
    });
    vi.mocked(isProTierEnabled).mockResolvedValue(false);

    const response = await GET();
    const data = await response.json();

    expect(response.status).toBe(403);
    expect(data.proRequired).toBe(true);
  });

  it('returns branches list when pro tier is enabled', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-1',
      email: 'user@test.com',
      name: 'User',
      role: 'ADMIN',
    });
    vi.mocked(isProTierEnabled).mockResolvedValue(true);

    const mockBranches = [{ id: 'b-1', name: 'فرع القاهرة', code: 'CAIRO_1' }];
    vi.mocked(prisma.branch.findMany).mockResolvedValue(mockBranches as any);

    const response = await GET();
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.branches).toEqual(mockBranches);
  });
});

describe('POST /api/branches', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('creates branch when user is ADMIN and Pro tier is active', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-admin',
      email: 'admin@test.com',
      name: 'Admin',
      role: 'ADMIN',
    });
    vi.mocked(isProTierEnabled).mockResolvedValue(true);
    vi.mocked(prisma.branch.findUnique).mockResolvedValue(null);

    const createdBranch = { id: 'b-2', name: 'فرع المعادي', code: 'MAADI_1' };
    vi.mocked(prisma.branch.create).mockResolvedValue(createdBranch as any);

    const req = new NextRequest('http://localhost/api/branches', {
      method: 'POST',
      body: JSON.stringify({
        name: 'فرع المعادي',
        code: 'MAADI_1',
      }),
    });

    const response = await POST(req);
    const data = await response.json();

    expect(response.status).toBe(201);
    expect(data.branch).toEqual(createdBranch);
  });
});
