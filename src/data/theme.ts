// The color theme the visitor picked, kept in a cookie so the server renders
// the page in it from the first byte (no flash, no inline script): the
// document shell puts the `dark` class on <html> (shadcn's dark variant,
// src/app.css), and the header's toggle flips it.
import { getRequestEvent, parseCookieHeader, serializeCookie } from '@solidjs/web';

export const themes = ['light', 'dark'] as const;
export type Theme = (typeof themes)[number];

const COOKIE = 'theme';

function isTheme(value: unknown): value is Theme {
  return themes.includes(value as Theme);
}

/** The theme from the request's cookie; 'light' when unset. For the server's document shell. */
export function requestTheme(): Theme {
  const value = parseCookieHeader(getRequestEvent()?.request.headers.get('cookie'))[COOKIE];
  return isTheme(value) ? value : 'light';
}

/** Switches the page to `theme` and remembers it for later page loads; call from an event handler. */
export function applyTheme(theme: Theme): void {
  document.documentElement.classList.toggle('dark', theme === 'dark');
  document.cookie = serializeCookie(COOKIE, theme, {
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
    sameSite: 'lax',
  });
}
