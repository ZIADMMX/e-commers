import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';
import {
  generateDynamicQrPayload,
  generateMemberQrDataUrl,
  renderQrPngBuffer,
  generateMemberTotpSecret,
} from '@/lib/qr';
import crypto from 'crypto';

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await getAuthSession();
    if (!session) {
      return NextResponse.json({ error: 'غير مصرح للوصول (Unauthorized)' }, { status: 401 });
    }

    const { id } = await params;
    const { searchParams } = new URL(req.url);
    const type = searchParams.get('type') || 'static'; // 'static' | 'dynamic'
    const format = searchParams.get('format') || 'png'; // 'png' (image stream) | 'json' (dataUrl)

    let member = await prisma.member.findUnique({
      where: { id },
      select: { id: true, name: true, qrCode: true, qrSecret: true },
    });

    if (!member) {
      return NextResponse.json({ error: 'العضو غير موجود' }, { status: 404 });
    }

    // Ensure member has qrCode UUID and qrSecret TOTP key
    if (!member.qrCode || !member.qrSecret) {
      const newQrCode = member.qrCode || crypto.randomUUID();
      const newQrSecret = member.qrSecret || generateMemberTotpSecret();

      member = await prisma.member.update({
        where: { id },
        data: {
          qrCode: newQrCode,
          qrSecret: newQrSecret,
        },
        select: { id: true, name: true, qrCode: true, qrSecret: true },
      });
    }

    let payload = `signal:member:${member.qrCode}`;
    if (type === 'dynamic' && member.qrSecret) {
      payload = generateDynamicQrPayload(member.id, member.qrSecret);
    }

    // Stream raw PNG Buffer for printing/downloading
    if (format === 'png') {
      const pngBuffer = await renderQrPngBuffer(payload);
      return new Response(pngBuffer as unknown as BodyInit, {
        status: 200,
        headers: {
          'Content-Type': 'image/png',
          'Content-Disposition': `inline; filename="member-${member.id}-qr.png"`,
          'Cache-Control': type === 'dynamic' ? 'no-store' : 'public, max-age=86400',
        },
      });
    }

    // Return Base64 Data URL in JSON for App/UI display
    const dataUrl = await generateMemberQrDataUrl(payload);
    return NextResponse.json({
      memberId: member.id,
      name: member.name,
      type,
      dataUrl,
    });
  } catch (error) {
    console.error('Fetch Member QR Error:', error);
    return NextResponse.json({ error: 'فشل في توليد رمز الـ QR للعضو' }, { status: 500 });
  }
}
