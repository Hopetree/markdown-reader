import { parseExtensionMessage, type MessageResponse } from './messages';
import type { Settings } from './settings';
import type { StatusPayload } from './types';

export interface MessageHandlerDeps {
  getStatus(): Promise<StatusPayload>;
  setSettings(patch: unknown): Promise<{ settings: Settings; error: string | null }>;
  openViewer(welcome: boolean): Promise<number | null>;
}

/**
 * Pure message router shared by the service worker and unit tests.
 * It validates the raw message first, then dispatches to injected effects.
 * Every failure becomes a typed `{ok:false}` response; it never throws.
 */
export function createMessageHandler(
  deps: MessageHandlerDeps,
): (raw: unknown) => Promise<MessageResponse> {
  return async (raw: unknown): Promise<MessageResponse> => {
    const parsed = parseExtensionMessage(raw);
    if (!parsed.ok) {
      return { ok: false, error: parsed.error };
    }

    try {
      switch (parsed.message.type) {
        case 'GET_STATUS':
          return { ok: true, data: await deps.getStatus() };
        case 'SET_SETTINGS': {
          const result = await deps.setSettings(parsed.message.patch);
          if (result.error !== null) {
            return { ok: false, error: result.error };
          }
          return { ok: true, data: { settings: result.settings } };
        }
        case 'OPEN_VIEWER':
          return {
            ok: true,
            data: { tabId: await deps.openViewer(parsed.message.welcome === true) },
          };
        default:
          return { ok: false, error: '不支持的消息类型，请刷新页面后重试。' };
      }
    } catch (error) {
      console.error('[markdown-reader] message handler failed', error);
      return {
        ok: false,
        error: '后台操作失败，请重试。',
      };
    }
  };
}
