import { NextResponse } from 'next/server';
import { getAuthSession } from '@/lib/auth';
import { checkEarlyShiftCloseAllowed } from '@/lib/operating-hours';
import { createAuditLog } from '@/lib/audit';

/**
 * محرك تقفيل وإغلاق الوردية اليومية للكاشير مع حماية التقفيل المبكر ودعم كود الاستثناء الطارئ (Manager Override PIN)
 */
export async function POST(req: Request) {
  try {
    const session = await getAuthSession();
    if (!session) {
      return NextResponse.json({ error: 'غير مصرح للوصول' }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const overridePin = body.overridePin ? String(body.overridePin).trim() : undefined;
    const overrideReason = body.overrideReason
      ? String(body.overrideReason).trim()
      : 'سبب طارئ غير محدد';

    // 1. فحص حظر التقفيل المبكر قبل مواعيد إغلاق الجيم الرسمية مع كود التجاوز
    const checkResult = await checkEarlyShiftCloseAllowed(session.role, overridePin);
    if (!checkResult.allowed) {
      // تدوين محاولة التقفيل المبكر المحظورة (أو إدخال كود PIN خاطئ) في سجل التدقيق الأمني لمالك الجيم
      await createAuditLog({
        userId: session.userId,
        userName: session.name,
        userRole: session.role,
        action: 'UPDATE',
        entity: 'ShiftCloseAttempt',
        details: `⚠️ محاولة تقفيل وردية مبكرة محظورة (أو كود PIN غير صحيح) بواسطة الموظف (${session.name}) قبل موعد الإغلاق الرسمي (${checkResult.closingTime})`,
      });

      return NextResponse.json(
        {
          error: checkResult.reason,
          earlyClosureBlocked: true,
          officialClosingTime: checkResult.closingTime,
        },
        { status: 403 }
      );
    }

    // 2. إذا تم استخدام كود الاستثناء الطارئ الممنوح من مالك الجيم (Manager Override PIN)
    if (checkResult.isOverrideUsed) {
      await createAuditLog({
        userId: session.userId,
        userName: session.name,
        userRole: session.role,
        action: 'UPDATE',
        entity: 'ShiftCloseOverride',
        details: `⚡ تقفيل وردية مبكر استثنائي بإذن مالك الجيم عبر كود PIN (السبب المصرح: ${overrideReason})`,
      });

      return NextResponse.json({
        message:
          'تم قبول تقفيل الوردية الاستثنائي بنجاح عبر كود تجاوز مالك الجيم (Manager Override PIN) ⚡',
        closedAt: new Date().toISOString(),
        isOverrideUsed: true,
      });
    }

    // 3. إتمام تقفيل الوردية الاعتيادي بنجاح بنهاية وقت الدوام الرسمي
    await createAuditLog({
      userId: session.userId,
      userName: session.name,
      userRole: session.role,
      action: 'LOGOUT',
      entity: 'ShiftClose',
      details: `تم تقفيل وإغلاق الوردية بنجاح بنهاية مواعيد العمل الرسمية`,
    });

    return NextResponse.json({
      message: 'تم تقفيل وإغلاق الوردية بنجاح بنهاية موعد العمل الرسمي 🎉',
      closedAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Shift Close Error:', error);
    return NextResponse.json({ error: 'فشل في تقفيل الوردية' }, { status: 500 });
  }
}
