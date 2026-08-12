import { describe, it, expect, vi, beforeEach } from 'vitest';
import { isProTierEnabled, clearProLicenseCache } from '../feature-guard';
import { redis } from '../redis';
import { prisma } from '../prisma';

vi.mock('../redis', () => ({
  redis: {
    get: vi.fn(),
    set: vi.fn(),
    del: vi.fn(),
  },
}));

vi.mock('../prisma', () => ({
  prisma: {
    tenantLicense: {
      findUnique: vi.fn(),
      create: vi.fn(),
    },
  },
}));

describe('feature-guard.ts', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns true when Redis cache contains "true"', async () => {
    vi.mocked(redis.get).mockResolvedValue('true');

    const result = await isProTierEnabled();
    expect(result).toBe(true);
    expect(redis.get).toHaveBeenCalledWith('saas:license:pro_enabled');
  });

  it('queries Prisma when cache is empty and caches result', async () => {
    vi.mocked(redis.get).mockResolvedValue(null);
    vi.mocked(prisma.tenantLicense.findUnique).mockResolvedValue({
      id: 'system_license',
      plan: 'PRO',
      proFeaturesEnabled: true,
      openingTime: '06:00',
      closingTime: '23:00',
      enforceOperatingHours: true,
      allowEarlyShiftClose: false,
      overridePin: '9999',
      createdAt: new Date(),
      updatedAt: new Date(),
    } as any);

    const result = await isProTierEnabled();
    expect(result).toBe(true);
    expect(prisma.tenantLicense.findUnique).toHaveBeenCalledWith({
      where: { id: 'system_license' },
    });
    expect(redis.set).toHaveBeenCalledWith('saas:license:pro_enabled', 'true', 'EX', 60);
  });

  it('returns false on error (graceful degradation)', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(redis.get).mockRejectedValue(new Error('Redis Connection Error'));

    const result = await isProTierEnabled();
    expect(result).toBe(false);
    consoleSpy.mockRestore();
  });

  it('clears pro license cache', async () => {
    await clearProLicenseCache();
    expect(redis.del).toHaveBeenCalledWith('saas:license:pro_enabled');
  });
});
