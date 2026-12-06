import { Title } from '@solidjs/meta';
import type { RouteDefinition } from '@solidjs/router';
import { For, createMemo } from 'solid-js';
import { env } from 'virtual:solid-env/client';

import type { QueryData } from '~/lib/query-data';
import UserAvatar from '~/components/user-avatar';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '~/components/ui/card';
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from '~/components/ui/item';
import { formatDate } from '~/lib/format';
import { getUsers } from '~/data/users';
import { m } from '~/paraglide/messages.js';
import { paths } from '~/router';

// The overview counts everyone, whatever the list is searching for. Without
// a search that is the layout's own read (same query key), so it costs no
// extra request; with one, the preload starts it alongside the layout's.
export const route = {
  preload: () => void getUsers(''),
} satisfies RouteDefinition;

// The layout's index page: an overview beside the list until someone is
// picked (from lg up; below that the layout shows only the list). Without an
// index, /users would fall through to the [...404] catch-all.
export default function UsersIndex() {
  const list = createMemo((): Promise<QueryData<typeof getUsers>> => getUsers(''), {
    name: 'overview-list',
  });
  const users = createMemo(() => list()?.users ?? [], { name: 'overview-users' });
  const admins = createMemo(() => users().filter((user) => user.isAdmin).length, {
    name: 'overview-admins',
  });
  const banned = createMemo(() => users().filter((user) => user.banned).length, {
    name: 'overview-banned',
  });
  // getUsers lists the oldest first.
  const newest = createMemo(() => users().slice(-5).reverse(), { name: 'overview-newest' });

  return (
    <section class="flex flex-1 flex-col gap-6 p-4 md:p-6">
      <Title>{`${m.users_title()} - ${env.VITE_APP_NAME}`}</Title>
      <h2 class="text-2xl font-semibold tracking-tight">{m.users_overview()}</h2>
      <div class="grid max-w-3xl grid-cols-1 gap-4 sm:grid-cols-3">
        <Stat label={m.users_title()} value={users().length} />
        <Stat label={m.users_stat_admins()} value={admins()} />
        <Stat label={m.users_stat_banned()} value={banned()} />
      </div>
      {/* As the dashboard's recent list: a card of rows, each a link. */}
      <section class="max-w-3xl" aria-labelledby="users-recent">
        <Card>
          <CardHeader>
            <CardTitle>
              <h3 id="users-recent">{m.users_recently_joined()}</h3>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ItemGroup>
              <For each={newest()}>
                {(user) => (
                  <div role="listitem">
                    <Item as="a" href={paths.users(user.id)} size="sm" class="flex-nowrap px-0">
                      <ItemMedia>
                        <UserAvatar name={user.name} image={user.image} class="size-9" />
                      </ItemMedia>
                      <ItemContent class="min-w-0">
                        <ItemTitle class="w-full">
                          <span class="truncate">{user.name}</span>
                        </ItemTitle>
                        <ItemDescription class="truncate">{user.email}</ItemDescription>
                      </ItemContent>
                      <ItemActions class="text-sm text-muted-foreground">
                        {formatDate(user.createdAt)}
                      </ItemActions>
                    </Item>
                  </div>
                )}
              </For>
            </ItemGroup>
          </CardContent>
        </Card>
      </section>
    </section>
  );
}

/** One of the overview's counts: its label over the number. */
function Stat(props: { label: string; value: number }) {
  return (
    <Card>
      <CardHeader>
        <CardDescription>{props.label}</CardDescription>
        <CardTitle class="text-2xl font-semibold tabular-nums">{props.value}</CardTitle>
      </CardHeader>
    </Card>
  );
}
