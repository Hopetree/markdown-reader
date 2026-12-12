import '../renderer/markdown.css';
import 'highlight.js/styles/github.css';
import './viewer.css';
import { APP_NAME, MAX_FILE_BYTES } from '../shared/constants';
import { isFileSchemeAccessAllowed } from '../shared/file-access';
import { formatBytes, planMarkdownFiles } from '../shared/file';
import { sendExtensionMessage } from '../shared/messages';
import { readSettings } from '../shared/settings';
import { lookupElement, showBootError } from '../shared/dom';
import { guardAsync, runGuarded } from '../shared/async';
import { settingsStorage } from '../shared/storage-area';
import type { StatusPayload } from '../shared/types';
import { renderMarkdown } from '../renderer/markdown';
import { renderMermaidDiagrams } from '../renderer/mermaid';
import { collectOutline, type OutlineEntry } from './outline';

const missingElements: string[] = [];

function byId<T extends HTMLElement>(id: string): T {
  return lookupElement<T>(id, missingElements);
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
const previewHost = byId<HTMLElement>('preview');
const documentList = byId<HTMLUListElement>('document-list');
const documentsEmpty = byId<HTMLElement>('documents-empty');
const documentCount = byId<HTMLElement>('document-count');
const outlineNav = byId<HTMLElement>('outline');
const outlineEmpty = byId<HTMLElement>('outline-empty');
const statusLine = byId<HTMLElement>('status');
const accessHint = byId<HTMLElement>('access-hint');
const accessBadge = byId<HTMLElement>('access-badge');
const versionLabel = byId<HTMLElement>('version');
const openExtensionSettings = byId<HTMLButtonElement>('open-extension-settings');

// Show the manifest version immediately, even if the status request fails.
versionLabel.textContent = `v${chrome.runtime.getManifest().version}`;

const documents: OpenDocument[] = [];
let activeDocumentId: number | null = null;
let nextDocumentId = 1;
let outlineEntries: OutlineEntry[] = [];
let activeOutlineId: string | null = null;
let outlineLockUntil = 0;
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
      '请启用“允许访问文件网址”，然后重新加载扩展并重试。',
      'info',
    );
  } catch {
    console.error('[markdown-reader] could not open extension details', url);
    setStatus('无法打开扩展详情页，请重试，或手动打开扩展管理页并启用文件网址访问。', 'error');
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
  versionLabel.textContent = `v${status.version}`;
  accessHint.hidden = status.fileAccess;
  accessBadge.hidden = false;
  accessBadge.textContent = status.fileAccess ? '文件访问：开' : '文件访问：关';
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
  if (Date.now() < outlineLockUntil) {
    return;
  }
  if (outlineEntries.length === 0) {
    return;
  }

  const threshold = 160;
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
      ? '打开文档后即可查看提纲。'
      : '本文档没有标题。';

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
        const startY = window.scrollY;
        outlineLockUntil = Date.now() + 900;
        heading.scrollIntoView({ behavior: 'smooth', block: 'start' });
        setActiveOutline(entry.id);
        // Headless Chromium (and some reduced-motion environments) may not
        // animate smooth scrolling. Fall back to an instant jump so the
        // outline always navigates.
        window.setTimeout(() => {
          if (Math.abs(window.scrollY - startY) < 2) {
            const root = document.documentElement;
            const previousBehavior = root.style.scrollBehavior;
            root.style.scrollBehavior = 'auto';
            heading.scrollIntoView({ block: 'start' });
            root.style.scrollBehavior = previousBehavior;
          }
        }, 350);
        window.setTimeout(() => {
          outlineLockUntil = 0;
          updateActiveOutline();
        }, 900);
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
    remove.title = `关闭 ${doc.name}`;
    remove.setAttribute('aria-label', `关闭 ${doc.name}`);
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

  documentPanel.hidden = false;
  dropzone.hidden = true;
  document.title = `${doc.name} — ${APP_NAME}`;
  window.scrollTo({ top: 0, behavior: 'auto' });

  outlineEntries = collectOutline(article);
  activeOutlineId = null;
  renderOutline(outlineEntries);
  requestAnimationFrame(updateActiveOutline);

  void renderMermaidDiagrams(article, rendered.diagrams, settings.mermaidEnabled).catch(
    (error: unknown) => {
      console.error('[markdown-reader] diagram rendering failed', error);
      setStatus('图表渲染失败，请刷新页面后重试。', 'error');
    },
  );
}

function showEmptyState(): void {
  activeDocumentId = null;
  documentPanel.hidden = true;
  dropzone.hidden = false;
  previewHost.replaceChildren();
  document.title = APP_NAME;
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
  try {
    renderDocument(doc);
    setStatus('');
  } catch (error) {
    console.error('[markdown-reader] document rendering failed', error);
    setStatus('无法显示该文档，请刷新页面后重试。', 'error');
  }
}

function removeDocument(id: number): void {
  runGuarded(
    () => {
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
    },
    (error) => {
      console.error('[markdown-reader] document removal failed', error);
      setStatus('无法显示该文档，请刷新页面后重试。', 'error');
    },
  );
}

async function handleFiles(files: readonly File[]): Promise<void> {
  if (files.length === 0) {
    return;
  }

  const plan = planMarkdownFiles(files, MAX_FILE_BYTES);
  const failures = plan.rejected.map(({ validation }) => validation.message);
  if (plan.accepted.length === 0) {
    setStatus(failures[0] ?? '没有可打开的 .md 文件，请重试。', 'error');
    return;
  }

  setBusy(true);
  setStatus('正在读取文件…', 'info');
  try {
    const openedNames: string[] = [];
    const uiFailures: string[] = [];
    let firstOpenedId: number | null = null;

    for (const file of plan.accepted) {
      try {
        const text = await file.text();
        if (text.trim() === '') {
          failures.push(`“${file.name}”只有空白内容，已跳过。`);
          continue;
        }

        const existing = documents.find(
          (doc) => doc.name === file.name && doc.size === file.size,
        );
        if (existing !== undefined) {
          existing.text = text;
          openedNames.push(existing.name);
          if (firstOpenedId === null) {
            firstOpenedId = existing.id;
          }
        } else {
          const doc: OpenDocument = {
            id: nextDocumentId,
            name: file.name,
            size: file.size,
            text,
          };
          nextDocumentId += 1;
          documents.push(doc);
          openedNames.push(doc.name);
          if (firstOpenedId === null) {
            firstOpenedId = doc.id;
          }
        }
      } catch (error) {
        console.error('[markdown-reader] could not read file', error);
        failures.push(`无法读取“${file.name}”，已跳过。`);
      }
    }

    if (openedNames.length === 0) {
      if (activeDocumentId === null) {
        showEmptyState();
      }
      setStatus(failures[0] ?? '没有可打开的 .md 文件，请重试。', 'error');
      return;
    }

    activeDocumentId = firstOpenedId;
    try {
      renderDocumentList();
    } catch (error) {
      console.error('[markdown-reader] document list rendering failed', error);
      uiFailures.push('无法更新文档列表，请刷新页面后重试。');
    }

    const active = documents.find((doc) => doc.id === activeDocumentId);
    if (active !== undefined) {
      try {
        renderDocument(active);
      } catch (error) {
        console.error('[markdown-reader] document rendering failed', error);
        uiFailures.push('无法显示打开的文档，请刷新页面后重试。');
      }
    }

    if (failures.length > 0) {
      setStatus(
        `已打开 ${openedNames.length} 个文档；另有 ${failures.length} 个文件未打开。${failures[0]}`,
        'error',
      );
    } else if (uiFailures.length > 0) {
      setStatus(`已打开 ${openedNames.length} 个文档，但${uiFailures[0]}`, 'error');
    } else {
      setStatus(
        openedNames.length === 1
          ? `已打开“${openedNames[0]}”。`
          : `已打开 ${openedNames.length} 个文档。`,
        'success',
      );
    }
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

  fileInput.addEventListener('change', () => {
    const files = Array.from(fileInput.files ?? []);
    fileInput.value = '';
    if (files.length > 0) {
      guardAsync(handleFiles(files), (error: unknown) => {
        console.error('[markdown-reader] open files failed', error);
        setStatus('无法打开文件，请重试。', 'error');
      });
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
    const dropped = Array.from(files);
    if (dropped.length > 0) {
      guardAsync(handleFiles(dropped), (error: unknown) => {
        console.error('[markdown-reader] open files failed', error);
        setStatus('无法打开文件，请重试。', 'error');
      });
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
      console.error('[markdown-reader] could not open options', error);
      setStatus('无法打开设置，请重试。', 'error');
    });
  });
  openExtensionSettings.addEventListener('click', () => {
    guardAsync(openExtensionDetails(), (error: unknown) => {
      console.error('[markdown-reader] open extension details failed', error);
      setStatus('无法打开扩展详情页，请重试，或手动打开扩展管理页并启用文件网址访问。', 'error');
    });
  });

  // Show the version even if the background status request fails.
  versionLabel.textContent = `v${chrome.runtime.getManifest().version}`;

  try {
    const status = await loadStatus();
    applyStatus(status);
  } catch (error) {
    console.error('[markdown-reader] could not load status', error);
    setStatus('无法读取扩展状态，请刷新页面重试。', 'error');
  }

  renderDocumentList();
  renderOutline([]);

  if (new URLSearchParams(window.location.search).get('welcome') === '1') {
    setStatus(
      '欢迎！把 Markdown 文件拖到本页任意位置，或点击“打开文档”。',
      'info',
    );
  }
}

if (missingElements.length > 0) {
  showBootError(missingElements);
} else {
  void init().catch((error: unknown) => {
    console.error('[markdown-reader] viewer init failed', error);
    setStatus('Markdown Reader 无法启动，请刷新页面重试。', 'error');
  });
}
