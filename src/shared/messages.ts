import { z } from 'zod';
import { MESSAGE_TIMEOUT_MS } from './constants';
import { SettingsPatchSchema } from './settings';
import type { MessageResponseData } from './types';

/**
 * The complete cross-context protocol. Every message is a strict discriminated
 * union member: unknown keys and unknown types are rejected before routing.
 */
export const ExtensionMessageSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('GET_STATUS') }).strict(),
  z
    .object({
      type: z.literal('SET_SETTINGS'),
      patch: SettingsPatchSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal('OPEN_VIEWER'),
      welcome: z.boolean().optional(),
    })
    .strict(),
]);

export type ExtensionMessage = z.infer<typeof ExtensionMessageSchema>;
export type MessageType = ExtensionMessage['type'];

export type MessageResponse =
  | { ok: true; data: unknown }
  | { ok: false; error: string };

export type ParseMessageResult =
  | { ok: true; message: ExtensionMessage }
  | { ok: false; error: string };

export function parseExtensionMessage(raw: unknown): ParseMessageResult {
  const parsed = ExtensionMessageSchema.safeParse(raw);
  if (parsed.success) {
    return { ok: true, message: parsed.data };
  }
  // Keep schema paths and field names in the console only: they are internal
  // identifiers, not user-facing copy.
  console.error('[markdown-reader] invalid extension message', parsed.error.issues);
  return { ok: false, error: '扩展消息无效（字段格式不正确），请重试。' };
}

export function isMessageResponse(value: unknown): value is MessageResponse {
  if (value === null || typeof value !== 'object') {
    return false;
  }
  const record = value as Record<string, unknown>;
  if (record.ok === true) {
    return 'data' in record;
  }
  if (record.ok === false) {
    return typeof record.error === 'string';
  }
  return false;
}

export type RequestResult<T> = { ok: true; data: T } | { ok: false; error: string };

/**
 * Sends a message to the background service worker with a hard timeout.
 * Resolves with a typed result instead of throwing, so UI callers never need
 * an unhandled rejection path.
 */
export async function sendExtensionMessage<T extends MessageType>(
  message: Extract<ExtensionMessage, { type: T }>,
  timeoutMs: number = MESSAGE_TIMEOUT_MS,
): Promise<RequestResult<MessageResponseData[T]>> {
  return await new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve({
          ok: false,
          error: '扩展后台服务响应超时，请重试。',
        });
      }
    }, timeoutMs);

    const finish = (result: RequestResult<MessageResponseData[T]>): void => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timer);
      resolve(result);
    };

    try {
      chrome.runtime.sendMessage(message, (response: unknown) => {
        const runtimeError = chrome.runtime.lastError;
        if (runtimeError) {
          console.error('[markdown-reader] runtime message failed', runtimeError);
          finish({ ok: false, error: '扩展后台服务不可用，请重试。' });
          return;
        }
        if (!isMessageResponse(response)) {
          finish({ ok: false, error: '扩展返回了无效响应，请重试。' });
          return;
        }
        if (response.ok) {
          finish({ ok: true, data: response.data as MessageResponseData[T] });
        } else {
          finish({ ok: false, error: response.error });
        }
      });
    } catch (error) {
      console.error('[markdown-reader] could not send runtime message', error);
      finish({
        ok: false,
        error: '无法向扩展后台发送消息，请重试。',
      });
    }
  });
}
