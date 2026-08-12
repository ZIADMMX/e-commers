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
    return NextResponse.redirect(`${baseUrl}/login?error=GitHubAuthFailed`);
  }

  try {
    const clientId = process.env.GITHUB_CLIENT_ID;
    const clientSecret = process.env.GITHUB_CLIENT_SECRET;
    const redirectUri = `${baseUrl}/api/auth/github/callback`;

    // 1. Exchange authorization code for tokens
    const tokenResponse = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        redirect_uri: redirectUri,
      }),
    });

    const tokenData = await tokenResponse.json();

    if (!tokenResponse.ok || !tokenData.access_token) {
      console.error('GitHub Token Error:', tokenData);
      return NextResponse.redirect(`${baseUrl}/login?error=GitHubTokenError`);
    }

    // 2. Fetch User Profile from GitHub
    const userResponse = await fetch('https://api.github.com/user', {
      headers: {
        Authorization: `Bearer ${tokenData.access_token}`,
        'User-Agent': 'Signal-Gym-SaaS',
      },
    });

    const profile = await userResponse.json();
    let email = profile.email;

    // If primary email is private on GitHub profile, fetch emails list
    if (!email) {
      const emailResponse = await fetch('https://api.github.com/user/emails', {
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`,
          'User-Agent': 'Signal-Gym-SaaS',
        },
      });

      const emails = await emailResponse.json();
      if (Array.isArray(emails)) {
        const primaryEmail = emails.find((e: any) => e.primary && e.verified);
        if (primaryEmail) email = primaryEmail.email;
        else if (emails.length > 0) email = emails[0].email;
      }
    }

    if (!email) {
      return NextResponse.redirect(`${baseUrl}/login?error=NoEmailFromGitHub`);
    }

    // 3. Find or Create User in Database
    let user = await prisma.user.findUnique({
      where: { email },
    });

    if (!user) {
      const userCount = await prisma.user.count();
      const randomPassword = crypto.randomBytes(16).toString('hex');
      const passwordHash = await hashPassword(randomPassword);
      const assignedRole = userCount === 0 ? 'SUPER_ADMIN' : 'STAFF';

      user = await prisma.user.create({
        data: {
          email,
          name: profile.name || profile.login || 'GitHub User',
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
    console.error('GitHub Callback Error:', err);
    return NextResponse.redirect(`${baseUrl}/login?error=ServerError`);
  }
}
