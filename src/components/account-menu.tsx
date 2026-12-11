import { Loading, Show, createMemo } from 'solid-js';
import AccountIcon from '~icons/ri/account-circle-line';
import ExpandIcon from '~icons/ri/expand-up-down-line';
import SignInIcon from '~icons/ri/login-box-line';
import SignOutIcon from '~icons/ri/logout-box-r-line';

import {
  ResponsiveMenu,
  ResponsiveMenuItem,
  ResponsiveMenuSeparator,
} from '~/components/responsive-menu';
import UserAvatar from '~/components/user-avatar';
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSkeleton,
} from '~/components/ui/sidebar';
import { getCurrentUser, signOut } from '~/data/session';
import { m } from '~/paraglide/messages.js';
import { paths } from '~/router';

// The sidebar's user menu, as shadcn's NavUser: the user's avatar, name and
// email, opening a menu (a drawer on a phone) with their account page and
// Sign out; or a Sign in link. The read is the same cached query the pages
// use, so it costs no extra request. Folded to its icons, the sidebar shows
// only the avatar or the sign-in icon.
export default function AccountMenu() {
  const user = createMemo(() => getCurrentUser(), { name: 'account-menu-user' });
  // Sign out posts this form: a menu item can't be a submit button of a
  // form outside the menu's portal.
  let signOutForm: HTMLFormElement | undefined;

  return (
    <SidebarMenu>
      <Loading
        fallback={
          <SidebarMenuItem>
            <SidebarMenuSkeleton showIcon />
          </SidebarMenuItem>
        }
      >
        <Show
          when={user()}
          fallback={
            <SidebarMenuItem>
              <SidebarMenuButton as="a" href={paths['sign-in']()} tooltip={m.account_sign_in()}>
                <SignInIcon />
                <span>{m.account_sign_in()}</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          }
        >
          {(current) => {
            const card = () => (
              <>
                <UserAvatar name={current().name} image={current().image} />
                <div class="grid flex-1 text-left text-sm leading-tight">
                  <span class="truncate font-medium">{current().name}</span>
                  <span class="truncate text-xs text-muted-foreground">{current().email}</span>
                </div>
              </>
            );
            return (
              <SidebarMenuItem>
                <form ref={(el) => (signOutForm = el)} action={signOut} method="post" hidden />
                <ResponsiveMenu
                  label={m.account_title()}
                  renderTrigger={(part) => (
                    <SidebarMenuButton
                      {...part}
                      size="lg"
                      class="data-open:bg-sidebar-accent data-open:text-sidebar-accent-foreground"
                    />
                  )}
                  icon={
                    <>
                      {card()}
                      <ExpandIcon class="ml-auto size-4" />
                    </>
                  }
                  header={
                    <div class="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
                      {card()}
                    </div>
                  }
                  placement="right-end"
                  contentClass="w-(--kb-popper-anchor-width) min-w-56 rounded-lg"
                >
                  <ResponsiveMenuItem href={paths.account()} icon={<AccountIcon />}>
                    {m.account_title()}
                  </ResponsiveMenuItem>
                  <ResponsiveMenuSeparator />
                  <ResponsiveMenuItem
                    icon={<SignOutIcon />}
                    onSelect={() => signOutForm?.requestSubmit()}
                  >
                    {m.account_sign_out()}
                  </ResponsiveMenuItem>
                </ResponsiveMenu>
              </SidebarMenuItem>
            );
          }}
        </Show>
      </Loading>
    </SidebarMenu>
  );
}
