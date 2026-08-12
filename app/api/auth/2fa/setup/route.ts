import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';
import { generate2FASecret } from '@/lib/totp';

export async function POST(req: Request) {
  try {
    const session = await getAuthSession();
    if (!session) {
      return NextResponse.json({ error: 'غير مصرح لك' }, { status: 401 });
    }

    const { secret, qrCodeDataUrl } = await generate2FASecret(session.email);

    // Save temporary secret to user record
    await prisma.user.update({
      where: { id: session.userId },
      data: { twoFactorSecret: secret },
    });

    return NextResponse.json({
      message: 'تم إنتاج كود QR للمصادقة الثنائية',
      qrCode: qrCodeDataUrl,
      secret,
    });
  } catch (error) {
    console.error('2FA Setup Error:', error);
    return NextResponse.json({ error: 'فشل في إعداد المصادقة الثنائية' }, { status: 500 });
  }
}
