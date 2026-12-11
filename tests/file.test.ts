import { describe, expect, it } from 'vitest';
import { formatBytes, utf8ByteLength, validateMarkdownFile } from '../src/shared/file';
import { MAX_FILE_BYTES } from '../src/shared/constants';

describe('validateMarkdownFile', () => {
  it('accepts a normal Markdown file', () => {
    expect(validateMarkdownFile({ name: 'notes.md', size: 120 })).toEqual({ ok: true });
  });

  it('rejects non-Markdown files with a readable message', () => {
    const result = validateMarkdownFile({ name: 'photo.png', size: 120 });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issue).toBe('not-markdown');
      expect(result.message).toContain('photo.png');
    }
  });

  it('rejects empty files', () => {
    const result = validateMarkdownFile({ name: 'empty.md', size: 0 });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issue).toBe('empty');
    }
  });

  it('rejects files above the size cap', () => {
    const result = validateMarkdownFile({ name: 'big.md', size: MAX_FILE_BYTES + 1 });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issue).toBe('too-large');
      expect(result.message).toContain(`${MAX_FILE_BYTES + 1} bytes`);
      expect(result.message).toContain(`${MAX_FILE_BYTES} bytes`);
    }
  });

  it('accepts a file exactly at the size cap', () => {
    expect(validateMarkdownFile({ name: 'edge.md', size: MAX_FILE_BYTES })).toEqual({ ok: true });
  });
});

describe('formatBytes', () => {
  it('formats binary units', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1024)).toBe('1.0 KB');
    expect(formatBytes(10 * 1024)).toBe('10 KB');
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB');
  });

  it('handles invalid input', () => {
    expect(formatBytes(-1)).toBe('unknown size');
    expect(formatBytes(Number.NaN)).toBe('unknown size');
  });
});

describe('utf8ByteLength', () => {
  it('counts UTF-8 bytes, not UTF-16 code units', () => {
    expect(utf8ByteLength('abc')).toBe(3);
    expect(utf8ByteLength('中文')).toBe(6);
  });
});
