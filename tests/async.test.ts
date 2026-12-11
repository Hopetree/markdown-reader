import { describe, expect, it, vi } from 'vitest';
import { guardAsync } from '../src/shared/async';

describe('guardAsync', () => {
  it('routes a rejected task to the handler without an unhandled rejection', async () => {
    const onError = vi.fn();
    const error = new Error('boom');
    guardAsync(Promise.reject(error), onError);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(onError).toHaveBeenCalledWith(error);
  });

  it('does not call the handler for a fulfilled task', async () => {
    const onError = vi.fn();
    guardAsync(Promise.resolve('ok'), onError);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(onError).not.toHaveBeenCalled();
  });
});
