import { VIEWER_PAGE } from '../shared/constants';
import { isFileSchemeAccessAllowed } from '../shared/file-access';
import { createMessageHandler } from '../shared/message-handler';
import { DEFAULT_SETTINGS, readSettings, writeSettings } from '../shared/settings';
import { settingsStorage } from '../shared/storage-area';
import type { StatusPayload } from '../shared/types';

/**
 * First run / update path. Missing settings are seeded; an unreadable storage
 * area is logged and left alone so the next read can still use defaults.
 */
async function ensureDefaultSettings(): Promise<void> {
  const current = await readSettings(settingsStorage);
  if (current.error !== null) {
    console.warn('[markdown-reader]', current.error);
    return;
  }
  if (current.stored) {
    return;
  }
  const result = await writeSettings(settingsStorage, {
    mermaidEnabled: DEFAULT_SETTINGS.mermaidEnabled,
    highlightEnabled: DEFAULT_SETTINGS.highlightEnabled,
  });
  if (result.error !== null) {
    console.warn('[markdown-reader]', result.error);
  }
}

async function openViewer(welcome: boolean): Promise<number | null> {
  try {
    const url = chrome.runtime.getURL(`${VIEWER_PAGE}${welcome ? '?welcome=1' : ''}`);
    const tab = await chrome.tabs.create({ url, active: true });
    return tab.id ?? null;
  } catch (error) {
    console.warn('[markdown-reader] could not open the viewer tab', error);
    return null;
  }
}

async function getStatus(): Promise<StatusPayload> {
  const [settingsResult, fileAccess] = await Promise.all([
    readSettings(settingsStorage),
    isFileSchemeAccessAllowed(),
  ]);

  return {
    version: chrome.runtime.getManifest().version,
    fileAccess,
    settings: settingsResult.settings,
    settingsError: settingsResult.error,
  };
}

const handleMessage = createMessageHandler({
  getStatus,
  setSettings: (patch) => writeSettings(settingsStorage, patch),
  openViewer,
});

/**
 * Service worker entry point. Nothing here relies on the worker staying alive:
 * every listener is stateless and rebuilds what it needs from chrome.storage.
 */
chrome.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
  void handleMessage(message)
    .then(sendResponse, (error: unknown) => {
      console.error('[markdown-reader] message dispatch failed', error);
      sendResponse({
        ok: false,
        error: '后台操作失败，请重试。',
      });
    })
    .catch((error: unknown) => {
      // sendResponse can throw when the message channel already closed.
      console.error('[markdown-reader] message response failed', error);
    });
  // Keep the channel open for the async response.
  return true;
});

chrome.runtime.onInstalled.addListener((details) => {
  void (async () => {
    try {
      await ensureDefaultSettings();
      if (details.reason === 'install') {
        await openViewer(true);
      }
    } catch (error) {
      console.error('[markdown-reader] install handling failed', error);
    }
  })();
});

chrome.runtime.onStartup.addListener(() => {
  void ensureDefaultSettings().catch((error: unknown) => {
    console.error('[markdown-reader] startup handling failed', error);
  });
});
