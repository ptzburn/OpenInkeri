import { useMatch } from '@solidjs/router';
import type { JSX } from '@solidjs/web';
import { Loading, Show, createMemo } from 'solid-js';
import Archive from '~icons/ri/archive-line';
import Map from '~icons/ri/map-2-line';
import MapPin from '~icons/ri/map-pin-2-line';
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
 * The app's sidebar, composed as shadcn's sidebar-07 block: the app's name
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
  const inPlaces = useMatch(() => '/places/*');
  const sidebar = useSidebar();
  const fold = () => (sidebar.open() ? m.sidebar_collapse() : m.sidebar_expand());

  return (
    <Sidebar collapsible="icon" mobileTitle={m.sidebar_nav_label()}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton as="a" href={paths()} size="lg">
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
              <NavLink href={paths()} label={m.sidebar_home()} icon={<Map />} />
              <Loading>
                <Show when={user()}>
                  <NavLink href={paths.records()} label={m.records_title()} icon={<Book />} />
                  <NavLink href={paths.people()} label={m.people_title()} icon={<Group />} />
                  <NavLink href={paths.sources()} label={m.sources_title()} icon={<Archive />} />
                  {/* Opens the villages tab, and stays lit on the parishes
                      tab and the edit pages too (the router lights a link on
                      its own page and the pages under it only). */}
                  <NavLink
                    href={paths.places.villages()}
                    label={m.places_title()}
                    icon={<MapPin />}
                    section={!!inPlaces()}
                  />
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
 * router marks it data-active on its page and the pages under it (Home only
 * on itself), which lights it; `section` says the page is in its section
 * (aria-current="true", which the router leaves alone), and lights it too.
 */
function NavLink(props: { href: string; label: string; icon: JSX.Element; section?: boolean }) {
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        as="a"
        href={props.href}
        tooltip={props.label}
        aria-current={props.section ? 'true' : undefined}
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
