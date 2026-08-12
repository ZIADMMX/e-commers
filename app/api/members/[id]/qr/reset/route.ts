import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';
import { generateMemberTotpSecret } from '@/lib/qr';
import crypto from 'crypto';

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await getAuthSession();
    if (!session || !['ADMIN', 'SUPER_ADMIN', 'RECEPTIONIST'].includes(session.role)) {
      return NextResponse.json({ error: 'غير مصرح لك بإعادة إصدار كود الـ QR' }, { status: 403 });
    }

    const { id } = await params;

    const existingMember = await prisma.member.findUnique({
      where: { id },
    });

    if (!existingMember) {
      return NextResponse.json({ error: 'العضو غير موجود' }, { status: 404 });
    }

    // Generate new UUID and new TOTP Secret
    const newQrCode = crypto.randomUUID();
    const newQrSecret = generateMemberTotpSecret();

    const updatedMember = await prisma.member.update({
      where: { id },
      data: {
        qrCode: newQrCode,
        qrSecret: newQrSecret,
      },
      select: {
        id: true,
        name: true,
        qrCode: true,
        updatedAt: true,
      },
    });

    return NextResponse.json({
      message: `تم إلغاء كارت الـ QR القديم وإصدار كود جديد بنجاح للعضو (${updatedMember.name})`,
      member: updatedMember,
    });
  } catch (error) {
    console.error('Reset Member QR Error:', error);
    return NextResponse.json({ error: 'فشل في إعادة إصدار رمز الـ QR' }, { status: 500 });
  }
}
