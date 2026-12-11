// Where signing in returns to: a path in this app, carried as /sign-in's
// ?redirect= and handed to better-auth as the sign-in's callback URL.
// Anyone can write a link with any ?redirect=, so a value is taken only when
// it can't lead off the site: one leading slash ("//host" and "/\host" are
// other hosts to a browser) and no backslash or control character (browsers
// drop tabs and newlines from URLs, so "/\t/host" would become "//host").

/** `value` when it is a path in this app ("/records/2?q=x"), else undefined. */
export function returnPath(value: string | null | undefined): string | undefined {
  if (!value?.startsWith('/') || value.startsWith('//')) return undefined;
  for (const char of value) {
    if (char === '\\' || char.charCodeAt(0) < 0x20 || char.charCodeAt(0) === 0x7f) return undefined;
  }
  return value;
}

/** The path of `url` (with its query) to come back to, or undefined for the home page, the default. */
export function pathOf(url: { pathname: string; search: string }): string | undefined {
  const path = url.pathname + url.search;
  return path === '/' ? undefined : returnPath(path);
}
