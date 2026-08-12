import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';
import { checkInSchema } from '@/lib/validations';
import { parseQrPayload, verifyDynamicQrToken } from '@/lib/qr';
import { publishCheckIn } from '@/lib/realtime';

/**
 * نقطة تسجيل حضور عضو عبر كاونتر الاستقبال (Manual or QR Check-in API)
 */
export async function POST(req: Request) {
  try {
    // 1. التحقق من جلسة وصلاحيات المستخدم
    const session = await getAuthSession();
    if (!session) {
      return NextResponse.json({ error: 'غير مصرح للوصول (Unauthorized)' }, { status: 401 });
    }

    const body = await req.json();
    const result = checkInSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { error: 'بيانات غير صالحة', details: result.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { memberId, qrCode, notes } = result.data;

    if (!memberId && !qrCode) {
      return NextResponse.json(
        { error: 'يلزم تقديم معرف العضو (memberId) أو كود الـ QR' },
        { status: 400 }
      );
    }

    let member = null;

    if (qrCode) {
      const parsed = parseQrPayload(qrCode);

      if (parsed.type === 'DYNAMIC') {
        member = await prisma.member.findUnique({
          where: { id: parsed.memberId },
          include: {
            wallet: true,
            subscriptions: {
              where: { status: 'ACTIVE' },
              orderBy: { endDate: 'desc' },
              take: 1,
              include: { subscription: true },
            },
            attendances: {
              orderBy: { checkIn: 'desc' },
              take: 1,
            },
          },
        });

        if (!member || !member.qrSecret || !verifyDynamicQrToken(parsed.token, member.qrSecret)) {
          return NextResponse.json(
            { error: 'كود الـ QR الديناميكي انتهت صلاحيته أو غير صحيح' },
            { status: 400 }
          );
        }
      } else if (parsed.type === 'STATIC') {
        member = await prisma.member.findFirst({
          where: { qrCode: parsed.qrCode },
          include: {
            wallet: true,
            subscriptions: {
              where: { status: 'ACTIVE' },
              orderBy: { endDate: 'desc' },
              take: 1,
              include: { subscription: true },
            },
            attendances: {
              orderBy: { checkIn: 'desc' },
              take: 1,
            },
          },
        });
      }
    } else if (memberId) {
      member = await prisma.member.findUnique({
        where: { id: memberId },
        include: {
          wallet: true,
          subscriptions: {
            where: { status: 'ACTIVE' },
            orderBy: { endDate: 'desc' },
            take: 1,
            include: { subscription: true },
          },
          attendances: {
            orderBy: { checkIn: 'desc' },
            take: 1,
          },
        },
      });
    }

    if (!member) {
      return NextResponse.json(
        { error: 'العضو غير موجود أو كود الـ QR غير صحيح' },
        { status: 404 }
      );
    }

    if (member.status !== 'ACTIVE') {
      return NextResponse.json({ error: `حساب العضو غير نشط (${member.status})` }, { status: 400 });
    }

    // 2. الحماية من تسجيل الحضور المزدوج بنفس اليوم (24-Hour Anti-Passback Protection)
    const lastAttendance = member.attendances[0];
    if (lastAttendance) {
      const hoursSinceLastCheckIn =
        (Date.now() - new Date(lastAttendance.checkIn).getTime()) / (1000 * 60 * 60);

      if (hoursSinceLastCheckIn < 24) {
        const lastTimeStr = new Date(lastAttendance.checkIn).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        });

        return NextResponse.json(
          {
            error: `عفواً، تم تسجيل دخول العضو ${member.name} بالفعل اليوم (الساعة ${lastTimeStr}). لا يمكن تسجيل الدخول مرتين خلال 24 ساعة.`,
            member: {
              id: member.id,
              name: member.name,
              phone: member.phone,
              gender: member.gender,
            },
            alreadyCheckedIn: true,
            lastCheckIn: lastAttendance.checkIn,
          },
          { status: 409 }
        );
      }
    }

    const activeSub = member.subscriptions[0];
    const isSubValid = activeSub && new Date(activeSub.endDate) >= new Date();

    if (!isSubValid) {
      return NextResponse.json(
        {
          error: 'لا يوجد اشتراك نشط أو أن الاشتراك قد انتهت صلاحيته',
          member: {
            id: member.id,
            name: member.name,
            phone: member.phone,
            status: member.status,
          },
        },
        { status: 403 }
      );
    }

    const attendance = await prisma.attendance.create({
      data: {
        memberId: member.id,
        notes: notes || null,
      },
    });

    // بث حدث تسجيل الحضور اللحظي
    const memberData = {
      id: member.id,
      name: member.name,
      phone: member.phone,
      gender: member.gender,
      planName: activeSub.subscription?.name || 'اشتراك عام',
      activeSubscriptionUntil: activeSub.endDate,
      walletBalance: member.wallet?.balance || 0,
      checkInTime: attendance.checkIn,
      origin: 'RECEPTION',
    };
    publishCheckIn(memberData);

    return NextResponse.json({
      message: `أهلاً بك يا ${member.name} 🏋️‍♂️ - تم تسجيل الحضور بنجاح`,
      member: memberData,
      attendance,
    });
  } catch (error) {
    console.error('خطأ في تسجيل الحضور:', error);
    return NextResponse.json({ error: 'فشل في تسجيل الحضور' }, { status: 500 });
  }
}
