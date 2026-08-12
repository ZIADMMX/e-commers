import { describe, it, expect } from 'vitest';
import { generate2FASecret, verify2FAToken } from '../totp';

describe('totp.ts', () => {
  it('generates a 2FA secret and QR code Data URL', async () => {
    const result = await generate2FASecret('user@example.com');
    expect(result).toHaveProperty('secret');
    expect(result).toHaveProperty('qrCodeDataUrl');
    expect(result).toHaveProperty('otpauth');
    expect(result.secret.length).toBeGreaterThan(0);
    expect(result.qrCodeDataUrl).toMatch(/^data:image\/png;base64,/);
    expect(result.otpauth).toContain('Signal%20Gym%20SaaS');
  });

  it('returns false when verifying invalid 2FA token', async () => {
    const isValid = await verify2FAToken('123456', 'INVALIDSECRET');
    expect(isValid).toBe(false);
  });
});
