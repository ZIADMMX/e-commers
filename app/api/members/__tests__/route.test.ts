import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GET, POST } from '../route';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';

vi.mock('@/lib/prisma', () => ({
  prisma: {
    member: {
      findMany: vi.fn(),
      create: vi.fn(),
    },
  },
}));

vi.mock('@/lib/auth', () => ({
  getAuthSession: vi.fn(),
}));

describe('GET /api/members', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 401 when unauthorized', async () => {
    vi.mocked(getAuthSession).mockResolvedValue(null);

    const req = new Request('http://localhost/api/members');
    const response = await GET(req);
    const data = await response.json();

    expect(response.status).toBe(401);
    expect(data.error).toContain('Unauthorized');
  });

  it('returns 200 with members list when authorized', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-1',
      email: 'admin@signal.com',
      name: 'Admin',
      role: 'ADMIN',
    });

    const mockMembers = [{ id: 'm-1', name: 'أحمد علي', phone: '01000000000', status: 'ACTIVE' }];
    vi.mocked(prisma.member.findMany).mockResolvedValue(mockMembers as any);

    const req = new Request('http://localhost/api/members');
    const response = await GET(req);
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.members).toEqual(mockMembers);
  });

  it('returns 500 on internal database error', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-1',
      email: 'admin@signal.com',
      name: 'Admin',
      role: 'ADMIN',
    });
    vi.mocked(prisma.member.findMany).mockRejectedValue(new Error('Database error'));

    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const req = new Request('http://localhost/api/members');
    const response = await GET(req);
    const data = await response.json();

    expect(response.status).toBe(500);
    expect(data.error).toBe('فشل في جلب قائمة الأعضاء');
    consoleSpy.mockRestore();
  });
});

describe('POST /api/members', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 401 when user is unauthenticated', async () => {
    vi.mocked(getAuthSession).mockResolvedValue(null);

    const req = new Request('http://localhost/api/members', {
      method: 'POST',
      body: JSON.stringify({ name: 'أحمد' }),
    });
    const response = await POST(req);
    const data = await response.json();

    expect(response.status).toBe(401);
  });

  it('returns 400 when validation fails (invalid name length)', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-1',
      email: 'admin@signal.com',
      name: 'Admin',
      role: 'ADMIN',
    });

    const req = new Request('http://localhost/api/members', {
      method: 'POST',
      body: JSON.stringify({ name: 'أ' }), // less than 2 chars
    });

    const response = await POST(req);
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.error).toBe('بيانات غير صالحة');
  });

  it('creates a new member and returns 201 on valid input', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-1',
      email: 'admin@signal.com',
      name: 'Admin',
      role: 'ADMIN',
    });

    const mockCreatedMember = {
      id: 'm-2',
      name: 'سامي عبد الله',
      phone: '01011112222',
      wallet: { balance: 0 },
    };
    vi.mocked(prisma.member.create).mockResolvedValue(mockCreatedMember as any);

    const req = new Request('http://localhost/api/members', {
      method: 'POST',
      body: JSON.stringify({ name: 'سامي عبد الله', phone: '01011112222' }),
    });

    const response = await POST(req);
    const data = await response.json();

    expect(response.status).toBe(201);
    expect(data.message).toBe('تم تسجيل العضو بنجاح');
    expect(data.member).toEqual(mockCreatedMember);
  });

  it('returns 400 on unique constraint duplicate phone/email (P2002 error)', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-1',
      email: 'admin@signal.com',
      name: 'Admin',
      role: 'ADMIN',
    });

    const p2002Error: any = new Error('Duplicate key');
    p2002Error.code = 'P2002';
    vi.mocked(prisma.member.create).mockRejectedValue(p2002Error);

    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const req = new Request('http://localhost/api/members', {
      method: 'POST',
      body: JSON.stringify({ name: 'سامي عبد الله', phone: '01011112222' }),
    });

    const response = await POST(req);
    const data = await response.json();

    expect(response.status).toBe(400);
    expect(data.error).toContain('مكرر');
    consoleSpy.mockRestore();
  });
});
