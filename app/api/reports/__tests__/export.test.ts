import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GET } from '../export/route';
import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';

vi.mock('@/lib/prisma', () => ({
  prisma: {
    payment: {
      findMany: vi.fn(),
    },
  },
}));

vi.mock('@/lib/auth', () => ({
  getAuthSession: vi.fn(),
}));

describe('GET /api/reports/export', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 403 when session is missing or user is not ADMIN/SUPER_ADMIN', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({ userId: 'u-1', role: 'RECEPTIONIST' } as any);

    const req = new NextRequest('http://localhost/api/reports/export');
    const res = await GET(req);
    const data = await res.json();

    expect(res.status).toBe(403);
    expect(data.error).toBe('غير مصرح لك بتصدير التقارير المالية');
  });

  it('generates CSV with UTF-8 BOM, headers, and payment data for authorized admins', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({ userId: 'u-admin', role: 'ADMIN' } as any);

    const mockPayments = [
      {
        id: 'pay-1',
        createdAt: new Date('2026-08-10T10:00:00Z'),
        amount: 500,
        category: 'SUBSCRIPTION',
        method: 'CASH',
        notes: 'تجديد اشتراك شهري "ملاحظات مع اقتباسات"',
        member: { name: 'أحمد محمود', phone: '01000000001' },
        staff: { name: 'موظف الاستقبال' },
      },
      {
        id: 'pay-2',
        createdAt: new Date('2026-08-11T12:30:00Z'),
        amount: 150,
        category: 'POS_SALE',
        method: 'CARD',
        notes: null,
        member: null,
        staff: null,
      },
    ];

    vi.mocked(prisma.payment.findMany).mockResolvedValue(mockPayments as any);

    const req = new NextRequest(
      'http://localhost/api/reports/export?startDate=2026-08-01&endDate=2026-08-11'
    );
    const res = await GET(req);

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/csv');
    expect(res.headers.get('content-disposition')).toContain(
      'attachment; filename="signal-financial-report-'
    );

    const csvText = await res.text();

    // Check Arabic Headers
    expect(csvText).toContain(
      'معرف العملية,التاريخ,الوقت,المبلغ (ج.م),فئة المعاملة,طريقة الدفع,اسم العضو,هاتف العضو,الموظف المستلم,الملاحظات / البيان'
    );
    // Check formatted rows
    expect(csvText).toContain('pay-1');
    expect(csvText).toContain('اشتراكات وتجديدات');
    expect(csvText).toContain('نقداً (Cash)');
    expect(csvText).toContain('أحمد محمود');
    expect(csvText).toContain('زائر / عام');
  });

  it('returns 500 when database throws an exception', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({ userId: 'u-admin', role: 'SUPER_ADMIN' } as any);
    vi.mocked(prisma.payment.findMany).mockRejectedValue(new Error('DB Failure'));

    const req = new NextRequest('http://localhost/api/reports/export');
    const res = await GET(req);
    const data = await res.json();

    expect(res.status).toBe(500);
    expect(data.error).toBe('فشل في تصدير التقرير المالي');
  });
});
