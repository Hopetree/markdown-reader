import './popup.css';
import { APP_NAME } from '../shared/constants';
import { isFileSchemeAccessAllowed } from '../shared/file-access';
import { sendExtensionMessage } from '../shared/messages';
import { readSettings } from '../shared/settings';
import { settingsStorage } from '../shared/storage-area';
import type { StatusPayload } from '../shared/types';

function byId<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (element === null) {
    throw new Error(`缺少元素 #${id}`);
  }
  return element as T;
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
    setMessage(`请打开 ${url} 并启用“允许访问文件网址”。`, 'error');
  }
}

async function openViewer(): Promise<void> {
  const result = await sendExtensionMessage({ type: 'OPEN_VIEWER' });
  if (result.ok && result.data.tabId !== null) {
    window.close();
    return;
  }
  try {
    await chrome.tabs.create({ url: chrome.runtime.getURL('viewer.html') });
    window.close();
  } catch (error) {
    setMessage(
      `无法打开阅读器：${
        error instanceof Error ? error.message : result.ok ? '标签页未创建' : result.error
      }`,
      'error',
    );
  }
}

async function init(): Promise<void> {
  byId<HTMLButtonElement>('open-viewer').addEventListener('click', () => {
    void openViewer();
  });
  byId<HTMLButtonElement>('open-options').addEventListener('click', () => {
    void chrome.runtime.openOptionsPage().catch((error: unknown) => {
      setMessage(
        `无法打开设置：${
          error instanceof Error ? error.message : '未知错误'
        }`,
        'error',
      );
    });
  });
  enableFileAccess.addEventListener('click', () => {
    void openExtensionDetails();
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
    fileAccessLine.textContent = '文件网址访问：未知';
    fileAccessLine.className = 'status-line status-line--warn';
    enableFileAccess.hidden = false;
    setMessage(
      `无法读取状态：${
        error instanceof Error ? error.message : '未知错误'
      }`,
      'error',
    );
  }
}

void init().catch((error: unknown) => {
  console.error('[markdown-reader] popup init failed', error);
  setMessage(`${APP_NAME} 无法启动。`, 'error');
});
