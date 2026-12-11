/**
 * Chrome gates `file://` access behind a per-extension user toggle.
 * The callback form works on every supported Chrome version; any failure is
 * treated as "not allowed".
 */
export async function isFileSchemeAccessAllowed(): Promise<boolean> {
  try {
    const api = chrome.extension;
    if (typeof api?.isAllowedFileSchemeAccess !== 'function') {
      return false;
    }
    return await new Promise<boolean>((resolve) => {
      try {
        api.isAllowedFileSchemeAccess((allowed) => resolve(allowed === true));
      } catch {
        resolve(false);
      }
    });
  } catch {
    return false;
  }
}
