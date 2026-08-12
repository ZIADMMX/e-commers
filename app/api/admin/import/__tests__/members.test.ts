import { describe, it, expect, vi, beforeEach } from 'vitest';
import { POST } from '../members/route';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';

vi.mock('@/lib/prisma', () => ({
  prisma: {
    member: {
      findMany: vi.fn(),
      createMany: vi.fn(),
    },
  },
}));

vi.mock('@/lib/auth', () => ({
  getAuthSession: vi.fn(),
}));

function createMockRequest(fileObj: any | null) {
  const formData = {
    get: (key: string) => (key === 'file' ? fileObj : null),
  };
  return {
    formData: async () => formData,
  } as unknown as Request;
}

describe('POST /api/admin/import/members', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 403 when session is missing or role is unauthorized (e.g. CASHIER)', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({ userId: 'u-cashier', role: 'CASHIER' } as any);

    const req = createMockRequest(null);
    const res = await POST(req);
    const data = await res.json();

    expect(res.status).toBe(403);
    expect(data.error).toBe('غير مصرح لك باستيراد بيانات الأعضاء');
  });

  it('returns 400 when file parameter is missing', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({ userId: 'u-admin', role: 'ADMIN' } as any);

    const req = createMockRequest(null);
    const res = await POST(req);
    const data = await res.json();

    expect(res.status).toBe(400);
    expect(data.error).toBe('يرجى اختيار ملف CSV لاستيراد البيانات');
  });

  it('returns 400 when file format is unsupported (e.g. .pdf)', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({ userId: 'u-admin', role: 'ADMIN' } as any);

    const mockFile = {
      name: 'document.pdf',
      size: 1024,
      text: async () => 'dummy content',
    };

    const req = createMockRequest(mockFile);
    const res = await POST(req);
    const data = await res.json();

    expect(res.status).toBe(400);
    expect(data.error).toContain('امتداد الملف غير مدعوم');
  });

  it('processes CSV file, neutralizes CSV formula injection (=CMD), skips duplicates, and imports members batch', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({ userId: 'u-admin', role: 'ADMIN' } as any);

    // Existing member in DB with phone 01000000001
    vi.mocked(prisma.member.findMany).mockResolvedValue([
      { phone: '01000000001', email: 'existing@test.com' },
    ] as any);

    vi.mocked(prisma.member.createMany).mockResolvedValue({ count: 2 } as any);

    const csvContent = `Name,Phone,Email
=1+1,01111111111,new1@test.com
Duplicate Member,01000000001,other@test.com
Safe Member,01222222222,new2@test.com`;

    const mockFile = {
      name: 'members.csv',
      size: 1024,
      text: async () => csvContent,
    };

    const req = createMockRequest(mockFile);
    const res = await POST(req);
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.summary.importedCount).toBe(2);
    expect(data.summary.skippedCount).toBe(1);
    expect(data.errors[0]).toContain('مكرر وموجود بالفعل');

    // Verify formula injection sanitization (prepends single quote ')
    expect(prisma.member.createMany).toHaveBeenCalledWith({
      data: expect.arrayContaining([
        expect.objectContaining({ name: '&#x27;=1+1' }),
        expect.objectContaining({ name: 'Safe Member' }),
      ]),
      skipDuplicates: true,
    });
  });

  it('returns 500 when error occurs during file processing', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({ userId: 'u-admin', role: 'ADMIN' } as any);
    vi.mocked(prisma.member.findMany).mockRejectedValue(new Error('Fatal Error'));

    const mockFile = {
      name: 'members.csv',
      size: 1024,
      text: async () => 'Name,Phone\nTest,010',
    };

    const req = createMockRequest(mockFile);
    const res = await POST(req);
    const data = await res.json();

    expect(res.status).toBe(500);
    expect(data.error).toBe('فشل في معالجة واستيراد ملف البيانات');
  });
});
