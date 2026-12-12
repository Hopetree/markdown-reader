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
      message: `“${file.name}”不是 Markdown 文件（仅支持 .md）。请选择 .md 文件后重试。`,
    };
  }
  if (file.size === 0) {
    return { ok: false, issue: 'empty', message: `“${file.name}”是空文件。请选择其他文件后重试。` };
  }
  if (file.size > maxBytes) {
    return {
      ok: false,
      issue: 'too-large',
      message: `“${file.name}”为 ${file.size} 字节，超过 ${maxBytes} 字节（${formatBytes(maxBytes)}）的上限。请选择更小的文件后重试。`,
    };
  }
  return { ok: true };
}

export interface RejectedFile<T extends FileLike = FileLike> {
  file: T;
  validation: Extract<FileValidation, { ok: false }>;
}

export interface FileBatchPlan<T extends FileLike = FileLike> {
  accepted: T[];
  rejected: RejectedFile<T>[];
}

/**
 * Validates a batch before any file is read. Invalid files are reported
 * alongside the accepted ones so one bad entry cannot block the rest.
 */
export function planMarkdownFiles<T extends FileLike>(
  files: readonly T[],
  maxBytes: number = MAX_FILE_BYTES,
): FileBatchPlan<T> {
  const accepted: T[] = [];
  const rejected: RejectedFile<T>[] = [];
  for (const file of files) {
    const validation = validateMarkdownFile(file, maxBytes);
    if (validation.ok) {
      accepted.push(file);
    } else {
      rejected.push({ file, validation });
    }
  }
  return { accepted, rejected };
}

/** Compact byte formatting for the UI (binary units). */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) {
    return '大小未知';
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
