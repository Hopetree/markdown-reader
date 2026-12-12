import { describe, expect, it } from 'vitest';
import {
  formatBytes,
  planMarkdownFiles,
  utf8ByteLength,
  validateMarkdownFile,
} from '../src/shared/file';
import { MAX_FILE_BYTES } from '../src/shared/constants';

describe('validateMarkdownFile', () => {
  it('accepts a normal Markdown file', () => {
    expect(validateMarkdownFile({ name: 'notes.md', size: 120 })).toEqual({ ok: true });
  });

  it('rejects non-.md files with a readable message', () => {
    for (const name of ['photo.png', 'notes.markdown', 'notes.mdown', 'notes.mkd']) {
      const result = validateMarkdownFile({ name, size: 120 });
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.issue).toBe('not-markdown');
        expect(result.message).toContain(name);
        expect(result.message).toContain('仅支持 .md');
      }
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
      expect(result.message).toContain(`${MAX_FILE_BYTES + 1} 字节`);
      expect(result.message).toContain(`${MAX_FILE_BYTES} 字节`);
    }
  });

  it('accepts a file exactly at the size cap', () => {
    expect(validateMarkdownFile({ name: 'edge.md', size: MAX_FILE_BYTES })).toEqual({ ok: true });
  });
});

describe('planMarkdownFiles', () => {
  it('keeps valid files and reports invalid ones without blocking the batch', () => {
    const plan = planMarkdownFiles([
      { name: 'one.md', size: 10 },
      { name: 'photo.png', size: 20 },
      { name: 'two.MD', size: 30 },
      { name: 'empty.md', size: 0 },
      { name: 'old.markdown', size: 40 },
    ]);
    expect(plan.accepted.map((file) => file.name)).toEqual(['one.md', 'two.MD']);
    expect(plan.rejected.map(({ file }) => file.name)).toEqual([
      'photo.png',
      'empty.md',
      'old.markdown',
    ]);
  });

  it('returns an empty accepted list when every file is invalid', () => {
    const plan = planMarkdownFiles([
      { name: 'a.txt', size: 1 },
      { name: 'b.md', size: MAX_FILE_BYTES + 1 },
    ]);
    expect(plan.accepted).toEqual([]);
    expect(plan.rejected).toHaveLength(2);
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
    expect(formatBytes(-1)).toBe('大小未知');
    expect(formatBytes(Number.NaN)).toBe('大小未知');
  });
});

describe('utf8ByteLength', () => {
  it('counts UTF-8 bytes, not UTF-16 code units', () => {
    expect(utf8ByteLength('abc')).toBe(3);
    expect(utf8ByteLength('中文')).toBe(6);
  });
});
