import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { signToken, setAuthCookie, hashPassword } from '@/lib/auth';
import crypto from 'crypto';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const code = searchParams.get('code');
  const error = searchParams.get('error');

  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

  if (error || !code) {
    return NextResponse.redirect(`${baseUrl}/login?error=GoogleAuthFailed`);
  }

  try {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    const redirectUri = `${baseUrl}/api/auth/google/callback`;

    // 1. Exchange authorization code for tokens
    const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId || '',
        client_secret: clientSecret || '',
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
    });

    const tokenData = await tokenResponse.json();

    if (!tokenResponse.ok || !tokenData.access_token) {
      console.error('Google Token Error:', tokenData);
      return NextResponse.redirect(`${baseUrl}/login?error=GoogleTokenError`);
    }

    // 2. Fetch Google Profile Info
    const profileResponse = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });

    const profile = await profileResponse.json();

    if (!profile.email) {
      return NextResponse.redirect(`${baseUrl}/login?error=NoEmailFromGoogle`);
    }

    // 3. Find or Create User in Database
    let user = await prisma.user.findUnique({
      where: { email: profile.email },
    });

    if (!user) {
      const userCount = await prisma.user.count();
      const randomPassword = crypto.randomBytes(16).toString('hex');
      const passwordHash = await hashPassword(randomPassword);
      const assignedRole = userCount === 0 ? 'SUPER_ADMIN' : 'STAFF';

      user = await prisma.user.create({
        data: {
          email: profile.email,
          name: profile.name || 'Google User',
          passwordHash,
          role: assignedRole as any,
        },
      });
    }

    if (!user.isActive) {
      return NextResponse.redirect(`${baseUrl}/login?error=UserInactive`);
    }

    // 4. Issue Custom JWT Token & Set Cookie
    const sessionData = {
      userId: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    };

    const token = await signToken(sessionData);
    await setAuthCookie(token);

    return NextResponse.redirect(`${baseUrl}/`);
  } catch (err) {
    console.error('Google Callback Error:', err);
    return NextResponse.redirect(`${baseUrl}/login?error=ServerError`);
  }
}
