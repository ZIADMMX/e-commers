import { describe, it, expect, vi, beforeEach } from 'vitest';
import { POST } from '../register/route';
import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession, hashPassword } from '@/lib/auth';

vi.mock('@/lib/prisma', () => ({
  prisma: {
    user: {
      count: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
    },
  },
}));

vi.mock('@/lib/auth', () => ({
  getAuthSession: vi.fn(),
  hashPassword: vi.fn(),
}));

describe('POST /api/auth/register', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 400 on invalid input data (short password or invalid email)', async () => {
    const req = new NextRequest('http://localhost/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name: 'A', email: 'invalid-email', password: '123' }),
    });

    const response = await POST(req);
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.error).toBe('بيانات غير صالحة');
  });

  it('allows initial system registration as ADMIN when userCount is 0', async () => {
    vi.mocked(prisma.user.count).mockResolvedValue(0);
    vi.mocked(prisma.user.findUnique).mockResolvedValue(null);
    vi.mocked(hashPassword).mockResolvedValue('hashed_pwd_123');

    const createdUser = {
      id: 'usr-first',
      name: 'أول مدير',
      email: 'owner@signal.com',
      role: 'ADMIN',
    };
    vi.mocked(prisma.user.create).mockResolvedValue(createdUser as any);

    const req = new NextRequest('http://localhost/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'أول مدير',
        email: 'owner@signal.com',
        password: 'Password123!',
      }),
    });

    const response = await POST(req);
    const data = await response.json();

    expect(response.status).toBe(201);
    expect(data.message).toBe('تم إنشاء الحساب بنجاح');
    expect(data.user.role).toBe('ADMIN');
  });

  it('returns 403 when userCount > 0 and request is unauthenticated', async () => {
    vi.mocked(prisma.user.count).mockResolvedValue(5);
    vi.mocked(getAuthSession).mockResolvedValue(null);

    const req = new NextRequest('http://localhost/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'موظف جديد',
        email: 'staff@signal.com',
        password: 'Password123!',
      }),
    });

    const response = await POST(req);
    const data = await response.json();

    expect(response.status).toBe(403);
    expect(data.error).toContain('فقط المدير يمكنه إضافة حسابات جديدة');
  });

  it('returns 400 when email is already registered', async () => {
    vi.mocked(prisma.user.count).mockResolvedValue(1);
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-admin',
      email: 'admin@signal.com',
      name: 'Admin',
      role: 'ADMIN',
    });
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ id: 'existing-id' } as any);

    const req = new NextRequest('http://localhost/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: 'موظف جديد',
        email: 'existing@signal.com',
        password: 'Password123!',
      }),
    });

    const response = await POST(req);
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.error).toBe('البريد الإلكتروني مستخدم بالفعل');
  });
});
