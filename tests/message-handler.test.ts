import { describe, expect, it, vi } from 'vitest';
import { createMessageHandler } from '../src/shared/message-handler';
import { DEFAULT_SETTINGS } from '../src/shared/settings';
import type { StatusPayload } from '../src/shared/types';

const status: StatusPayload = {
  version: '0.1.0',
  fileAccess: true,
  settings: DEFAULT_SETTINGS,
  settingsError: null,
};

function makeDeps() {
  return {
    getStatus: vi.fn(async (): Promise<StatusPayload> => status),
    setSettings: vi.fn(async () => ({
      settings: { ...DEFAULT_SETTINGS, mermaidEnabled: false },
      error: null as string | null,
    })),
    openViewer: vi.fn(async () => 7),
  };
}

describe('createMessageHandler', () => {
  it('routes GET_STATUS to the status dependency', async () => {
    const deps = makeDeps();
    const handler = createMessageHandler(deps);

    await expect(handler({ type: 'GET_STATUS' })).resolves.toEqual({ ok: true, data: status });
    expect(deps.getStatus).toHaveBeenCalledOnce();
  });

  it('routes SET_SETTINGS with a validated patch', async () => {
    const deps = makeDeps();
    const handler = createMessageHandler(deps);

    const result = await handler({ type: 'SET_SETTINGS', patch: { mermaidEnabled: false } });

    expect(result).toEqual({
      ok: true,
      data: { settings: { ...DEFAULT_SETTINGS, mermaidEnabled: false } },
    });
    expect(deps.setSettings).toHaveBeenCalledWith({ mermaidEnabled: false });
  });

  it('rejects an unknown setting key before dispatch', async () => {
    const deps = makeDeps();
    const handler = createMessageHandler(deps);

    const result = await handler({ type: 'SET_SETTINGS', patch: { theme: 'dark' } });

    expect(result.ok).toBe(false);
    expect(deps.setSettings).not.toHaveBeenCalled();
  });

  it('rejects unknown message types', async () => {
    const deps = makeDeps();
    const handler = createMessageHandler(deps);

    const result = await handler({ type: 'DELETE_EVERYTHING' });

    expect(result.ok).toBe(false);
    expect(deps.getStatus).not.toHaveBeenCalled();
  });

  it('rejects non-object payloads', async () => {
    const handler = createMessageHandler(makeDeps());

    await expect(handler(null)).resolves.toMatchObject({ ok: false });
    await expect(handler('GET_STATUS')).resolves.toMatchObject({ ok: false });
  });

  it('opens the viewer with the welcome flag', async () => {
    const deps = makeDeps();
    const handler = createMessageHandler(deps);

    await expect(handler({ type: 'OPEN_VIEWER', welcome: true })).resolves.toEqual({
      ok: true,
      data: { tabId: 7 },
    });
    expect(deps.openViewer).toHaveBeenCalledWith(true);
  });

  it('turns a dependency failure into a typed error', async () => {
    const deps = makeDeps();
    deps.getStatus.mockRejectedValueOnce(new Error('storage unavailable'));
    const handler = createMessageHandler(deps);

    await expect(handler({ type: 'GET_STATUS' })).resolves.toEqual({
      ok: false,
      error: 'Background error: storage unavailable',
    });
  });

  it('turns a settings write error into a typed error', async () => {
    const deps = makeDeps();
    deps.setSettings.mockResolvedValueOnce({
      settings: DEFAULT_SETTINGS,
      error: 'Could not save settings.',
    });
    const handler = createMessageHandler(deps);

    await expect(handler({ type: 'SET_SETTINGS', patch: { highlightEnabled: false } })).resolves.toEqual({
      ok: false,
      error: 'Could not save settings.',
    });
  });

  it('does not let an unexpected throw escape', async () => {
    const deps = makeDeps();
    deps.openViewer.mockRejectedValueOnce(new Error('tabs API unavailable'));
    const handler = createMessageHandler(deps);

    await expect(handler({ type: 'OPEN_VIEWER' })).resolves.toMatchObject({ ok: false });
  });
});
