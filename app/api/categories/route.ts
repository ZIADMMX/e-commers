import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';
import { createCategorySchema } from '@/lib/validations';

export async function GET() {
  try {
    const session = await getAuthSession();
    if (!session) {
      return NextResponse.json({ error: 'غير مصرح للوصول (Unauthorized)' }, { status: 401 });
    }

    const categories = await prisma.category.findMany({
      include: {
        _count: {
          select: { products: true },
        },
      },
      orderBy: { name: 'asc' },
    });

    return NextResponse.json({ categories });
  } catch (error) {
    console.error('Fetch Categories Error:', error);
    return NextResponse.json({ error: 'فشل في جلب أقسام المنتجات' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const session = await getAuthSession();
    if (!session || !['ADMIN', 'SUPER_ADMIN', 'CASHIER'].includes(session.role)) {
      return NextResponse.json({ error: 'غير مصرح بإضافة أقسام' }, { status: 403 });
    }

    const body = await req.json();
    const result = createCategorySchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { error: 'اسم القسم غير صالحة', details: result.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const category = await prisma.category.create({
      data: { name: result.data.name },
    });

    return NextResponse.json({ message: 'تم إنشاء القسم بنجاح', category }, { status: 201 });
  } catch (error) {
    console.error('Create Category Error:', error);
    return NextResponse.json({ error: 'فشل في إنشاء القسم' }, { status: 500 });
  }
}
