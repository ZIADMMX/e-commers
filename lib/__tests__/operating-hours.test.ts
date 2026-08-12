import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  getGymOperatingHours,
  validateManagerOverridePin,
  isWithinOperatingHours,
  checkEarlyShiftCloseAllowed,
} from '../operating-hours';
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

describe('operating-hours.ts', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('fetches operating hours from Redis cache if present', async () => {
    const cachedConfig = {
      openingTime: '07:00',
      closingTime: '22:00',
      enforceOperatingHours: true,
      allowEarlyShiftClose: false,
      overridePin: '1234',
    };
    vi.mocked(redis.get).mockResolvedValue(JSON.stringify(cachedConfig));

    const config = await getGymOperatingHours();
    expect(config).toEqual(cachedConfig);
  });

  it('validates manager override PIN correctly', async () => {
    vi.mocked(redis.get).mockResolvedValue(
      JSON.stringify({
        openingTime: '06:00',
        closingTime: '23:00',
        enforceOperatingHours: true,
        allowEarlyShiftClose: false,
        overridePin: '8888',
      })
    );

    expect(await validateManagerOverridePin('8888')).toBe(true);
    expect(await validateManagerOverridePin('0000')).toBe(false);
  });

  it('allows SUPER_ADMIN to close shift early without restriction', async () => {
    const res = await checkEarlyShiftCloseAllowed('SUPER_ADMIN');
    expect(res.allowed).toBe(true);
  });

  it('checks if current time is within operating hours', async () => {
    vi.mocked(redis.get).mockResolvedValue(
      JSON.stringify({
        openingTime: '06:00',
        closingTime: '23:00',
        enforceOperatingHours: true,
        allowEarlyShiftClose: false,
        overridePin: '9999',
      })
    );

    const morningDate = new Date();
    morningDate.setHours(10, 0, 0);
    const result = await isWithinOperatingHours(morningDate);
    expect(result.isOpen).toBe(true);
  });
});
