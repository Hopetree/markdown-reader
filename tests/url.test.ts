import { describe, expect, it } from 'vitest';
import {
  fileNameFromUrl,
  getPathExtension,
  isMarkdownFileUrl,
  isMarkdownPath,
} from '../src/shared/url';

describe('getPathExtension', () => {
  it('returns the lower-cased final extension', () => {
    expect(getPathExtension('/notes/README.MD')).toBe('.md');
    expect(getPathExtension('/notes/guide.markdown')).toBe('.markdown');
  });

  it('returns an empty string for dotfiles and extension-less paths', () => {
    expect(getPathExtension('/notes/.md')).toBe('');
    expect(getPathExtension('/notes/README')).toBe('');
    expect(getPathExtension('/notes/trailing.')).toBe('');
  });
});

describe('isMarkdownPath', () => {
  it('accepts only .md, case-insensitively', () => {
    for (const name of ['a.md', 'A.MD', 'notes.Md']) {
      expect(isMarkdownPath(`/tmp/${name}`)).toBe(true);
    }
  });

  it('rejects other Markdown-like extensions and non-Markdown files', () => {
    for (const name of ['a.markdown', 'a.mdown', 'a.mkd', 'a.txt', 'a.md.txt']) {
      expect(isMarkdownPath(`/tmp/${name}`)).toBe(false);
    }
  });
});

describe('isMarkdownFileUrl', () => {
  it('accepts file URLs ending in a Markdown extension', () => {
    expect(isMarkdownFileUrl('file:///Users/me/notes/README.md')).toBe(true);
    expect(isMarkdownFileUrl('file:///tmp/notes.md?x=1#top')).toBe(true);
  });

  it('rejects http(s), non-Markdown and malformed URLs', () => {
    expect(isMarkdownFileUrl('https://example.com/README.md')).toBe(false);
    expect(isMarkdownFileUrl('file:///tmp/notes.txt')).toBe(false);
    expect(isMarkdownFileUrl('file:///tmp/notes.markdown')).toBe(false);
    expect(isMarkdownFileUrl('not a url')).toBe(false);
  });
});

describe('fileNameFromUrl', () => {
  it('decodes the final path segment', () => {
    expect(fileNameFromUrl('file:///tmp/my%20notes.md')).toBe('my notes.md');
  });

  it('falls back to the input when parsing fails', () => {
    expect(fileNameFromUrl('not a url')).toBe('not a url');
  });
});
