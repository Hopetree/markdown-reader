import { z } from 'zod';
import { SETTINGS_SCHEMA_VERSION, SETTINGS_STORAGE_KEY } from './constants';

/** Persisted user settings. Keep this shape in sync with SETTINGS_SCHEMA_VERSION. */
export interface Settings {
  schemaVersion: typeof SETTINGS_SCHEMA_VERSION;
  mermaidEnabled: boolean;
  highlightEnabled: boolean;
}

export const DEFAULT_SETTINGS: Readonly<Settings> = Object.freeze({
  schemaVersion: SETTINGS_SCHEMA_VERSION,
  mermaidEnabled: true,
  highlightEnabled: true,
});

/** A patch may only touch the user-facing switches. */
export const SettingsPatchSchema = z
  .object({
    mermaidEnabled: z.boolean().optional(),
    highlightEnabled: z.boolean().optional(),
  })
  .strict();

export type SettingsPatch = z.infer<typeof SettingsPatchSchema>;

/**
 * Coerces anything read from storage into a complete Settings record.
 * Unknown keys are dropped and invalid field types fall back to defaults.
 */
export function normalizeSettings(raw: unknown): Settings {
  const record =
    raw !== null && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};

  return {
    schemaVersion: SETTINGS_SCHEMA_VERSION,
    mermaidEnabled:
      typeof record.mermaidEnabled === 'boolean'
        ? record.mermaidEnabled
        : DEFAULT_SETTINGS.mermaidEnabled,
    highlightEnabled:
      typeof record.highlightEnabled === 'boolean'
        ? record.highlightEnabled
        : DEFAULT_SETTINGS.highlightEnabled,
  };
}

/** Applies a validated patch without mutating the input record. */
export function applySettingsPatch(current: Settings, patch: SettingsPatch): Settings {
  return {
    schemaVersion: SETTINGS_SCHEMA_VERSION,
    mermaidEnabled: patch.mermaidEnabled ?? current.mermaidEnabled,
    highlightEnabled: patch.highlightEnabled ?? current.highlightEnabled,
  };
}

/** The small storage surface used here, so unit tests can inject a fake. */
export interface StorageAreaLike {
  get(key: string): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
}

export interface ReadSettingsResult {
  settings: Settings;
  /** Non-null when storage itself failed. Corrupt values are normalized silently. */
  error: string | null;
  /** Whether the key existed in storage. */
  stored: boolean;
}

export interface WriteSettingsResult {
  settings: Settings;
  error: string | null;
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message !== '') {
    return error.message;
  }
  return typeof error === 'string' ? error : 'Unknown error';
}

/** Reads and normalizes settings; never throws. */
export async function readSettings(storage: StorageAreaLike): Promise<ReadSettingsResult> {
  try {
    const bag = await storage.get(SETTINGS_STORAGE_KEY);
    const stored = Object.prototype.hasOwnProperty.call(bag, SETTINGS_STORAGE_KEY);
    return {
      settings: normalizeSettings(bag[SETTINGS_STORAGE_KEY]),
      error: null,
      stored,
    };
  } catch (error) {
    return {
      settings: { ...DEFAULT_SETTINGS },
      error: `Could not read settings: ${errorMessage(error)}`,
      stored: false,
    };
  }
}

/**
 * Validates a patch, reads the current record, merges and writes it back.
 * Never throws; storage failures are returned as an error string.
 */
export async function writeSettings(
  storage: StorageAreaLike,
  patch: unknown,
): Promise<WriteSettingsResult> {
  const parsed = SettingsPatchSchema.safeParse(patch);
  if (!parsed.success) {
    return {
      settings: { ...DEFAULT_SETTINGS },
      error: 'Invalid settings patch.',
    };
  }

  const current = await readSettings(storage);
  if (current.error !== null) {
    return { settings: current.settings, error: current.error };
  }

  const next = applySettingsPatch(current.settings, parsed.data);
  try {
    await storage.set({ [SETTINGS_STORAGE_KEY]: next });
    return { settings: next, error: null };
  } catch (error) {
    return {
      settings: current.settings,
      error: `Could not save settings: ${errorMessage(error)}`,
    };
  }
}
