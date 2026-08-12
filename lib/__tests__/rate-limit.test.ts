import { describe, it, expect, beforeEach } from 'vitest';
import {
  checkRateLimit,
  recordFailedAttempt,
  clearRateLimit,
  getClientIp,
  isIpBanned,
  recordIpFailedAttempt,
} from '../rate-limit';

describe('lib/rate-limit.ts - Anti-Bot & Account Brute-Force Rate Limiting', () => {
  describe('getClientIp extraction', () => {
    it('extracts IP from x-forwarded-for header', () => {
      const req = new Request('http://localhost', {
        headers: { 'x-forwarded-for': '203.0.113.195, 70.41.3.18' },
      });
      expect(getClientIp(req)).toBe('203.0.113.195');
    });

    it('extracts IP from x-real-ip header when x-forwarded-for is missing', () => {
      const req = new Request('http://localhost', {
        headers: { 'x-real-ip': '198.51.100.1' },
      });
      expect(getClientIp(req)).toBe('198.51.100.1');
    });

    it('defaults to 127.0.0.1 when headers are missing', () => {
      const req = new Request('http://localhost');
      expect(getClientIp(req)).toBe('127.0.0.1');
    });
  });

  describe('Account Level Brute Force Rate Limit', () => {
    const key = 'test:login:user1@signal.com';

    beforeEach(() => {
      clearRateLimit(key);
    });

    it('allows attempts below max limit', () => {
      const status = checkRateLimit(key, 3, 60000);
      expect(status.isAllowed).toBe(true);
      expect(status.remainingAttempts).toBe(3);
    });

    it('blocks key when max failed attempts are reached', () => {
      recordFailedAttempt(key, 60000);
      recordFailedAttempt(key, 60000);
      recordFailedAttempt(key, 60000);

      const status = checkRateLimit(key, 3, 60000);
      expect(status.isAllowed).toBe(false);
      expect(status.retryAfterSeconds).toBeGreaterThan(0);
    });

    it('clears rate limit record on successful login', () => {
      recordFailedAttempt(key, 60000);
      clearRateLimit(key);

      const status = checkRateLimit(key, 3, 60000);
      expect(status.isAllowed).toBe(true);
      expect(status.remainingAttempts).toBe(3);
    });
  });

  describe('Server-wide IP Ban (Anti-Bot Detection)', () => {
    const testIp = '198.51.100.99';

    it('bans IP after max failed attempts', () => {
      for (let i = 0; i < 5; i++) {
        recordIpFailedAttempt(testIp, 5, 60000, 3600000);
      }

      const banStatus = isIpBanned(testIp);
      expect(banStatus.isBanned).toBe(true);
      expect(banStatus.retryAfterSeconds).toBeGreaterThan(0);
    });
  });
});
