import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';
import { createMemberSchema } from '@/lib/validations';
import { escapeSqlLike, stripControlCharacters } from '@/lib/sanitizer';

export async function GET(req: Request) {
  try {
    // ١. حماية صلاحيات الوصول: التحقق من وجود جلسة مستخدم مسجلة
    const session = await getAuthSession();
    if (!session) {
      return NextResponse.json({ error: 'غير مصرح للوصول (Unauthorized)' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const rawSearch = searchParams.get('search') || '';
    const cleanSearch = stripControlCharacters(rawSearch.trim());
    const search = escapeSqlLike(cleanSearch);
    const rawStatus = searchParams.get('status');
    const validStatuses = ['ACTIVE', 'INACTIVE', 'SUSPENDED'];
    const status = rawStatus && validStatuses.includes(rawStatus) ? rawStatus : null;

    const members = await prisma.member.findMany({
      where: {
        AND: [
          status ? { status: status as 'ACTIVE' | 'INACTIVE' | 'SUSPENDED' } : {},

          search
            ? {
                OR: [
                  { name: { contains: cleanSearch, mode: 'insensitive' } },
                  { phone: { contains: cleanSearch } },
                  { qrCode: { contains: cleanSearch } },
                  { email: { contains: cleanSearch, mode: 'insensitive' } },
                ],
              }
            : {},
        ],
      },
      include: {
        wallet: true,
        subscriptions: {
          take: 1,
          orderBy: { createdAt: 'desc' },
          include: { subscription: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json({ members });
  } catch (error) {
    console.error('Fetch Members Error:', error);
    return NextResponse.json({ error: 'فشل في جلب قائمة الأعضاء' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    // ١. حماية صلاحيات الوصول: التحقق من مصادقة المستخدم قبل إنشاء عضو جديد
    const session = await getAuthSession();
    if (!session) {
      return NextResponse.json({ error: 'غير مصرح للوصول (Unauthorized)' }, { status: 401 });
    }

    const body = await req.json();
    const result = createMemberSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { error: 'بيانات غير صالحة', details: result.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const { name, phone, email, gender, qrCode } = result.data;

    const newMember = await prisma.member.create({
      data: {
        name,
        phone: phone || null,
        email: email || null,
        gender: gender || null,
        qrCode: qrCode || null,
        wallet: {
          create: {
            balance: 0.0,
          },
        },
      },
      include: {
        wallet: true,
      },
    });

    return NextResponse.json(
      { message: 'تم تسجيل العضو بنجاح', member: newMember },
      { status: 201 }
    );
  } catch (error: any) {
    console.error('Create Member Error:', error);

    if (error.code === 'P2002') {
      return NextResponse.json(
        { error: 'رقم الهاتف أو البريد الإلكتروني أو كود الـ QR مكرر' },
        { status: 400 }
      );
    }

    return NextResponse.json({ error: 'فشل في إنشاء العضو' }, { status: 500 });
  }
}
