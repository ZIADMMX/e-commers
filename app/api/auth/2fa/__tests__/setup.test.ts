import { describe, it, expect, vi, beforeEach } from 'vitest';
import { POST } from '../setup/route';
import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';
import { generate2FASecret } from '@/lib/totp';

vi.mock('@/lib/prisma', () => ({
  prisma: {
    user: {
      update: vi.fn(),
    },
  },
}));

vi.mock('@/lib/auth', () => ({
  getAuthSession: vi.fn(),
}));

vi.mock('@/lib/totp', () => ({
  generate2FASecret: vi.fn(),
}));

describe('POST /api/auth/2fa/setup', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 401 when unauthenticated', async () => {
    vi.mocked(getAuthSession).mockResolvedValue(null);

    const req = new NextRequest('http://localhost/api/auth/2fa/setup', { method: 'POST' });
    const response = await POST(req);
    expect(response.status).toBe(401);
  });

  it('generates 2FA secret and updates user record on valid session', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-2fa',
      email: 'user@2fa.com',
      name: 'User 2FA',
      role: 'ADMIN',
    });

    vi.mocked(generate2FASecret).mockResolvedValue({
      secret: 'SECRET2FA123',
      qrCodeDataUrl: 'data:image/png;base64,mockqr',
      otpauth: 'otpauth://totp/...',
    });

    const req = new NextRequest('http://localhost/api/auth/2fa/setup', { method: 'POST' });
    const response = await POST(req);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.qrCode).toBe('data:image/png;base64,mockqr');
    expect(data.secret).toBe('SECRET2FA123');
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'usr-2fa' },
      data: { twoFactorSecret: 'SECRET2FA123' },
    });
  });
});
