import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { hashPassword, getAuthSession } from '@/lib/auth';
import { registerSchema } from '@/lib/validations';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const result = registerSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { error: 'بيانات غير صالحة', details: result.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { name, email, password, role, phone } = result.data;

    // Check if any user exists in the database
    const userCount = await prisma.user.count();

    // If users already exist, require ADMIN/SUPER_ADMIN session to add new staff
    if (userCount > 0) {
      const session = await getAuthSession();
      if (!session || !['ADMIN', 'SUPER_ADMIN'].includes(session.role)) {
        return NextResponse.json(
          { error: 'غير مصرح لك بإضافة موظفين جدد. فقط المدير يمكنه إضافة حسابات جديدة.' },
          { status: 403 }
        );
      }
    }

    const existingUser = await prisma.user.findUnique({
      where: { email },
    });

    if (existingUser) {
      return NextResponse.json({ error: 'البريد الإلكتروني مستخدم بالفعل' }, { status: 400 });
    }

    const passwordHash = await hashPassword(password);
    const assignedRole = userCount === 0 ? 'ADMIN' : role || 'RECEPTIONIST';

    const newUser = await prisma.user.create({
      data: {
        name,
        email,
        passwordHash,
        phone: phone || null,
        role: assignedRole as any,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        phone: true,
        createdAt: true,
      },
    });

    return NextResponse.json({ message: 'تم إنشاء الحساب بنجاح', user: newUser }, { status: 201 });
  } catch (error) {
    console.error('Register Error:', error);
    return NextResponse.json({ error: 'حدث خطأ أثناء إنشاء الحساب' }, { status: 500 });
  }
}
