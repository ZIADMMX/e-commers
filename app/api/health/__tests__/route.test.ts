import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GET } from '../route';
import { prisma } from '@/lib/prisma';
import { redis } from '@/lib/redis';

vi.mock('@/lib/prisma', () => ({
  prisma: {
    $queryRaw: vi.fn(),
  },
}));

vi.mock('@/lib/redis', () => ({
  redis: {
    ping: vi.fn(),
  },
}));

describe('GET /api/health', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns status ok when DB and Redis are healthy', async () => {
    vi.mocked(prisma.$queryRaw).mockResolvedValue([{ '?column?': 1 }] as any);
    vi.mocked(redis.ping).mockResolvedValue('PONG');

    const response = await GET();
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.status).toBe('ok');
    expect(data.services.database).toBe('ok');
    expect(data.services.redis).toBe('ok');
  });

  it('returns status degraded and 503 when DB fails', async () => {
    vi.mocked(prisma.$queryRaw).mockRejectedValue(new Error('DB Connection Refused'));
    vi.mocked(redis.ping).mockResolvedValue('PONG');

    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const response = await GET();
    const data = await response.json();

    expect(response.status).toBe(503);
    expect(data.status).toBe('degraded');
    expect(data.services.database).toBe('error');
    expect(data.services.redis).toBe('ok');

    consoleSpy.mockRestore();
  });
});
