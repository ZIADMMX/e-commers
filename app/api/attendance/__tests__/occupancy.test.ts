import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GET } from '../occupancy/route';
import { prisma } from '@/lib/prisma';
import { getAuthSession } from '@/lib/auth';

vi.mock('@/lib/prisma', () => ({
  prisma: {
    attendance: {
      count: vi.fn(),
      findMany: vi.fn(),
    },
  },
}));

vi.mock('@/lib/auth', () => ({
  getAuthSession: vi.fn(),
}));

vi.mock('@/lib/realtime', () => ({
  publishOccupancyUpdate: vi.fn(),
}));

describe('GET /api/attendance/occupancy', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 401 when unauthenticated', async () => {
    vi.mocked(getAuthSession).mockResolvedValue(null);
    const response = await GET();
    expect(response.status).toBe(401);
  });

  it('calculates gym occupancy rate and hourly peak breakdown', async () => {
    vi.mocked(getAuthSession).mockResolvedValue({
      userId: 'usr-1',
      email: 'rec@test.com',
      name: 'Rec',
      role: 'RECEPTIONIST',
    });

    vi.mocked(prisma.attendance.count).mockResolvedValue(45); // 45 people inside

    const dateToday = new Date();
    dateToday.setHours(17, 30, 0, 0);

    vi.mocked(prisma.attendance.findMany).mockResolvedValue([
      { checkIn: dateToday },
      { checkIn: dateToday },
      { checkIn: dateToday },
    ] as any);

    const response = await GET();
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.currentlyInside).toBe(45);
    expect(data.occupancyRate).toBe(30); // 45 / 150 * 100
    expect(data.status).toBe('NORMAL');
    expect(data.peakHourToday).toBe('17:00');
    expect(data.peakHourCount).toBe(3);
  });
});
