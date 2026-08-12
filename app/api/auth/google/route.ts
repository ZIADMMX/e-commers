import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { setAuthCookie, signToken } from '@/lib/auth';

export async function GET() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
  const redirectUri = `${baseUrl}/api/auth/google/callback`;

  // If real Google Client ID is configured, redirect to Google OAuth
  if (clientId && clientId !== 'your_google_client_id') {
    const googleAuthUrl = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${clientId}&redirect_uri=${encodeURIComponent(
      redirectUri
    )}&response_type=code&scope=${encodeURIComponent(
      'openid email profile'
    )}&access_type=offline&prompt=consent`;

    return NextResponse.redirect(googleAuthUrl);
  }

  // Development Fallback: Auto-login demo admin via Google OAuth simulation
  try {
    let user = await prisma.user.findFirst({
      where: { email: 'admin@signal.com' },
    });

    if (!user) {
      user = await prisma.user.findFirst();
    }

    if (!user) {
      return NextResponse.json(
        { error: 'لم يتم العثور على حساب للتسجيل عبر Google' },
        { status: 404 }
      );
    }

    const token = await signToken({
      userId: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    });

    await setAuthCookie(token);

    return NextResponse.redirect(new URL('/', baseUrl));
  } catch (err) {
    console.error('Google Dev OAuth error:', err);
    return NextResponse.json({ error: 'خطأ أثناء تسجيل الدخول عبر Google' }, { status: 500 });
  }
}
