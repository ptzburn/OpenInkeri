import { useLocation } from '@solidjs/router';
import { Loading, Show, createMemo } from 'solid-js';
import SignInIcon from '~icons/ri/login-box-line';

import { Button } from '~/components/ui/button';
import { getCurrentUser } from '~/data/session';
import { pathOf } from '~/lib/return-path';
import { m } from '~/paraglide/messages.js';
import { paths } from '~/router';

/**
 * The header's Sign in, for visitors: an outline button at its end, at every
 * width (on a phone the sidebar is a sheet), to the sign-in page with the page
 * it was pressed on, to come back to. Signed in there is none: the sidebar's
 * foot holds the user's menu. The read is the same cached query the sidebar's.
 */
export default function SignInButton() {
  const user = createMemo(() => getCurrentUser(), { name: 'sign-in-button-user' });
  // The URL itself, not useSearchParams: read here, in the header ahead of
  // the page, as the breadcrumbs do.
  const location = useLocation();
  return (
    <Loading fallback={null}>
      <Show when={user() === null}>
        <Button
          variant="outline"
          size="sm"
          render={(part) => <a {...part} href={paths['sign-in']({ redirect: pathOf(location) })} />}
        >
          <SignInIcon aria-hidden="true" />
          {m.account_sign_in()}
        </Button>
      </Show>
    </Loading>
  );
}
