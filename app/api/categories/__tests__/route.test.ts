import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GET, POST } from '../route';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';

vi.mock('@/lib/prisma', () => ({
  prisma: {
    category: {
      findMany: vi.fn(),
      create: vi.fn(),
    },
  },
}));

vi.mock('@/lib/auth', () => ({
  getAuthSession: vi.fn(),
}));

describe('GET /api/categories', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 401 if unauthenticated', async () => {
    vi.mocked(getAuthSession).mockResolvedValue(null);

    const response = await GET();
    expect(response.status).toBe(401);
  });

  it('returns categories list when authenticated', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-1',
      email: 'admin@signal.com',
      name: 'Admin',
      role: 'ADMIN',
    });

    const mockCategories = [{ id: 'cat-1', name: 'مكملات غذائية', _count: { products: 5 } }];
    vi.mocked(prisma.category.findMany).mockResolvedValue(mockCategories as any);

    const response = await GET();
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.categories).toEqual(mockCategories);
  });
});

describe('POST /api/categories', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 403 for unauthorized roles (e.g. RECEPTIONIST or TRAINER)', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-2',
      email: 'trainer@signal.com',
      name: 'Trainer',
      role: 'TRAINER',
    });

    const req = new Request('http://localhost/api/categories', {
      method: 'POST',
      body: JSON.stringify({ name: 'قسم تجريبي' }),
    });

    const response = await POST(req);
    expect(response.status).toBe(403);
  });

  it('creates category for ADMIN/SUPER_ADMIN/CASHIER', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-1',
      email: 'admin@signal.com',
      name: 'Admin',
      role: 'ADMIN',
    });

    const createdCategory = { id: 'cat-2', name: 'ملابس رياضية' };
    vi.mocked(prisma.category.create).mockResolvedValue(createdCategory as any);

    const req = new Request('http://localhost/api/categories', {
      method: 'POST',
      body: JSON.stringify({ name: 'ملابس رياضية' }),
    });

    const response = await POST(req);
    const data = await response.json();

    expect(response.status).toBe(201);
    expect(data.category).toEqual(createdCategory);
  });
});
