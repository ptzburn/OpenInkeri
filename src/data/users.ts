// The users page's data: server functions ('use server') the UI calls
// directly. On the server they are plain function calls; in the browser the
// compiler turns each into a typed fetch against the /_server endpoint.
// query() caches reads per key.
//
// Every function checks the session itself, since these are public URLs
// anyone can call. Listing users and acting on them is for admins; your own
// account's reads and writes are in ./account.ts. The checks redirect
// (signed-out visitors to sign-in, everyone else home), so the list's read
// doubles as the page's guard: the page renders straight away, and no
// separate guard request runs ahead of it.
//
// The admin actions (roles, bans, signing someone out) go through the admin
// plugin's auth.api.* endpoints, which check admin rights again against the
// session. Each posts the user it acts on as `userId`; none of them acts on
// the admin's own account, so the acting admin stays one: the app never
// loses its last admin this way. A change reaches the user's signed-in
// devices once their session cookie cache expires, within 5 minutes
// (session.cookieCache in src/server/auth.ts). Input is validated with
// Valibot inside the 'use server' bodies only, which keeps it off the client.
import { formAction, query } from '@solidjs/router';
import { respond } from '@solidjs/web';
import * as v from 'valibot';

import { FIELD_MAX } from '~/lib/field-limits';
import type { ActionError, FormError } from '~/lib/form-error';
import { userRoles } from '~/lib/user-roles';
import { m } from '~/paraglide/messages.js';
import { auth, isAdmin, requestHeaders } from '~/server/auth';
import { adminOnly } from '~/server/guards';

// What the admin plugin stores when a ban is given without a reason.
const NO_BAN_REASON = 'No reason';

/**
 * Lists users newest first, through the admin plugin's listUsers (which
 * checks admin rights against the session itself, and caps the list at 100).
 * It searches one field: a search with an @ looks at emails, anything else
 * at names; '' lists everyone. (The search is always a string: server
 * function arguments travel as JSON, which has no undefined.) The raw role
 * string stays on the server, reduced to the one flag the UI needs.
 */
export const getUsers = query(async (search: string) => {
  'use server';
  const me = adminOnly();
  const value = search.trim();
  const { users, total } = await auth.api.listUsers({
    query: {
      ...(value && {
        searchValue: value,
        searchField: value.includes('@') ? 'email' : 'name',
        searchOperator: 'contains',
      }),
      sortBy: 'createdAt',
      sortDirection: 'desc',
    },
    headers: requestHeaders(),
  });
  return {
    users: users.map(({ id, name, email, image, role, banned, banReason, createdAt }) => ({
      id,
      name,
      email,
      image,
      banned: !!banned,
      banReason: banned && banReason !== NO_BAN_REASON ? (banReason ?? null) : null,
      createdAt,
      isAdmin: isAdmin({ role }),
      isMe: id === me.id,
    })),
    total,
  };
}, 'users');

/**
 * A user's live sessions (one per browser or device they are signed in on),
 * newest first, for the dialog that signs them out everywhere. Session
 * tokens stay on the server.
 */
export const getUserSessions = query(async (userId: string) => {
  'use server';
  adminOnly();
  const { sessions } = await auth.api.listUserSessions({
    body: { userId },
    headers: requestHeaders(),
  });
  const now = Date.now();
  return sessions
    .filter((session) => new Date(session.expiresAt).getTime() > now)
    .map(({ id, createdAt, ipAddress, userAgent }) => ({
      id,
      createdAt,
      ipAddress: ipAddress ?? null,
      userAgent: userAgent ?? null,
    }))
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}, 'user-sessions');

/**
 * The user an admin action acts on: the form's `userId`. Anyone can post
 * any value, so it must be a string and not the admin's own id.
 */
function otherUser(form: FormData): string {
  const me = adminOnly();
  const id = form.get('userId');
  if (typeof id !== 'string' || !id) {
    throw respond({ message: m.user_not_found() } satisfies ActionError, { status: 400 });
  }
  if (id === me.id) {
    throw respond({ message: m.user_action_self() } satisfies ActionError, { status: 400 });
  }
  return id;
}

/** Runs an admin plugin call, turning its failure into the dialog's message. */
async function adminCall(what: string, call: () => Promise<unknown>): Promise<void> {
  try {
    await call();
  } catch (error) {
    console.error(`${what} failed`, error);
    throw respond({ message: m.user_action_failed() } satisfies ActionError, { status: 500 });
  }
}

/** Gives a user a role: admin rights, or a member's. */
export const setRole = formAction(async (form: FormData) => {
  'use server';
  const userId = otherUser(form);
  const parsed = v.safeParse(v.picklist(userRoles), form.get('role'));
  if (!parsed.success) {
    throw respond({ message: m.user_role_invalid(), fields: { role: '' } } satisfies FormError, {
      status: 400,
    });
  }
  const role = parsed.output;
  await adminCall('Setting a role', () =>
    auth.api.setRole({ body: { userId, role }, headers: requestHeaders() }),
  );
}, 'set-role');

/**
 * Bans a user, with an optional reason: the admin plugin ends their
 * sessions and refuses them a new one until they are unbanned.
 */
export const banUser = formAction(async (form: FormData) => {
  'use server';
  const userId = otherUser(form);
  const parsed = v.safeParse(
    v.optional(v.pipe(v.string(), v.trim(), v.maxLength(FIELD_MAX.line)), ''),
    form.get('reason') ?? undefined,
  );
  if (!parsed.success) {
    throw respond(
      { message: m.user_ban_reason_invalid(), fields: { reason: '' } } satisfies FormError,
      { status: 400 },
    );
  }
  const banReason = parsed.output || undefined;
  await adminCall('Banning a user', () =>
    auth.api.banUser({ body: { userId, banReason }, headers: requestHeaders() }),
  );
}, 'ban-user');

/** Lifts a user's ban. */
export const unbanUser = formAction(async (form: FormData) => {
  'use server';
  const userId = otherUser(form);
  await adminCall('Unbanning a user', () =>
    auth.api.unbanUser({ body: { userId }, headers: requestHeaders() }),
  );
}, 'unban-user');

/** Ends every session a user has, on all their devices. */
export const signOutUser = formAction(async (form: FormData) => {
  'use server';
  const userId = otherUser(form);
  await adminCall('Signing a user out', () =>
    auth.api.revokeUserSessions({ body: { userId }, headers: requestHeaders() }),
  );
}, 'sign-out-user');
