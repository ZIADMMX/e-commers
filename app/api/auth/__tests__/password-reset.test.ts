import { describe, it, expect, vi, beforeEach } from 'vitest';
import { POST as ForgotPasswordPOST } from '../forgot-password/route';
import { POST as ResetPasswordPOST } from '../reset-password/route';
import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { dummyComparePassword, signResetToken, verifyResetToken, hashPassword } from '@/lib/auth';
import { checkRateLimit, recordFailedAttempt } from '@/lib/rate-limit';
import { sendPasswordResetEmail } from '@/lib/email';

vi.mock('@/lib/prisma', () => ({
  prisma: {
    user: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
  },
}));

vi.mock('@/lib/auth', () => ({
  dummyComparePassword: vi.fn(),
  signResetToken: vi.fn(),
  verifyResetToken: vi.fn(),
  hashPassword: vi.fn(),
}));

vi.mock('@/lib/rate-limit', () => ({
  checkRateLimit: vi.fn(),
  recordFailedAttempt: vi.fn(),
}));

vi.mock('@/lib/email', () => ({
  sendPasswordResetEmail: vi.fn(),
}));

describe('Password Reset Flow API Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(checkRateLimit).mockReturnValue({
      isAllowed: true,
      remainingAttempts: 3,
      retryAfterSeconds: 0,
    });
  });

  describe('POST /api/auth/forgot-password', () => {
    it('returns 400 when email is invalid', async () => {
      const req = new NextRequest('http://localhost/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: 'invalid-email' }),
      });

      const res = await ForgotPasswordPOST(req);
      const data = await res.json();

      expect(res.status).toBe(400);
      expect(data.error).toBe('بريد إلكتروني غير صالح');
    });

    it('returns 429 when rate limit is exceeded', async () => {
      vi.mocked(checkRateLimit).mockReturnValue({
        isAllowed: false,
        remainingAttempts: 0,
        retryAfterSeconds: 300,
      });

      const req = new NextRequest('http://localhost/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: 'user@test.com' }),
      });

      const res = await ForgotPasswordPOST(req);
      const data = await res.json();

      expect(res.status).toBe(429);
      expect(data.error).toContain('تجاوزت الحد المسموح من المحاولات');
    });

    it('returns uniform success message and triggers dummyComparePassword when user is not found (anti-enumeration)', async () => {
      vi.mocked(prisma.user.findUnique).mockResolvedValue(null);

      const req = new NextRequest('http://localhost/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: 'nonexistent@test.com' }),
      });

      const res = await ForgotPasswordPOST(req);
      const data = await res.json();

      expect(res.status).toBe(200);
      expect(data.message).toContain('ستتلقى رسالة تحتوي على تعليمات');
      expect(dummyComparePassword).toHaveBeenCalled();
      expect(recordFailedAttempt).toHaveBeenCalledWith('forgot_password:nonexistent@test.com');
      expect(sendPasswordResetEmail).not.toHaveBeenCalled();
    });

    it('returns uniform success message and sends email when user exists and isActive', async () => {
      vi.mocked(prisma.user.findUnique).mockResolvedValue({
        id: 'usr-123',
        email: 'active@test.com',
        isActive: true,
      } as any);
      vi.mocked(signResetToken).mockResolvedValue('reset-token-xyz');
      vi.mocked(sendPasswordResetEmail).mockResolvedValue(true as any);

      const req = new NextRequest('http://localhost/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: 'active@test.com' }),
      });

      const res = await ForgotPasswordPOST(req);
      const data = await res.json();

      expect(res.status).toBe(200);
      expect(data.message).toContain('ستتلقى رسالة تحتوي على تعليمات');
      expect(signResetToken).toHaveBeenCalledWith('usr-123', 'active@test.com');
      expect(sendPasswordResetEmail).toHaveBeenCalledWith('active@test.com', 'reset-token-xyz');
    });

    it('returns 500 when an internal error occurs', async () => {
      vi.mocked(prisma.user.findUnique).mockRejectedValue(new Error('DB Failed'));

      const req = new NextRequest('http://localhost/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: 'error@test.com' }),
      });

      const res = await ForgotPasswordPOST(req);
      const data = await res.json();

      expect(res.status).toBe(500);
      expect(data.error).toContain('حدث خطأ غير متوقع');
    });
  });

  describe('POST /api/auth/reset-password', () => {
    it('returns 400 when reset password schema is invalid', async () => {
      const req = new NextRequest('http://localhost/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token: '', newPassword: '123' }),
      });

      const res = await ResetPasswordPOST(req);
      const data = await res.json();

      expect(res.status).toBe(400);
      expect(data.error).toBe('بيانات غير صالحة');
    });

    it('returns 400 when reset token is invalid or expired', async () => {
      vi.mocked(verifyResetToken).mockResolvedValue(null);

      const req = new NextRequest('http://localhost/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token: 'expired-token', newPassword: 'NewPassword123!' }),
      });

      const res = await ResetPasswordPOST(req);
      const data = await res.json();

      expect(res.status).toBe(400);
      expect(data.error).toBe('رمز إعادة التعيين غير صالح أو منتهي الصلاحية');
    });

    it('resets password successfully when valid token is provided', async () => {
      vi.mocked(verifyResetToken).mockResolvedValue({ userId: 'usr-123', email: 'user@test.com' });
      vi.mocked(hashPassword).mockResolvedValue('$2a$10$newhash');
      vi.mocked(prisma.user.update).mockResolvedValue({ id: 'usr-123' } as any);

      const req = new NextRequest('http://localhost/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token: 'valid-reset-token', newPassword: 'NewPassword123!' }),
      });

      const res = await ResetPasswordPOST(req);
      const data = await res.json();

      expect(res.status).toBe(200);
      expect(data.message).toContain('تم تغيير كلمة المرور بنجاح');
      expect(hashPassword).toHaveBeenCalledWith('NewPassword123!');
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'usr-123' },
        data: { passwordHash: '$2a$10$newhash' },
      });
    });

    it('returns 500 when error occurs during password reset update', async () => {
      vi.mocked(verifyResetToken).mockResolvedValue({ userId: 'usr-123', email: 'user@test.com' });
      vi.mocked(hashPassword).mockResolvedValue('$2a$10$newhash');
      vi.mocked(prisma.user.update).mockRejectedValue(new Error('Update DB Error'));

      const req = new NextRequest('http://localhost/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token: 'valid-reset-token', newPassword: 'NewPassword123!' }),
      });

      const res = await ResetPasswordPOST(req);
      const data = await res.json();

      expect(res.status).toBe(500);
      expect(data.error).toContain('حدث خطأ في السيرفر أثناء إعادة تعيين كلمة المرور');
    });
  });
});
