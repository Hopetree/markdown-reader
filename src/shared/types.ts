import type { Settings } from './settings';

/** Payload returned by GET_STATUS. */
export interface StatusPayload {
  version: string;
  fileAccess: boolean;
  settings: Settings;
  settingsError: string | null;
}

/** Data returned per message type. */
export interface MessageResponseData {
  GET_STATUS: StatusPayload;
  SET_SETTINGS: { settings: Settings };
  OPEN_VIEWER: { tabId: number | null };
}
