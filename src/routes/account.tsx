import { Title } from '@solidjs/meta';
import { type RouteDefinition, useSubmissions } from '@solidjs/router';
import { For, Show, createMemo, createUniqueId, isPending } from 'solid-js';
import { env } from 'virtual:solid-env/client';
import CalendarIcon from '~icons/ri/calendar-line';
import DeviceIcon from '~icons/ri/computer-line';
import InfoIcon from '~icons/ri/information-line';
import MailIcon from '~icons/ri/mail-line';

import type { QueryData } from '~/lib/query-data';
import { FIELD_MAX } from '~/lib/field-limits';
import AuthProviderIcon from '~/components/auth-provider-icon';
import { authProviderLabels } from '~/components/labels';
import UserAvatar from '~/components/user-avatar';
import { RequiredMark } from '~/components/form-fields';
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
import { Checkbox } from '~/components/ui/checkbox';
import { Field, FieldError, FieldLabel } from '~/components/ui/field';
import { Input } from '~/components/ui/input';
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from '~/components/ui/item';
import {
  type DeleteAccountError,
  deleteAccount,
  getAccount,
  renameMe,
  revokeOtherSessions,
  revokeSession,
} from '~/data/account';
import { getCurrentUser, signInAgain } from '~/data/session';
import type { AuthProvider } from '~/lib/auth-providers';
import type { ActionError } from '~/lib/form-error';
import { describeUserAgent, formatDate } from '~/lib/format';
import { m } from '~/paraglide/messages.js';
import type { Crumbs } from '~/lib/breadcrumbs';

// The preload starts the read as navigation begins, and doubles as the
// page's single-flight manifest: after an action here, the server reruns it
// to put the refreshed data on the action response itself.
const crumbs: Crumbs = () => [{ label: m.account_title() }];

export const route = {
  info: { crumbs },
  preload: () => {
    void getAccount();
    // Not read on this page: listed so a rename refreshes the sidebar's
    // name in the same response.
    void getCurrentUser();
  },
} satisfies RouteDefinition;

/**
 * Sign in again, with each provider linked to the account (usually one),
 * for a fresh session: listing sessions and deleting the account need one.
 */
function SignInAgain(props: { providers: AuthProvider[] }) {
  // One child for the alert it sits in, under the alert's text.
  return (
    <div class="flex flex-wrap gap-2">
      <For each={props.providers}>
        {(provider) => (
          <form action={signInAgain.with(provider)} method="post">
            <Button type="submit" variant="outline" size="sm">
              <AuthProviderIcon provider={provider} class="size-4" />
              {props.providers.length > 1
                ? m.account_sign_in_again_with({ provider: authProviderLabels[provider]() })
                : m.account_sign_in_again()}
            </Button>
          </form>
        )}
      </For>
    </div>
  );
}

/** The latest submission's error message, if it failed. */
function lastError<E extends ActionError>(submissions: { error?: unknown }[]) {
  return submissions.at(-1)?.error as E | undefined;
}

// Your own account, for everyone signed in: getAccount redirects a
// signed-out visitor to /sign-in (and, like getUsers, resolves to undefined
// in that server render).
export default function Account() {
  const account = createMemo((): Promise<QueryData<typeof getAccount>> => getAccount(), {
    name: 'account',
  });
  const renames = useSubmissions(renameMe);
  const deletions = useSubmissions(deleteAccount);
  const reauthentications = useSubmissions(signInAgain);
  const revocations = useSubmissions(revokeSession);
  const deleteError = () => lastError<DeleteAccountError>(deletions);
  const confirmId = createUniqueId();
  const nameId = createUniqueId();
  const deleteFormId = createUniqueId();

  return (
    <main
      class="flex max-w-3xl flex-1 flex-col gap-6 p-4 transition-opacity md:p-6"
      style={{ opacity: isPending(account) ? 0.5 : 1 }}
    >
      <Title>{`${m.account_title()} - ${env.VITE_APP_NAME}`}</Title>
      <h1 class="text-2xl font-semibold tracking-tight">{m.account_title()}</h1>
      {/* Sign in again is offered in two places; a failure to start it
          shows here, above both. */}
      <Show when={lastError(reauthentications)?.message}>
        {(message) => (
          <Alert variant="destructive">
            <AlertDescription>{message()}</AlertDescription>
          </Alert>
        )}
      </Show>
      <Show when={account()}>
        {(shown) => (
          <>
            {/* Settings cards, as shadcn's settings pages are: what each
                is in its header, the setting in its body, its action in
                its footer. */}
            <section aria-labelledby="account-profile">
              <form action={renameMe} method="post">
                <Card>
                  <CardHeader>
                    <CardTitle>
                      <h2 id="account-profile">{m.account_profile()}</h2>
                    </CardTitle>
                    <CardDescription>{m.account_email_from_provider()}</CardDescription>
                  </CardHeader>
                  <CardContent class="flex flex-col gap-6">
                    <div class="flex items-center gap-4">
                      <UserAvatar
                        name={shown().user.name}
                        image={shown().user.image}
                        class="size-16"
                        initialClass="text-xl"
                      />
                      <div class="flex min-w-0 flex-col gap-0.5">
                        <p class="flex items-center gap-2 font-medium">
                          <span class="truncate">{shown().user.name}</span>
                          <Show when={shown().user.isAdmin}>
                            <Badge variant="secondary">{m.user_badge_admin()}</Badge>
                          </Show>
                        </p>
                        <p class="flex items-center gap-1.5 text-sm text-muted-foreground">
                          <MailIcon class="size-4 shrink-0" aria-hidden="true" />
                          <span class="truncate">{shown().user.email}</span>
                        </p>
                        <p class="flex items-center gap-1.5 text-sm text-muted-foreground">
                          <CalendarIcon class="size-4 shrink-0" aria-hidden="true" />
                          {m.user_joined({ date: formatDate(shown().user.createdAt) })}
                        </p>
                      </div>
                    </div>
                    <Field>
                      <FieldLabel for={nameId}>
                        {m.account_display_name()}
                        <RequiredMark />
                      </FieldLabel>
                      <Input
                        id={nameId}
                        name="name"
                        value={shown().user.name}
                        required
                        maxlength={FIELD_MAX.displayName}
                        aria-label={m.account_name()}
                      />
                      <Show when={lastError(renames)?.message}>
                        {(message) => <FieldError>{message()}</FieldError>}
                      </Show>
                    </Field>
                  </CardContent>
                  <CardFooter class="justify-end border-t">
                    <Button type="submit">{m.account_rename()}</Button>
                  </CardFooter>
                </Card>
              </form>
            </section>

            <section aria-labelledby="account-sessions">
              <Card>
                <CardHeader>
                  <CardTitle>
                    <h2 id="account-sessions">{m.account_sessions()}</h2>
                  </CardTitle>
                  <CardDescription>{m.account_sessions_hint()}</CardDescription>
                </CardHeader>
                <CardContent class="flex flex-col gap-3">
                  {/* better-auth lists sessions only to a session from the
                      last day; an older one gets the way to a fresh one
                      instead. */}
                  <Show
                    when={shown().sessions}
                    fallback={
                      <Alert role="status">
                        <InfoIcon aria-hidden="true" />
                        <AlertDescription class="flex flex-col gap-3">
                          <span>{m.account_sessions_reauthenticate()}</span>
                          <SignInAgain providers={shown().providers} />
                        </AlertDescription>
                      </Alert>
                    }
                  >
                    {(sessions) => (
                      <ItemGroup>
                        <For each={sessions()} keyed={(session) => session.id}>
                          {(session) => (
                            <Item role="listitem" variant="outline" size="sm" class="flex-nowrap">
                              <ItemMedia variant="icon">
                                <DeviceIcon aria-hidden="true" />
                              </ItemMedia>
                              <ItemContent class="min-w-0">
                                <ItemTitle class="w-full">
                                  <span class="truncate">
                                    {describeUserAgent(session().userAgent) ??
                                      m.account_session_unknown()}
                                  </span>
                                </ItemTitle>
                                <ItemDescription class="truncate">
                                  {m.account_session_signed_in({
                                    date: formatDate(session().createdAt),
                                  })}
                                  <Show when={session().ipAddress}>{(ip) => <> · {ip()}</>}</Show>
                                </ItemDescription>
                              </ItemContent>
                              <ItemActions>
                                <Show
                                  when={!session().isCurrent}
                                  fallback={
                                    <Badge variant="outline">{m.account_session_current()}</Badge>
                                  }
                                >
                                  <form action={revokeSession.with(session().id)} method="post">
                                    <Button type="submit" variant="outline" size="sm">
                                      {m.account_session_revoke()}
                                    </Button>
                                  </form>
                                </Show>
                              </ItemActions>
                            </Item>
                          )}
                        </For>
                      </ItemGroup>
                    )}
                  </Show>
                  <Show when={lastError(revocations)?.message}>
                    {(message) => (
                      <p role="alert" class="text-sm text-destructive">
                        {message()}
                      </p>
                    )}
                  </Show>
                </CardContent>
                <Show when={(shown().sessions?.length ?? 0) > 1}>
                  <CardFooter class="justify-end border-t">
                    <form action={revokeOtherSessions} method="post">
                      <Button type="submit" variant="outline">
                        {m.account_sessions_revoke_others()}
                      </Button>
                    </form>
                  </CardFooter>
                </Show>
              </Card>
            </section>

            <section aria-labelledby="account-delete">
              <Card>
                <CardHeader>
                  <CardTitle>
                    <h2 id="account-delete">{m.account_delete()}</h2>
                  </CardTitle>
                  <CardDescription>{m.account_delete_text()}</CardDescription>
                </CardHeader>
                <CardContent class="flex flex-col gap-3">
                  {/* A ticked box instead of a confirm dialog, so it works
                      before JavaScript loads too; the server checks it
                      again. The footer's button submits it (by its id): the
                      refusal between them holds forms of its own. */}
                  <form id={deleteFormId} action={deleteAccount} method="post">
                    <Field orientation="horizontal">
                      <Checkbox id={confirmId} name="confirm" required />
                      <FieldLabel for={`${confirmId}-input`}>
                        {m.account_delete_confirm()}
                        <RequiredMark />
                      </FieldLabel>
                    </Field>
                  </form>
                  <Show when={deleteError()}>
                    {(error) => (
                      <Alert variant="destructive">
                        <AlertDescription class="flex flex-col gap-3">
                          <span>{error().message}</span>
                          <Show when={(error() as DeleteAccountError).reauthenticate}>
                            <SignInAgain providers={shown().providers} />
                          </Show>
                        </AlertDescription>
                      </Alert>
                    )}
                  </Show>
                </CardContent>
                <CardFooter class="justify-end border-t">
                  <Button type="submit" form={deleteFormId} variant="destructive">
                    {m.account_delete()}
                  </Button>
                </CardFooter>
              </Card>
            </section>
          </>
        )}
      </Show>
    </main>
  );
}
