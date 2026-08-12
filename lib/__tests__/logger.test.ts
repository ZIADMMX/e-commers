import { describe, it, expect, vi } from 'vitest';
import { logError } from '../logger';

describe('logger.ts', () => {
  it('logs structured errors to console.error', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const err = new Error('Test Error');

    logError(err, { userId: 'usr-1', action: 'unit_test' });

    expect(spy).toHaveBeenCalled();
    const logCall = spy.mock.calls[0][1];
    expect(logCall).toContain('Test Error');
    expect(logCall).toContain('usr-1');
    expect(logCall).toContain('unit_test');

    spy.mockRestore();
  });
});
