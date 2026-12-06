import { Title } from '@solidjs/meta';
import { useSearchParams, useSubmissions } from '@solidjs/router';
import { defineFileRoute } from '@solidjs/router/fs';
import { For, Show, createMemo } from 'solid-js';
import { env } from 'virtual:solid-env/client';

import AuthProviderIcon from '~/components/auth-provider-icon';
import { Alert, AlertDescription } from '~/components/ui/alert';
import { Button } from '~/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '~/components/ui/card';
import { signInContinueLabels } from '~/components/labels';
import { getSignInProviders, signIn } from '~/data/session';
import type { ActionError } from '~/lib/form-error';
import type { QueryData } from '~/lib/query-data';
import { stringParams } from '~/lib/route-params';
import { m } from '~/paraglide/messages.js';
import { paths } from '~/router';

// ?error= is the code better-auth sends back after a failed provider round trip.
export const route = defineFileRoute('/sign-in', {
  search: stringParams('error'),
  preload: () => void getSignInProviders(),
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
  const submissions = useSubmissions(signIn);
  // Either the action failed before leaving for the provider, or better-auth
  // sent the user back here with ?error=<code> after the round trip.
  const error = () =>
    (submissions.at(-1)?.error as ActionError | undefined)?.message ??
    (search.error ? callbackError(search.error) : undefined);

  return (
    // shadcn's login block: a card in the middle of the page, its title and
    // what signing in does above the providers.
    <main class="flex flex-1 items-center justify-center p-4 md:p-6">
      <Title>{`${m.account_sign_in()} - ${env.VITE_APP_NAME}`}</Title>
      <Card class="w-full max-w-sm">
        <CardHeader class="text-center">
          <CardTitle class="text-xl">
            <h1>{m.account_sign_in()}</h1>
          </CardTitle>
          <CardDescription>{m.sign_in_first_time()}</CardDescription>
        </CardHeader>
        <CardContent class="flex flex-col gap-4">
          <Show when={error()}>
            {(message) => (
              <Alert variant="destructive">
                <AlertDescription>{message()}</AlertDescription>
              </Alert>
            )}
          </Show>
          <For each={providers()}>
            {(provider) => (
              // Posts to the server function before JavaScript loads too.
              <form method="post" action={signIn.with(provider)}>
                <Button type="submit" variant="outline" class="w-full">
                  <AuthProviderIcon provider={provider} />
                  {signInContinueLabels[provider]()}
                </Button>
              </form>
            )}
          </For>
        </CardContent>
      </Card>
    </main>
  );
}
