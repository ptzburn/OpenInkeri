import { type RouteSectionProps, useMatch, useSearchParams } from '@solidjs/router';
import { defineFileRoute } from '@solidjs/router/fs';
import { For, Show, createMemo, isPending } from 'solid-js';

import type { QueryData } from '~/lib/query-data';
import SearchBox from '~/components/search-box';
import UserAvatar from '~/components/user-avatar';
import { Badge } from '~/components/ui/badge';
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from '~/components/ui/item';
import { stringParams } from '~/lib/route-params';
import { getUsers } from '~/data/users';
import { m } from '~/paraglide/messages.js';
import { paths } from '~/router';
import type { Crumbs } from '~/lib/breadcrumbs';

// Admins only: getUsers redirects a signed-out visitor to /sign-in and a
// signed-in non-admin home (src/data/users.ts), and the section shows nothing
// until it answers. The preload starts it as navigation begins.
//
// ?q= holds the list's search, so a search survives reloads, can be shared,
// and stays put while you open users from its results.
const crumbs: Crumbs = () => [{ label: m.users_title() }];

export const route = defineFileRoute('/users', {
  info: { crumbs },
  search: stringParams('q'),
  preload: ({ location }) => {
    const q = location.query.q;
    void getUsers(typeof q === 'string' ? q : '');
  },
});

// A layout route: pairing users.tsx with the users/ directory nests every
// page inside it under this component. From lg up the list is a fixed column
// beside the page (an overview at /users, the user at /users/:id), so picking
// someone never moves it; below that they take turns: /users shows the list,
// /users/:id the user.
export default function UsersLayout(props: RouteSectionProps) {
  const [search, setSearch] = useSearchParams(paths.users);
  const list = createMemo((): Promise<QueryData<typeof getUsers>> => getUsers(search.q ?? ''), {
    name: 'users-list',
  });
  const detail = useMatch(() => '/users/:id');

  // A search goes in the URL in place of the current entry.
  const searchFor = (value: string) => setSearch({ q: value || undefined }, { replace: true });

  return (
    <main class="flex flex-1 flex-col lg:flex-row">
      <section
        aria-labelledby="users-heading"
        class={['flex-col lg:flex lg:w-80 lg:shrink-0 lg:border-r', detail() ? 'hidden' : 'flex']}
      >
        <header class="flex items-center gap-2 px-4 pt-6 pb-2">
          <h1 id="users-heading" class="text-2xl font-semibold tracking-tight">
            {m.users_title()}
          </h1>
          <Badge variant="secondary">{list()?.total}</Badge>
        </header>
        <SearchBox
          value={search.q}
          onSearch={searchFor}
          name="users-search-input"
          label={m.users_search_label()}
          placeholder={m.users_search_placeholder()}
          class="px-4 py-2"
        />
        {/* The router marks the selected user's link aria-current="page". */}
        <nav
          aria-labelledby="users-heading"
          class="transition-opacity"
          style={{ opacity: isPending(list) ? 0.5 : 1 }}
        >
          <Show
            when={list()?.users.length}
            fallback={
              <p class="px-4 py-6 text-center text-muted-foreground">
                {m.users_no_match({ search: search.q ?? '' })}
              </p>
            }
          >
            <ItemGroup class="p-2 has-data-[size=sm]:gap-1">
              {/* Keyed by id: each search returns new objects, and rows of users
                  already shown keep their DOM. */}
              <For each={list()?.users ?? []} keyed={(user) => user.id}>
                {(user) => (
                  <div role="listitem">
                    <Item
                      as="a"
                      href={paths.users(user().id, { q: search.q })}
                      size="sm"
                      class="flex-nowrap aria-[current=page]:bg-accent"
                    >
                      <ItemMedia>
                        <UserAvatar name={user().name} image={user().image} class="size-10" />
                      </ItemMedia>
                      <ItemContent class="min-w-0">
                        <ItemTitle class="w-full">
                          <span class="truncate">{user().name}</span>
                        </ItemTitle>
                        <ItemDescription class="truncate">{user().email}</ItemDescription>
                      </ItemContent>
                      <Show when={user().isAdmin}>
                        <ItemActions>
                          <Badge variant="secondary">{m.user_badge_admin()}</Badge>
                        </ItemActions>
                      </Show>
                    </Item>
                  </div>
                )}
              </For>
            </ItemGroup>
          </Show>
        </nav>
      </section>
      <div class={['min-w-0 flex-1 lg:flex', detail() ? 'flex' : 'hidden']}>{props.children}</div>
    </main>
  );
}
