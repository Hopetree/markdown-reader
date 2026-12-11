import DOMPurify, { type Config } from 'dompurify';
import hljs from 'highlight.js/lib/common';
import { Marked, type Tokens } from 'marked';

export interface MermaidDiagram {
  index: number;
  code: string;
}

export interface RenderOptions {
  highlight?: boolean;
}

export interface RenderResult {
  html: string;
  diagrams: MermaidDiagram[];
}

const ESCAPE_MAP: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ESCAPE_MAP[character] ?? character);
}

/**
 * DOMPurify's default URI policy plus `file:` and raster `data:image` URLs.
 * `javascript:` and `vbscript:` still fail the regex.
 */
const ALLOWED_URI =
  /^(?:(?:https?|mailto|tel|callto|sms|cid|xmpp|matrix|file):|data:image\/(?:png|jpe?g|gif|webp);|[^a-z]|[a-z+.\-]+(?:[^a-z+.\-:]|$))/i;

const SANITIZE_CONFIG: Config = {
  USE_PROFILES: { html: true },
  FORBID_TAGS: ['style', 'form', 'iframe', 'object', 'embed', 'link', 'meta', 'base'],
  FORBID_ATTR: ['style'],
  ALLOWED_URI_REGEXP: ALLOWED_URI,
  ADD_ATTR: [
    'target',
    'rel',
    'loading',
    'decoding',
    'disabled',
    'checked',
    'type',
    'colspan',
    'rowspan',
    'align',
    'start',
  ],
};

function sanitizeHtml(rawHtml: string): string {
  const purifier = DOMPurify(window);

  purifier.addHook('afterSanitizeAttributes', (node) => {
    if (node.tagName === 'A' && node.hasAttribute('href')) {
      const href = node.getAttribute('href') ?? '';
      if (href !== '' && !href.startsWith('#')) {
        node.setAttribute('target', '_blank');
        node.setAttribute('rel', 'noopener noreferrer');
      }
    }
    if (node.tagName === 'IMG') {
      node.setAttribute('loading', 'lazy');
      node.setAttribute('decoding', 'async');
    }
    if (node.tagName === 'INPUT' && node.getAttribute('type') === 'checkbox') {
      // Task-list checkboxes are informational; users must not toggle them.
      node.setAttribute('disabled', '');
    }
  });

  return purifier.sanitize(rawHtml, SANITIZE_CONFIG);
}

function isSafeLanguage(language: string): boolean {
  return /^[a-z0-9+#._-]+$/i.test(language);
}

/**
 * Converts Markdown to sanitized HTML.
 *
 * Mermaid fenced blocks are replaced by placeholders (indexed, escaped source
 * retained) and returned separately so the caller can render them async.
 * The returned HTML is safe to assign with innerHTML.
 */
export function renderMarkdown(markdown: string, options: RenderOptions = {}): RenderResult {
  const diagrams: MermaidDiagram[] = [];
  const highlight = options.highlight !== false;

  const marked = new Marked({ gfm: true, breaks: false });

  marked.use({
    renderer: {
      code(token: Tokens.Code): string {
        const language = (token.lang ?? '').trim().split(/\s+/)[0]?.toLowerCase() ?? '';

        if (language === 'mermaid') {
          const index = diagrams.length;
          diagrams.push({ index, code: token.text });
          return [
            `<div class="md-mermaid" data-mermaid-index="${index}">`,
            `<pre class="md-mermaid-source"><code>${escapeHtml(token.text)}</code></pre>`,
            '<p class="md-mermaid-status">Rendering diagram…</p>',
            '</div>\n',
          ].join('');
        }

        const safeLanguage = language !== '' && isSafeLanguage(language) ? language : '';
        const highlighted =
          highlight && safeLanguage !== '' && hljs.getLanguage(safeLanguage)
            ? hljs.highlight(token.text, { language: safeLanguage, ignoreIllegals: true }).value
            : escapeHtml(token.text);
        const languageClass = safeLanguage === '' ? '' : ` language-${safeLanguage}`;

        return `<pre><code class="hljs${languageClass}">${highlighted}</code></pre>\n`;
      },
    },
  });

  const rawHtml = marked.parse(markdown, { async: false }) as string;
  return { html: sanitizeHtml(rawHtml), diagrams };
}
