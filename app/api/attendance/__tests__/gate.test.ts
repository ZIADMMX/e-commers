import { describe, it, expect, vi, beforeEach } from 'vitest';
import { POST } from '../gate/route';
import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { isWithinOperatingHours } from '@/lib/operating-hours';
import { parseQrPayload, verifyDynamicQrToken } from '@/lib/qr';
import { publishCheckIn, publishGateAlert } from '@/lib/realtime';

vi.mock('@/lib/prisma', () => ({
  prisma: {
    member: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
    },
    attendance: {
      create: vi.fn(),
    },
  },
}));

vi.mock('@/lib/operating-hours', () => ({
  isWithinOperatingHours: vi.fn(),
}));

vi.mock('@/lib/qr', () => ({
  parseQrPayload: vi.fn(),
  verifyDynamicQrToken: vi.fn(),
}));

vi.mock('@/lib/realtime', () => ({
  publishCheckIn: vi.fn(),
  publishGateAlert: vi.fn(),
}));

describe('POST /api/attendance/gate', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(isWithinOperatingHours).mockResolvedValue({
      isOpen: true,
      openingTime: '06:00',
      closingTime: '23:00',
    } as any);
  });

  it('returns 403 GYM_CLOSED when gym is closed outside operating hours', async () => {
    vi.mocked(isWithinOperatingHours).mockResolvedValue({
      isOpen: false,
      openingTime: '06:00',
      closingTime: '23:00',
    } as any);

    const req = new NextRequest('http://localhost/api/attendance/gate', {
      method: 'POST',
      body: JSON.stringify({ qrCode: 'SOME_QR' }),
    });

    const res = await POST(req);
    const data = await res.json();

    expect(res.status).toBe(403);
    expect(data.openGate).toBe(false);
    expect(data.status).toBe('GYM_CLOSED');
    expect(publishGateAlert).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'GYM_CLOSED' })
    );
  });

  it('returns 400 INVALID_INPUT when QR code is missing', async () => {
    const req = new NextRequest('http://localhost/api/attendance/gate', {
      method: 'POST',
      body: JSON.stringify({}),
    });

    const res = await POST(req);
    const data = await res.json();

    expect(res.status).toBe(400);
    expect(data.openGate).toBe(false);
    expect(data.status).toBe('INVALID_INPUT');
  });

  it('returns 400 INVALID_QR when QR payload parsing fails', async () => {
    vi.mocked(parseQrPayload).mockReturnValue({ type: 'INVALID' } as any);

    const req = new NextRequest('http://localhost/api/attendance/gate', {
      method: 'POST',
      body: JSON.stringify({ qrCode: 'garbage-data' }),
    });

    const res = await POST(req);
    const data = await res.json();

    expect(res.status).toBe(400);
    expect(data.openGate).toBe(false);
    expect(data.status).toBe('INVALID_QR');
    expect(publishGateAlert).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'INVALID_QR' })
    );
  });

  it('returns 401 DYNAMIC_QR_EXPIRED_OR_INVALID when dynamic TOTP verification fails', async () => {
    vi.mocked(parseQrPayload).mockReturnValue({
      type: 'DYNAMIC',
      memberId: 'm-1',
      token: '123456',
    } as any);
    vi.mocked(prisma.member.findUnique).mockResolvedValue({
      id: 'm-1',
      name: 'Hassan',
      qrSecret: 'SECRET',
    } as any);
    vi.mocked(verifyDynamicQrToken).mockReturnValue(false);

    const req = new NextRequest('http://localhost/api/attendance/gate', {
      method: 'POST',
      body: JSON.stringify({ qrCode: 'SIGNAL:DYNAMIC:m-1:123456' }),
    });

    const res = await POST(req);
    const data = await res.json();

    expect(res.status).toBe(401);
    expect(data.openGate).toBe(false);
    expect(data.status).toBe('DYNAMIC_QR_EXPIRED_OR_INVALID');
    expect(publishGateAlert).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'DYNAMIC_QR_EXPIRED' })
    );
  });

  it('returns 404 MEMBER_NOT_FOUND when static QR code member does not exist in DB', async () => {
    vi.mocked(parseQrPayload).mockReturnValue({
      type: 'STATIC',
      qrCode: 'nonexistent-uuid',
    } as any);
    vi.mocked(prisma.member.findFirst).mockResolvedValue(null);

    const req = new NextRequest('http://localhost/api/attendance/gate', {
      method: 'POST',
      body: JSON.stringify({ qrCode: 'nonexistent-uuid' }),
    });

    const res = await POST(req);
    const data = await res.json();

    expect(res.status).toBe(404);
    expect(data.openGate).toBe(false);
    expect(data.status).toBe('MEMBER_NOT_FOUND');
  });

  it('returns 403 MEMBER_INACTIVE when member account is not active', async () => {
    vi.mocked(parseQrPayload).mockReturnValue({ type: 'STATIC', qrCode: 'inactive-uuid' } as any);
    vi.mocked(prisma.member.findFirst).mockResolvedValue({
      id: 'm-2',
      name: 'Inactive Member',
      status: 'INACTIVE',
      subscriptions: [],
      attendances: [],
    } as any);

    const req = new NextRequest('http://localhost/api/attendance/gate', {
      method: 'POST',
      body: JSON.stringify({ qrCode: 'inactive-uuid' }),
    });

    const res = await POST(req);
    const data = await res.json();

    expect(res.status).toBe(403);
    expect(data.openGate).toBe(false);
    expect(data.status).toBe('MEMBER_INACTIVE');
  });

  it('returns 403 SUBSCRIPTION_EXPIRED when active subscription is missing or expired', async () => {
    vi.mocked(parseQrPayload).mockReturnValue({ type: 'STATIC', qrCode: 'valid-uuid' } as any);
    const pastDate = new Date(Date.now() - 86400000);
    vi.mocked(prisma.member.findFirst).mockResolvedValue({
      id: 'm-3',
      name: 'Expired Sub Member',
      status: 'ACTIVE',
      subscriptions: [{ endDate: pastDate, subscription: { name: 'Basic Plan' } }],
      attendances: [],
    } as any);

    const req = new NextRequest('http://localhost/api/attendance/gate', {
      method: 'POST',
      body: JSON.stringify({ qrCode: 'valid-uuid' }),
    });

    const res = await POST(req);
    const data = await res.json();

    expect(res.status).toBe(403);
    expect(data.openGate).toBe(false);
    expect(data.status).toBe('SUBSCRIPTION_EXPIRED');
  });

  it('grants access (200), creates attendance record, and publishes realtime checkin for valid subscriber', async () => {
    vi.mocked(parseQrPayload).mockReturnValue({
      type: 'DYNAMIC',
      memberId: 'm-100',
      token: '654321',
    } as any);
    const futureDate = new Date(Date.now() + 86400000 * 30); // 30 days in future
    const mockMember = {
      id: 'm-100',
      name: 'Captain Mahmoud',
      status: 'ACTIVE',
      qrSecret: 'SECRET_100',
      subscriptions: [{ endDate: futureDate, subscription: { name: 'CrossFit Gold' } }],
      attendances: [],
    };
    vi.mocked(prisma.member.findUnique).mockResolvedValue(mockMember as any);
    vi.mocked(verifyDynamicQrToken).mockReturnValue(true);

    const req = new NextRequest('http://localhost/api/attendance/gate', {
      method: 'POST',
      body: JSON.stringify({ qrCode: 'SIGNAL:DYNAMIC:m-100:654321' }),
    });

    const res = await POST(req);
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.openGate).toBe(true);
    expect(data.status).toBe('ACCESS_GRANTED');
    expect(data.audioBeep).toBe('SUCCESS');
    expect(data.memberName).toBe('Captain Mahmoud');
    expect(prisma.attendance.create).toHaveBeenCalledWith({
      data: {
        memberId: 'm-100',
        notes: 'تسجيل دخول عبر بوابة Turnstile الإلكترونية',
      },
    });
    expect(publishCheckIn).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'm-100',
        name: 'Captain Mahmoud',
        source: 'TURNSTILE_HARDWARE_GATE',
      })
    );
  });

  it('prevents double check-in within 3 minutes without failing gate open', async () => {
    vi.mocked(parseQrPayload).mockReturnValue({
      type: 'DYNAMIC',
      memberId: 'm-100',
      token: '654321',
    } as any);
    const futureDate = new Date(Date.now() + 86400000 * 30);
    const recentCheckIn = new Date(Date.now() - 60000); // 1 minute ago
    const mockMember = {
      id: 'm-100',
      name: 'Captain Mahmoud',
      status: 'ACTIVE',
      qrSecret: 'SECRET_100',
      subscriptions: [{ endDate: futureDate, subscription: { name: 'CrossFit Gold' } }],
      attendances: [{ checkIn: recentCheckIn }],
    };
    vi.mocked(prisma.member.findUnique).mockResolvedValue(mockMember as any);
    vi.mocked(verifyDynamicQrToken).mockReturnValue(true);

    const req = new NextRequest('http://localhost/api/attendance/gate', {
      method: 'POST',
      body: JSON.stringify({ qrCode: 'SIGNAL:DYNAMIC:m-100:654321' }),
    });

    const res = await POST(req);
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.openGate).toBe(true);
    // Double check-in prevented: attendance.create is NOT called again
    expect(prisma.attendance.create).not.toHaveBeenCalled();
  });
});
