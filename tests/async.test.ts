import { describe, expect, it, vi } from 'vitest';
import { guardAsync, runGuarded } from '../src/shared/async';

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

describe('runGuarded', () => {
  it('routes a synchronous render failure to the handler instead of throwing', () => {
    const onError = vi.fn();
    const error = new Error('render failed');
    expect(() => {
      runGuarded(() => {
        throw error;
      }, onError);
    }).not.toThrow();
    expect(onError).toHaveBeenCalledWith(error);
  });

  it('runs the action when it does not throw', () => {
    const action = vi.fn();
    const onError = vi.fn();
    runGuarded(action, onError);
    expect(action).toHaveBeenCalledOnce();
    expect(onError).not.toHaveBeenCalled();
  });
});
