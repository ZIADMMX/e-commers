import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { parseQrPayload, verifyDynamicQrToken } from '@/lib/qr';
import { stripControlCharacters } from '@/lib/sanitizer';
import { publishCheckIn, publishGateAlert } from '@/lib/realtime';
import { isWithinOperatingHours } from '@/lib/operating-hours';

/**
 * نقطة استقبال طلبات البوابات الإلكترونية (Hardware Turnstile Gate API)
 * مجهزة بفحص مواعيد عمل الجيم الرسمية لمنع الدخول خارج ساعات التشغيل
 */
export async function POST(req: Request) {
  const startTime = Date.now();

  try {
    // 1. فحص مواعيد عمل الجيم الرسمية المحددة بواسطة صاحب الجيم
    const hoursCheck = await isWithinOperatingHours();
    if (!hoursCheck.isOpen) {
      publishGateAlert({
        status: 'GYM_CLOSED',
        message: `محاولة دخول والجيم مغلق (مواعيد العمل: من ${hoursCheck.openingTime} حتى ${hoursCheck.closingTime})`,
      });
      return NextResponse.json(
        {
          openGate: false,
          status: 'GYM_CLOSED',
          audioBeep: 'DENIED',
          message: `عفواً، الجيم مغلق حالياً خارج ساعات العمل الرسمية (من ${hoursCheck.openingTime} حتى ${hoursCheck.closingTime})`,
          latencyMs: Date.now() - startTime,
        },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const rawQrCode = body.qrCode || body.token || body.payload;

    if (!rawQrCode || typeof rawQrCode !== 'string') {
      return NextResponse.json(
        {
          openGate: false,
          status: 'INVALID_INPUT',
          audioBeep: 'DENIED',
          message: 'رمز الـ QR غير مدخل',
          latencyMs: Date.now() - startTime,
        },
        { status: 400 }
      );
    }

    const cleanInput = stripControlCharacters(rawQrCode.trim());
    const parsed = parseQrPayload(cleanInput);

    if (parsed.type === 'INVALID') {
      publishGateAlert({ status: 'INVALID_QR', message: 'محاولة فتح البوابة بكود غير صالح' });
      return NextResponse.json(
        {
          openGate: false,
          status: 'INVALID_QR',
          audioBeep: 'DENIED',
          message: 'كود الـ QR غير صالح',
          latencyMs: Date.now() - startTime,
        },
        { status: 400 }
      );
    }

    let member = null;

    if (parsed.type === 'DYNAMIC') {
      member = await prisma.member.findUnique({
        where: { id: parsed.memberId },
        select: {
          id: true,
          name: true,
          status: true,
          qrSecret: true,
          subscriptions: {
            where: { status: 'ACTIVE' },
            orderBy: { endDate: 'desc' },
            take: 1,
            select: { endDate: true, subscription: { select: { name: true } } },
          },
          attendances: {
            orderBy: { checkIn: 'desc' },
            take: 1,
            select: { checkIn: true },
          },
        },
      });

      if (!member || !member.qrSecret || !verifyDynamicQrToken(parsed.token, member.qrSecret)) {
        publishGateAlert({
          status: 'DYNAMIC_QR_EXPIRED',
          message: 'رمز الـ QR الديناميكي انتهت صلاحيته',
        });
        return NextResponse.json(
          {
            openGate: false,
            status: 'DYNAMIC_QR_EXPIRED_OR_INVALID',
            audioBeep: 'DENIED',
            message: 'رمز الـ QR الديناميكي انتهت صلاحيته أو غير صحيح',
            latencyMs: Date.now() - startTime,
          },
          { status: 401 }
        );
      }
    } else {
      // الـ QR الثابت (UUID)
      member = await prisma.member.findFirst({
        where: { qrCode: parsed.qrCode },
        select: {
          id: true,
          name: true,
          status: true,
          subscriptions: {
            where: { status: 'ACTIVE' },
            orderBy: { endDate: 'desc' },
            take: 1,
            select: { endDate: true, subscription: { select: { name: true } } },
          },
          attendances: {
            orderBy: { checkIn: 'desc' },
            take: 1,
            select: { checkIn: true },
          },
        },
      });
    }

    if (!member) {
      publishGateAlert({ status: 'MEMBER_NOT_FOUND', message: 'محاولة دخول بكود عضو غير موجود' });
      return NextResponse.json(
        {
          openGate: false,
          status: 'MEMBER_NOT_FOUND',
          audioBeep: 'DENIED',
          message: 'لم يتم العثور على المشترك في النظام',
          latencyMs: Date.now() - startTime,
        },
        { status: 404 }
      );
    }

    if (member.status !== 'ACTIVE') {
      publishGateAlert({
        status: 'MEMBER_INACTIVE',
        memberName: member.name,
        message: 'حساب العضو غير نشط',
      });
      return NextResponse.json(
        {
          openGate: false,
          status: 'MEMBER_INACTIVE',
          audioBeep: 'DENIED',
          message: `حساب المشترك غير نشط (${member.status})`,
          memberName: member.name,
          latencyMs: Date.now() - startTime,
        },
        { status: 403 }
      );
    }

    // فحص صلاحية الاشتراك النشط
    const activeSub = member.subscriptions[0];
    const isSubValid = activeSub && new Date(activeSub.endDate) >= new Date();

    if (!isSubValid) {
      publishGateAlert({
        status: 'SUBSCRIPTION_EXPIRED',
        memberName: member.name,
        message: 'الاشتراك منتهي الصلاحية',
      });
      return NextResponse.json(
        {
          openGate: false,
          status: 'SUBSCRIPTION_EXPIRED',
          audioBeep: 'DENIED',
          message: 'الاشتراك منتهي الصلاحية',
          memberName: member.name,
          latencyMs: Date.now() - startTime,
        },
        { status: 403 }
      );
    }

    // فحص حماية الدخول المزدوج (24 Hours Anti-Passback Protection)
    const lastAttendance = member.attendances[0];
    if (lastAttendance) {
      const hoursSinceLastCheckIn =
        (Date.now() - new Date(lastAttendance.checkIn).getTime()) / (1000 * 60 * 60);

      if (hoursSinceLastCheckIn < 24) {
        const lastTimeStr = new Date(lastAttendance.checkIn).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        });

        publishGateAlert({
          status: 'ALREADY_CHECKED_IN',
          memberName: member.name,
          message: `محاولة دخول مكررة خلال 24 ساعة (تم تسجيل الدخول الساعة ${lastTimeStr})`,
        });

        return NextResponse.json(
          {
            openGate: false,
            status: 'ALREADY_CHECKED_IN',
            audioBeep: 'DENIED',
            memberName: member.name,
            message: `عفواً، تم تسجيل دخول ${member.name} بالفعل الساعة ${lastTimeStr}. لا يمكن تسجيل الدخول مرتين خلال 24 ساعة.`,
            latencyMs: Date.now() - startTime,
          },
          { status: 409 }
        );
      }
    }

    // تسجيل عملية الحضور الجديدة في قاعدة البيانات
    await prisma.attendance.create({
      data: {
        memberId: member.id,
        notes: 'تسجيل دخول عبر بوابة Turnstile الإلكترونية',
      },
    });

    // بث حدث تسجيل الدخول اللحظي لشاشة الاستقبال
    publishCheckIn({
      id: member.id,
      name: member.name,
      planName: activeSub.subscription?.name || 'اشتراك عام',
      activeSubscriptionUntil: activeSub.endDate,
      source: 'TURNSTILE_HARDWARE_GATE',
      origin: 'GATE',
    });

    return NextResponse.json({
      openGate: true,
      status: 'ACCESS_GRANTED',
      audioBeep: 'SUCCESS',
      memberName: member.name,
      planName: activeSub.subscription?.name || 'اشتراك عام',
      expiresAt: activeSub.endDate,
      message: `مرحباً ${member.name} 🏋️‍♂️`,
      latencyMs: Date.now() - startTime,
    });
  } catch (error) {
    console.error('خطأ في سيرفر البوابة:', error);
    return NextResponse.json(
      {
        openGate: false,
        status: 'SERVER_ERROR',
        audioBeep: 'DENIED',
        message: 'خطأ في سيرفر البوابة',
        latencyMs: Date.now() - startTime,
      },
      { status: 500 }
    );
  }
}
