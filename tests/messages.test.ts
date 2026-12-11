import { describe, expect, it } from 'vitest';
import { parseExtensionMessage } from '../src/shared/messages';

describe('parseExtensionMessage', () => {
  it('accepts GET_STATUS', () => {
    expect(parseExtensionMessage({ type: 'GET_STATUS' })).toEqual({
      ok: true,
      message: { type: 'GET_STATUS' },
    });
  });

  it('accepts SET_SETTINGS with a valid patch', () => {
    const result = parseExtensionMessage({
      type: 'SET_SETTINGS',
      patch: { mermaidEnabled: false },
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.message).toEqual({
        type: 'SET_SETTINGS',
        patch: { mermaidEnabled: false },
      });
    }
  });

  it('accepts OPEN_VIEWER with and without welcome', () => {
    expect(parseExtensionMessage({ type: 'OPEN_VIEWER' }).ok).toBe(true);
    expect(parseExtensionMessage({ type: 'OPEN_VIEWER', welcome: true }).ok).toBe(true);
  });

  it('rejects unknown types', () => {
    const result = parseExtensionMessage({ type: 'EXECUTE_ANYTHING' });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe('扩展消息无效（字段格式不正确），请重试。');
      expect(result.error).not.toContain('unknown shape');
      expect(result.error).not.toContain('type');
      expect(result.error).not.toMatch(/invalid|expected|received/i);
    }
  });

  it('rejects extra keys', () => {
    expect(parseExtensionMessage({ type: 'GET_STATUS', extra: true }).ok).toBe(false);
  });

  it('rejects a malformed patch without exposing schema paths', () => {
    const result = parseExtensionMessage({
      type: 'SET_SETTINGS',
      patch: { mermaidEnabled: 'yes' },
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe('扩展消息无效（字段格式不正确），请重试。');
      expect(result.error).not.toContain('patch');
      expect(result.error).not.toContain('mermaidEnabled');
    }
    expect(parseExtensionMessage({ type: 'SET_SETTINGS', patch: null }).ok).toBe(false);
  });

  it('rejects non-objects', () => {
    for (const value of [null, undefined, 'GET_STATUS', 42, []]) {
      const result = parseExtensionMessage(value);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error).toContain('扩展消息无效');
        expect(result.error).not.toContain('unknown shape');
      }
    }
  });
});
