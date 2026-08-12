import { describe, it, expect } from 'vitest';
import {
  generateMemberTotpSecret,
  generateDynamicQrToken,
  generateDynamicQrPayload,
  verifyDynamicQrToken,
  generateMemberQrDataUrl,
  parseQrPayload,
} from '../qr';

describe('qr.ts', () => {
  it('generates a random 40-character hex TOTP secret', () => {
    const secret = generateMemberTotpSecret();
    expect(secret).toHaveLength(40);
    expect(secret).toMatch(/^[0-9a-f]{40}$/);
  });

  it('generates and verifies dynamic TOTP tokens', () => {
    const secret = generateMemberTotpSecret();
    const token = generateDynamicQrToken(secret);
    expect(token).toHaveLength(6);

    const isValid = verifyDynamicQrToken(token, secret);
    expect(isValid).toBe(true);
  });

  it('returns false for invalid dynamic QR tokens', () => {
    const secret = generateMemberTotpSecret();
    expect(verifyDynamicQrToken('000000', secret)).toBe(false);
  });

  it('parses DYNAMIC QR payload correctly', () => {
    const secret = generateMemberTotpSecret();
    const payload = generateDynamicQrPayload('member-xyz', secret);

    const parsed = parseQrPayload(payload);
    expect(parsed.type).toBe('DYNAMIC');
    if (parsed.type === 'DYNAMIC') {
      expect(parsed.memberId).toBe('member-xyz');
      expect(parsed.token).toHaveLength(6);
    }
  });

  it('parses STATIC UUID payload correctly', () => {
    const uuid = '123e4567-e89b-12d3-a456-426614174000';
    const parsedDirect = parseQrPayload(uuid);
    expect(parsedDirect).toEqual({ type: 'STATIC', qrCode: uuid });

    const prefixedPayload = `signal:member:${uuid}`;
    const parsedPrefixed = parseQrPayload(prefixedPayload);
    expect(parsedPrefixed).toEqual({ type: 'STATIC', qrCode: uuid });
  });

  it('parses invalid string payload as INVALID', () => {
    expect(parseQrPayload('invalid-string')).toEqual({ type: 'INVALID' });
  });

  it('generates member QR Data URL string', async () => {
    const dataUrl = await generateMemberQrDataUrl('signal:member:12345');
    expect(dataUrl).toMatch(/^data:image\/png;base64,/);
  });
});
