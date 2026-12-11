/**
 * Safe DOM lookup for the extension pages.
 *
 * A page that is missing an element (for example because an update changed the
 * HTML) must not throw during module evaluation: that produces an uncaught
 * exception before any error UI can run. The fallback keeps the module alive,
 * records the missing id, and lets the page render a Chinese boot error.
 */
export function lookupElement<T extends HTMLElement>(
  id: string,
  missing: string[],
): T {
  const element = document.getElementById(id);
  if (element !== null) {
    return element as T;
  }
  missing.push(id);
  return document.createElement('div') as unknown as T;
}

export function bootErrorMessage(missing: string[]): string {
  return `页面初始化失败：缺少元素 ${missing.join('、')}。请重新加载扩展。`;
}

export function showBootError(missing: string[]): void {
  const banner = document.createElement('p');
  banner.className = 'status status--error';
  banner.textContent = bootErrorMessage(missing);
  document.body.prepend(banner);
}
