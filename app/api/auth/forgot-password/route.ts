import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { dummyComparePassword, signResetToken } from '@/lib/auth';
import { forgotPasswordSchema } from '@/lib/validations';
import { checkRateLimit, recordFailedAttempt } from '@/lib/rate-limit';
import { sendPasswordResetEmail } from '@/lib/email';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const result = forgotPasswordSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json({ error: 'بريد إلكتروني غير صالح' }, { status: 400 });
    }

    const { email } = result.data;
    const rateLimitKey = `forgot_password:${email.toLowerCase()}`;

    // 1. Rate Limiting Protection (Anti Brute-Force / Enumeration)
    const rateLimit = checkRateLimit(rateLimitKey, 3, 15 * 60 * 1000); // 3 attempts per 15 mins
    if (!rateLimit.isAllowed) {
      return NextResponse.json(
        {
          error: `تجاوزت الحد المسموح من المحاولات. يرجى الانتظار لمدة ${rateLimit.retryAfterSeconds} ثانية.`,
        },
        { status: 429 }
      );
    }

    // 2. Fetch user
    const user = await prisma.user.findUnique({
      where: { email },
    });

    // 3. User Enumeration Protection (Constant-Time Response)
    // If user does NOT exist, execute dummyComparePassword to ensure execution time matches valid user lookup!
    if (!user || !user.isActive) {
      await dummyComparePassword('dummy_password_for_timing_protection');
      recordFailedAttempt(rateLimitKey);

      // Return identical success response to prevent email enumeration
      return NextResponse.json({
        message:
          'إذا كان البريد الإلكتروني مسجلاً في النظام، ستتلقى رسالة تحتوي على تعليمات إعادة تعيين كلمة المرور.',
      });
    }

    // Generate reset token
    const resetToken = await signResetToken(user.id, user.email);

    // Send real password reset HTML email to user's Gmail / Email
    await sendPasswordResetEmail(user.email, resetToken);

    // Return uniform message (does not reveal specific account presence or system details)
    return NextResponse.json({
      message:
        'إذا كان البريد الإلكتروني مسجلاً في النظام، ستتلقى رسالة تحتوي على تعليمات إعادة تعيين كلمة المرور.',
    });
  } catch (error) {
    // Sanitized Error Handling: do NOT return raw stack traces or internal DB error messages to client
    console.error('Forgot Password Error:', error);
    return NextResponse.json(
      { error: 'حدث خطأ غير متوقع. يرجى المحاولة لاحقاً.' },
      { status: 500 }
    );
  }
}
