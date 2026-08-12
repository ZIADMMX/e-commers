import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';
import { bookClassSchema } from '@/lib/validations';

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await getAuthSession();
    if (!session) {
      return NextResponse.json({ error: 'غير مصرح للوصول (Unauthorized)' }, { status: 401 });
    }

    const { id: classId } = await params;
    const body = await req.json();
    const result = bookClassSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { error: 'بيانات الحجز غير صالحة', details: result.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { memberId } = result.data;

    // 1. Verify Member & Active Subscription
    const member = await prisma.member.findUnique({
      where: { id: memberId },
      include: {
        subscriptions: {
          where: { status: 'ACTIVE' },
          orderBy: { endDate: 'desc' },
          take: 1,
        },
      },
    });

    if (!member) {
      return NextResponse.json({ error: 'العضو غير موجود' }, { status: 404 });
    }

    if (member.status !== 'ACTIVE') {
      return NextResponse.json({ error: `حساب العضو غير نشط (${member.status})` }, { status: 400 });
    }

    const activeSub = member.subscriptions[0];
    const isSubValid = activeSub && new Date(activeSub.endDate) >= new Date();
    if (!isSubValid) {
      return NextResponse.json(
        { error: 'يلزم وجود اشتراك نشط للعضو لحجز الحصص والتمارين' },
        { status: 403 }
      );
    }

    // 2. Fetch Class & Capacity Check
    const gymClass = await prisma.gymClass.findUnique({
      where: { id: classId },
      include: {
        _count: {
          select: { bookings: { where: { status: 'CONFIRMED' } } },
        },
      },
    });

    if (!gymClass) {
      return NextResponse.json({ error: 'الحصة الرياضية غير موجودة' }, { status: 404 });
    }

    if (new Date(gymClass.startTime) < new Date()) {
      return NextResponse.json(
        { error: 'لا يمكن الحجز في حصة قد بدأت أو انتهت بالفعل' },
        { status: 400 }
      );
    }

    if (gymClass._count.bookings >= gymClass.capacity) {
      return NextResponse.json(
        { error: `عفواً، اكتمل العدد في هذه الحصة (${gymClass.capacity}/${gymClass.capacity})` },
        { status: 400 }
      );
    }

    // 3. Duplicate Booking Check
    const existingBooking = await prisma.classBooking.findFirst({
      where: {
        classId,
        memberId,
        status: 'CONFIRMED',
      },
    });

    if (existingBooking) {
      return NextResponse.json(
        { error: `العضو (${member.name}) مسجل ومحجوز له مكان بالفعل في هذه الحصة` },
        { status: 400 }
      );
    }

    // 4. Create Booking Atomically
    const booking = await prisma.classBooking.create({
      data: {
        classId,
        memberId,
        status: 'CONFIRMED',
      },
      include: {
        class: { select: { title: true, startTime: true, location: true } },
        member: { select: { id: true, name: true, phone: true } },
      },
    });

    return NextResponse.json(
      {
        message: `تم حجز مكان بنجاح للعضو (${member.name}) في حصة (${gymClass.title})`,
        booking,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Book Class Error:', error);
    return NextResponse.json({ error: 'فشل في إتمام حجز الحصة الرياضية' }, { status: 500 });
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await getAuthSession();
    if (!session) {
      return NextResponse.json({ error: 'غير مصرح للوصول (Unauthorized)' }, { status: 401 });
    }

    const { id: classId } = await params;
    const { searchParams } = new URL(req.url);
    const memberId = searchParams.get('memberId');

    if (!memberId) {
      return NextResponse.json({ error: 'يلزم تقديم معرف العضو (memberId)' }, { status: 400 });
    }

    const existingBooking = await prisma.classBooking.findFirst({
      where: {
        classId,
        memberId,
        status: 'CONFIRMED',
      },
    });

    if (!existingBooking) {
      return NextResponse.json(
        { error: 'لم يتم العثور على حجز مؤكد لهذ العضو في هذه الحصة' },
        { status: 404 }
      );
    }

    await prisma.classBooking.update({
      where: { id: existingBooking.id },
      data: { status: 'CANCELLED' },
    });

    return NextResponse.json({ message: 'تم إلغاء الحجز بنجاح' });
  } catch (error) {
    console.error('Cancel Booking Error:', error);
    return NextResponse.json({ error: 'فشل في إلغاء حجز الحصة' }, { status: 500 });
  }
}
