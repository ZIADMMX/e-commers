import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GET as getMe } from '../me/route';
import { POST as logout } from '../logout/route';
import { getAuthSession, removeAuthCookie } from '@/lib/auth';

vi.mock('@/lib/auth', () => ({
  getAuthSession: vi.fn(),
  removeAuthCookie: vi.fn(),
}));

describe('GET /api/auth/me', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 401 when unauthenticated', async () => {
    vi.mocked(getAuthSession).mockResolvedValue(null);
    const response = await getMe();
    expect(response.status).toBe(401);
  });

  it('returns current session profile when authenticated', async () => {
    const userSession = {
      userId: 'usr-123',
      email: 'user@signal.com',
      name: 'Ahmed',
      role: 'ADMIN',
    };
    vi.mocked(getAuthSession).mockResolvedValue(userSession);

    const response = await getMe();
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(data.user).toEqual(userSession);
  });
});

describe('POST /api/auth/logout', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('removes auth cookie and logs user out', async () => {
    const response = await logout();
    const data = await response.json();

    expect(response.status).toBe(200);
    expect(removeAuthCookie).toHaveBeenCalled();
    expect(data.message).toBe('Logged out successfully');
  });
});
