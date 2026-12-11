import { useMatch } from '@solidjs/router';
import type { JSX } from '@solidjs/web';
import { Loading, Show, createMemo } from 'solid-js';
import Archive from '~icons/ri/archive-line';
import Map from '~icons/ri/map-2-line';
import Book from '~icons/ri/book-open-line';
import Team from '~icons/ri/team-line';
import Group from '~icons/ri/group-line';
// Typed client env, validated and baked in at build time (see env.ts).
import { env } from 'virtual:solid-env/client';

import AccountMenu from '~/components/account-menu';
import Logo from '~/components/logo';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  SidebarTrigger,
  useSidebar,
} from '~/components/ui/sidebar';
import { getCurrentUser } from '~/data/session';
import { m } from '~/paraglide/messages.js';
import { paths } from '~/router';

/**
 * The app's sidebar, composed as shadcn's sidebar-07 block and inset as
 * sidebar-08 (dashboard-01's shell) has it, on the page's ground with the
 * page beside it in a panel of its own: the app's name
 * at the top, the navigation under its label, the user's menu at the
 * bottom, and the rail along its edge. From md up it folds to its icons
 * (the rail, the header's toggle, or ⌘B / Ctrl+B), each link then naming
 * itself in a tooltip; below md it is a sheet over the page, which a link
 * followed closes. Links for signed-in users, or for admins, stay hidden
 * from everyone else; the pages and server functions guard themselves
 * anyway.
 */
export default function AppSidebar() {
  const user = createMemo(() => getCurrentUser(), { name: 'sidebar-user' });
  const atHome = useMatch(() => '/');
  const inPlaces = useMatch(() => '/places/*');
  const sidebar = useSidebar();
  const fold = () => (sidebar.open() ? m.sidebar_collapse() : m.sidebar_expand());

  return (
    <Sidebar collapsible="icon" variant="inset" mobileTitle={m.sidebar_nav_label()}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            {/* Never lit: the router marks it on the home page, as Home. */}
            <SidebarMenuButton
              as="a"
              href={paths()}
              size="lg"
              class="data-active:bg-transparent data-active:hover:bg-sidebar-accent"
            >
              {/* The mark is a full square itself: as big as the button lets an icon be. */}
              <Logo class="size-8! shrink-0" />
              <span class="truncate font-semibold">{env.VITE_APP_NAME}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent
        onClick={(event: MouseEvent) => {
          if ((event.target as Element).closest('a')) sidebar.setOpenMobile(false);
        }}
      >
        <SidebarGroup>
          <SidebarGroupLabel>{m.sidebar_nav_label()}</SidebarGroupLabel>
          <nav id="app-nav" aria-label={m.sidebar_nav_label()}>
            <SidebarMenu>
              {/* Home is the map: the page itself, and lit on the places
                  pages over it too (the router lights Home on itself
                  alone). */}
              <NavLink
                href={paths()}
                label={m.sidebar_home()}
                icon={<Map />}
                current={atHome() ? 'page' : inPlaces() ? 'true' : undefined}
              />
              <Loading>
                <Show when={user()}>
                  <NavLink href={paths.records()} label={m.records_title()} icon={<Book />} />
                  <NavLink href={paths.people()} label={m.people_title()} icon={<Group />} />
                  <NavLink href={paths.sources()} label={m.sources_title()} icon={<Archive />} />
                </Show>
                <Show when={user()?.isAdmin}>
                  <NavLink href={paths.users()} label={m.users_title()} icon={<Team />} />
                </Show>
              </Loading>
            </SidebarMenu>
          </nav>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <AccountMenu />
      </SidebarFooter>
      <SidebarRail aria-label={fold()} title={fold()} />
    </Sidebar>
  );
}

/**
 * A link of the sidebar's navigation, its name a tooltip when folded. The
 * router marks it data-active (and aria-current) on its page and the pages
 * under it, which lights it. With `current`, the link says itself whether it
 * is the page ('page') or the page is in its section ('true'), which lights
 * it too; the router leaves an aria-current it didn't write alone.
 */
function NavLink(props: {
  href: string;
  label: string;
  icon: JSX.Element;
  current?: 'page' | 'true';
}) {
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        as="a"
        href={props.href}
        tooltip={props.label}
        aria-current={props.current}
        class="aria-[current=true]:bg-sidebar-accent aria-[current=true]:font-medium aria-[current=true]:text-sidebar-accent-foreground"
      >
        {props.icon}
        <span>{props.label}</span>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}

/** A keyboard shortcut: as shown ("⌘B") and as aria-keyshortcuts says it ("Meta+B"). */
export interface Shortcut {
  label: string;
  aria: string;
}

/**
 * The header's button for the sidebar (shadcn's SidebarTrigger): from md up
 * it folds the sidebar to its icons and back, below md it opens the sheet.
 * Its title names the `shortcut` that does the same, once the browser has
 * said which.
 */
export function SidebarToggle(props: { shortcut?: Shortcut | null }) {
  const sidebar = useSidebar();
  const label = () =>
    sidebar.isMobile()
      ? m.app_open_menu()
      : sidebar.open()
        ? m.sidebar_collapse()
        : m.sidebar_expand();
  return (
    <SidebarTrigger
      class="-ml-1"
      aria-controls="app-nav"
      aria-label={label()}
      aria-keyshortcuts={props.shortcut?.aria}
      title={props.shortcut ? `${label()} (${props.shortcut.label})` : label()}
    />
  );
}
