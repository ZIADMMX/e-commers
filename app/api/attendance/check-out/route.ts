import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';
import { parseQrPayload, verifyDynamicQrToken } from '@/lib/qr';
import { stripControlCharacters } from '@/lib/sanitizer';
import { publishCheckOut } from '@/lib/realtime';
import { formatGymDuration } from '@/lib/dates';

export async function POST(req: Request) {
  try {
    const session = await getAuthSession();
    if (!session) {
      return NextResponse.json({ error: 'غير مصرح للوصول (Unauthorized)' }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const { memberId, qrCode, notes } = body;

    if (!memberId && !qrCode) {
      return NextResponse.json({ error: 'يلزم تقديم معرف العضو أو رمز الـ QR' }, { status: 400 });
    }

    let member = null;

    if (qrCode) {
      const cleanQr = stripControlCharacters(String(qrCode).trim());
      const parsed = parseQrPayload(cleanQr);

      if (parsed.type === 'DYNAMIC') {
        member = await prisma.member.findUnique({
          where: { id: parsed.memberId },
          select: { id: true, name: true, qrSecret: true },
        });

        if (!member || !member.qrSecret || !verifyDynamicQrToken(parsed.token, member.qrSecret)) {
          return NextResponse.json(
            { error: 'رمز الـ QR الديناميكي غير صحيح أو انتهت صلاحيته' },
            { status: 400 }
          );
        }
      } else if (parsed.type === 'STATIC') {
        member = await prisma.member.findFirst({
          where: { qrCode: parsed.qrCode },
          select: { id: true, name: true },
        });
      }
    } else if (memberId) {
      member = await prisma.member.findUnique({
        where: { id: memberId },
        select: { id: true, name: true },
      });
    }

    if (!member) {
      return NextResponse.json({ error: 'لم يتم العثور على العضو' }, { status: 404 });
    }

    // Find the latest open attendance record without checkOut timestamp
    const activeAttendance = await prisma.attendance.findFirst({
      where: {
        memberId: member.id,
        checkOut: null,
      },
      orderBy: { checkIn: 'desc' },
    });

    if (!activeAttendance) {
      return NextResponse.json(
        { error: `لا يوجد سجِل دخول مفتوح حالياً للعضو (${member.name}) لتسجيل الخروج` },
        { status: 400 }
      );
    }

    const checkOutTime = new Date();
    const checkInTime = new Date(activeAttendance.checkIn);
    const durationMinutes = Math.round(
      (checkOutTime.getTime() - checkInTime.getTime()) / (1000 * 60)
    );

    const updatedAttendance = await prisma.attendance.update({
      where: { id: activeAttendance.id },
      data: {
        checkOut: checkOutTime,
        notes: notes ? `${activeAttendance.notes || ''} | ${notes}` : activeAttendance.notes,
      },
    });

    // Real-Time Event Broadcast
    publishCheckOut({
      id: member.id,
      name: member.name,
      checkInTime: activeAttendance.checkIn,
      checkOutTime,
      durationMinutes,
    });

    return NextResponse.json({
      message: `مع السلامة يا ${member.name} 👋 - تم تسجيل الخروج بنجاح`,
      member: {
        id: member.id,
        name: member.name,
      },
      attendance: updatedAttendance,
      summary: {
        checkIn: activeAttendance.checkIn,
        checkOut: checkOutTime,
        durationMinutes,
        durationFormatted: formatGymDuration(durationMinutes),
      },
    });
  } catch (error) {
    console.error('Check-out Error:', error);
    return NextResponse.json({ error: 'فشل في تسجيل الخروج' }, { status: 500 });
  }
}
