import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GET, POST } from '../route';
import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';

vi.mock('@/lib/prisma', () => ({
  prisma: {
    product: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
    },
    category: {
      findUnique: vi.fn(),
    },
  },
}));

vi.mock('@/lib/auth', () => ({
  getAuthSession: vi.fn(),
}));

describe('GET /api/products', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 401 when unauthorized', async () => {
    vi.mocked(getAuthSession).mockResolvedValue(null);
    const req = new NextRequest('http://localhost/api/products');
    const response = await GET(req);
    expect(response.status).toBe(401);
  });

  it('filters products by categoryId, barcode, search, and lowStock flags', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-1',
      email: 'user@test.com',
      name: 'User',
      role: 'CASHIER',
    });

    vi.mocked(prisma.product.findMany).mockResolvedValue([]);

    const req = new NextRequest(
      'http://localhost/api/products?categoryId=cat-1&barcode=123456&search=بروتين&lowStock=true'
    );
    const response = await GET(req);
    expect(response.status).toBe(200);

    expect(prisma.product.findMany).toHaveBeenCalledWith({
      where: {
        categoryId: 'cat-1',
        barcode: '123456',
        stock: { lte: 5 },
        OR: [
          { name: { contains: 'بروتين', mode: 'insensitive' } },
          { barcode: { contains: 'بروتين', mode: 'insensitive' } },
        ],
      },
      include: { category: { select: { id: true, name: true } } },
      orderBy: { name: 'asc' },
    });
  });

  it('returns 500 on database error', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-1',
      email: 'user@test.com',
      name: 'User',
      role: 'CASHIER',
    });
    vi.mocked(prisma.product.findMany).mockRejectedValue(new Error('DB failure'));

    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const req = new NextRequest('http://localhost/api/products');
    const response = await GET(req);

    expect(response.status).toBe(500);
    consoleSpy.mockRestore();
  });
});

describe('POST /api/products', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 403 for unauthorized user role', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-trainer',
      email: 'trainer@test.com',
      name: 'Trainer',
      role: 'TRAINER',
    });

    const req = new NextRequest('http://localhost/api/products', {
      method: 'POST',
      body: JSON.stringify({ name: 'منتج' }),
    });

    const response = await POST(req);
    expect(response.status).toBe(403);
  });

  it('returns 400 when validation fails', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-admin',
      email: 'admin@test.com',
      name: 'Admin',
      role: 'ADMIN',
    });

    const req = new NextRequest('http://localhost/api/products', {
      method: 'POST',
      body: JSON.stringify({ name: 'أ', price: -10 }),
    });

    const response = await POST(req);
    expect(response.status).toBe(400);
  });

  it('returns 404 if product category does not exist', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-admin',
      email: 'admin@test.com',
      name: 'Admin',
      role: 'ADMIN',
    });
    vi.mocked(prisma.category.findUnique).mockResolvedValue(null);

    const req = new NextRequest('http://localhost/api/products', {
      method: 'POST',
      body: JSON.stringify({
        categoryId: 'cat-nonexistent',
        name: 'منتج مكمل',
        price: 300,
        stock: 5,
      }),
    });

    const response = await POST(req);
    expect(response.status).toBe(404);
  });

  it('returns 400 if barcode is already used by another product', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-admin',
      email: 'admin@test.com',
      name: 'Admin',
      role: 'ADMIN',
    });
    vi.mocked(prisma.category.findUnique).mockResolvedValue({ id: 'cat-1' } as any);
    vi.mocked(prisma.product.findUnique).mockResolvedValue({ id: 'p-existing' } as any);

    const req = new NextRequest('http://localhost/api/products', {
      method: 'POST',
      body: JSON.stringify({
        categoryId: 'cat-1',
        name: 'منتج مكمل',
        price: 300,
        stock: 5,
        barcode: 'BARCODE123',
      }),
    });

    const response = await POST(req);
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.error).toContain('الباركود مستخدم بالفعل');
  });

  it('creates product successfully with barcode provided', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-admin',
      email: 'admin@test.com',
      name: 'Admin',
      role: 'ADMIN',
    });
    vi.mocked(prisma.category.findUnique).mockResolvedValue({ id: 'cat-1' } as any);
    vi.mocked(prisma.product.findUnique).mockResolvedValue(null);

    const createdProduct = {
      id: 'p-new',
      categoryId: 'cat-1',
      name: 'عصير بروتين',
      price: 150,
      stock: 30,
      barcode: 'NEWBARCODE',
    };
    vi.mocked(prisma.product.create).mockResolvedValue(createdProduct as any);

    const req = new NextRequest('http://localhost/api/products', {
      method: 'POST',
      body: JSON.stringify({
        categoryId: 'cat-1',
        name: 'عصير بروتين',
        price: 150,
        stock: 30,
        barcode: 'NEWBARCODE',
      }),
    });

    const response = await POST(req);
    const data = await response.json();

    expect(response.status).toBe(201);
    expect(data.product).toEqual(createdProduct);
  });

  it('returns 500 on unexpected creation error', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-admin',
      email: 'admin@test.com',
      name: 'Admin',
      role: 'ADMIN',
    });
    vi.mocked(prisma.category.findUnique).mockRejectedValue(new Error('Fatal DB crash'));

    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const req = new NextRequest('http://localhost/api/products', {
      method: 'POST',
      body: JSON.stringify({
        categoryId: 'cat-1',
        name: 'عصير بروتين',
        price: 150,
        stock: 30,
      }),
    });

    const response = await POST(req);
    expect(response.status).toBe(500);
    consoleSpy.mockRestore();
  });
});
