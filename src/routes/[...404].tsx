import { Title } from '@solidjs/meta';
import type { RouteDefinition } from '@solidjs/router';
import { httpStatus } from '@solidjs/web';
import { env } from 'virtual:solid-env/client';
import CompassIcon from '~icons/ri/compass-3-line';

import { Button } from '~/components/ui/button';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '~/components/ui/empty';
import { m } from '~/paraglide/messages.js';
import { paths } from '~/router';

// The catch-all route. httpStatus() sets the response status during SSR
// (a no-op in the browser); it runs in preload so the status code is set
// before the response head flushes.
export const route = {
  preload: () => httpStatus(404),
} satisfies RouteDefinition;

// shadcn's empty state: what happened, and the way home.
export default function NotFound() {
  return (
    <main class="flex flex-1 p-4 md:p-6">
      <Title>{`${m.not_found_title()} - ${env.VITE_APP_NAME}`}</Title>
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <CompassIcon aria-hidden="true" />
          </EmptyMedia>
          <EmptyTitle>
            <h1>{m.not_found_title()}</h1>
          </EmptyTitle>
          <EmptyDescription>{m.not_found_text()}</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button render={(part) => <a {...part} href={paths()} />}>{m.not_found_home()}</Button>
        </EmptyContent>
      </Empty>
    </main>
  );
}
