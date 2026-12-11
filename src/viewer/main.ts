import '../renderer/markdown.css';
import 'highlight.js/styles/github.css';
import './viewer.css';
import { MAX_FILE_BYTES } from '../shared/constants';
import { isFileSchemeAccessAllowed } from '../shared/file-access';
import { formatBytes, validateMarkdownFile } from '../shared/file';
import { sendExtensionMessage } from '../shared/messages';
import { readSettings } from '../shared/settings';
import { settingsStorage } from '../shared/storage-area';
import type { StatusPayload } from '../shared/types';
import { renderMarkdown } from '../renderer/markdown';
import { renderMermaidDiagrams } from '../renderer/mermaid';
import { collectOutline, type OutlineEntry } from './outline';

function byId<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (element === null) {
    throw new Error(`Missing element #${id}`);
  }
  return element as T;
}

interface OpenDocument {
  id: number;
  name: string;
  size: number;
  text: string;
}

const dropzone = byId<HTMLElement>('dropzone');
const fileInput = byId<HTMLInputElement>('file-input');
const documentPanel = byId<HTMLElement>('document-panel');
const documentName = byId<HTMLElement>('document-name');
const documentSize = byId<HTMLElement>('document-size');
const previewHost = byId<HTMLElement>('preview');
const documentList = byId<HTMLUListElement>('document-list');
const documentsEmpty = byId<HTMLElement>('documents-empty');
const documentCount = byId<HTMLElement>('document-count');
const outlineNav = byId<HTMLElement>('outline');
const outlineEmpty = byId<HTMLElement>('outline-empty');
const statusLine = byId<HTMLElement>('status');
const accessHint = byId<HTMLElement>('access-hint');
const accessBadge = byId<HTMLElement>('access-badge');
const openExtensionSettings = byId<HTMLButtonElement>('open-extension-settings');

const documents: OpenDocument[] = [];
let activeDocumentId: number | null = null;
let nextDocumentId = 1;
let outlineEntries: OutlineEntry[] = [];
let activeOutlineId: string | null = null;
let scrollFrame = 0;

let settings = {
  mermaidEnabled: true,
  highlightEnabled: true,
};

function setStatus(message: string, kind: 'info' | 'error' | 'success' | '' = ''): void {
  statusLine.textContent = message;
  statusLine.className = kind === '' ? 'status' : `status status--${kind}`;
}

function setBusy(busy: boolean): void {
  dropzone.classList.toggle('is-busy', busy);
  dropzone.setAttribute('aria-busy', busy ? 'true' : 'false');
}

async function openExtensionDetails(): Promise<void> {
  const url = `chrome://extensions/?id=${chrome.runtime.id}`;
  try {
    await chrome.tabs.create({ url });
    setStatus(
      'Turn on “Allow access to file URLs”, then reload the extension and try the file again.',
      'info',
    );
  } catch {
    setStatus(`Open ${url} and enable “Allow access to file URLs”.`, 'error');
  }
}

async function loadStatus(): Promise<StatusPayload> {
  const result = await sendExtensionMessage({ type: 'GET_STATUS' });
  if (result.ok) {
    return result.data;
  }

  // The service worker may be starting up or unavailable; read directly.
  const local = await readSettings(settingsStorage);
  return {
    version: chrome.runtime.getManifest().version,
    fileAccess: await isFileSchemeAccessAllowed(),
    settings: local.settings,
    settingsError: local.error ?? result.error,
  };
}

function applyStatus(status: StatusPayload): void {
  settings = status.settings;
  accessHint.hidden = status.fileAccess;
  accessBadge.hidden = false;
  accessBadge.textContent = status.fileAccess ? 'File access on' : 'File access off';
  accessBadge.className = status.fileAccess
    ? 'badge badge--ok'
    : 'badge badge--warn';
  if (status.settingsError !== null) {
    setStatus(status.settingsError, 'error');
  }
}

function setActiveOutline(id: string): void {
  activeOutlineId = id;
  for (const link of outlineNav.querySelectorAll<HTMLAnchorElement>('[data-outline-id]')) {
    link.classList.toggle('is-active', link.dataset.outlineId === id);
  }
}

function updateActiveOutline(): void {
  if (outlineEntries.length === 0) {
    return;
  }

  const threshold = 110;
  let current = outlineEntries[0]?.id ?? null;
  for (const entry of outlineEntries) {
    const heading = document.getElementById(entry.id);
    if (heading === null) {
      continue;
    }
    if (heading.getBoundingClientRect().top <= threshold) {
      current = entry.id;
    } else {
      break;
    }
  }

  if (current !== null && current !== activeOutlineId) {
    setActiveOutline(current);
  }
}

function renderOutline(entries: OutlineEntry[]): void {
  outlineNav.replaceChildren();
  outlineNav.hidden = entries.length === 0;
  outlineEmpty.hidden = entries.length > 0;
  outlineEmpty.textContent =
    activeDocumentId === null
      ? 'Open a document to see its outline.'
      : 'No headings in this document.';

  for (const entry of entries) {
    const link = document.createElement('a');
    link.href = `#${entry.id}`;
    link.className = `outline-link outline-link--level-${entry.level}`;
    link.dataset.outlineId = entry.id;
    link.textContent = entry.text;
    link.title = entry.text;
    link.addEventListener('click', (event) => {
      event.preventDefault();
      const heading = document.getElementById(entry.id);
      if (heading !== null) {
        heading.scrollIntoView({ behavior: 'smooth', block: 'start' });
        setActiveOutline(entry.id);
      }
    });
    outlineNav.append(link);
  }
}

function renderDocumentList(): void {
  documentList.replaceChildren();
  documentCount.textContent = String(documents.length);
  documentsEmpty.hidden = documents.length > 0;

  for (const doc of documents) {
    const item = document.createElement('li');
    item.className = 'document-item';
    if (doc.id === activeDocumentId) {
      item.classList.add('is-active');
    }

    const select = document.createElement('button');
    select.type = 'button';
    select.className = 'document-select';
    select.title = doc.name;
    if (doc.id === activeDocumentId) {
      select.setAttribute('aria-current', 'true');
    }
    select.addEventListener('click', () => {
      activateDocument(doc.id);
    });

    const name = document.createElement('span');
    name.className = 'document-item-name';
    name.textContent = doc.name;

    const size = document.createElement('span');
    size.className = 'document-item-size';
    size.textContent = formatBytes(doc.size);

    select.append(name, size);

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'document-remove';
    remove.textContent = '×';
    remove.title = `Close ${doc.name}`;
    remove.setAttribute('aria-label', `Close ${doc.name}`);
    remove.addEventListener('click', (event) => {
      event.stopPropagation();
      removeDocument(doc.id);
    });

    item.append(select, remove);
    documentList.append(item);
  }
}

function renderDocument(doc: OpenDocument): void {
  const rendered = renderMarkdown(doc.text, { highlight: settings.highlightEnabled });
  const article = document.createElement('article');
  article.className = 'markdown-body';
  article.innerHTML = rendered.html;
  previewHost.replaceChildren(article);

  documentName.textContent = doc.name;
  documentName.title = doc.name;
  documentSize.textContent = formatBytes(doc.size);
  documentPanel.hidden = false;
  dropzone.hidden = true;
  document.title = `${doc.name} — Markdown Reader`;
  window.scrollTo({ top: 0, behavior: 'auto' });

  outlineEntries = collectOutline(article);
  activeOutlineId = null;
  renderOutline(outlineEntries);
  requestAnimationFrame(updateActiveOutline);

  void renderMermaidDiagrams(article, rendered.diagrams, settings.mermaidEnabled).catch(
    (error: unknown) => {
      console.error('[markdown-reader] diagram rendering failed', error);
    },
  );
}

function showEmptyState(): void {
  activeDocumentId = null;
  documentPanel.hidden = true;
  dropzone.hidden = false;
  previewHost.replaceChildren();
  documentName.textContent = '';
  documentSize.textContent = '';
  document.title = 'Markdown Reader';
  outlineEntries = [];
  activeOutlineId = null;
  renderOutline([]);
  renderDocumentList();
  setStatus('');
}

function activateDocument(id: number): void {
  const doc = documents.find((entry) => entry.id === id);
  if (doc === undefined) {
    return;
  }
  activeDocumentId = id;
  renderDocumentList();
  renderDocument(doc);
  setStatus('');
}

function removeDocument(id: number): void {
  const index = documents.findIndex((entry) => entry.id === id);
  if (index === -1) {
    return;
  }

  const wasActive = activeDocumentId === id;
  documents.splice(index, 1);

  if (wasActive) {
    const next = documents[index] ?? documents[index - 1] ?? null;
    activeDocumentId = next?.id ?? null;
  }

  renderDocumentList();
  if (activeDocumentId === null) {
    showEmptyState();
    return;
  }
  const active = documents.find((entry) => entry.id === activeDocumentId);
  if (active !== undefined) {
    renderDocument(active);
  }
}

async function handleFile(file: File): Promise<void> {
  const validation = validateMarkdownFile(file, MAX_FILE_BYTES);
  if (!validation.ok) {
    setStatus(validation.message, 'error');
    return;
  }

  setBusy(true);
  setStatus('Reading file…', 'info');
  try {
    const text = await file.text();
    if (text.trim() === '') {
      setStatus(`"${file.name}" contains only whitespace.`, 'error');
      return;
    }

    const existing = documents.find(
      (doc) => doc.name === file.name && doc.size === file.size,
    );
    if (existing !== undefined) {
      existing.text = text;
      activeDocumentId = existing.id;
    } else {
      const doc: OpenDocument = {
        id: nextDocumentId,
        name: file.name,
        size: file.size,
        text,
      };
      nextDocumentId += 1;
      documents.push(doc);
      activeDocumentId = doc.id;
    }

    renderDocumentList();
    const active = documents.find((doc) => doc.id === activeDocumentId);
    if (active !== undefined) {
      renderDocument(active);
    }
    setStatus(`Opened "${file.name}".`, 'success');
  } catch (error) {
    setStatus(
      `Could not read "${file.name}": ${
        error instanceof Error ? error.message : 'unknown error'
      }`,
      'error',
    );
  } finally {
    setBusy(false);
  }
}

function wireFilePicker(): void {
  const openPicker = (): void => fileInput.click();

  dropzone.addEventListener('click', openPicker);
  dropzone.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      openPicker();
    }
  });
  byId<HTMLButtonElement>('open-file').addEventListener('click', openPicker);
  byId<HTMLButtonElement>('new-document').addEventListener('click', openPicker);

  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (file !== undefined) {
      void handleFile(file);
    }
  });
}

function wireWindowDrop(): void {
  window.addEventListener('dragenter', (event) => {
    event.preventDefault();
    dropzone.classList.add('is-dragover');
  });
  window.addEventListener('dragover', (event) => {
    event.preventDefault();
    if (event.dataTransfer !== null) {
      event.dataTransfer.dropEffect = 'copy';
    }
  });
  window.addEventListener('dragleave', (event) => {
    if (event.relatedTarget === null) {
      dropzone.classList.remove('is-dragover');
    }
  });
  window.addEventListener('drop', (event) => {
    event.preventDefault();
    dropzone.classList.remove('is-dragover');
    const files = event.dataTransfer?.files;
    if (files === undefined || files.length === 0) {
      return;
    }
    if (files.length > 1) {
      setStatus('Drop one Markdown file at a time.', 'error');
      return;
    }
    const file = files[0];
    if (file !== undefined) {
      void handleFile(file);
    }
  });
}

function wireOutlineScroll(): void {
  window.addEventListener(
    'scroll',
    () => {
      if (scrollFrame !== 0) {
        return;
      }
      scrollFrame = window.requestAnimationFrame(() => {
        scrollFrame = 0;
        updateActiveOutline();
      });
    },
    { passive: true },
  );
}

async function init(): Promise<void> {
  wireFilePicker();
  wireWindowDrop();
  wireOutlineScroll();

  byId<HTMLButtonElement>('open-options').addEventListener('click', () => {
    void chrome.runtime.openOptionsPage().catch((error: unknown) => {
      setStatus(
        `Could not open settings: ${
          error instanceof Error ? error.message : 'unknown error'
        }`,
        'error',
      );
    });
  });
  openExtensionSettings.addEventListener('click', () => {
    void openExtensionDetails();
  });

  try {
    const status = await loadStatus();
    applyStatus(status);
  } catch (error) {
    setStatus(
      `Could not read extension status: ${
        error instanceof Error ? error.message : 'unknown error'
      }`,
      'error',
    );
  }

  renderDocumentList();
  renderOutline([]);

  if (new URLSearchParams(window.location.search).get('welcome') === '1') {
    setStatus(
      'Welcome! Drop a Markdown file anywhere on this page, or use “Open document”.',
      'info',
    );
  }
}

void init().catch((error: unknown) => {
  console.error('[markdown-reader] viewer init failed', error);
  setStatus(
    `Markdown Reader could not start: ${
      error instanceof Error ? error.message : 'unknown error'
    }`,
    'error',
  );
});
