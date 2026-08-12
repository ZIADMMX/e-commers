import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GET, POST } from '../route';
import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';
import { getGymOperatingHours, clearOperatingHoursCache } from '@/lib/operating-hours';
import { createAuditLog } from '@/lib/audit';

vi.mock('@/lib/prisma', () => ({
  prisma: {
    tenantLicense: {
      upsert: vi.fn(),
    },
  },
}));

vi.mock('@/lib/auth', () => ({
  getAuthSession: vi.fn(),
}));

vi.mock('@/lib/operating-hours', () => ({
  getGymOperatingHours: vi.fn(),
  clearOperatingHoursCache: vi.fn(),
}));

vi.mock('@/lib/audit', () => ({
  createAuditLog: vi.fn(),
}));

describe('GET /api/admin/operating-hours', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 401 when unauthenticated', async () => {
    vi.mocked(getAuthSession).mockResolvedValue(null);
    const response = await GET();
    expect(response.status).toBe(401);
  });

  it('returns operating hours configuration when authenticated', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-1',
      email: 'admin@test.com',
      name: 'Admin',
      role: 'ADMIN',
    });
    const configMock = {
      openingTime: '06:00',
      closingTime: '23:00',
      enforceOperatingHours: true,
      allowEarlyShiftClose: false,
      overridePin: '9999',
    };
    vi.mocked(getGymOperatingHours).mockResolvedValue(configMock as any);

    const response = await GET();
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.config).toEqual(configMock);
  });
});

describe('POST /api/admin/operating-hours', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 403 for non-admin staff (e.g. CASHIER)', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-cashier',
      email: 'cashier@test.com',
      name: 'Cashier',
      role: 'CASHIER',
    });

    const req = new NextRequest('http://localhost/api/admin/operating-hours', {
      method: 'POST',
      body: JSON.stringify({ openingTime: '07:00', closingTime: '22:00' }),
    });

    const response = await POST(req);
    expect(response.status).toBe(403);
  });

  it('updates operating hours, clears Redis cache, and writes audit log for ADMIN', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-admin',
      email: 'admin@test.com',
      name: 'Admin',
      role: 'ADMIN',
    });

    const updatedLicense = {
      openingTime: '05:00',
      closingTime: '24:00',
      enforceOperatingHours: true,
      allowEarlyShiftClose: true,
      overridePin: '1234',
    };
    vi.mocked(prisma.tenantLicense.upsert).mockResolvedValue(updatedLicense as any);

    const req = new NextRequest('http://localhost/api/admin/operating-hours', {
      method: 'POST',
      body: JSON.stringify({
        openingTime: '05:00',
        closingTime: '24:00',
        enforceOperatingHours: true,
        allowEarlyShiftClose: true,
        overridePin: '1234',
      }),
    });

    const response = await POST(req);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(clearOperatingHoursCache).toHaveBeenCalled();
    expect(createAuditLog).toHaveBeenCalled();
    expect(data.config.openingTime).toBe('05:00');
  });
});
