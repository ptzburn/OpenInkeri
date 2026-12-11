// Session checks for server functions. Every server function is a public
// URL anyone can call, so each one checks the session itself; route guards
// only decide what renders. The checks redirect, so a page's read doubles as
// its guard: signed-out visitors go to sign-in, signed-in non-admins home.
import 'server-only';
import { getRequestEvent, redirect } from '@solidjs/web';

import { pathOf } from '~/lib/return-path';
import { paths } from '~/router';
import { isAdmin } from '~/server/auth';

/** The server functions' endpoint (@solidjs/vite-plugin's default). */
const SERVER_FUNCTIONS = '/_server';

/**
 * The page to come back to once signed in: the page asked for, or, when a
 * server function asks (its URL is no page: a page's read on the way to it,
 * an action), the page that called it, by its referer, when that is this
 * site's.
 */
function pageAskedFor(): string | undefined {
  const request = getRequestEvent()?.request;
  if (!request) return undefined;
  const url = new URL(request.url);
  const page = url.pathname.startsWith(SERVER_FUNCTIONS)
    ? request.headers.get('referer')
    : request.url;
  if (!page) return undefined;
  const from = new URL(page, url);
  return from.origin === url.origin ? pathOf(from) : undefined;
}

/**
 * The signed-in user (set on the request by src/middleware.ts), or a
 * redirect to sign-in that comes back to the page asked for.
 */
export function signedIn() {
  const user = getRequestEvent()?.locals.user;
  if (!user) throw redirect(paths['sign-in']({ redirect: pageAskedFor() }));
  return user;
}

/** Whether the request is an admin's, for a read open to all that tells admins more. */
export function byAdmin(): boolean {
  const user = getRequestEvent()?.locals.user;
  return !!user && isAdmin(user);
}

/** The signed-in admin, or a redirect: to sign-in when signed out, else home. */
export function adminOnly() {
  const user = signedIn();
  if (!isAdmin(user)) throw redirect(paths());
  return user;
}
