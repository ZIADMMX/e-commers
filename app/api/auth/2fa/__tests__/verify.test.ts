import { describe, it, expect, vi, beforeEach } from 'vitest';
import { POST } from '../verify/route';
import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';
import { verify2FAToken } from '@/lib/totp';

vi.mock('@/lib/prisma', () => ({
  prisma: {
    user: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
  },
}));

vi.mock('@/lib/auth', () => ({
  getAuthSession: vi.fn(),
}));

vi.mock('@/lib/totp', () => ({
  verify2FAToken: vi.fn(),
}));

describe('POST /api/auth/2fa/verify', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 401 when session is missing / unauthenticated', async () => {
    vi.mocked(getAuthSession).mockResolvedValue(null);

    const req = new NextRequest('http://localhost/api/auth/2fa/verify', {
      method: 'POST',
      body: JSON.stringify({ token: '123456' }),
    });

    const res = await POST(req);
    const data = await res.json();

    expect(res.status).toBe(401);
    expect(data.error).toBe('غير مصرح لك');
  });

  it('returns 400 when OTP token payload is invalid', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-1',
      role: 'ADMIN',
      email: 'admin@test.com',
    } as any);

    const req = new NextRequest('http://localhost/api/auth/2fa/verify', {
      method: 'POST',
      body: JSON.stringify({ token: 123456 }), // Non-string triggers z.string() validation error
    });

    const res = await POST(req);
    const data = await res.json();

    expect(res.status).toBe(400);
    expect(data.error).toBe('رمز غير صالح');
    expect(data.details).toBeDefined();
  });

  it('returns 400 when user is not found or twoFactorSecret is missing', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-no-secret',
      role: 'ADMIN',
      email: 'admin@test.com',
    } as any);
    vi.mocked(prisma.user.findUnique).mockResolvedValue({
      id: 'usr-no-secret',
      twoFactorSecret: null,
    } as any);

    const req = new NextRequest('http://localhost/api/auth/2fa/verify', {
      method: 'POST',
      body: JSON.stringify({ token: '123456' }),
    });

    const res = await POST(req);
    const data = await res.json();

    expect(res.status).toBe(400);
    expect(data.error).toBe('لم يتم البدء في إعداد المصادقة الثنائية بعد');
  });

  it('returns 400 when TOTP verification fails', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-1',
      role: 'ADMIN',
      email: 'admin@test.com',
    } as any);
    vi.mocked(prisma.user.findUnique).mockResolvedValue({
      id: 'usr-1',
      twoFactorSecret: 'SECRET123',
    } as any);
    vi.mocked(verify2FAToken).mockResolvedValue(false);

    const req = new NextRequest('http://localhost/api/auth/2fa/verify', {
      method: 'POST',
      body: JSON.stringify({ token: '123456' }),
    });

    const res = await POST(req);
    const data = await res.json();

    expect(res.status).toBe(400);
    expect(data.error).toBe('رمز التحقق غير صحيح');
    expect(verify2FAToken).toHaveBeenCalledWith('123456', 'SECRET123');
  });

  it('enables 2FA and returns 200 on valid TOTP token', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-1',
      role: 'ADMIN',
      email: 'admin@test.com',
    } as any);
    vi.mocked(prisma.user.findUnique).mockResolvedValue({
      id: 'usr-1',
      twoFactorSecret: 'SECRET123',
    } as any);
    vi.mocked(verify2FAToken).mockResolvedValue(true);
    vi.mocked(prisma.user.update).mockResolvedValue({
      id: 'usr-1',
      isTwoFactorEnabled: true,
    } as any);

    const req = new NextRequest('http://localhost/api/auth/2fa/verify', {
      method: 'POST',
      body: JSON.stringify({ token: '654321' }),
    });

    const res = await POST(req);
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.isTwoFactorEnabled).toBe(true);
    expect(data.message).toContain('تم تفعيل المصادقة الثنائية');
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'usr-1' },
      data: { isTwoFactorEnabled: true },
    });
  });

  it('returns 500 when an internal server error occurs', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-1',
      role: 'ADMIN',
      email: 'admin@test.com',
    } as any);
    vi.mocked(prisma.user.findUnique).mockRejectedValue(new Error('DB Failed'));

    const req = new NextRequest('http://localhost/api/auth/2fa/verify', {
      method: 'POST',
      body: JSON.stringify({ token: '123456' }),
    });

    const res = await POST(req);
    const data = await res.json();

    expect(res.status).toBe(500);
    expect(data.error).toBe('فشل في تفعيل المصادقة الثنائية');
  });
});
