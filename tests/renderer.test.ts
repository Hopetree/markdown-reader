import { describe, expect, it } from 'vitest';
import { renderMarkdown } from '../src/renderer/markdown';

describe('renderMarkdown', () => {
  it('renders headings, tables, lists and inline code', () => {
    const { html } = renderMarkdown(
      '# Title\n\n| a | b |\n| - | - |\n| 1 | 2 |\n\n- one\n- two\n\n`inline`',
    );
    expect(html).toContain('<h1>Title</h1>');
    expect(html).toContain('<table>');
    expect(html).toContain('<li>one</li>');
    expect(html).toContain('<code>inline</code>');
  });

  it('renders GitHub task lists with disabled checkboxes', () => {
    const { html } = renderMarkdown('- [x] done\n- [ ] todo');
    expect(html).toContain('type="checkbox"');
    expect(html).toContain('checked');
    expect(html).toContain('disabled');
  });

  it('highlights fenced code with a known language', () => {
    const { html } = renderMarkdown('```js\nconst answer = 42;\n```');
    expect(html).toContain('class="hljs language-js"');
    expect(html).toContain('hljs-keyword');
  });

  it('escapes code and omits highlighting when disabled', () => {
    const { html } = renderMarkdown('```js\nconst x = "<script>";\n```', {
      highlight: false,
    });
    expect(html).not.toContain('hljs-keyword');
    expect(html).toContain('&lt;script&gt;');
  });

  it('extracts mermaid blocks into indexed placeholders', () => {
    const { html, diagrams } = renderMarkdown(
      '```mermaid\ngraph TD;\n  A-->B;\n```\n\n```mermaid\nsequenceDiagram\n  A->>B: hi\n```',
    );
    expect(diagrams).toEqual([
      { index: 0, code: 'graph TD;\n  A-->B;' },
      { index: 1, code: 'sequenceDiagram\n  A->>B: hi' },
    ]);
    expect(html).toContain('data-mermaid-index="0"');
    expect(html).toContain('data-mermaid-index="1"');
    expect(html).toContain('md-mermaid-source');
  });

  it('escapes mermaid source inside the placeholder', () => {
    const { html } = renderMarkdown('```mermaid\ngraph TD; A["<img src=x onerror=1>"]-->B;\n```');
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;img');
  });

  it('removes scripts, event handlers and javascript: URLs', () => {
    const { html } = renderMarkdown(
      '<script>alert(1)</script>\n\n<img src="x" onerror="alert(1)">\n\n[click](javascript:alert(1))',
    );
    expect(html).not.toContain('<script');
    expect(html).not.toContain('onerror');
    expect(html).not.toContain('javascript:');
  });

  it('marks external links as noopener/noreferrer and target blank', () => {
    const { html } = renderMarkdown('[example](https://example.com)');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
  });

  it('keeps file: image sources', () => {
    const { html } = renderMarkdown('![local](file:///tmp/pic.png)');
    expect(html).toContain('src="file:///tmp/pic.png"');
  });

  it('handles an empty document', () => {
    expect(renderMarkdown('').html).toBe('');
  });
});
