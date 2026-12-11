import './popup.css';
import { APP_NAME } from '../shared/constants';
import { isFileSchemeAccessAllowed } from '../shared/file-access';
import { sendExtensionMessage } from '../shared/messages';
import { readSettings } from '../shared/settings';
import { lookupElement, showBootError } from '../shared/dom';
import { guardAsync } from '../shared/async';
import { settingsStorage } from '../shared/storage-area';
import type { StatusPayload } from '../shared/types';

const missingElements: string[] = [];

function byId<T extends HTMLElement>(id: string): T {
  return lookupElement<T>(id, missingElements);
}

const version = byId<HTMLElement>('version');
const fileAccessLine = byId<HTMLElement>('file-access');
const message = byId<HTMLElement>('message');
const enableFileAccess = byId<HTMLButtonElement>('enable-file-access');

function setMessage(text: string, kind: 'info' | 'error' = 'info'): void {
  message.textContent = text;
  message.className = kind === 'error' ? 'message message--error' : 'message';
}

async function getStatus(): Promise<StatusPayload> {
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

async function openExtensionDetails(): Promise<void> {
  const url = `chrome://extensions/?id=${chrome.runtime.id}`;
  try {
    await chrome.tabs.create({ url });
    window.close();
  } catch {
    console.error('[markdown-reader] could not open extension details', url);
    setMessage('无法打开扩展详情页，请重试，或手动打开扩展管理页并启用文件网址访问。', 'error');
  }
}

async function openViewer(): Promise<void> {
  try {
    const result = await sendExtensionMessage({ type: 'OPEN_VIEWER' });
    if (result.ok && result.data.tabId !== null) {
      window.close();
      return;
    }
    await chrome.tabs.create({ url: chrome.runtime.getURL('viewer.html') });
    window.close();
  } catch (error) {
    console.error('[markdown-reader] could not open viewer', error);
    setMessage('无法打开阅读器，请重试。', 'error');
  }
}

async function init(): Promise<void> {
  byId<HTMLButtonElement>('open-viewer').addEventListener('click', () => {
    guardAsync(openViewer(), (error: unknown) => {
      console.error('[markdown-reader] open viewer failed', error);
      setMessage('无法打开阅读器，请重试。', 'error');
    });
  });
  byId<HTMLButtonElement>('open-options').addEventListener('click', () => {
    void chrome.runtime.openOptionsPage().catch((error: unknown) => {
      console.error('[markdown-reader] could not open options', error);
      setMessage('无法打开设置，请重试。', 'error');
    });
  });
  enableFileAccess.addEventListener('click', () => {
    guardAsync(openExtensionDetails(), (error: unknown) => {
      console.error('[markdown-reader] open extension details failed', error);
      setMessage('无法打开扩展详情页，请重试，或手动打开扩展管理页并启用文件网址访问。', 'error');
    });
  });

  try {
    const status = await getStatus();
    version.textContent = `v${status.version}`;
    fileAccessLine.textContent = status.fileAccess
      ? '文件网址访问：已开启'
      : '文件网址访问：已关闭';
    fileAccessLine.className = status.fileAccess
      ? 'status-line status-line--ok'
      : 'status-line status-line--warn';
    enableFileAccess.hidden = status.fileAccess;
    if (status.settingsError !== null) {
      setMessage(status.settingsError, 'error');
    }
  } catch (error) {
    console.error('[markdown-reader] popup status load failed', error);
    fileAccessLine.textContent = '文件网址访问：未知';
    fileAccessLine.className = 'status-line status-line--warn';
    enableFileAccess.hidden = false;
    setMessage('无法读取扩展状态，请重试。', 'error');
  }
}

if (missingElements.length > 0) {
  showBootError(missingElements);
} else {
  void init().catch((error: unknown) => {
    console.error('[markdown-reader] popup init failed', error);
    setMessage(`${APP_NAME} 无法启动，请重新加载扩展。`, 'error');
  });
}
