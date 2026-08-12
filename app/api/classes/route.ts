import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';
import { createGymClassSchema } from '@/lib/validations';

export async function GET(req: Request) {
  try {
    const session = await getAuthSession();
    if (!session) {
      return NextResponse.json({ error: 'غير مصرح للوصول (Unauthorized)' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const trainerId = searchParams.get('trainerId');
    const status = searchParams.get('status'); // 'upcoming', 'past', 'all'

    const whereClause: any = {};
    if (trainerId) {
      whereClause.trainerId = trainerId;
    }

    if (status === 'upcoming') {
      whereClause.startTime = { gte: new Date() };
    } else if (status === 'past') {
      whereClause.endTime = { lte: new Date() };
    }

    const classes = await prisma.gymClass.findMany({
      where: whereClause,
      include: {
        trainer: {
          select: { id: true, name: true, email: true },
        },
        _count: {
          select: { bookings: { where: { status: 'CONFIRMED' } } },
        },
      },
      orderBy: { startTime: 'asc' },
    });

    const formattedClasses = classes.map((c) => ({
      id: c.id,
      title: c.title,
      trainer: c.trainer,
      capacity: c.capacity,
      bookedCount: c._count.bookings,
      availableSpots: Math.max(0, c.capacity - c._count.bookings),
      isFull: c._count.bookings >= c.capacity,
      startTime: c.startTime,
      endTime: c.endTime,
      location: c.location,
      createdAt: c.createdAt,
    }));

    return NextResponse.json({ classes: formattedClasses });
  } catch (error) {
    console.error('Fetch Gym Classes Error:', error);
    return NextResponse.json({ error: 'فشل في جلب قائمة الحصص والتمارين' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const session = await getAuthSession();
    if (!session || !['ADMIN', 'SUPER_ADMIN', 'TRAINER'].includes(session.role)) {
      return NextResponse.json({ error: 'غير مصرح بك لإنشاء حصص رياضية' }, { status: 403 });
    }

    const body = await req.json();
    const result = createGymClassSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { error: 'بيانات الحصة الرياضية غير صالحة', details: result.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { title, trainerId, capacity, startTime, endTime, location } = result.data;

    const start = new Date(startTime);
    const end = new Date(endTime);

    if (end <= start) {
      return NextResponse.json(
        { error: 'تاريخ نهايِة الحصة يجب أن يكون بعد تاريخ البداية' },
        { status: 400 }
      );
    }

    const newClass = await prisma.gymClass.create({
      data: {
        title,
        trainerId: trainerId || (session.role === 'TRAINER' ? session.userId : null),
        capacity,
        startTime: start,
        endTime: end,
        location: location || null,
      },
      include: {
        trainer: {
          select: { id: true, name: true },
        },
      },
    });

    return NextResponse.json(
      {
        message: `تم إنشاء حصة (${newClass.title}) بنجاح`,
        class: newClass,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Create Gym Class Error:', error);
    return NextResponse.json({ error: 'فشل في إنشاء الحصة الرياضية' }, { status: 500 });
  }
}
