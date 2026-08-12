// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  hashPassword,
  comparePassword,
  dummyComparePassword,
  signToken,
  verifyToken,
  revokeToken,
  signResetToken,
  verifyResetToken,
} from '../auth';
import { redis } from '../redis';

vi.mock('../redis', () => ({
  redis: {
    set: vi.fn(),
    get: vi.fn(),
  },
}));

describe('lib/auth.ts - Core Authentication & Security Logic', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Password Hashing & Constant-time comparison', () => {
    it('hashes passwords and verifies matching hashes', async () => {
      const plainPassword = 'MySecretPassword2026!';
      const hash = await hashPassword(plainPassword);

      expect(hash).not.toBe(plainPassword);
      expect(hash.startsWith('$2')).toBe(true);

      const isValid = await comparePassword(plainPassword, hash);
      expect(isValid).toBe(true);

      const isInvalid = await comparePassword('WrongPassword', hash);
      expect(isInvalid).toBe(false);
    });

    it('dummyComparePassword executes constant-time check without failing', async () => {
      const result = await dummyComparePassword('PasswordAttempt');
      expect(result).toBe(false);
    });
  });

  describe('JWT Signing & Verification', () => {
    it('signs and verifies a valid JWT session token', async () => {
      vi.mocked(redis.get).mockResolvedValue(null);

      const sessionPayload = {
        userId: 'usr-auth-1',
        email: 'admin@signal.com',
        name: 'Super Admin',
        role: 'SUPER_ADMIN',
      };

      const token = await signToken(sessionPayload, '1h');
      expect(typeof token).toBe('string');

      const verifiedSession = await verifyToken(token);
      expect(verifiedSession).not.toBeNull();
      expect(verifiedSession?.userId).toBe('usr-auth-1');
      expect(verifiedSession?.role).toBe('SUPER_ADMIN');
    });

    it('returns null when verifying malformed JWT token', async () => {
      const invalidToken = 'invalid.jwt.token.string';
      const verified = await verifyToken(invalidToken);
      expect(verified).toBeNull();
    });

    it('revokes JWT tokens by saving JTI to Redis denylist', async () => {
      await revokeToken('jti-12345', 3600);
      expect(redis.set).toHaveBeenCalledWith('jwt:denylist:jti-12345', 'revoked', 'EX', 3600);
    });

    it('returns null if token JTI exists in Redis denylist', async () => {
      vi.mocked(redis.get).mockResolvedValue('revoked');

      const token = await signToken({
        userId: 'usr-revoked',
        email: 'revoked@signal.com',
        name: 'Revoked',
        role: 'CASHIER',
      });

      const verified = await verifyToken(token);
      expect(verified).toBeNull();
    });
  });

  describe('Password Reset Token Lifecycle', () => {
    it('signs and verifies password reset token', async () => {
      vi.mocked(redis.get).mockResolvedValue(null);

      const resetToken = await signResetToken('usr-reset-1', 'reset@signal.com');
      expect(typeof resetToken).toBe('string');

      const decoded = await verifyResetToken(resetToken);
      expect(decoded).toEqual({
        userId: 'usr-reset-1',
        email: 'reset@signal.com',
      });
    });

    it('returns null for invalid reset token', async () => {
      const decoded = await verifyResetToken('invalid-reset-token');
      expect(decoded).toBeNull();
    });
  });
});
