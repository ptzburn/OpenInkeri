import { useLocation, useRouteMatches } from '@solidjs/router';
import { For, Loading, createMemo } from 'solid-js';
import HomeIcon from '~icons/ri/map-2-line';

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '~/components/ui/breadcrumb';
import { Separator } from '~/components/ui/separator';
import { cn } from '~/lib/utils';
import type { Crumb } from '~/lib/breadcrumbs';
import { m } from '~/paraglide/messages.js';
import { paths } from '~/router';

/**
 * The header's breadcrumbs, as shadcn's sidebar blocks have them: after a
 * line from the sidebar's toggle, Home (the sidebar's icon for it), then the
 * trail the current route gives in `info.crumbs` (src/lib/breadcrumbs.ts),
 * its last step the page itself. A phone shows the last step alone. A page
 * without a trail (Home, sign-in) shows none; the nav is always there,
 * hidden when empty, so the header renders the same nodes on the server and
 * in the browser.
 */
export default function Breadcrumbs() {
  const matches = useRouteMatches();
  const location = useLocation();
  const crumbs = createMemo(
    (): Crumb[] | Promise<Crumb[]> => {
      const match = matches().findLast((match) => match.route.info?.crumbs);
      const make = match?.route.info?.crumbs;
      if (!match || !make) return [];
      // The query from the URL itself, not useSearchParams: read here, in
      // the header ahead of the page, the router would set its search
      // params up under the header, and the server and the browser would
      // then number the page's hydration ids differently.
      const query = Object.fromEntries(new URLSearchParams(location.search));
      return make({ params: match.params, query });
    },
    { name: 'breadcrumbs' },
  );

  return (
    <Loading fallback={null}>
      <Separator
        orientation="vertical"
        class={cn(
          'mr-2 data-[orientation=vertical]:h-4 data-[orientation=vertical]:self-center',
          !crumbs().length && 'hidden',
        )}
      />
      <Breadcrumb
        aria-label={m.breadcrumbs_label()}
        class={cn('min-w-0', !crumbs().length && 'hidden')}
      >
        <BreadcrumbList class="flex-nowrap">
          <BreadcrumbItem class="hidden md:block">
            <BreadcrumbLink href={paths()} aria-label={m.sidebar_home()}>
              <HomeIcon class="size-4" aria-hidden="true" />
            </BreadcrumbLink>
          </BreadcrumbItem>
          {/* By position: a trail made again (a refreshed name) is new
              objects for the same steps. */}
          <For each={crumbs()} keyed={false}>
            {(crumb, index) => {
              const last = () => index === crumbs().length - 1;
              return (
                <>
                  <BreadcrumbSeparator class="hidden md:block" />
                  <BreadcrumbItem class={['min-w-0', { 'hidden md:block': !last() }]}>
                    {crumb().href ? (
                      <BreadcrumbLink href={crumb().href} class="block truncate">
                        {crumb().label}
                      </BreadcrumbLink>
                    ) : (
                      <BreadcrumbPage
                        class="block truncate"
                        aria-current={last() ? 'page' : undefined}
                      >
                        {crumb().label}
                      </BreadcrumbPage>
                    )}
                  </BreadcrumbItem>
                </>
              );
            }}
          </For>
        </BreadcrumbList>
      </Breadcrumb>
    </Loading>
  );
}
