import type { StorageAreaLike } from './settings';

/**
 * Adapter over chrome.storage.local. Kept as a narrow interface so the
 * settings module and its tests do not depend on the Chrome API.
 */
export const settingsStorage: StorageAreaLike = {
  get: (key) => chrome.storage.local.get(key),
  set: (items) => chrome.storage.local.set(items),
};
