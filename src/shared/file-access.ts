/**
 * Chrome gates `file://` access behind a per-extension user toggle.
 * The Promise overload exists in modern Chrome; the callback form is kept as a
 * fallback for older builds. Any failure is treated as "not allowed".
 */
export async function isFileSchemeAccessAllowed(): Promise<boolean> {
  try {
    const api = chrome.extension;
    if (typeof api?.isAllowedFileSchemeAccess !== 'function') {
      return false;
    }
    return await api.isAllowedFileSchemeAccess();
  } catch {
    return false;
  }
}
