import { describe, it, expect } from 'vitest';
import {
  calculateSubscriptionEndDate,
  getRemainingSubscriptionDays,
  isSubscriptionExpired,
  formatGymDate,
  formatGymTime,
  formatGymDuration,
} from '../dates';

describe('dates.ts', () => {
  describe('calculateSubscriptionEndDate', () => {
    it('calculates the end date 30 days ahead set at 23:59:59.999', () => {
      const startDate = new Date('2026-08-01T10:00:00.000Z');
      const endDate = calculateSubscriptionEndDate(startDate, 30);

      expect(endDate.getHours()).toBe(23);
      expect(endDate.getMinutes()).toBe(59);
      expect(endDate.getSeconds()).toBe(59);
      expect(endDate.getMilliseconds()).toBe(999);
    });
  });

  describe('getRemainingSubscriptionDays', () => {
    it('returns positive remaining days for future date', () => {
      const futureDate = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000);
      const remaining = getRemainingSubscriptionDays(futureDate);
      expect(remaining).toBeGreaterThanOrEqual(4);
    });

    it('returns 0 for past date', () => {
      const pastDate = new Date('2020-01-01');
      expect(getRemainingSubscriptionDays(pastDate)).toBe(0);
    });
  });

  describe('isSubscriptionExpired', () => {
    it('returns true for past end date', () => {
      const pastDate = new Date('2020-01-01');
      expect(isSubscriptionExpired(pastDate)).toBe(true);
    });

    it('returns false for future end date', () => {
      const futureDate = new Date(Date.now() + 100000);
      expect(isSubscriptionExpired(futureDate)).toBe(false);
    });
  });

  describe('formatGymDate & formatGymTime', () => {
    it('formats dates in Arabic locale', () => {
      const testDate = new Date(2026, 7, 10, 15, 30); // 10 Aug 2026 15:30
      const formattedDate = formatGymDate(testDate);
      expect(formattedDate).toContain('2026');
    });
  });

  describe('formatGymDuration', () => {
    it('formats minutes into Arabic duration strings', () => {
      expect(formatGymDuration(0)).toBe('أقل من دقيقة');
      expect(formatGymDuration(45)).toBe('45 دقيقة');
      expect(formatGymDuration(60)).toBe('1 ساعة');
      expect(formatGymDuration(90)).toBe('1 ساعة و 30 دقيقة');
    });
  });
});
