import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';
import { updateProductSchema } from '@/lib/validations';

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await getAuthSession();
    if (!session) {
      return NextResponse.json({ error: 'غير مصرح للوصول' }, { status: 401 });
    }

    const { id } = await params;
    const product = await prisma.product.findUnique({
      where: { id },
      include: { category: true },
    });

    if (!product) {
      return NextResponse.json({ error: 'المنتج غير موجود' }, { status: 404 });
    }

    return NextResponse.json({ product });
  } catch (error) {
    console.error('Fetch Single Product Error:', error);
    return NextResponse.json({ error: 'فشل في جلب تفاصيل المنتج' }, { status: 500 });
  }
}

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await getAuthSession();
    if (!session || !['ADMIN', 'SUPER_ADMIN', 'CASHIER'].includes(session.role)) {
      return NextResponse.json({ error: 'غير مصرح بتعديل المنتج' }, { status: 403 });
    }

    const { id } = await params;
    const body = await req.json();
    const result = updateProductSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { error: 'بيانات التحديث غير صالحة', details: result.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const existing = await prisma.product.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: 'المنتج غير موجود' }, { status: 404 });
    }

    const updatedProduct = await prisma.product.update({
      where: { id },
      data: {
        ...result.data,
      },
      include: { category: true },
    });

    return NextResponse.json({
      message: 'تم تحديث بيانات المنتج والمخزون بنجاح',
      product: updatedProduct,
    });
  } catch (error) {
    console.error('Update Product Error:', error);
    return NextResponse.json({ error: 'فشل في تحديث بيانات المنتج' }, { status: 500 });
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await getAuthSession();
    if (!session || !['ADMIN', 'SUPER_ADMIN'].includes(session.role)) {
      return NextResponse.json({ error: 'غير مصرح لك بحذف المنتج' }, { status: 403 });
    }

    const { id } = await params;
    const existing = await prisma.product.findUnique({ where: { id } });

    if (!existing) {
      return NextResponse.json({ error: 'المنتج غير موجود' }, { status: 404 });
    }

    // Soft delete product by making it unavailable or removing
    await prisma.product.update({
      where: { id },
      data: { isAvailable: false },
    });

    return NextResponse.json({ message: 'تم إيقاف/حذف المنتج من قائمة المبيعات' });
  } catch (error) {
    console.error('Delete Product Error:', error);
    return NextResponse.json({ error: 'فشل في حذف المنتج' }, { status: 500 });
  }
}
