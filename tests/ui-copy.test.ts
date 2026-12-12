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
  'src/shared/file.ts',
  'src/shared/message-handler.ts',
  'src/background/service-worker.ts',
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

  it('describes the real drag-and-drop scope in the popup', () => {
    const html = read('popup.html');
    expect(html).not.toContain('任意浏览器标签页');
    expect(html).toContain('阅读器页面');
    expect(html).toContain('直接打开磁盘上的');
  });

  it('does not expose third-party product names as UI prose', () => {
    expect(read('options.html')).not.toMatch(/\bChrome\b/);
    expect(read('popup.html')).not.toMatch(/\bChrome\b/);
    expect(read('options.html')).not.toContain('Mermaid 图表');
    expect(read('popup.html')).not.toContain('Mermaid 图表');
    expect(read('src/renderer/mermaid.ts')).not.toContain('Mermaid 图表');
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

  it('gives every user-visible error retry or reload advice', () => {
    const missing: string[] = [];
    for (const file of surfaces) {
      const lines = read(file).split('\n');
      lines.forEach((line, index) => {
        if (!line.includes("'error'") && !line.includes('error:')) {
          return;
        }
        for (const match of line.matchAll(/'([^']*)'/g)) {
          const text = match[1] ?? '';
          if (!/[\u4e00-\u9fff]/.test(text)) {
            continue;
          }
          if (!/请重试|请刷新页面|请重新加载/.test(text)) {
            missing.push(`${file}:${index + 1} ${text}`);
          }
        }
      });
    }
    expect(missing).toEqual([]);
    expect(read('src/shared/dom.ts')).toContain('请重新加载扩展');
    expect(read('src/shared/file.ts')).toContain('请选择 .md 文件后重试');
    expect(read('src/content/index.ts')).toContain('请选择其他文件后重试');
    expect(read('src/content/index.ts')).toContain('请选择更小的文件后重试');
    expect(read('src/shared/message-handler.ts')).toContain('请刷新页面后重试');
  });
});

describe('viewer chrome', () => {
  it('keeps brand, version and actions in the sidebar header', () => {
    const html = read('viewer.html');
    expect(html).not.toContain('class="app-bar"');
    expect(html).toContain('class="sidebar-top"');
    expect(html).toContain('id="version"');
    expect(html).toContain('id="open-file"');
    expect(html).toContain('id="open-options"');
    expect(html).not.toContain('id="new-document"');
    expect(html).not.toContain('已打开的文档仅保留在当前标签页。');
    expect(html).not.toContain('button--quiet');
    expect(html).toMatch(/class="sidebar-actions"[\s\S]*?id="access-badge"/);
    expect(read('src/viewer/main.ts')).toContain('versionLabel.textContent = `v${status.version}`');
    expect(read('src/viewer/main.ts')).toContain('versionLabel.textContent = `v${chrome.runtime.getManifest().version}`');
    expect(read('src/viewer/main.ts')).toContain('versionLabel.textContent = `v${chrome.runtime.getManifest().version}`');
  });
});

describe('viewer render failure copy', () => {
  it('shows Chinese retry status when diagram or document rendering throws', () => {
    const source = read('src/viewer/main.ts');
    expect(source).toContain("setStatus('图表渲染失败，请刷新页面后重试。', 'error')");
    expect(source).toContain("setStatus('无法显示该文档，请刷新页面后重试。', 'error')");
    expect(source).toMatch(/try \{\s*renderDocument\(doc\);/);
  });

  it('guards the document close path with the same Chinese retry status', () => {
    const source = read('src/viewer/main.ts');
    expect(source).toMatch(/function removeDocument[\s\S]*?runGuarded\(/);
    expect(source).toMatch(/document removal failed[\s\S]*?无法显示该文档，请刷新页面后重试。/);
    expect(read('tests/async.test.ts')).toContain("describe('runGuarded'");
  });
});
