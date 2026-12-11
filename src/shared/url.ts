import { MARKDOWN_EXTENSIONS } from './constants';

/**
 * Returns the lower-cased file extension of a path (including the dot),
 * or an empty string when the final segment has no extension.
 */
export function getPathExtension(pathname: string): string {
  const lastSlash = pathname.lastIndexOf('/');
  const segment = lastSlash === -1 ? pathname : pathname.slice(lastSlash + 1);
  const lastDot = segment.lastIndexOf('.');
  if (lastDot <= 0 || lastDot === segment.length - 1) {
    return '';
  }
  return segment.slice(lastDot).toLowerCase();
}

/** True when the path ends in one of the supported Markdown extensions. */
export function isMarkdownPath(pathname: string): boolean {
  return (MARKDOWN_EXTENSIONS as readonly string[]).includes(getPathExtension(pathname));
}

/**
 * True only for `file:` URLs whose path ends in a Markdown extension.
 * Query strings and fragments are ignored because `URL.pathname` excludes them.
 */
export function isMarkdownFileUrl(rawUrl: string): boolean {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return false;
  }
  return url.protocol === 'file:' && isMarkdownPath(url.pathname);
}

/** Human-readable file name for a URL, falling back to the raw input. */
export function fileNameFromUrl(rawUrl: string): string {
  try {
    const url = new URL(rawUrl);
    const segment = url.pathname.slice(url.pathname.lastIndexOf('/') + 1);
    return segment === '' ? rawUrl : decodeURIComponent(segment);
  } catch {
    return rawUrl;
  }
}
