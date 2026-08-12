import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';
import { createCategorySchema } from '@/lib/validations';

/**
 * تعديل اسم قسم من أقسام المنتجات
 */
export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await getAuthSession();
    if (!session || !['ADMIN', 'SUPER_ADMIN'].includes(session.role)) {
      return NextResponse.json({ error: 'غير مصرح بتعديل أقسام المنتجات' }, { status: 403 });
    }

    const { id } = await params;
    const body = await req.json();
    const result = createCategorySchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { error: 'اسم القسم غير صالح', details: result.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const updatedCategory = await prisma.category.update({
      where: { id },
      data: { name: result.data.name },
    });

    return NextResponse.json({ message: 'تم تحديث اسم القسم بنجاح', category: updatedCategory });
  } catch (error) {
    console.error('تحديث القسم error:', error);
    return NextResponse.json({ error: 'فشل في تحديث القسم' }, { status: 500 });
  }
}

/**
 * حذف قسم من أقسام المنتجات
 */
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await getAuthSession();
    if (!session || !['ADMIN', 'SUPER_ADMIN'].includes(session.role)) {
      return NextResponse.json({ error: 'غير مصرح بحذف أقسام المنتجات' }, { status: 403 });
    }

    const { id } = await params;

    // التأكد من عدم وجود منتجات مرتبطة بالقسم قبل الحذف
    const productsCount = await prisma.product.count({ where: { categoryId: id } });
    if (productsCount > 0) {
      return NextResponse.json(
        { error: `لا يمكن حذف هذا القسم لأنه يحتوي على ${productsCount} منتج مرتبط به` },
        { status: 400 }
      );
    }

    await prisma.category.delete({ where: { id } });

    return NextResponse.json({ message: 'تم حذف القسم بنجاح' });
  } catch (error) {
    console.error('حذف القسم error:', error);
    return NextResponse.json({ error: 'فشل في حذف القسم' }, { status: 500 });
  }
}
