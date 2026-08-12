import { describe, it, expect } from 'vitest';
import {
  registerSchema,
  loginSchema,
  createMemberSchema,
  createSubscriptionSchema,
  checkInSchema,
  createCouponSchema,
  applyCouponSchema,
} from '../validations';

describe('validations.ts', () => {
  describe('registerSchema', () => {
    it('validates a correct user registration input', () => {
      const input = {
        name: '  أحمد محمود  ',
        email: 'TEST@SIGNAL.COM ',
        password: 'Password123!',
      };

      const result = registerSchema.safeParse(input);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.name).toBe('أحمد محمود');
        expect(result.data.email).toBe('test@signal.com');
      }
    });

    it('fails if password does not meet complexity requirements', () => {
      const input = {
        name: 'أحمد',
        email: 'test@signal.com',
        password: 'weakpassword',
      };

      const result = registerSchema.safeParse(input);
      expect(result.success).toBe(false);
    });
  });

  describe('loginSchema', () => {
    it('lowercases email and strips control characters', () => {
      const input = {
        email: ' USER@DOMAIN.COM ',
        password: ' Password123!\0 ',
      };

      const result = loginSchema.safeParse(input);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.email).toBe('user@domain.com');
        expect(result.data.password).toBe(' Password123! ');
      }
    });
  });

  describe('createMemberSchema', () => {
    it('validates member creation', () => {
      const input = {
        name: 'محمود السيد',
        phone: '01012345678',
        email: 'member@test.com',
        gender: 'MALE',
      };

      const result = createMemberSchema.safeParse(input);
      expect(result.success).toBe(true);
    });
  });

  describe('checkInSchema', () => {
    it('fails if neither memberId nor qrCode is provided', () => {
      const result = checkInSchema.safeParse({ notes: 'تجربة' });
      expect(result.success).toBe(false);
    });

    it('passes if memberId is provided', () => {
      const result = checkInSchema.safeParse({ memberId: 'member-123' });
      expect(result.success).toBe(true);
    });
  });

  describe('createCouponSchema & applyCouponSchema', () => {
    it('uppercases coupon code and validates discountValue', () => {
      const couponInput = {
        code: '  summer2026 ',
        discountType: 'PERCENTAGE',
        discountValue: 20,
      };

      const result = createCouponSchema.safeParse(couponInput);
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.code).toBe('SUMMER2026');
      }
    });
  });
});
