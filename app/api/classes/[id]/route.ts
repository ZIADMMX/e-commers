import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';
import { updateGymClassSchema } from '@/lib/validations';

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await getAuthSession();
    if (!session) {
      return NextResponse.json({ error: 'غير مصرح للوصول (Unauthorized)' }, { status: 401 });
    }

    const { id } = await params;

    const gymClass = await prisma.gymClass.findUnique({
      where: { id },
      include: {
        trainer: { select: { id: true, name: true, email: true } },
        bookings: {
          include: {
            member: { select: { id: true, name: true, phone: true, status: true } },
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!gymClass) {
      return NextResponse.json({ error: 'الحصة الرياضية غير موجودة' }, { status: 404 });
    }

    const confirmedBookings = gymClass.bookings.filter((b) => b.status === 'CONFIRMED');

    return NextResponse.json({
      class: {
        id: gymClass.id,
        title: gymClass.title,
        trainer: gymClass.trainer,
        capacity: gymClass.capacity,
        bookedCount: confirmedBookings.length,
        availableSpots: Math.max(0, gymClass.capacity - confirmedBookings.length),
        isFull: confirmedBookings.length >= gymClass.capacity,
        startTime: gymClass.startTime,
        endTime: gymClass.endTime,
        location: gymClass.location,
        createdAt: gymClass.createdAt,
        bookings: gymClass.bookings,
      },
    });
  } catch (error) {
    console.error('Fetch Class Details Error:', error);
    return NextResponse.json({ error: 'فشل في جلب تفاصيل الحصة الرياضية' }, { status: 500 });
  }
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await getAuthSession();
    if (!session || !['ADMIN', 'SUPER_ADMIN', 'TRAINER'].includes(session.role)) {
      return NextResponse.json({ error: 'غير مصرح لتعديل الحصص الرياضية' }, { status: 403 });
    }

    const { id } = await params;
    const body = await req.json();
    const result = updateGymClassSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { error: 'بيانات التحديث غير صالحة', details: result.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const existingClass = await prisma.gymClass.findUnique({ where: { id } });
    if (!existingClass) {
      return NextResponse.json({ error: 'الحصة الرياضية غير موجودة' }, { status: 404 });
    }

    const dataToUpdate: any = { ...result.data };
    if (result.data.startTime) dataToUpdate.startTime = new Date(result.data.startTime);
    if (result.data.endTime) dataToUpdate.endTime = new Date(result.data.endTime);

    const updatedClass = await prisma.gymClass.update({
      where: { id },
      data: dataToUpdate,
      include: {
        trainer: { select: { id: true, name: true } },
      },
    });

    return NextResponse.json({
      message: 'تم تحديث بيانات الحصة بنجاح',
      class: updatedClass,
    });
  } catch (error) {
    console.error('Update Class Error:', error);
    return NextResponse.json({ error: 'فشل في تحديث الحصة الرياضية' }, { status: 500 });
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await getAuthSession();
    if (!session || !['ADMIN', 'SUPER_ADMIN'].includes(session.role)) {
      return NextResponse.json({ error: 'غير مصرح لحذف الحصص الرياضية' }, { status: 403 });
    }

    const { id } = await params;

    const existingClass = await prisma.gymClass.findUnique({ where: { id } });
    if (!existingClass) {
      return NextResponse.json({ error: 'الحصة الرياضية غير موجودة' }, { status: 404 });
    }

    await prisma.gymClass.delete({ where: { id } });

    return NextResponse.json({ message: 'تم حذف الحصة الرياضية وجميع حجوزاتها بنجاح' });
  } catch (error) {
    console.error('Delete Class Error:', error);
    return NextResponse.json({ error: 'فشل في حذف الحصة الرياضية' }, { status: 500 });
  }
}
