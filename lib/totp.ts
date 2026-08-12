import { generateSecret, generateURI, verify } from 'otplib';
import QRCode from 'qrcode';

const APP_NAME = 'Signal Gym SaaS';

/**
 * إنشاء مفتاح سري جديد للمصادقة الثنائية (2FA TOTP) وكود الـ QR للمسح بتطبيقات المصادقة
 */
export async function generate2FASecret(userEmail: string) {
  const secret = generateSecret();
  const otpauth = generateURI({
    secret,
    label: userEmail,
    issuer: APP_NAME,
  });

  const qrCodeDataUrl = await QRCode.toDataURL(otpauth);

  return {
    secret,
    qrCodeDataUrl,
    otpauth,
  };
}

/**
 * التحقق من رمز المصادقة الثنائية المكون من 6 أرقام مع المفتاح السري للمستخدم
 */
export async function verify2FAToken(token: string, secret: string): Promise<boolean> {
  try {
    const result = await verify({
      token,
      secret,
    });
    return result.valid;
  } catch {
    return false;
  }
}
