import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { jwtVerify } from 'jose';

// استخدام مفتاح التشفير مباشرة من متغيرات البيئة لتجنب Edge Runtime Trap
const JWT_SECRET = new Uint8Array(
  Buffer.from(process.env.JWT_SECRET || 'signal-gym-saas-ultra-secure-jwt-key-2026')
);

/**
 * تطبيق اترويسات الأمان العالمية (Security Headers) لحماية النظام من XSS و Clickjacking و CSRF
 */
function applySecurityHeaders(res: NextResponse): NextResponse {
  res.headers.set('X-Content-Type-Options', 'nosniff');
  res.headers.set('X-Frame-Options', 'DENY');
  res.headers.set('X-XSS-Protection', '1; mode=block');
  res.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.headers.set(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; font-src 'self' data:; connect-src 'self' https:;"
  );
  if (process.env.NODE_ENV === 'production') {
    res.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  return res;
}

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // 0. حظر الوصول للملفات المخفية والملفات الحساسة (.env, .git)
  if (
    pathname.includes('/.') ||
    pathname.endsWith('.env') ||
    pathname.endsWith('.git') ||
    (pathname.endsWith('.json') && !pathname.startsWith('/api/'))
  ) {
    return applySecurityHeaders(
      NextResponse.json({ error: 'غير مسموح بالوصول لهذا المسار' }, { status: 403 })
    );
  }

  // 1. إجبار اتصال HTTPS في بيئة الإنتاج لمنع هجمات التسمع (Anti Man-in-the-Middle)
  if (process.env.NODE_ENV === 'production' && req.headers.get('x-forwarded-proto') === 'http') {
    const host = req.headers.get('host') || req.nextUrl.host;
    return NextResponse.redirect(`https://${host}${pathname}${req.nextUrl.search}`, 301);
  }

  // المسارات العامة المسموح بها دون تسجيل دخول (صفحات الدخول، الأصول، وحسابات الـ API العامة)
  const isPublicRoute =
    pathname.startsWith('/login') ||
    pathname.startsWith('/reset-password') ||
    pathname.startsWith('/api/auth/login') ||
    pathname.startsWith('/api/auth/register') ||
    pathname.startsWith('/api/auth/forgot-password') ||
    pathname.startsWith('/api/auth/reset-password') ||
    pathname.startsWith('/api/attendance/gate') || // Hardware Gate API
    pathname.startsWith('/_next') ||
    pathname.startsWith('/favicon.ico');

  // 🔑 تجاوز المصادقة السريع في بيئة الاختبارات (Test Auth Bypass)
  if (process.env.NODE_ENV === 'test' || process.env.ENABLE_TEST_AUTH_BYPASS === 'true') {
    const testToken = req.headers.get('x-test-token');
    if (testToken === 'signal_test_super_admin_secret_key') {
      return applySecurityHeaders(NextResponse.next());
    }
  }

  if (isPublicRoute) {
    return applySecurityHeaders(NextResponse.next());
  }

  const token = req.cookies.get('signal_token')?.value;

  // 2. إذا لم يوجد توكن للجلسة
  if (!token) {
    // إذا كان الطلب لنقطة API
    if (pathname.startsWith('/api/')) {
      return applySecurityHeaders(
        NextResponse.json({ error: 'غير مصرح للوصول (Unauthorized)' }, { status: 401 })
      );
    }
    // إذا كان الطلب لصفحة واجهة UI: إعادة توجيه فورية إلى صفحة تسجيل الدخول
    return NextResponse.redirect(new URL('/login', req.url));
  }

  try {
    const { payload } = await jwtVerify(token, JWT_SECRET);

    // 3. فحص انقضاء مدة الجلسة
    if (payload.exp && Date.now() >= payload.exp * 1000) {
      if (pathname.startsWith('/api/')) {
        const expiredRes = NextResponse.json(
          { error: 'انتهت صلاحية الجلسة، يرجى إعادة تسجيل الدخول' },
          { status: 401 }
        );
        expiredRes.cookies.delete('signal_token');
        return applySecurityHeaders(expiredRes);
      }
      const redirectRes = NextResponse.redirect(new URL('/login', req.url));
      redirectRes.cookies.delete('signal_token');
      return redirectRes;
    }

    return applySecurityHeaders(NextResponse.next());
  } catch {
    if (pathname.startsWith('/api/')) {
      const invalidRes = NextResponse.json(
        { error: 'رمز الجلسة غير صالح أو منتهي الصلاحية' },
        { status: 401 }
      );
      invalidRes.cookies.delete('signal_token');
      return applySecurityHeaders(invalidRes);
    }
    const redirectRes = NextResponse.redirect(new URL('/login', req.url));
    redirectRes.cookies.delete('signal_token');
    return redirectRes;
  }
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};

export { proxy as middleware };
export default proxy;
