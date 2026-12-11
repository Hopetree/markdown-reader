import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (path: string): string => readFileSync(resolve(process.cwd(), path), 'utf8');

const surfaces = [
  'viewer.html',
  'popup.html',
  'options.html',
  'src/viewer/main.ts',
  'src/popup/main.ts',
  'src/options/main.ts',
  'src/content/index.ts',
  'src/shared/messages.ts',
  'src/shared/settings.ts',
  'src/shared/dom.ts',
  'src/renderer/mermaid.ts',
];

describe('localized UI copy', () => {
  it('keeps the brand in English and pages in Chinese', () => {
    for (const file of ['viewer.html', 'popup.html', 'options.html']) {
      const html = read(file);
      expect(html).toContain('lang="zh-CN"');
      expect(html).toContain('Markdown Reader');
    }
    expect(read('manifest.json')).toContain('"name": "Markdown Reader"');
  });

  it('does not expose technical identifiers in options copy', () => {
    const html = read('options.html');
    for (const token of ['chrome.storage.local', 'schemaVersion', 'file:///*', 'service worker']) {
      expect(html).not.toContain(token);
    }
  });

  it('does not put chrome:// URLs or schema paths in visible status text', () => {
    for (const file of surfaces) {
      const source = read(file);
      expect(source).not.toContain('请打开 ${url}');
      expect(source).not.toContain('missing.join');
      expect(source).not.toContain('firstIssue.path.join');
    }
  });

  it('keeps the outline smooth-scroll regression guard', () => {
    expect(read('src/viewer/main.ts')).toContain("behavior: 'smooth'");
    expect(read('src/viewer/viewer.css')).toContain('scroll-behavior: smooth');
  });

  it('does not regress to English UI error strings', () => {
    for (const file of surfaces) {
      const source = read(file);
      for (const phrase of ['Diagram error', 'Could not ', 'Unable to ', 'Failed to ', 'unknown shape']) {
        expect(source).not.toContain(phrase);
      }
    }
  });
});
