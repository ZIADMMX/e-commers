import { describe, it, expect, vi, beforeEach } from 'vitest';
import { POST } from '../[id]/qr/reset/route';
import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';
import { generateMemberTotpSecret } from '@/lib/qr';

vi.mock('@/lib/prisma', () => ({
  prisma: {
    member: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
  },
}));

vi.mock('@/lib/auth', () => ({
  getAuthSession: vi.fn(),
}));

vi.mock('@/lib/qr', () => ({
  generateMemberTotpSecret: vi.fn(),
}));

describe('POST /api/members/[id]/qr/reset', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 403 Forbidden when session is missing or role is unauthorized (e.g. MEMBER)', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({ userId: 'usr-mem', role: 'MEMBER' } as any);

    const req = new NextRequest('http://localhost/api/members/m-1/qr/reset', { method: 'POST' });
    const res = await POST(req, { params: Promise.resolve({ id: 'm-1' }) });
    const data = await res.json();

    expect(res.status).toBe(403);
    expect(data.error).toBe('غير مصرح لك بإعادة إصدار كود الـ QR');
  });

  it('returns 404 Not Found when member does not exist in DB', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({ userId: 'usr-rec', role: 'RECEPTIONIST' } as any);
    vi.mocked(prisma.member.findUnique).mockResolvedValue(null);

    const req = new NextRequest('http://localhost/api/members/nonexistent/qr/reset', {
      method: 'POST',
    });
    const res = await POST(req, { params: Promise.resolve({ id: 'nonexistent' }) });
    const data = await res.json();

    expect(res.status).toBe(404);
    expect(data.error).toBe('العضو غير موجود');
  });

  it('resets member QR code UUID and TOTP secret on valid request from ADMIN/RECEPTIONIST', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({ userId: 'usr-rec', role: 'RECEPTIONIST' } as any);
    vi.mocked(prisma.member.findUnique).mockResolvedValue({
      id: 'm-100',
      name: 'Khaled Hassan',
      qrCode: 'old-uuid-123',
      qrSecret: 'old-secret-456',
    } as any);
    vi.mocked(generateMemberTotpSecret).mockReturnValue('NEW_TOTP_SECRET_789');
    vi.mocked(prisma.member.update).mockResolvedValue({
      id: 'm-100',
      name: 'Khaled Hassan',
      qrCode: 'new-generated-uuid',
      updatedAt: new Date(),
    } as any);

    const req = new NextRequest('http://localhost/api/members/m-100/qr/reset', { method: 'POST' });
    const res = await POST(req, { params: Promise.resolve({ id: 'm-100' }) });
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.message).toContain(
      'تم إلغاء كارت الـ QR القديم وإصدار كود جديد بنجاح للعضو (Khaled Hassan)'
    );
    expect(data.member.qrCode).toBe('new-generated-uuid');
    expect(prisma.member.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'm-100' },
        data: expect.objectContaining({
          qrSecret: 'NEW_TOTP_SECRET_789',
        }),
      })
    );
  });

  it('returns 500 when database update fails unexpectedly', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({ userId: 'usr-admin', role: 'ADMIN' } as any);
    vi.mocked(prisma.member.findUnique).mockResolvedValue({ id: 'm-1', name: 'Test' } as any);
    vi.mocked(prisma.member.update).mockRejectedValue(new Error('DB Update Error'));

    const req = new NextRequest('http://localhost/api/members/m-1/qr/reset', { method: 'POST' });
    const res = await POST(req, { params: Promise.resolve({ id: 'm-1' }) });
    const data = await res.json();

    expect(res.status).toBe(500);
    expect(data.error).toBe('فشل في إعادة إصدار رمز الـ QR');
  });
});
