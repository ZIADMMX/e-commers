// @vitest-environment node
import { describe, it, expect, afterEach, vi } from 'vitest';
import { proxy as middleware } from '../proxy';
import { NextRequest } from 'next/server';
import { SignJWT, jwtVerify } from 'jose';

vi.mock('jose', async (importOriginal) => {
  const actual = await importOriginal<typeof import('jose')>();
  return {
    ...actual,
    jwtVerify: vi.fn(actual.jwtVerify),
  };
});

const JWT_SECRET = new Uint8Array(
  Buffer.from(process.env.JWT_SECRET || 'signal-gym-saas-ultra-secure-jwt-key-2026')
);

describe('middleware.ts - Next.js Security & Authentication Gatekeeper', () => {
  const originalEnv = process.env.NODE_ENV;

  afterEach(() => {
    (process.env as Record<string, string>).NODE_ENV = originalEnv;
    vi.restoreAllMocks();
  });

  describe('Section 0: Block sensitive files', () => {
    it('blocks .env access with 403 Forbidden', async () => {
      const req = new NextRequest('http://localhost/.env');
      const res = await middleware(req);
      expect(res.status).toBe(403);
    });

    it('blocks .git access with 403 Forbidden', async () => {
      const req = new NextRequest('http://localhost/.git');
      const res = await middleware(req);
      expect(res.status).toBe(403);
    });

    it('blocks hidden directory /.hidden access with 403', async () => {
      const req = new NextRequest('http://localhost/.hidden/file');
      const res = await middleware(req);
      expect(res.status).toBe(403);
    });

    it('blocks non-api JSON files (config.json) with 403', async () => {
      const req = new NextRequest('http://localhost/config.json');
      const res = await middleware(req);
      expect(res.status).toBe(403);
    });
  });

  describe('Section 1: Production HTTPS Enforcer & HSTS Header', () => {
    it('redirects HTTP to HTTPS in production environment', async () => {
      (process.env as Record<string, string>).NODE_ENV = 'production';
      const req = new NextRequest('http://signal-gym.com/dashboard', {
        headers: {
          'x-forwarded-proto': 'http',
          host: 'signal-gym.com',
        },
      });

      const res = await middleware(req);
      expect(res.status).toBe(301);
      expect(res.headers.get('location')).toBe('https://signal-gym.com/dashboard');
    });

    it('applies Strict-Transport-Security header in production mode', async () => {
      (process.env as Record<string, string>).NODE_ENV = 'production';
      const req = new NextRequest('https://signal-gym.com/login');
      const res = await middleware(req);

      expect(res.status).toBe(200);
      expect(res.headers.get('Strict-Transport-Security')).toBe(
        'max-age=31536000; includeSubDomains'
      );
    });
  });

  describe('Public Routes Handling', () => {
    it('allows access to public auth routes without token', async () => {
      const routes = [
        'http://localhost/login',
        'http://localhost/reset-password',
        'http://localhost/api/auth/login',
        'http://localhost/api/auth/register',
        'http://localhost/api/auth/forgot-password',
        'http://localhost/api/auth/reset-password',
        'http://localhost/api/attendance/gate',
        'http://localhost/_next/static/chunks/main.js',
        'http://localhost/favicon.ico',
      ];

      for (const url of routes) {
        const req = new NextRequest(url);
        const res = await middleware(req);
        expect(res.status).toBe(200);
      }
    });
  });

  describe('Missing Token Handling', () => {
    it('returns 401 JSON error for unauthenticated API requests', async () => {
      const req = new NextRequest('http://localhost/api/members');
      const res = await middleware(req);

      expect(res.status).toBe(401);
      const data = await res.json();
      expect(data.error).toContain('Unauthorized');
    });

    it('redirects to /login for unauthenticated UI page requests', async () => {
      const req = new NextRequest('http://localhost/dashboard');
      const res = await middleware(req);

      expect(res.status).toBe(307);
      expect(res.headers.get('location')).toBe('http://localhost/login');
    });
  });

  describe('Expired Session Handling', () => {
    it('returns 401 JSON and deletes token cookie when payload.exp is expired on API route', async () => {
      vi.mocked(jwtVerify).mockResolvedValueOnce({
        payload: { exp: Math.floor(Date.now() / 1000) - 100 },
        protectedHeader: { alg: 'HS256' },
      });

      const req = new NextRequest('http://localhost/api/members', {
        headers: {
          cookie: 'signal_token=dummy_token_value',
        },
      });

      const res = await middleware(req);
      expect(res.status).toBe(401);
      const data = await res.json();
      expect(data.error).toContain('انتهت صلاحية الجلسة');
      expect(res.cookies.get('signal_token')?.value).toBe('');
    });

    it('redirects UI requests to /login when payload.exp is expired', async () => {
      vi.mocked(jwtVerify).mockResolvedValueOnce({
        payload: { exp: Math.floor(Date.now() / 1000) - 100 },
        protectedHeader: { alg: 'HS256' },
      });

      const req = new NextRequest('http://localhost/dashboard', {
        headers: {
          cookie: 'signal_token=dummy_token_value',
        },
      });

      const res = await middleware(req);
      expect(res.status).toBe(307);
      expect(res.headers.get('location')).toBe('http://localhost/login');
      expect(res.cookies.get('signal_token')?.value).toBe('');
    });
  });

  describe('Invalid & Malformed Token Handling', () => {
    it('returns 401 JSON for invalid API token and deletes cookie', async () => {
      const req = new NextRequest('http://localhost/api/members', {
        headers: {
          cookie: 'signal_token=malformed.invalid.token',
        },
      });

      const res = await middleware(req);
      expect(res.status).toBe(401);
      const data = await res.json();
      expect(data.error).toContain('رمز الجلسة غير صالح');
      expect(res.cookies.get('signal_token')?.value).toBe('');
    });

    it('redirects UI requests to /login for invalid token and deletes cookie', async () => {
      const req = new NextRequest('http://localhost/dashboard', {
        headers: {
          cookie: 'signal_token=malformed.invalid.token',
        },
      });

      const res = await middleware(req);
      expect(res.status).toBe(307);
      expect(res.headers.get('location')).toBe('http://localhost/login');
      expect(res.cookies.get('signal_token')?.value).toBe('');
    });
  });

  describe('Valid Token Session Flow', () => {
    it('allows request to proceed when valid token is present', async () => {
      const validToken = await new SignJWT({ userId: 'usr-valid', role: 'ADMIN' })
        .setProtectedHeader({ alg: 'HS256' })
        .setIssuedAt()
        .setExpirationTime('1h')
        .sign(JWT_SECRET);

      const req = new NextRequest('http://localhost/api/members', {
        headers: {
          cookie: `signal_token=${validToken}`,
        },
      });

      const res = await middleware(req);
      expect(res.status).toBe(200);
    });
  });
});
