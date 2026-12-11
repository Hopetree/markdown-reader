import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  applySettingsPatch,
  normalizeSettings,
  readSettings,
  writeSettings,
  type StorageAreaLike,
} from '../src/shared/settings';
import { SETTINGS_STORAGE_KEY } from '../src/shared/constants';

class MemoryStorage implements StorageAreaLike {
  data: Record<string, unknown> = {};
  failGet = false;
  failSet = false;
  setCalls = 0;

  async get(_key: string): Promise<Record<string, unknown>> {
    if (this.failGet) {
      throw new Error('storage unavailable');
    }
    return { ...this.data };
  }

  async set(items: Record<string, unknown>): Promise<void> {
    this.setCalls += 1;
    if (this.failSet) {
      throw new Error('quota exceeded');
    }
    this.data = { ...this.data, ...items };
  }
}

describe('normalizeSettings', () => {
  it('returns defaults for missing or non-object data', () => {
    expect(normalizeSettings(undefined)).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings('nope')).toEqual(DEFAULT_SETTINGS);
  });

  it('keeps valid booleans and fills missing fields', () => {
    expect(normalizeSettings({ mermaidEnabled: false })).toEqual({
      ...DEFAULT_SETTINGS,
      mermaidEnabled: false,
    });
  });

  it('drops invalid field types and unknown keys', () => {
    expect(
      normalizeSettings({ mermaidEnabled: 'no', highlightEnabled: 0, extra: true }),
    ).toEqual(DEFAULT_SETTINGS);
  });

  it('always stamps the current schema version', () => {
    expect(normalizeSettings({ schemaVersion: 99, mermaidEnabled: false }).schemaVersion).toBe(
      DEFAULT_SETTINGS.schemaVersion,
    );
  });
});

describe('applySettingsPatch', () => {
  it('merges only provided fields without mutating the input', () => {
    const current = { ...DEFAULT_SETTINGS };
    const next = applySettingsPatch(current, { mermaidEnabled: false });
    expect(next.mermaidEnabled).toBe(false);
    expect(next.highlightEnabled).toBe(true);
    expect(current.mermaidEnabled).toBe(true);
  });
});

describe('readSettings', () => {
  it('reports stored=false when the key is absent', async () => {
    const result = await readSettings(new MemoryStorage());
    expect(result.stored).toBe(false);
    expect(result.error).toBeNull();
    expect(result.settings).toEqual(DEFAULT_SETTINGS);
  });

  it('normalizes a stored record', async () => {
    const storage = new MemoryStorage();
    storage.data[SETTINGS_STORAGE_KEY] = { mermaidEnabled: false, junk: 1 };
    const result = await readSettings(storage);
    expect(result.stored).toBe(true);
    expect(result.settings.mermaidEnabled).toBe(false);
    expect(result.settings.highlightEnabled).toBe(true);
  });

  it('falls back to defaults and reports storage failures', async () => {
    const storage = new MemoryStorage();
    storage.failGet = true;
    const result = await readSettings(storage);
    expect(result.error).toBe('无法读取设置，已使用默认值；可刷新页面重试。');
    expect(result.error).not.toContain('storage unavailable');
    expect(result.settings).toEqual(DEFAULT_SETTINGS);
  });
});

describe('writeSettings', () => {
  it('rejects invalid patches without touching storage', async () => {
    const storage = new MemoryStorage();
    const result = await writeSettings(storage, { mermaidEnabled: 'yes' });
    expect(result.error).toBe('设置参数无效，请重试。');
    expect(storage.setCalls).toBe(0);
  });

  it('merges and persists a valid patch', async () => {
    const storage = new MemoryStorage();
    storage.data[SETTINGS_STORAGE_KEY] = { ...DEFAULT_SETTINGS };
    const result = await writeSettings(storage, { highlightEnabled: false });
    expect(result.error).toBeNull();
    expect(result.settings.highlightEnabled).toBe(false);
    expect(storage.data[SETTINGS_STORAGE_KEY]).toEqual(result.settings);
  });

  it('returns an error and keeps previous values when the write fails', async () => {
    const storage = new MemoryStorage();
    storage.data[SETTINGS_STORAGE_KEY] = { ...DEFAULT_SETTINGS };
    storage.failSet = true;
    const result = await writeSettings(storage, { mermaidEnabled: false });
    expect(result.error).toBe('无法保存设置，请重试。');
    expect(result.error).not.toContain('quota exceeded');
    expect(result.settings.mermaidEnabled).toBe(true);
  });

  it('does not write when the read fails', async () => {
    const storage = new MemoryStorage();
    storage.failGet = true;
    const result = await writeSettings(storage, { mermaidEnabled: false });
    expect(result.error).toBe('无法读取设置，已使用默认值；可刷新页面重试。');
    expect(storage.setCalls).toBe(0);
  });
});
