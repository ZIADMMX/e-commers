import bcrypt from 'bcryptjs';
import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import crypto from 'crypto';
import { redis } from './redis';

if (
  process.env.NODE_ENV === 'production' &&
  (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32)
) {
  throw new Error(
    'FATAL SECURITY ERROR: JWT_SECRET environment variable must be set with at least 32 characters in production!'
  );
}

export const JWT_SECRET = new Uint8Array(
  Buffer.from(process.env.JWT_SECRET || 'signal_fallback_secret_key_2026')
);
export const TOKEN_COOKIE_NAME = 'signal_token';

// قيمة تشفير وهمية مسبقة لمنع هجمات التوقيت الزمني (Timing Attacks) عند فحص مستخدم غير موجود
const DUMMY_HASH = '$2a$10$abcdefghijklmnopqrstuuabcdefghijklmnopqrstuuuuuu';

export interface AuthSession {
  userId: string;
  email: string;
  name: string;
  role: string;
  jti?: string;
  iat?: number;
  exp?: number;
}

/**
 * تشفير كلمة المرور باستخدام Bcrypt
 */
export async function hashPassword(password: string): Promise<string> {
  const salt = await bcrypt.genSalt(10);
  return bcrypt.hash(password, salt);
}

/**
 * مطابقة كلمة المرور مع التشفير المحفوظ
 */
export async function comparePassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

/**
 * إجراء فحص وهمي لكلمة المرور لاستغراق نفس الوقت الزمني ومنع هجمات التخمين والتوقيت (Constant Time Comparison)
 */
export async function dummyComparePassword(password: string): Promise<boolean> {
  return bcrypt.compare(password, DUMMY_HASH);
}

/**
 * حظر وإبطال التوكن فوراً عبر قائمة حظر Redis (JWT Denylist)
 * يضمن طرد الموظف المحظور أو تسجيل الخروج فوراً حتى لو كان التوكن سارياً
 */
export async function revokeToken(jti: string, ttlSeconds: number = 8 * 3600): Promise<void> {
  try {
    await redis.set(`jwt:denylist:${jti}`, 'revoked', 'EX', ttlSeconds);
  } catch (error) {
    console.error('خطأ في إبطال التوكن في Redis:', error);
  }
}

/**
 * فحص ما إذا كان معرف التوكن (JTI) محظوراً في Redis
 */
export async function isTokenRevoked(jti: string): Promise<boolean> {
  try {
    const isRevoked = await redis.get(`jwt:denylist:${jti}`);
    return isRevoked === 'revoked';
  } catch (error) {
    console.error('خطأ في فحص قائمة حظر Redis:', error);
    return false;
  }
}

/**
 * حماية تثبيت الجلسات وتوليد توكن جديد:
 * إنتاج توكن JWT جديد ومحمي بمعرف جلسة فريد (JTI) عند كل عملية دخول.
 */
export async function signToken(payload: AuthSession, expiresIn: string = '8h'): Promise<string> {
  const jti = crypto.randomUUID(); // معرف فريد للجلسة لمنع إعادة الاستخدام
  return new SignJWT({ ...payload, jti })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(expiresIn) // تحديد انتهاء صلاحية الجلسة
    .sign(JWT_SECRET);
}

/**
 * التحقق من صحة توكن الجلسة JWT وفحص قائمة حظر Redis (Redis Denylist)
 */
export async function verifyToken(token: string): Promise<AuthSession | null> {
  try {
    const { payload } = await jwtVerify(token, JWT_SECRET);
    const session = payload as unknown as AuthSession;

    // فحص ما إذا كان التوكن ملغياً/محظوراً
    if (session.jti && (await isTokenRevoked(session.jti))) {
      return null;
    }

    return session;
  } catch {
    return null;
  }
}

/**
 * إنتاج توكن قصير المدى (15 دقيقة) لإعادة تعيين كلمة المرور
 */
export async function signResetToken(userId: string, email: string): Promise<string> {
  const jti = crypto.randomUUID();
  return new SignJWT({ userId, email, purpose: 'password-reset', jti })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('15m')
    .sign(JWT_SECRET);
}

/**
 * التحقق من توكن إعادة تعيين كلمة المرور
 */
export async function verifyResetToken(
  token: string
): Promise<{ userId: string; email: string } | null> {
  try {
    const { payload } = await jwtVerify(token, JWT_SECRET);
    if (payload.purpose !== 'password-reset' || !payload.userId || !payload.email) {
      return null;
    }
    if (payload.jti && (await isTokenRevoked(payload.jti as string))) {
      return null;
    }
    return { userId: payload.userId as string, email: payload.email as string };
  } catch {
    return null;
  }
}

/**
 * الحماية من اختطاف الجلسات (Session Hijacking):
 * تعيين كوكيز آمنة محصنة بـ HttpOnly و Secure و SameSite لمنع سرقتها عبر الجافاسكربت أو الهجمات.
 */
export async function setAuthCookie(token: string) {
  const cookieStore = await cookies();
  cookieStore.set(TOKEN_COOKIE_NAME, token, {
    httpOnly: true, // يمنع الوصول للتوكن عبر السكريبتات الجانبية XSS
    secure: process.env.NODE_ENV === 'production', // يضمن التشفير عبر HTTPS في بيئة الإنتاج
    sameSite: 'lax', // حماية ضد هجمات CSRF
    maxAge: 8 * 60 * 60, // صلاحية الجلسة: 8 ساعات كحد أقصى
    path: '/',
  });
}

/**
 * إلغاء الجلسة بالكامل عند تسجيل الخروج (Session Invalidation) وإضافة JTI للـ Denylist
 */
export async function removeAuthCookie() {
  const cookieStore = await cookies();
  const token = cookieStore.get(TOKEN_COOKIE_NAME)?.value;

  if (token) {
    try {
      const session = await verifyToken(token);
      if (session?.jti) {
        await revokeToken(session.jti);
      }
    } catch {
      // التجاهل في حال كان التوكن تالفاً بالفعل
    }
  }

  cookieStore.set(TOKEN_COOKIE_NAME, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 0, // إنهاء صلاحية الكوكي فوراً
    path: '/',
  });
  cookieStore.delete(TOKEN_COOKIE_NAME);
}

/**
 * منع تثبيت الجلسات (Session Fixation Prevention):
 * إبطال التوكن القديم وإنشاء توكن وجلسة جديدة بالكامل بـ JTI جديد عند الدخول.
 */
export async function regenerateSession(
  payload: AuthSession,
  expiresIn: string = '8h'
): Promise<string> {
  await removeAuthCookie(); // مسح وتجريم الجلسة السابقة
  const newToken = await signToken(payload, expiresIn); // إصدار توكن جديد بـ JTI فريد
  await setAuthCookie(newToken);
  return newToken;
}

/**
 * جلب بيانات جلسة المستخدم الحالية من الكوكيز
 * يدعم تجاوز المصادقة في بيئة الاختبارات (Test Auth Bypass) عند وجود هيدر x-test-token
 */
export async function getAuthSession(req?: Request): Promise<AuthSession | null> {
  // 🔑 تجاوز المصادقة السريع في بيئة الاختبارات فقط (Test Environment Only)
  if (process.env.NODE_ENV === 'test' || process.env.ENABLE_TEST_AUTH_BYPASS === 'true') {
    if (req) {
      const testToken = req.headers.get('x-test-token');
      if (testToken === 'signal_test_super_admin_secret_key') {
        return {
          userId: 'test-super-admin-id',
          email: 'test.admin@signal.com',
          name: 'Super Admin (Test Mock)',
          role: 'SUPER_ADMIN',
        };
      }
    }
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(TOKEN_COOKIE_NAME)?.value;
  if (!token) return null;
  return verifyToken(token);
}
