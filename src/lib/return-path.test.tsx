import { describe, expect, test } from 'vite-plus/test';

import { pathOf, returnPath } from './return-path';

describe('returnPath', () => {
  test('takes a path in the app, with its query', () => {
    expect(returnPath('/records/2')).toBe('/records/2');
    expect(returnPath('/records?kind=deaths&q=%D0%B0')).toBe('/records?kind=deaths&q=%D0%B0');
  });

  test('refuses what could lead off the site', () => {
    for (const value of [
      'https://evil.example',
      '//evil.example',
      '/\\evil.example',
      '/\t/evil.example',
      '/\n/evil.example',
      'records/2',
      'javascript:alert(1)',
      '',
      null,
      undefined,
    ]) {
      expect(returnPath(value), String(value)).toBeUndefined();
    }
  });
});

describe('pathOf', () => {
  test("is a URL's path and query, and nothing for the home page", () => {
    expect(pathOf(new URL('https://openinkeri.example/records/2?q=x'))).toBe('/records/2?q=x');
    expect(pathOf(new URL('https://openinkeri.example/'))).toBeUndefined();
  });
});
