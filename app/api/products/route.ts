import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';
import { createProductSchema } from '@/lib/validations';

export async function GET(req: Request) {
  try {
    const session = await getAuthSession();
    if (!session) {
      return NextResponse.json({ error: 'غير مصرح للوصول (Unauthorized)' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const categoryId = searchParams.get('categoryId');
    const barcode = searchParams.get('barcode');
    const search = searchParams.get('search');
    const lowStock = searchParams.get('lowStock'); // flag to get products running low (< 5 items)

    const where: any = {};

    if (categoryId) where.categoryId = categoryId;
    if (barcode) where.barcode = barcode;
    if (lowStock === 'true') where.stock = { lte: 5 };
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { barcode: { contains: search, mode: 'insensitive' } },
      ];
    }

    const products = await prisma.product.findMany({
      where,
      include: {
        category: {
          select: { id: true, name: true },
        },
      },
      orderBy: { name: 'asc' },
    });

    return NextResponse.json({ products });
  } catch (error) {
    console.error('Fetch Products Error:', error);
    return NextResponse.json({ error: 'فشل في جلب قائمة المنتجات والمخزون' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const session = await getAuthSession();
    if (!session || !['ADMIN', 'SUPER_ADMIN', 'CASHIER'].includes(session.role)) {
      return NextResponse.json({ error: 'غير مصرح إضافة منتجات جديدة' }, { status: 403 });
    }

    const body = await req.json();
    const result = createProductSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { error: 'بيانات المنتج غير صالحة', details: result.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { categoryId, name, price, stock, barcode, isAvailable } = result.data;

    // Check category exists
    const categoryExists = await prisma.category.findUnique({
      where: { id: categoryId },
    });

    if (!categoryExists) {
      return NextResponse.json({ error: 'قسم المنتجات غير موجود' }, { status: 404 });
    }

    // Check unique barcode if provided
    if (barcode) {
      const existingBarcode = await prisma.product.findUnique({
        where: { barcode },
      });
      if (existingBarcode) {
        return NextResponse.json({ error: 'الباركود مستخدم بالفعل لمنتج آخر' }, { status: 400 });
      }
    }

    const product = await prisma.product.create({
      data: {
        categoryId,
        name,
        price,
        stock,
        barcode: barcode || null,
        isAvailable: isAvailable ?? true,
      },
      include: {
        category: true,
      },
    });

    return NextResponse.json(
      { message: 'تم إضافة المنتج والمخزون بنجاح', product },
      { status: 201 }
    );
  } catch (error) {
    console.error('Create Product Error:', error);
    return NextResponse.json({ error: 'فشل في إنشاء المنتج' }, { status: 500 });
  }
}
