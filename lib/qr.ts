import QRCode from 'qrcode';
import crypto from 'crypto';
import { stripControlCharacters } from './sanitizer';

const STATIC_QR_PREFIX = 'signal:member:';
const DYNAMIC_QR_PREFIX = 'signal:totp:';

/**
 * إنشاء مفتاح سري عشوائي جديد لتشغيل الـ TOTP الديناميكي للعضو
 */
export function generateMemberTotpSecret(): string {
  return crypto.randomBytes(20).toString('hex');
}

/**
 * توليد رمز TOTP محدد لخطوة زمنية معينة (كل خطوة 30 ثانية)
 */
function generateTotpTokenForStep(secret: string, timeStep: bigint): string {
  const buffer = Buffer.alloc(8);
  buffer.writeBigInt64BE(timeStep);

  const hmac = crypto.createHmac('sha1', secret).update(buffer).digest();
  const offset = hmac[hmac.length - 1] & 0xf;
  const code =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);

  return (code % 1000000).toString().padStart(6, '0');
}

/**
 * توليد رمز QR ديناميكي يتغير تلقائياً كل 30 ثانية
 */
export function generateDynamicQrToken(secret: string): string {
  const currentStep = BigInt(Math.floor(Date.now() / 30000));
  return generateTotpTokenForStep(secret, currentStep);
}

/**
 * إنشاء النص التشفيري لرمز الـ QR الديناميكي المخصص لتطبيق الموبايل
 * الصيغة: signal:totp:<memberId>:<6-digit-token>
 */
export function generateDynamicQrPayload(memberId: string, qrSecret: string): string {
  const token = generateDynamicQrToken(qrSecret);
  return `${DYNAMIC_QR_PREFIX}${memberId}:${token}`;
}

/**
 * التحقق من رمز الـ TOTP الديناميكي مع السماح بتفاوت خطوة واحدة للوقت (Clock Drift Tolerance)
 */
export function verifyDynamicQrToken(token: string, secret: string): boolean {
  if (!token || !secret || token.length !== 6) return false;

  const currentStep = BigInt(Math.floor(Date.now() / 30000));
  const prevStep = currentStep - BigInt(1);
  const nextStep = currentStep + BigInt(1);

  const currentToken = generateTotpTokenForStep(secret, currentStep);
  if (token === currentToken) return true;

  const prevToken = generateTotpTokenForStep(secret, prevStep);
  if (token === prevToken) return true;

  const nextToken = generateTotpTokenForStep(secret, nextStep);
  return token === nextToken;
}

/**
 * إنشاء صورة Base64 Data URL عالي الجودة لرمز الـ QR (للأكواد الثابتة أو الديناميكية)
 */
export async function generateMemberQrDataUrl(payload: string): Promise<string> {
  const cleanPayload = stripControlCharacters(payload.trim());

  return QRCode.toDataURL(cleanPayload, {
    errorCorrectionLevel: 'H', // معالجة الخطأ والتلف حتى 30%
    margin: 2,
    width: 400,
    color: {
      dark: '#0f172a',
      light: '#ffffff',
    },
  });
}

/**
 * إنشاء صورة PNG خام في الذاكرة (Buffer) للتحميل المباشر وطباعة الكروت البلاستيكية PVC
 */
export async function renderQrPngBuffer(payload: string): Promise<Buffer> {
  const cleanPayload = stripControlCharacters(payload.trim());

  return QRCode.toBuffer(cleanPayload, {
    type: 'png',
    errorCorrectionLevel: 'H',
    margin: 2,
    width: 600,
    color: {
      dark: '#000000',
      light: '#ffffff',
    },
  });
}

export type ParsedQrResult =
  | { type: 'DYNAMIC'; memberId: string; token: string }
  | { type: 'STATIC'; qrCode: string }
  | { type: 'INVALID' };

/**
 * تحليل وفحص النص الممسوح من الـ QR وتصنيفه (ديناميكي TOTP أو ثابت UUID)
 */
export function parseQrPayload(scannedInput: string): ParsedQrResult {
  if (typeof scannedInput !== 'string') return { type: 'INVALID' };

  const cleaned = stripControlCharacters(scannedInput.trim());

  // فحص صيغة الـ TOTP الديناميكي (signal:totp:<memberId>:<token>)
  if (cleaned.startsWith(DYNAMIC_QR_PREFIX)) {
    const rawData = cleaned.replace(DYNAMIC_QR_PREFIX, '');
    const parts = rawData.split(':');
    if (parts.length === 2 && parts[0] && parts[1]) {
      return {
        type: 'DYNAMIC',
        memberId: parts[0],
        token: parts[1],
      };
    }
  }

  // فحص صيغة الـ QR الثابت المسبوق بنص (signal:member:<uuid>)
  if (cleaned.startsWith(STATIC_QR_PREFIX)) {
    const uuid = cleaned.replace(STATIC_QR_PREFIX, '');
    return { type: 'STATIC', qrCode: uuid };
  }

  // فحص كود UUID مجرد
  const uuidRegex = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
  if (uuidRegex.test(cleaned)) {
    return { type: 'STATIC', qrCode: cleaned };
  }

  return { type: 'INVALID' };
}
