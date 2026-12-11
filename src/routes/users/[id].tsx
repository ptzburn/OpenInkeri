import { Title } from '@solidjs/meta';
import {
  type RouteDefinition,
  type RouteProps,
  useSearchParams,
  useSubmissions,
} from '@solidjs/router';
import { Show, createMemo, isPending } from 'solid-js';
import { env } from 'virtual:solid-env/client';
import BackIcon from '~icons/ri/arrow-left-line';
import CalendarIcon from '~icons/ri/calendar-line';
import DoneIcon from '~icons/ri/checkbox-circle-line';
import MailIcon from '~icons/ri/mail-line';
import SettingsIcon from '~icons/ri/user-settings-line';

import UserAvatar from '~/components/user-avatar';
import { Alert, AlertDescription } from '~/components/ui/alert';
import { Badge } from '~/components/ui/badge';
import { Button } from '~/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '~/components/ui/card';
import { Input } from '~/components/ui/input';
import { FIELD_MAX } from '~/lib/field-limits';
import type { ActionError } from '~/lib/form-error';
import { formatDate } from '~/lib/format';
import { banUser, getUser, makeAdmin, removeAdmin, signOutUser, unbanUser } from '~/data/users';
import { m } from '~/paraglide/messages.js';
import { paths } from '~/router';
import type { Crumbs } from '~/lib/breadcrumbs';

// The preload starts the fetch as navigation begins, and doubles as the
// page's single-flight manifest: after an admin action here, the action's
// response carries the user's refreshed badges.
// The user's name, from the query the page reads; the list keeps its search.
const crumbs: Crumbs = async ({ params, query }) => {
  const user = params.id ? await getUser(params.id) : null;
  return [
    { label: m.users_title(), href: paths.users({ q: query.q }) },
    ...(user ? [{ label: user.name }] : []),
  ];
};

export const route = {
  info: { crumbs },
  preload: ({ params }) => void getUser(params.id!),
} satisfies RouteDefinition;

/**
 * The latest of these submissions for this user (each action is bound to
 * the user's id), so another user's outcome doesn't show here.
 */
function latestFor<S extends { input: unknown[] }>(submissions: S[], id: string): S | undefined {
  return submissions.findLast((submission) => submission.input[0] === id);
}

const errorOf = (submission?: { error?: unknown }) =>
  (submission?.error as ActionError | undefined)?.message;

/**
 * What an admin can do to someone else: admin rights, signing them out
 * everywhere, and banning. The server refuses these on your own account
 * (that's the account page), so the page doesn't offer them there.
 */
function UserAdmin(props: {
  user: { id: string; isAdmin: boolean; banned: boolean | null; banReason: string | null };
}) {
  const roleChanges = useSubmissions(makeAdmin);
  const roleRemovals = useSubmissions(removeAdmin);
  const signOuts = useSubmissions(signOutUser);
  const bans = useSubmissions(banUser);
  const unbans = useSubmissions(unbanUser);
  const latest = <S extends { input: unknown[] }>(submissions: S[]) =>
    latestFor(submissions, props.user.id);
  const roleError = () => errorOf(latest(roleChanges)) ?? errorOf(latest(roleRemovals));
  const signOut = () => latest(signOuts);
  const banError = () => errorOf(latest(bans)) ?? errorOf(latest(unbans));

  return (
    <>
      {/* Settings cards, as on the account page: what each is in its
          header, its actions in its footer. */}
      <section aria-labelledby="user-admin">
        <Card>
          <CardHeader>
            <CardTitle>
              <h3 id="user-admin">{m.user_admin_section()}</h3>
            </CardTitle>
            <CardDescription>{m.user_admin_delay()}</CardDescription>
          </CardHeader>
          <Show when={roleError() ?? errorOf(signOut()) ?? signOut()?.result}>
            <CardContent class="flex flex-col gap-3">
              <Show when={roleError() ?? errorOf(signOut())}>
                {(message) => (
                  <p role="alert" class="text-sm text-destructive">
                    {message()}
                  </p>
                )}
              </Show>
              <Show when={signOut()?.result}>
                <Alert role="status">
                  <DoneIcon aria-hidden="true" />
                  <AlertDescription>{m.user_signed_out_everywhere()}</AlertDescription>
                </Alert>
              </Show>
            </CardContent>
          </Show>
          <CardFooter class="flex-wrap justify-end gap-2 border-t">
            <form action={signOutUser.with(props.user.id)} method="post">
              <Button type="submit" variant="outline">
                {m.user_sign_out_everywhere()}
              </Button>
            </form>
            <form
              action={
                props.user.isAdmin ? removeAdmin.with(props.user.id) : makeAdmin.with(props.user.id)
              }
              method="post"
            >
              <Button type="submit" variant="outline">
                {props.user.isAdmin ? m.user_remove_admin() : m.user_make_admin()}
              </Button>
            </form>
          </CardFooter>
        </Card>
      </section>

      <Show
        when={props.user.banned}
        fallback={
          <form action={banUser.with(props.user.id)} method="post">
            <Card>
              <CardHeader>
                <CardTitle>
                  <h3>{m.user_ban_title()}</h3>
                </CardTitle>
                <CardDescription>{m.user_ban_hint()}</CardDescription>
              </CardHeader>
              <CardContent class="flex flex-col gap-3">
                <Input
                  name="reason"
                  maxlength={FIELD_MAX.line}
                  placeholder={m.user_ban_reason()}
                  aria-label={m.user_ban_reason()}
                />
                <Show when={banError()}>
                  {(message) => (
                    <p role="alert" class="text-sm text-destructive">
                      {message()}
                    </p>
                  )}
                </Show>
              </CardContent>
              <CardFooter class="justify-end border-t">
                <Button type="submit" variant="destructive">
                  {m.user_ban()}
                </Button>
              </CardFooter>
            </Card>
          </form>
        }
      >
        <form action={unbanUser.with(props.user.id)} method="post">
          <Card>
            <CardHeader>
              <CardTitle>
                <h3>
                  {props.user.banReason
                    ? m.user_banned_because({ reason: props.user.banReason })
                    : m.user_banned()}
                </h3>
              </CardTitle>
              <CardDescription>{m.user_ban_hint()}</CardDescription>
            </CardHeader>
            <Show when={banError()}>
              {(message) => (
                <CardContent>
                  <p role="alert" class="text-sm text-destructive">
                    {message()}
                  </p>
                </CardContent>
              )}
            </Show>
            <CardFooter class="justify-end border-t">
              <Button type="submit" variant="outline">
                {m.user_unban()}
              </Button>
            </CardFooter>
          </Card>
        </form>
      </Show>
    </>
  );
}

export default function User(props: RouteProps<'/users/:id'>) {
  // Server-function reads through memos — the surrounding <Loading>
  // boundary (in app.tsx) shows its fallback until the promises settle.
  const user = createMemo(() => getUser(props.params.id), { name: 'user' });
  const [search] = useSearchParams(paths.users);

  return (
    <Show when={user()} fallback={<p class="p-6">{m.user_not_found()}</p>}>
      {(shown) => (
        <section
          class="flex max-w-3xl flex-1 flex-col gap-6 p-4 transition-opacity md:p-6"
          style={{ opacity: isPending(user) ? 0.5 : 1 }}
        >
          <Title>{`${shown().name} - ${env.VITE_APP_NAME}`}</Title>
          {/* Below lg the list is hidden while a user is open; back keeps
              its search. */}
          <Button
            render={(part) => <a {...part} href={paths.users({ q: search.q })} />}
            variant="ghost"
            size="sm"
            class="self-start lg:hidden"
          >
            <BackIcon aria-hidden="true" />
            {m.user_back()}
          </Button>
          <header class="flex items-center gap-4">
            <UserAvatar
              name={shown().name}
              image={shown().image}
              class="size-16"
              initialClass="text-xl"
            />
            <div class="flex min-w-0 flex-col gap-1">
              <h2 class="flex flex-wrap items-center gap-2 text-2xl font-semibold tracking-tight">
                <span class="truncate">{shown().name}</span>
                <Show when={shown().isAdmin}>
                  <Badge variant="secondary">{m.user_badge_admin()}</Badge>
                </Show>
                <Show when={shown().banned}>
                  <Badge variant="destructive">{m.user_badge_banned()}</Badge>
                </Show>
                <Show when={shown().isMe}>
                  <Badge variant="outline">{m.user_badge_you()}</Badge>
                </Show>
              </h2>
              <p class="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
                <a
                  href={`mailto:${shown().email}`}
                  class="flex min-w-0 items-center gap-1.5 underline-offset-4 hover:underline"
                >
                  <MailIcon class="size-4 shrink-0" aria-hidden="true" />
                  <span class="truncate">{shown().email}</span>
                </a>
                <span class="flex items-center gap-1.5">
                  <CalendarIcon class="size-4 shrink-0" aria-hidden="true" />
                  {m.user_joined({ date: formatDate(shown().createdAt) })}
                </span>
              </p>
            </div>
          </header>
          {/* Your own details are edited on the account page. */}
          <Show when={shown().isMe} fallback={<UserAdmin user={shown()} />}>
            <Button
              render={(part) => <a {...part} href={paths.account()} />}
              variant="outline"
              size="sm"
              class="self-start"
            >
              <SettingsIcon aria-hidden="true" />
              {m.account_manage()}
            </Button>
          </Show>
        </section>
      )}
    </Show>
  );
}
