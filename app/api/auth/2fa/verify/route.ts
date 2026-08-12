import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';
import { verify2FAToken } from '@/lib/totp';
import { setup2FASchema } from '@/lib/validations';

export async function POST(req: Request) {
  try {
    const session = await getAuthSession();
    if (!session) {
      return NextResponse.json({ error: 'غير مصرح لك' }, { status: 401 });
    }

    const body = await req.json();
    const result = setup2FASchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { error: 'رمز غير صالح', details: result.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: session.userId },
    });

    if (!user || !user.twoFactorSecret) {
      return NextResponse.json(
        { error: 'لم يتم البدء في إعداد المصادقة الثنائية بعد' },
        { status: 400 }
      );
    }

    const isValid = await verify2FAToken(result.data.token, user.twoFactorSecret);
    if (!isValid) {
      return NextResponse.json({ error: 'رمز التحقق غير صحيح' }, { status: 400 });
    }

    // Enable 2FA
    await prisma.user.update({
      where: { id: session.userId },
      data: { isTwoFactorEnabled: true },
    });

    return NextResponse.json({
      message: 'تم تفعيل المصادقة الثنائية (2FA) بنجاح 🔒',
      isTwoFactorEnabled: true,
    });
  } catch (error) {
    console.error('2FA Verify Error:', error);
    return NextResponse.json({ error: 'فشل في تفعيل المصادقة الثنائية' }, { status: 500 });
  }
}
