import { MAX_FILE_BYTES } from './constants';
import { isMarkdownPath } from './url';

export interface FileLike {
  name: string;
  size: number;
}

export type FileIssue = 'not-markdown' | 'empty' | 'too-large';

export type FileValidation =
  | { ok: true }
  | { ok: false; issue: FileIssue; message: string };

/** Validates a dropped/selected file before it is read into memory. */
export function validateMarkdownFile(
  file: FileLike,
  maxBytes: number = MAX_FILE_BYTES,
): FileValidation {
  if (!isMarkdownPath(`/${file.name}`)) {
    return {
      ok: false,
      issue: 'not-markdown',
      message: `"${file.name}" is not a Markdown file (expected .md, .markdown, .mdown or .mkd).`,
    };
  }
  if (file.size === 0) {
    return { ok: false, issue: 'empty', message: `"${file.name}" is empty.` };
  }
  if (file.size > maxBytes) {
    return {
      ok: false,
      issue: 'too-large',
      message: `"${file.name}" is ${file.size} bytes; the limit is ${maxBytes} bytes (${formatBytes(maxBytes)}).`,
    };
  }
  return { ok: true };
}

/** Compact byte formatting for the UI (binary units). */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) {
    return 'unknown size';
  }
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  const units = ['KB', 'MB', 'GB'] as const;
  let value = bytes / 1024;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  const digits = value >= 10 ? 0 : 1;
  return `${value.toFixed(digits)} ${units[unitIndex]}`;
}

/** UTF-8 byte length, used for the content-script size guard. */
export function utf8ByteLength(text: string): number {
  return new TextEncoder().encode(text).byteLength;
}
