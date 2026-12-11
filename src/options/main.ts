import './options.css';
import { isFileSchemeAccessAllowed } from '../shared/file-access';
import { sendExtensionMessage } from '../shared/messages';
import {
  DEFAULT_SETTINGS,
  errorMessage,
  readSettings,
  writeSettings,
  type Settings,
  type SettingsPatch,
} from '../shared/settings';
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
  accessStatus.textContent = allowed ? 'File URL access: on' : 'File URL access: off';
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
  setBusy(true);
  setSaveMessage('Saving…', 'info');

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

  setBusy(false);

  if (next !== null) {
    syncControls(next);
    setSaveMessage('Saved.', 'success');
  } else {
    onFailure();
    setSaveMessage(error ?? 'Could not save settings.', 'error');
  }
}

async function openExtensionDetails(): Promise<void> {
  const url = `chrome://extensions/?id=${chrome.runtime.id}`;
  try {
    await chrome.tabs.create({ url });
    setSaveMessage(
      'Turn on “Allow access to file URLs”, then reload the extension.',
      'info',
    );
  } catch {
    setSaveMessage(`Open ${url} and enable file URL access.`, 'error');
  }
}

function init(): void {
  byId<HTMLButtonElement>('open-extension-settings').addEventListener('click', () => {
    void openExtensionDetails();
  });

  mermaidToggle.addEventListener('change', () => {
    const next = mermaidToggle.checked;
    void persist({ mermaidEnabled: next }, () => {
      mermaidToggle.checked = !next;
    });
  });

  highlightToggle.addEventListener('change', () => {
    const next = highlightToggle.checked;
    void persist({ highlightEnabled: next }, () => {
      highlightToggle.checked = !next;
    });
  });

  resetButton.addEventListener('click', () => {
    const previous = { ...current };
    void persist(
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
      renderAccess(false);
      setSaveMessage(
        `Could not load settings: ${errorMessage(error)}`,
        'error',
      );
    }
  })();
}

try {
  init();
} catch (error) {
  console.error('[markdown-reader] options init failed', error);
  setSaveMessage(`Options page failed to start: ${errorMessage(error)}`, 'error');
}
