import { useSearchParams } from '@solidjs/router';
import { defineFileRoute } from '@solidjs/router/fs';
import { For, Show, createMemo, createSignal } from 'solid-js';
import ActiveIcon from '~icons/ri/checkbox-circle-fill';
import AdminIcon from '~icons/ri/shield-user-line';
import BanIcon from '~icons/ri/forbid-line';
import MoreIcon from '~icons/ri/more-fill';
import RoleIcon from '~icons/ri/user-settings-line';
import SignOutIcon from '~icons/ri/logout-box-r-line';

import type { QueryData } from '~/lib/query-data';
import ListPage, {
  ActionsHeader,
  CountBadge,
  ListBody,
  TableBox,
  useListBusy,
} from '~/components/list-page';
import { NavTab, NavTabs } from '~/components/nav-tabs';
import SearchBox from '~/components/search-box';
import UserAvatar from '~/components/user-avatar';
import {
  BanDialog,
  RoleDialog,
  SignOutDialog,
  UnbanDialog,
  type UserDialogKind,
  type UserRow,
} from '~/components/user-dialogs';
import { Badge } from '~/components/ui/badge';
import { Button } from '~/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '~/components/ui/dropdown-menu';
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from '~/components/ui/item';
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '~/components/ui/table';
import { formatDate } from '~/lib/format';
import { stringParams } from '~/lib/route-params';
import { getCurrentUser } from '~/data/session';
import { getUsers } from '~/data/users';
import { m } from '~/paraglide/messages.js';
import { paths } from '~/router';
import type { Crumbs } from '~/lib/breadcrumbs';

// Admins only: getUsers redirects a signed-out visitor to /sign-in and a
// signed-in non-admin home (src/data/users.ts). The preload starts it as
// navigation begins.
//
// ?q= holds the list's search and ?show= its tab (admins, banned), so both
// survive reloads and can be shared.
const crumbs: Crumbs = () => [{ label: m.users_title() }];

export const route = defineFileRoute('/users', {
  info: { crumbs },
  search: stringParams('q', 'show'),
  preload: ({ location }) => {
    const q = location.query.q;
    void getUsers(typeof q === 'string' ? q : '');
    // Not read on this page: listed so an action's response carries the
    // sidebar's user too, rather than the list waiting on a refetch of it.
    void getCurrentUser();
  },
});

/** The tabs past All: the admins, and the banned. */
type UsersShown = 'admins' | 'banned';

const isShown = (value: unknown): value is UsersShown => value === 'admins' || value === 'banned';

/**
 * The users, newest first: a table of them (on a phone, a list), all or
 * the admins or the banned, searched by name or email. Each row but your
 * own has a menu of what an admin can do to them, each a dialog: their
 * role, signing them out everywhere, banning them or lifting the ban. Your
 * own name leads to your account page instead.
 */
export default function Users() {
  const [search, setSearch] = useSearchParams(paths.users);
  const list = createMemo((): Promise<QueryData<typeof getUsers>> => getUsers(search.q ?? ''), {
    name: 'users-list',
  });
  const shown = createMemo((): UsersShown | null => (isShown(search.show) ? search.show : null), {
    name: 'users-shown',
  });
  const all = () => list()?.users ?? [];
  const admins = () => all().filter((user) => user.isAdmin);
  const banned = () => all().filter((user) => user.banned);
  const rows = () => {
    const tab = shown();
    return tab === 'admins' ? admins() : tab === 'banned' ? banned() : all();
  };
  const busy = useListBusy(list);
  // A search goes in the URL in place of the current entry.
  const searchFor = (value: string) => setSearch({ q: value || undefined }, { replace: true });
  const tabHref = (show?: UsersShown) => paths.users({ q: search.q, show });

  // The user a row's menu picked, and which dialog acts on them. The user
  // stays while the dialog closes, so its text doesn't change as it goes.
  const [target, setTarget] = createSignal<UserRow | null>(null, { name: 'users-target' });
  const [dialog, setDialog] = createSignal<UserDialogKind | null>(null, { name: 'users-dialog' });
  const act = (user: UserRow, kind: UserDialogKind) => {
    setTarget(user);
    setDialog(kind);
  };
  const dialogProps = (kind: UserDialogKind) => ({
    get user() {
      return target();
    },
    get open() {
      return dialog() === kind;
    },
    onOpenChange: (open: boolean) => {
      if (!open) setDialog(null);
    },
  });

  return (
    <ListPage title={m.users_title()} aside={<CountBadge count={list()?.total} />}>
      <div class="flex flex-wrap items-center gap-2">
        <SearchBox
          value={search.q}
          onSearch={searchFor}
          name="users-search-input"
          label={m.users_search_label()}
          placeholder={m.users_search_placeholder()}
          class="w-full sm:max-w-xs"
        />
        <NavTabs label={m.users_show_label()}>
          <NavTab href={tabHref()} current={!shown()}>
            {m.users_show_all()}
            <Badge variant="secondary">{list() ? all().length : ''}</Badge>
          </NavTab>
          <NavTab href={tabHref('admins')} current={shown() === 'admins'}>
            {m.users_show_admins()}
            <Badge variant="secondary">{list() ? admins().length : ''}</Badge>
          </NavTab>
          <NavTab href={tabHref('banned')} current={shown() === 'banned'}>
            {m.users_show_banned()}
            <Badge variant="secondary">{list() ? banned().length : ''}</Badge>
          </NavTab>
        </NavTabs>
      </div>
      <ListBody
        busy={busy()}
        count={rows().length}
        empty={
          shown() === 'banned' && !search.q
            ? m.users_none_banned()
            : m.users_no_match({ search: search.q ?? '' })
        }
      >
        {/* A table from md up; on a phone, a list. Keyed by id: each search
            returns new objects, and rows of users already shown keep their
            DOM. */}
        <div class="max-md:hidden">
          <TableBox>
            <TableHeader>
              <TableRow>
                <TableHead>{m.users_col_user()}</TableHead>
                <TableHead>{m.users_col_role()}</TableHead>
                <TableHead>{m.users_col_status()}</TableHead>
                <TableHead>{m.users_col_joined()}</TableHead>
                <ActionsHeader when />
              </TableRow>
            </TableHeader>
            <TableBody>
              <For each={rows()} keyed={(user) => user.id}>
                {(user) => <UserTableRow user={user()} onAct={act} />}
              </For>
            </TableBody>
          </TableBox>
        </div>
        <ItemGroup class="md:hidden">
          <For each={rows()} keyed={(user) => user.id}>
            {(user) => <UserItem user={user()} onAct={act} />}
          </For>
        </ItemGroup>
      </ListBody>
      <RoleDialog {...dialogProps('role')} />
      <SignOutDialog {...dialogProps('sign-out')} />
      <BanDialog {...dialogProps('ban')} />
      <UnbanDialog {...dialogProps('unban')} />
    </ListPage>
  );
}

type Act = (user: UserRow, kind: UserDialogKind) => void;

/** A user's name: your own leads to your account page. */
function UserName(props: { user: UserRow }) {
  return (
    <Show when={props.user.isMe} fallback={<span class="truncate">{props.user.name}</span>}>
      <a href={paths.account()} class="truncate underline-offset-4 hover:underline">
        {props.user.name}
      </a>
    </Show>
  );
}

function RoleBadge(props: { isAdmin: boolean }) {
  return (
    <Badge variant="outline" class="text-muted-foreground">
      <Show when={props.isAdmin}>
        <AdminIcon aria-hidden="true" />
      </Show>
      {props.isAdmin ? m.user_role_admin() : m.user_role_user()}
    </Badge>
  );
}

function StatusBadge(props: { banned: boolean }) {
  return (
    <Badge variant="outline" class="text-muted-foreground">
      <Show
        when={props.banned}
        fallback={
          <>
            <ActiveIcon class="text-green-500 dark:text-green-400" aria-hidden="true" />
            {m.user_status_active()}
          </>
        }
      >
        <BanIcon class="text-destructive" aria-hidden="true" />
        {m.user_badge_banned()}
      </Show>
    </Badge>
  );
}

/** What an admin can do to someone else, each opening its dialog. */
function UserMenu(props: { user: UserRow; onAct: Act }) {
  const act = (kind: UserDialogKind) => () => props.onAct(props.user, kind);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={(part) => (
          <Button
            {...part}
            variant="ghost"
            size="icon-sm"
            aria-label={m.records_col_actions()}
            title={m.records_col_actions()}
          />
        )}
      >
        <MoreIcon aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" class="w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{props.user.name}</DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={act('role')}>
          <RoleIcon aria-hidden="true" />
          {m.user_change_role()}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={act('sign-out')}>
          <SignOutIcon aria-hidden="true" />
          {m.user_sign_out_menu()}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <Show
          when={props.user.banned}
          fallback={
            <DropdownMenuItem variant="destructive" onSelect={act('ban')}>
              <BanIcon aria-hidden="true" />
              {m.user_ban_menu()}
            </DropdownMenuItem>
          }
        >
          <DropdownMenuItem onSelect={act('unban')}>
            <BanIcon aria-hidden="true" />
            {m.user_unban_menu()}
          </DropdownMenuItem>
        </Show>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function UserTableRow(props: { user: UserRow; onAct: Act }) {
  return (
    <TableRow>
      <TableCell>
        <div class="flex items-center gap-3">
          <UserAvatar name={props.user.name} image={props.user.image} class="size-8" />
          <div class="flex min-w-0 flex-col">
            <span class="flex items-center gap-1.5 font-medium">
              <UserName user={props.user} />
              <Show when={props.user.isMe}>
                <Badge variant="outline">{m.user_badge_you()}</Badge>
              </Show>
            </span>
            <span class="truncate text-xs text-muted-foreground">{props.user.email}</span>
          </div>
        </div>
      </TableCell>
      <TableCell>
        <RoleBadge isAdmin={props.user.isAdmin} />
      </TableCell>
      <TableCell>
        <StatusBadge banned={props.user.banned} />
      </TableCell>
      <TableCell class="text-muted-foreground tabular-nums">
        {formatDate(props.user.createdAt)}
      </TableCell>
      <TableCell class="w-10 text-right">
        <Show when={!props.user.isMe}>
          <UserMenu user={props.user} onAct={props.onAct} />
        </Show>
      </TableCell>
    </TableRow>
  );
}

/** A user on a phone: their name and badges over their email, and their menu. */
function UserItem(props: { user: UserRow; onAct: Act }) {
  return (
    <Item role="listitem" variant="outline" class="flex-nowrap">
      <ItemMedia>
        <UserAvatar name={props.user.name} image={props.user.image} class="size-10" />
      </ItemMedia>
      <ItemContent class="min-w-0">
        <ItemTitle class="w-full flex-wrap">
          <UserName user={props.user} />
          <Show when={props.user.isAdmin}>
            <RoleBadge isAdmin />
          </Show>
          <Show when={props.user.banned}>
            <StatusBadge banned />
          </Show>
          <Show when={props.user.isMe}>
            <Badge variant="outline">{m.user_badge_you()}</Badge>
          </Show>
        </ItemTitle>
        <ItemDescription class="truncate">{props.user.email}</ItemDescription>
      </ItemContent>
      <Show when={!props.user.isMe}>
        <ItemActions>
          <UserMenu user={props.user} onAct={props.onAct} />
        </ItemActions>
      </Show>
    </Item>
  );
}
