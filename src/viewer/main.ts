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

function byId<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (element === null) {
    throw new Error(`Missing element #${id}`);
  }
  return element as T;
}

const dropzone = byId<HTMLElement>('dropzone');
const fileInput = byId<HTMLInputElement>('file-input');
const documentPanel = byId<HTMLElement>('document-panel');
const documentName = byId<HTMLElement>('document-name');
const documentSize = byId<HTMLElement>('document-size');
const preview = byId<HTMLElement>('preview');
const statusLine = byId<HTMLElement>('status');
const accessHint = byId<HTMLElement>('access-hint');
const accessBadge = byId<HTMLElement>('access-badge');
const openExtensionSettings = byId<HTMLButtonElement>('open-extension-settings');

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

function showDocument(file: File, text: string): void {
  const rendered = renderMarkdown(text, { highlight: settings.highlightEnabled });
  preview.innerHTML = rendered.html;
  documentName.textContent = file.name;
  documentName.title = file.name;
  documentSize.textContent = formatBytes(file.size);
  dropzone.hidden = true;
  documentPanel.hidden = false;
  document.title = `${file.name} — Markdown Reader`;
  setStatus('');
  void renderMermaidDiagrams(
    preview,
    rendered.diagrams,
    settings.mermaidEnabled,
  ).catch((error: unknown) => {
    console.error('[markdown-reader] diagram rendering failed', error);
  });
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
    showDocument(file, text);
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

function closeDocument(): void {
  preview.replaceChildren();
  documentPanel.hidden = true;
  dropzone.hidden = false;
  document.title = 'Markdown Reader';
  setStatus('');
  fileInput.value = '';
}

function wireDropzone(): void {
  dropzone.addEventListener('click', () => fileInput.click());
  dropzone.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      fileInput.click();
    }
  });

  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (file !== undefined) {
      void handleFile(file);
    }
  });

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

async function init(): Promise<void> {
  wireDropzone();
  byId<HTMLButtonElement>('open-file').addEventListener('click', () => fileInput.click());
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
  byId<HTMLButtonElement>('close-document').addEventListener('click', closeDocument);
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

  if (new URLSearchParams(window.location.search).get('welcome') === '1') {
    setStatus('Welcome! Drop a Markdown file anywhere on this page to preview it.', 'info');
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

