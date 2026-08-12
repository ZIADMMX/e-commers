import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { comparePassword, dummyComparePassword, regenerateSession } from '@/lib/auth';
import { loginSchema } from '@/lib/validations';
import {
  checkRateLimit,
  recordFailedAttempt,
  clearRateLimit,
  getClientIp,
  isIpBanned,
  recordIpFailedAttempt,
} from '@/lib/rate-limit';
import { verify2FAToken } from '@/lib/totp';

export async function POST(req: Request) {
  try {
    const clientIp = getClientIp(req);

    // 0. Bot & IP Blacklist Check (Server-wide IP Ban)
    const ipCheck = isIpBanned(clientIp);
    if (ipCheck.isBanned) {
      return NextResponse.json(
        {
          error: `تم حظر عنوان IP الخاص بك (${clientIp}) تلقائياً من السيرفر بسبب اكتشاف أنشطة بوت وتخمين مشبوهة. يرجى الانتظار لمدة ${ipCheck.retryAfterSeconds} ثانية.`,
        },
        { status: 403 }
      );
    }

    const body = await req.json();
    const result = loginSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { error: 'بيانات غير صالحة', details: result.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { email, password, totpCode } = result.data;
    const rateLimitKey = `login:${email.toLowerCase()}`;

    // 1. Account Level Brute Force Check (5 attempts per email)
    const rateLimit = checkRateLimit(rateLimitKey, 5, 15 * 60 * 1000);
    if (!rateLimit.isAllowed) {
      return NextResponse.json(
        {
          error: `تم حظر محاولات الدخول لهذا الحساب مؤقتاً بسبب تكرار الفشل. يرجى المحاولة بعد ${rateLimit.retryAfterSeconds} ثانية.`,
        },
        { status: 429 }
      );
    }

    // 2. Fetch User
    const user = await prisma.user.findUnique({
      where: { email },
    });

    // Constant-time protection: if user doesn't exist, run dummy compare & record IP attempt
    if (!user || !user.isActive) {
      await dummyComparePassword(password);
      recordFailedAttempt(rateLimitKey);
      recordIpFailedAttempt(clientIp); // Increment IP failure counter for bot detection
      return NextResponse.json({ error: 'اسم المستخدم أو كلمة المرور غير صحيحة' }, { status: 401 });
    }

    // 3. Verify Password
    const isValidPassword = await comparePassword(password, user.passwordHash);
    if (!isValidPassword) {
      recordFailedAttempt(rateLimitKey);
      recordIpFailedAttempt(clientIp); // Increment IP failure counter for bot detection
      return NextResponse.json({ error: 'اسم المستخدم أو كلمة المرور غير صحيحة' }, { status: 401 });
    }

    // 4. Check 2FA (MFA) Requirement
    if (user.isTwoFactorEnabled) {
      if (!totpCode) {
        return NextResponse.json(
          {
            require2FA: true,
            message: 'يرجى إدخال كود المصادقة الثنائية (TOTP)',
          },
          { status: 200 }
        );
      }

      const isValid2FA = await verify2FAToken(totpCode, user.twoFactorSecret || '');
      if (!user.twoFactorSecret || !isValid2FA) {
        recordFailedAttempt(rateLimitKey);
        recordIpFailedAttempt(clientIp);
        return NextResponse.json({ error: 'رمز التحقق الثنائي (TOTP) غير صحيح' }, { status: 401 });
      }
    }

    // Clear rate limit on successful authentication
    clearRateLimit(rateLimitKey);

    // 5. Session Fixation Prevention & Fresh Cookie Generation
    const sessionData = {
      userId: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    };

    // Regenerate session: invalidates any existing token and generates a new token with fresh JTI & cookie
    await regenerateSession(sessionData, '8h');

    return NextResponse.json({
      message: 'تم تسجيل الدخول بنجاح',
      user: sessionData,
    });
  } catch (error) {
    console.error('Login Error:', error);
    return NextResponse.json({ error: 'حدث خطأ في السيرفر أثناء تسجيل الدخول' }, { status: 500 });
  }
}
