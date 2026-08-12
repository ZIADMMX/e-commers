import { describe, it, expect } from 'vitest';
import { stripControlCharacters, sanitizeHtml, sanitizeString, escapeSqlLike } from '../sanitizer';

describe('sanitizer.ts', () => {
  describe('stripControlCharacters', () => {
    it('removes null bytes and control characters', () => {
      const dirty = 'Hello\0 World\x07!';
      expect(stripControlCharacters(dirty)).toBe('Hello World!');
    });

    it('returns original input if not a string', () => {
      // @ts-expect-error testing invalid type
      expect(stripControlCharacters(123)).toBe(123);
    });
  });

  describe('sanitizeHtml', () => {
    it('escapes special HTML characters', () => {
      const input = '<script>alert("XSS & Test")</script>';
      const expected = '&lt;script&gt;alert(&quot;XSS &amp; Test&quot;)&lt;&#x2F;script&gt;';
      expect(sanitizeHtml(input)).toBe(expected);
    });

    it('escapes single quotes and slashes', () => {
      expect(sanitizeHtml("John's / test")).toBe('John&#x27;s &#x2F; test');
    });
  });

  describe('sanitizeString', () => {
    it('trims whitespace and sanitizes HTML', () => {
      const input = '   <b>Bold Text</b>   ';
      expect(sanitizeString(input)).toBe('&lt;b&gt;Bold Text&lt;&#x2F;b&gt;');
    });
  });

  describe('escapeSqlLike', () => {
    it('escapes %, _, and \\ characters for SQL LIKE queries', () => {
      const input = '100%_discount\\user';
      expect(escapeSqlLike(input)).toBe('100\\%\\_discount\\\\user');
    });
  });
});
