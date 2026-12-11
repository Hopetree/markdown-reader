import '../renderer/markdown.css';
import 'highlight.js/styles/github.css';
import './content.css';
import {
  CONTENT_RENDERED_ATTRIBUTE,
  CONTENT_ROOT_ID,
  MAX_FILE_BYTES,
} from '../shared/constants';
import { formatBytes, utf8ByteLength } from '../shared/file';
import { readSettings } from '../shared/settings';
import { settingsStorage } from '../shared/storage-area';
import { fileNameFromUrl, isMarkdownFileUrl } from '../shared/url';
import { renderMarkdown } from '../renderer/markdown';
import { renderMermaidDiagrams } from '../renderer/mermaid';

function extractMarkdownSource(): string | null {
  // Chrome renders a plain-text file as a single <pre>; fall back to body text
  // for browsers that wrap the payload differently.
  const pre = document.querySelector('pre');
  if (pre !== null) {
    return pre.textContent ?? '';
  }
  if (document.body === null) {
    return null;
  }
  return document.body.textContent ?? '';
}

function showNotice(message: string, kind: 'error' | 'info'): void {
  const body = document.body;
  if (body === null) {
    return;
  }
  const notice = document.createElement('div');
  notice.className = `md-reader-notice md-reader-notice--${kind}`;
  notice.setAttribute('role', kind === 'error' ? 'alert' : 'status');
  notice.textContent = message;
  body.prepend(notice);
}

function buildToolbar(
  fileName: string,
  source: string,
  article: HTMLElement,
): { bar: HTMLElement; sourceView: HTMLElement } {
  const bar = document.createElement('div');
  bar.className = 'md-reader-bar';

  const name = document.createElement('span');
  name.className = 'md-reader-file';
  name.textContent = fileName;
  name.title = fileName;

  const sourceView = document.createElement('pre');
  sourceView.className = 'md-reader-source';
  sourceView.hidden = true;
  sourceView.textContent = source;

  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'md-reader-toggle';
  toggle.textContent = 'View source';
  toggle.addEventListener('click', () => {
    const showSource = sourceView.hidden;
    sourceView.hidden = !showSource;
    article.hidden = showSource;
    toggle.textContent = showSource ? 'View preview' : 'View source';
  });

  bar.append(name, toggle);
  return { bar, sourceView };
}

async function main(): Promise<void> {
  if (!isMarkdownFileUrl(window.location.href)) {
    return;
  }

  const documentElement = document.documentElement;
  if (documentElement.hasAttribute(CONTENT_RENDERED_ATTRIBUTE)) {
    return;
  }
  // Mark before any await so a second injection cannot double-render.
  documentElement.setAttribute(CONTENT_RENDERED_ATTRIBUTE, 'true');

  const source = extractMarkdownSource();
  if (source === null) {
    showNotice('Markdown Reader could not read this file.', 'error');
    return;
  }
  if (source.trim() === '') {
    showNotice('This Markdown file is empty.', 'info');
    return;
  }

  const byteLength = utf8ByteLength(source);
  if (byteLength > MAX_FILE_BYTES) {
    showNotice(
      `This file is ${formatBytes(byteLength)}, above the ${formatBytes(
        MAX_FILE_BYTES,
      )} preview limit. Showing the original text instead.`,
      'error',
    );
    return;
  }

  const settingsResult = await readSettings(settingsStorage);
  if (settingsResult.error !== null) {
    console.warn('[markdown-reader]', settingsResult.error);
  }
  const settings = settingsResult.settings;

  const rendered = renderMarkdown(source, { highlight: settings.highlightEnabled });
  const fileName = fileNameFromUrl(window.location.href);

  const root = document.createElement('div');
  root.id = CONTENT_ROOT_ID;
  root.className = 'md-reader';

  const article = document.createElement('article');
  article.className = 'markdown-body';
  article.innerHTML = rendered.html;

  const { bar, sourceView } = buildToolbar(fileName, source, article);
  root.append(bar, article, sourceView);

  const body = document.body;
  if (body === null) {
    return;
  }
  body.replaceChildren(root);
  body.style.margin = '0';
  documentElement.style.background = '#ffffff';
  document.title = `${fileName} — Markdown Reader`;

  await renderMermaidDiagrams(article, rendered.diagrams, settings.mermaidEnabled);
}

void main().catch((error: unknown) => {
  console.error('[markdown-reader] render failed', error);
  showNotice(
    `Markdown Reader could not render this file: ${
      error instanceof Error ? error.message : 'unknown error'
    }`,
    'error',
  );
});
