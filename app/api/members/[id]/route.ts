import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    // 1. Access Control Guard: Authentication Verification
    const session = await getAuthSession();
    if (!session) {
      return NextResponse.json({ error: 'غير مصرح للوصول (Unauthorized)' }, { status: 401 });
    }

    const { id } = await params;

    // 2. IDOR Protection: Query data using strict ID match
    const member = await prisma.member.findUnique({
      where: { id },
      include: {
        wallet: true,
        subscriptions: {
          orderBy: { createdAt: 'desc' },
          include: { subscription: true },
        },
        attendances: {
          take: 10,
          orderBy: { checkIn: 'desc' },
        },
      },
    });

    if (!member) {
      return NextResponse.json({ error: 'العضو غير موجود' }, { status: 404 });
    }

    return NextResponse.json({ member });
  } catch (error) {
    console.error('Fetch Member By ID Error:', error);
    return NextResponse.json({ error: 'فشل في جلب بيانات العضو' }, { status: 500 });
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    // 3. RBAC & Vertical Privilege Escalation Protection: Only ADMIN / SUPER_ADMIN can delete
    const session = await getAuthSession();
    if (!session || !['ADMIN', 'SUPER_ADMIN'].includes(session.role)) {
      return NextResponse.json(
        { error: 'غير مصرح لك بحذف الأعضاء. فقط مدير النظام يمكنه ذلك.' },
        { status: 403 }
      );
    }

    const { id } = await params;

    await prisma.member.delete({
      where: { id },
    });

    return NextResponse.json({ message: 'تم حذف العضو بنجاح' });
  } catch (error) {
    console.error('Delete Member Error:', error);
    return NextResponse.json({ error: 'فشل في حذف العضو' }, { status: 500 });
  }
}
