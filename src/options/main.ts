import './options.css';
import { isFileSchemeAccessAllowed } from '../shared/file-access';
import { sendExtensionMessage } from '../shared/messages';
import {
  DEFAULT_SETTINGS,
  readSettings,
  writeSettings,
  type Settings,
  type SettingsPatch,
} from '../shared/settings';
import { settingsStorage } from '../shared/storage-area';
import { lookupElement, showBootError } from '../shared/dom';
import { guardAsync } from '../shared/async';
import type { StatusPayload } from '../shared/types';

const missingElements: string[] = [];

function byId<T extends HTMLElement>(id: string): T {
  return lookupElement<T>(id, missingElements);
}

const version = byId<HTMLElement>('version');
const accessStatus = byId<HTMLElement>('access-status');
const mermaidToggle = byId<HTMLInputElement>('mermaid-enabled');
const highlightToggle = byId<HTMLInputElement>('highlight-enabled');
const resetButton = byId<HTMLButtonElement>('reset-settings');
const saveMessage = byId<HTMLElement>('save-message');

let current: Settings = { ...DEFAULT_SETTINGS };

function syncControls(settings: Settings): void {
  current = settings;
  mermaidToggle.checked = settings.mermaidEnabled;
  highlightToggle.checked = settings.highlightEnabled;
}

function setSaveMessage(text: string, kind: 'info' | 'error' | 'success' = 'info'): void {
  saveMessage.textContent = text;
  saveMessage.className = kind === 'info' ? 'save-message' : `save-message save-message--${kind}`;
}

function setBusy(busy: boolean): void {
  mermaidToggle.disabled = busy;
  highlightToggle.disabled = busy;
  resetButton.disabled = busy;
}

function renderAccess(allowed: boolean): void {
  accessStatus.textContent = allowed ? '文件网址访问：已开启' : '文件网址访问：已关闭';
  accessStatus.className = allowed ? 'status-line status-line--ok' : 'status-line status-line--warn';
}

function renderStatus(status: StatusPayload): void {
  version.textContent = `v${status.version}`;
  renderAccess(status.fileAccess);
  syncControls(status.settings);
  if (status.settingsError !== null) {
    setSaveMessage(status.settingsError, 'error');
  }
}

async function loadStatus(): Promise<StatusPayload> {
  const result = await sendExtensionMessage({ type: 'GET_STATUS' });
  if (result.ok) {
    return result.data;
  }

  const local = await readSettings(settingsStorage);
  return {
    version: chrome.runtime.getManifest().version,
    fileAccess: await isFileSchemeAccessAllowed(),
    settings: local.settings,
    settingsError: local.error ?? result.error,
  };
}

async function persist(patch: SettingsPatch, onFailure: () => void): Promise<void> {
  try {
    setBusy(true);
    setSaveMessage('正在保存…', 'info');

    const result = await sendExtensionMessage({ type: 'SET_SETTINGS', patch });
    let next: Settings | null = result.ok ? result.data.settings : null;
    let error: string | null = result.ok ? null : result.error;

    // If the service worker is unavailable, the options page can write directly.
    if (!result.ok) {
      const local = await writeSettings(settingsStorage, patch);
      if (local.error === null) {
        next = local.settings;
        error = null;
      } else {
        error = local.error;
      }
    }

    if (next !== null) {
      syncControls(next);
      setSaveMessage('已保存。', 'success');
    } else {
      onFailure();
      setSaveMessage(error ?? '无法保存设置，请重试。', 'error');
    }
  } catch (error) {
    console.error('[markdown-reader] save settings failed', error);
    onFailure();
    setSaveMessage('无法保存设置，请重试。', 'error');
  } finally {
    setBusy(false);
  }
}

function saveSafely(patch: SettingsPatch, onFailure: () => void): void {
  guardAsync(persist(patch, onFailure), (error: unknown) => {
    console.error('[markdown-reader] save settings rejected', error);
    onFailure();
    setSaveMessage('无法保存设置，请重试。', 'error');
  });
}

async function openExtensionDetails(): Promise<void> {
  const url = `chrome://extensions/?id=${chrome.runtime.id}`;
  try {
    await chrome.tabs.create({ url });
    setSaveMessage(
      '请启用“允许访问文件网址”，然后重新加载扩展。',
      'info',
    );
  } catch {
    console.error('[markdown-reader] could not open extension details', url);
    setSaveMessage('无法打开扩展详情页，请重试，或手动打开扩展管理页并启用文件网址访问。', 'error');
  }
}

function init(): void {
  byId<HTMLButtonElement>('open-extension-settings').addEventListener('click', () => {
    guardAsync(openExtensionDetails(), (error: unknown) => {
      console.error('[markdown-reader] open extension details failed', error);
      setSaveMessage('无法打开扩展详情页，请重试，或手动打开扩展管理页并启用文件网址访问。', 'error');
    });
  });

  mermaidToggle.addEventListener('change', () => {
    const next = mermaidToggle.checked;
    saveSafely({ mermaidEnabled: next }, () => {
      mermaidToggle.checked = !next;
    });
  });

  highlightToggle.addEventListener('change', () => {
    const next = highlightToggle.checked;
    saveSafely({ highlightEnabled: next }, () => {
      highlightToggle.checked = !next;
    });
  });

  resetButton.addEventListener('click', () => {
    const previous = { ...current };
    saveSafely(
      { mermaidEnabled: true, highlightEnabled: true },
      () => {
        syncControls(previous);
      },
    );
  });

  void (async () => {
    try {
      renderStatus(await loadStatus());
    } catch (error) {
      console.error('[markdown-reader] options status load failed', error);
      renderAccess(false);
      setSaveMessage('无法加载设置，请刷新页面重试。', 'error');
    }
  })();
}

if (missingElements.length > 0) {
  showBootError(missingElements);
} else {
  try {
    init();
  } catch (error) {
    console.error('[markdown-reader] options init failed', error);
    setSaveMessage('设置页启动失败，请刷新页面重试。', 'error');
  }
}
