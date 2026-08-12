import { describe, it, expect, vi, beforeEach } from 'vitest';
import { POST } from '../login/route';
import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { comparePassword, dummyComparePassword, regenerateSession } from '@/lib/auth';
import { checkRateLimit, isIpBanned, recordFailedAttempt } from '@/lib/rate-limit';

vi.mock('@/lib/prisma', () => ({
  prisma: {
    user: {
      findUnique: vi.fn(),
    },
  },
}));

vi.mock('@/lib/auth', () => ({
  comparePassword: vi.fn(),
  dummyComparePassword: vi.fn(),
  regenerateSession: vi.fn(),
}));

vi.mock('@/lib/rate-limit', () => ({
  checkRateLimit: vi.fn(),
  recordFailedAttempt: vi.fn(),
  clearRateLimit: vi.fn(),
  getClientIp: vi.fn().mockReturnValue('127.0.0.1'),
  isIpBanned: vi.fn(),
  recordIpFailedAttempt: vi.fn(),
}));

vi.mock('@/lib/totp', () => ({
  verify2FAToken: vi.fn(),
}));

describe('POST /api/auth/login', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(isIpBanned).mockReturnValue({ isBanned: false, retryAfterSeconds: 0 });
    vi.mocked(checkRateLimit).mockReturnValue({
      isAllowed: true,
      remainingAttempts: 5,
      retryAfterSeconds: 0,
    });
  });

  it('returns 403 when IP is banned by anti-bot rate-limiting', async () => {
    vi.mocked(isIpBanned).mockReturnValue({ isBanned: true, retryAfterSeconds: 300 });

    const req = new NextRequest('http://localhost/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'user@test.com', password: 'Password123!' }),
    });

    const response = await POST(req);
    const data = await response.json();

    expect(response.status).toBe(403);
    expect(data.error).toContain('تم حظر عنوان IP');
  });

  it('returns 400 on invalid payload schema', async () => {
    const req = new NextRequest('http://localhost/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'invalid-email', password: '123' }),
    });

    const response = await POST(req);
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.error).toBe('بيانات غير صالحة');
    expect(data.details).toBeDefined();
  });

  it('returns 429 when account rate limit is exceeded', async () => {
    vi.mocked(checkRateLimit).mockReturnValue({
      isAllowed: false,
      remainingAttempts: 0,
      retryAfterSeconds: 900,
    });

    const req = new NextRequest('http://localhost/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'blocked@test.com', password: 'Password123!' }),
    });

    const response = await POST(req);
    const data = await response.json();

    expect(response.status).toBe(429);
    expect(data.error).toContain('تم حظر محاولات الدخول لهذا الحساب مؤقتاً');
  });

  it('returns 401 and calls dummyComparePassword when user is not found', async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue(null);

    const req = new NextRequest('http://localhost/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'nonexistent@test.com', password: 'Password123!' }),
    });

    const response = await POST(req);
    const data = await response.json();

    expect(response.status).toBe(401);
    expect(data.error).toContain('غير صحيحة');
    expect(dummyComparePassword).toHaveBeenCalled();
    expect(recordFailedAttempt).toHaveBeenCalled();
  });

  it('returns 401 and calls dummyComparePassword when user account is inactive', async () => {
    const mockInactiveUser = {
      id: 'usr-inactive',
      email: 'inactive@test.com',
      name: 'Inactive User',
      passwordHash: '$2a$10$hashed',
      role: 'MEMBER',
      isActive: false,
      isTwoFactorEnabled: false,
    };
    vi.mocked(prisma.user.findUnique).mockResolvedValue(mockInactiveUser as any);

    const req = new NextRequest('http://localhost/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'inactive@test.com', password: 'Password123!' }),
    });

    const response = await POST(req);
    const data = await response.json();

    expect(response.status).toBe(401);
    expect(data.error).toContain('غير صحيحة');
    expect(dummyComparePassword).toHaveBeenCalled();
    expect(recordFailedAttempt).toHaveBeenCalled();
  });

  it('returns 401 when password comparison fails', async () => {
    const mockUser = {
      id: 'usr-100',
      email: 'valid@test.com',
      name: 'Valid User',
      passwordHash: '$2a$10$hashed',
      role: 'ADMIN',
      isActive: true,
      isTwoFactorEnabled: false,
    };
    vi.mocked(prisma.user.findUnique).mockResolvedValue(mockUser as any);
    vi.mocked(comparePassword).mockResolvedValue(false);

    const req = new NextRequest('http://localhost/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'valid@test.com', password: 'WrongPassword123!' }),
    });

    const response = await POST(req);
    const data = await response.json();

    expect(response.status).toBe(401);
    expect(data.error).toContain('غير صحيحة');
    expect(recordFailedAttempt).toHaveBeenCalled();
  });

  it('returns 200 asking for 2FA token when 2FA is enabled but totpCode is not provided', async () => {
    const mockUser = {
      id: 'usr-2fa',
      email: 'mfa@test.com',
      name: 'MFA User',
      passwordHash: '$2a$10$hashed',
      role: 'STAFF',
      isActive: true,
      isTwoFactorEnabled: true,
      twoFactorSecret: 'JBSWY3DPEHPK3PXP',
    };
    vi.mocked(prisma.user.findUnique).mockResolvedValue(mockUser as any);
    vi.mocked(comparePassword).mockResolvedValue(true);

    const req = new NextRequest('http://localhost/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'mfa@test.com', password: 'Password123!' }),
    });

    const response = await POST(req);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.require2FA).toBe(true);
    expect(data.message).toContain('كود المصادقة الثنائية');
  });

  it('returns 401 when 2FA token is invalid', async () => {
    const { verify2FAToken } = await import('@/lib/totp');
    const mockUser = {
      id: 'usr-2fa',
      email: 'mfa@test.com',
      name: 'MFA User',
      passwordHash: '$2a$10$hashed',
      role: 'STAFF',
      isActive: true,
      isTwoFactorEnabled: true,
      twoFactorSecret: 'JBSWY3DPEHPK3PXP',
    };
    vi.mocked(prisma.user.findUnique).mockResolvedValue(mockUser as any);
    vi.mocked(comparePassword).mockResolvedValue(true);
    vi.mocked(verify2FAToken).mockResolvedValue(false);

    const req = new NextRequest('http://localhost/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'mfa@test.com', password: 'Password123!', totpCode: '123456' }),
    });

    const response = await POST(req);
    const data = await response.json();

    expect(response.status).toBe(401);
    expect(data.error).toContain('رمز التحقق الثنائي (TOTP) غير صحيح');
    expect(recordFailedAttempt).toHaveBeenCalled();
  });

  it('returns 401 when 2FA is enabled but twoFactorSecret is missing on user record', async () => {
    const mockUser = {
      id: 'usr-2fa-no-secret',
      email: 'mfa-nosecret@test.com',
      name: 'MFA User No Secret',
      passwordHash: '$2a$10$hashed',
      role: 'STAFF',
      isActive: true,
      isTwoFactorEnabled: true,
      twoFactorSecret: null,
    };
    vi.mocked(prisma.user.findUnique).mockResolvedValue(mockUser as any);
    vi.mocked(comparePassword).mockResolvedValue(true);

    const req = new NextRequest('http://localhost/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: 'mfa-nosecret@test.com',
        password: 'Password123!',
        totpCode: '123456',
      }),
    });

    const response = await POST(req);
    const data = await response.json();

    expect(response.status).toBe(401);
    expect(data.error).toContain('رمز التحقق الثنائي (TOTP) غير صحيح');
  });

  it('authenticates user with valid 2FA token', async () => {
    const { verify2FAToken } = await import('@/lib/totp');
    const mockUser = {
      id: 'usr-2fa',
      email: 'mfa@test.com',
      name: 'MFA User',
      passwordHash: '$2a$10$hashed',
      role: 'STAFF',
      isActive: true,
      isTwoFactorEnabled: true,
      twoFactorSecret: 'JBSWY3DPEHPK3PXP',
    };
    vi.mocked(prisma.user.findUnique).mockResolvedValue(mockUser as any);
    vi.mocked(comparePassword).mockResolvedValue(true);
    vi.mocked(verify2FAToken).mockResolvedValue(true);
    vi.mocked(regenerateSession).mockResolvedValue('new-mfa-token');

    const req = new NextRequest('http://localhost/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'mfa@test.com', password: 'Password123!', totpCode: '654321' }),
    });

    const response = await POST(req);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.message).toBe('تم تسجيل الدخول بنجاح');
    expect(regenerateSession).toHaveBeenCalled();
  });

  it('authenticates user and regenerates session on valid credentials', async () => {
    const mockUser = {
      id: 'usr-100',
      email: 'valid@test.com',
      name: 'Valid User',
      passwordHash: '$2a$10$hashed',
      role: 'ADMIN',
      isActive: true,
      isTwoFactorEnabled: false,
    };

    vi.mocked(prisma.user.findUnique).mockResolvedValue(mockUser as any);
    vi.mocked(comparePassword).mockResolvedValue(true);
    vi.mocked(regenerateSession).mockResolvedValue('new-token-123');

    const req = new NextRequest('http://localhost/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'valid@test.com', password: 'Password123!' }),
    });

    const response = await POST(req);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.message).toBe('تم تسجيل الدخول بنجاح');
    expect(data.user.email).toBe('valid@test.com');
    expect(regenerateSession).toHaveBeenCalled();
  });

  it('returns 500 when an unexpected internal error occurs', async () => {
    vi.mocked(prisma.user.findUnique).mockRejectedValue(new Error('DB Connection Failed'));

    const req = new NextRequest('http://localhost/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'error@test.com', password: 'Password123!' }),
    });

    const response = await POST(req);
    const data = await response.json();

    expect(response.status).toBe(500);
    expect(data.error).toContain('حدث خطأ في السيرفر أثناء تسجيل الدخول');
  });
});
