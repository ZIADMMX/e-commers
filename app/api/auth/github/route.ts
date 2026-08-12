import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { setAuthCookie, signToken } from '@/lib/auth';

export async function GET() {
  const clientId = process.env.GITHUB_CLIENT_ID;
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
  const redirectUri = `${baseUrl}/api/auth/github/callback`;

  // If real GitHub Client ID is configured, redirect to GitHub OAuth
  if (clientId && clientId !== 'your_github_client_id') {
    const githubAuthUrl = `https://github.com/login/oauth/authorize?client_id=${clientId}&redirect_uri=${encodeURIComponent(
      redirectUri
    )}&scope=${encodeURIComponent('user:email')}`;

    return NextResponse.redirect(githubAuthUrl);
  }

  // Development Fallback: Auto-login demo admin via GitHub OAuth simulation
  try {
    let user = await prisma.user.findFirst({
      where: { email: 'admin@signal.com' },
    });

    if (!user) {
      user = await prisma.user.findFirst();
    }

    if (!user) {
      return NextResponse.json(
        { error: 'لم يتم العثور على حساب للتسجيل عبر GitHub' },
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
    console.error('GitHub Dev OAuth error:', err);
    return NextResponse.json({ error: 'خطأ أثناء تسجيل الدخول عبر GitHub' }, { status: 500 });
  }
}
