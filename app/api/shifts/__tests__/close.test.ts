import { describe, it, expect, vi, beforeEach } from 'vitest';
import { POST } from '../close/route';
import { NextRequest } from 'next/server';
import { getAuthSession } from '@/lib/auth';
import { checkEarlyShiftCloseAllowed } from '@/lib/operating-hours';
import { createAuditLog } from '@/lib/audit';

vi.mock('@/lib/auth', () => ({
  getAuthSession: vi.fn(),
}));

vi.mock('@/lib/operating-hours', () => ({
  checkEarlyShiftCloseAllowed: vi.fn(),
}));

vi.mock('@/lib/audit', () => ({
  createAuditLog: vi.fn(),
}));

describe('POST /api/shifts/close', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 401 when unauthenticated', async () => {
    vi.mocked(getAuthSession).mockResolvedValue(null);
    const req = new NextRequest('http://localhost/api/shifts/close', { method: 'POST' });
    const response = await POST(req);
    expect(response.status).toBe(401);
  });

  it('returns 403 when early shift close is blocked', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-cashier',
      email: 'cashier@test.com',
      name: 'Cashier',
      role: 'CASHIER',
    });

    vi.mocked(checkEarlyShiftCloseAllowed).mockResolvedValue({
      allowed: false,
      reason: 'غير مسموح بتقفيل الوردية قبل موعد الإغلاق',
      closingTime: '23:00',
      isOverrideUsed: false,
    });

    const req = new NextRequest('http://localhost/api/shifts/close', { method: 'POST' });
    const response = await POST(req);
    const data = await response.json();

    expect(response.status).toBe(403);
    expect(data.earlyClosureBlocked).toBe(true);
    expect(createAuditLog).toHaveBeenCalled();
  });

  it('allows early shift close when Manager Override PIN is valid', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-cashier',
      email: 'cashier@test.com',
      name: 'Cashier',
      role: 'CASHIER',
    });

    vi.mocked(checkEarlyShiftCloseAllowed).mockResolvedValue({
      allowed: true,
      reason: 'مسموح بكود الاستثناء',
      closingTime: '23:00',
      isOverrideUsed: true,
    });

    const req = new NextRequest('http://localhost/api/shifts/close', {
      method: 'POST',
      body: JSON.stringify({ overridePin: '1234', overrideReason: 'حالة طوارئ' }),
    });

    const response = await POST(req);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.isOverrideUsed).toBe(true);
    expect(data.message).toContain('Manager Override PIN');
    expect(createAuditLog).toHaveBeenCalled();
  });

  it('closes shift normally at official closing time', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-cashier',
      email: 'cashier@test.com',
      name: 'Cashier',
      role: 'CASHIER',
    });

    vi.mocked(checkEarlyShiftCloseAllowed).mockResolvedValue({
      allowed: true,
      reason: 'موعد إغلاق رسمي',
      closingTime: '23:00',
      isOverrideUsed: false,
    });

    const req = new NextRequest('http://localhost/api/shifts/close', { method: 'POST' });
    const response = await POST(req);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.message).toContain('موعد العمل الرسمي');
  });
});
