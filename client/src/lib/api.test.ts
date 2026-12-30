import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, buildQuery, errorMessage, refreshSession } from './api';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('api helpers', () => {
  it('serializes query params, skipping empty values', () => {
    expect(buildQuery()).toBe('');
    expect(
      buildQuery({
        page: 2,
        search: 'river view',
        empty: '',
        missing: undefined,
        nothing: null,
        active: true,
      }),
    ).toBe('?page=2&search=river+view&active=true');
  });

  it('serializes array query params as repeated keys', () => {
    expect(buildQuery({ status: ['PENDING', 'CONFIRMED'], page: 1 })).toBe('?status=PENDING&status=CONFIRMED&page=1');
  });

  it('extracts messages from ApiError and Error instances', () => {
    expect(errorMessage(new ApiError(400, 'BAD_REQUEST', 'Invalid dates'))).toBe('Invalid dates');
    expect(errorMessage(new Error('Network down'))).toBe('Network down');
    expect(errorMessage('unknown', 'Fallback')).toBe('Fallback');
  });

  it('skips the refresh request when no CSRF cookie exists', async () => {
    vi.stubGlobal('document', { cookie: '' });
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(refreshSession()).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
