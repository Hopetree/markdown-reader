import { describe, expect, it } from 'vitest';
import { collectOutline, slugifyHeading } from '../src/viewer/outline';

function article(html: string): HTMLElement {
  const element = document.createElement('article');
  element.innerHTML = html;
  return element;
}

describe('slugifyHeading', () => {
  it('lowercases, removes punctuation and joins words with dashes', () => {
    expect(slugifyHeading('Hello, World!')).toBe('hello-world');
  });

  it('keeps unicode letters and numbers', () => {
    expect(slugifyHeading('标题 一 2026')).toBe('标题-一-2026');
  });

  it('returns an empty string for punctuation-only text', () => {
    expect(slugifyHeading('!!!')).toBe('');
  });
});

describe('collectOutline', () => {
  it('collects headings in document order with levels and text', () => {
    const root = article('<h1>One</h1><p>x</p><h2>Two</h2><h3>Three</h3>');
    expect(collectOutline(root)).toEqual([
      { id: 'one', level: 1, text: 'One' },
      { id: 'two', level: 2, text: 'Two' },
      { id: 'three', level: 3, text: 'Three' },
    ]);
    expect(root.querySelector('h1')?.id).toBe('one');
    expect(root.querySelector('h3')?.id).toBe('three');
  });

  it('makes duplicate heading ids unique', () => {
    const root = article('<h2>Same</h2><h2>Same</h2><h2>same</h2>');
    expect(collectOutline(root).map((entry) => entry.id)).toEqual([
      'same',
      'same-2',
      'same-3',
    ]);
  });

  it('falls back for empty headings and strips nested markup', () => {
    const root = article('<h2> </h2><h3><code>API</code> Reference</h3>');
    expect(collectOutline(root)).toEqual([
      { id: 'section-1', level: 2, text: 'Section 1' },
      { id: 'api-reference', level: 3, text: 'API Reference' },
    ]);
  });

  it('returns an empty outline when there are no headings', () => {
    expect(collectOutline(article('<p>Only text</p>'))).toEqual([]);
  });
});
