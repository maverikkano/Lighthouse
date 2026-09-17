import { describe, expect, it, vi } from 'vitest';

import { HostAccessError, runWithHostPermission } from '../src/lib/inject';

describe('runWithHostPermission', () => {
  it('runs directly when the injection is allowed', async () => {
    const execute = vi.fn(async () => 'ok');
    const requestPermission = vi.fn(async () => true);

    const result = await runWithHostPermission({
      url: 'https://a.test/privacy',
      execute,
      requestPermission,
    });

    expect(result).toBe('ok');
    expect(execute).toHaveBeenCalledTimes(1);
    expect(requestPermission).not.toHaveBeenCalled();
  });

  it('requests the tab origin and retries after a refused injection', async () => {
    let calls = 0;
    const execute = vi.fn(async () => {
      calls += 1;
      if (calls === 1) {
        throw new Error('Cannot access contents of the page.');
      }
      return 'ok';
    });
    const requestPermission = vi.fn(async () => true);

    const result = await runWithHostPermission({
      url: 'https://a.test/privacy?x=1',
      execute,
      requestPermission,
    });

    expect(result).toBe('ok');
    expect(requestPermission).toHaveBeenCalledWith('https://a.test');
    expect(execute).toHaveBeenCalledTimes(2);
  });

  it('throws a clear error when permission is denied', async () => {
    const execute = vi.fn(async () => {
      throw new Error('Cannot access contents of the page.');
    });

    await expect(
      runWithHostPermission({
        url: 'https://a.test/privacy',
        execute,
        requestPermission: async () => false,
      }),
    ).rejects.toBeInstanceOf(HostAccessError);

    expect(execute).toHaveBeenCalledTimes(1);
  });

  it('falls back to a broad request when the URL is hidden', async () => {
    let calls = 0;
    const execute = vi.fn(async () => {
      calls += 1;
      if (calls === 1) {
        throw new Error('Cannot access contents of the page.');
      }
      return 'ok';
    });
    const requestPermission = vi.fn(async () => true);
    const requestAnyHost = vi.fn(async () => true);

    const result = await runWithHostPermission({
      url: '',
      execute,
      requestPermission,
      requestAnyHost,
    });

    expect(result).toBe('ok');
    expect(requestPermission).not.toHaveBeenCalled();
    expect(requestAnyHost).toHaveBeenCalledTimes(1);
    expect(execute).toHaveBeenCalledTimes(2);
  });

  it('does not use the broad fallback when the origin is known', async () => {
    const execute = vi.fn(async () => {
      throw new Error('Cannot access contents of the page.');
    });
    const requestAnyHost = vi.fn(async () => true);

    await expect(
      runWithHostPermission({
        url: 'https://a.test/privacy',
        execute,
        requestPermission: async () => false,
        requestAnyHost,
      }),
    ).rejects.toBeInstanceOf(HostAccessError);

    expect(requestAnyHost).not.toHaveBeenCalled();
  });

  it('rethrows the original error when the URL is unavailable', async () => {
    const original = new Error('Cannot access contents of the page.');

    await expect(
      runWithHostPermission({
        url: 'about:blank',
        execute: async () => {
          throw original;
        },
        requestPermission: async () => true,
      }),
    ).rejects.toBe(original);
  });
});
