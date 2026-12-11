import './popup.css';
import { isFileSchemeAccessAllowed } from '../shared/file-access';
import { sendExtensionMessage } from '../shared/messages';
import { readSettings } from '../shared/settings';
import { settingsStorage } from '../shared/storage-area';
import type { StatusPayload } from '../shared/types';

function byId<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (element === null) {
    throw new Error(`Missing element #${id}`);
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
    setMessage(`Open ${url} and enable “Allow access to file URLs”.`, 'error');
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
      `Could not open the reader: ${
        error instanceof Error ? error.message : result.ok ? 'the tab was not created' : result.error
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
        `Could not open settings: ${
          error instanceof Error ? error.message : 'unknown error'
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
      ? 'File URL access: on'
      : 'File URL access: off';
    fileAccessLine.className = status.fileAccess
      ? 'status-line status-line--ok'
      : 'status-line status-line--warn';
    enableFileAccess.hidden = status.fileAccess;
    if (status.settingsError !== null) {
      setMessage(status.settingsError, 'error');
    }
  } catch (error) {
    fileAccessLine.textContent = 'File URL access: unknown';
    fileAccessLine.className = 'status-line status-line--warn';
    enableFileAccess.hidden = false;
    setMessage(
      `Could not read status: ${
        error instanceof Error ? error.message : 'unknown error'
      }`,
      'error',
    );
  }
}

void init().catch((error: unknown) => {
  console.error('[markdown-reader] popup init failed', error);
  setMessage('Markdown Reader could not start.', 'error');
});
