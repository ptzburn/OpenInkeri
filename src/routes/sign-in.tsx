import { Title } from '@solidjs/meta';
import { useSearchParams, useSubmissions } from '@solidjs/router';
import { defineFileRoute } from '@solidjs/router/fs';
import { For, Show, createMemo } from 'solid-js';
import ErrorIcon from '~icons/ri/error-warning-line';
import { env } from 'virtual:solid-env/client';

import AuthProviderIcon from '~/components/auth-provider-icon';
import LanguageSwitcher from '~/components/language-switcher';
import Logo from '~/components/logo';
import ThemeSwitcher from '~/components/theme-switcher';
import { Alert, AlertDescription } from '~/components/ui/alert';
import { Button } from '~/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '~/components/ui/card';
import { signInContinueLabels } from '~/components/labels';
import { getSignInProviders, signIn } from '~/data/session';
import { AUTH_PROVIDER_NAMES } from '~/lib/auth-providers';
import type { ActionError } from '~/lib/form-error';
import type { QueryData } from '~/lib/query-data';
import { stringParams } from '~/lib/route-params';
import { m } from '~/paraglide/messages.js';
import { getLocale } from '~/paraglide/runtime.js';
import { paths } from '~/router';

// ?redirect= is the page to come back to once signed in (a guard's redirect
// or the header's Sign in names it); ?error= is the code better-auth sends
// back after a failed provider round trip. The page stands on its own,
// without the sidebar and the header.
export const route = defineFileRoute('/sign-in', {
  search: stringParams('error', 'redirect'),
  preload: () => void getSignInProviders(),
  info: { standalone: true },
});

/** What to say for better-auth's ?error= code (src/server/auth.ts explains the first). */
function callbackError(code: string): string {
  switch (code) {
    case 'account_not_linked':
      return m.sign_in_email_taken();
    case 'unable_to_get_user_info':
      return m.sign_in_no_email();
    // The admin plugin refuses a banned user a session (src/data/users.ts).
    case 'BANNED_USER':
      return m.sign_in_banned();
    default:
      return m.sign_in_incomplete();
  }
}

export default function SignIn() {
  const [search] = useSearchParams(paths['sign-in']);
  const providers = createMemo(
    (): Promise<QueryData<typeof getSignInProviders>> => getSignInProviders(),
    { name: 'sign-in-providers' },
  );
  // The services on offer by name, as the page's language lists choices
  // ("Google, VK or GitHub").
  const offered = () =>
    new Intl.ListFormat(getLocale(), { type: 'disjunction' }).format(
      (providers() ?? []).map((provider) => AUTH_PROVIDER_NAMES[provider]),
    );
  const submissions = useSubmissions(signIn);
  // Either the action failed before leaving for the provider, or better-auth
  // sent the user back here with ?error=<code> after the round trip.
  const error = () =>
    (submissions.at(-1)?.error as ActionError | undefined)?.message ??
    (search.error ? callbackError(search.error) : undefined);

  return (
    // shadcn's login-03 block: the app's name above a card in the middle of
    // a muted page, the providers in the card and what signing in does under
    // it. The language and the theme, the header's otherwise, in the corner.
    <main class="relative flex min-h-svh flex-col items-center justify-center gap-6 bg-muted p-6 md:p-10">
      <Title>{`${m.account_sign_in()} - ${env.VITE_APP_NAME}`}</Title>
      <div class="absolute top-4 right-4 flex gap-1">
        <LanguageSwitcher />
        <ThemeSwitcher />
      </div>
      <div class="flex w-full max-w-sm flex-col gap-6">
        <a href={paths()} class="flex items-center gap-2 self-center font-medium">
          <Logo class="size-6" />
          {env.VITE_APP_NAME}
        </a>
        <Card>
          <CardHeader class="text-center">
            <CardTitle class="text-xl">
              <h1>{m.account_sign_in()}</h1>
            </CardTitle>
            <CardDescription>{m.sign_in_use_account({ providers: offered() })}</CardDescription>
          </CardHeader>
          <CardContent class="flex flex-col gap-4">
            <Show when={error()}>
              {(message) => (
                <Alert variant="destructive">
                  <ErrorIcon aria-hidden="true" />
                  <AlertDescription>{message()}</AlertDescription>
                </Alert>
              )}
            </Show>
            <For each={providers()}>
              {(provider) => (
                // Posts to the server function before JavaScript loads too,
                // with the page to come back to (the server checks it).
                <form method="post" action={signIn.with(provider)}>
                  <Show when={search.redirect}>
                    {(back) => <input type="hidden" name="redirect" value={back()} />}
                  </Show>
                  <Button type="submit" variant="outline" class="w-full">
                    <AuthProviderIcon provider={provider} />
                    {signInContinueLabels[provider]()}
                  </Button>
                </form>
              )}
            </For>
          </CardContent>
        </Card>
        <p class="px-6 text-center text-xs text-balance text-muted-foreground">
          {m.sign_in_first_time()}
        </p>
      </div>
    </main>
  );
}
