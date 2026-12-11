import { describe, expect, it } from 'vitest';
import { bootErrorMessage, lookupElement, showBootError } from '../src/shared/dom';

describe('safe DOM lookup', () => {
  it('returns the real element when present', () => {
    document.body.innerHTML = '<div id="present"></div>';
    const missing: string[] = [];
    const element = lookupElement<HTMLElement>('present', missing);
    expect(element.id).toBe('present');
    expect(missing).toEqual([]);
  });

  it('returns a fallback and records a missing id instead of throwing', () => {
    document.body.innerHTML = '';
    const missing: string[] = [];
    const element = lookupElement<HTMLElement>('absent', missing);
    expect(element).toBeInstanceOf(HTMLElement);
    expect(element.isConnected).toBe(false);
    expect(missing).toEqual(['absent']);
  });

  it('renders a Chinese boot error for missing elements', () => {
    document.body.innerHTML = '';
    showBootError(['preview', 'outline']);
    expect(document.body.textContent).toContain('页面初始化失败');
    expect(document.body.textContent).toContain('preview');
    expect(document.body.textContent).toContain('outline');
    expect(document.body.querySelector('.status--error')).not.toBeNull();
    expect(bootErrorMessage(['x'])).toBe('页面初始化失败：缺少元素 x。请重新加载扩展。');
  });
});
