import { Loading, Show, createMemo } from 'solid-js';
import AccountIcon from '~icons/ri/account-circle-line';
import ExpandIcon from '~icons/ri/expand-up-down-line';
import SignOutIcon from '~icons/ri/logout-box-r-line';

import UserAvatar from '~/components/user-avatar';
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
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSkeleton,
} from '~/components/ui/sidebar';
import { getCurrentUser, signOut } from '~/data/session';
import { m } from '~/paraglide/messages.js';
import { paths } from '~/router';

// The sidebar's user menu, as shadcn's NavUser: the user's avatar, name and
// email, opening a menu (a sheet on a phone) with their account page and
// Sign out. Signed out there is none: the header's Sign in stands in for it
// (sign-in-button.tsx). The read is the same cached query the pages use, so
// it costs no extra request. Folded to its icons, the sidebar shows only the
// avatar.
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
        <Show when={user()}>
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
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={(part) => (
                      <SidebarMenuButton
                        {...part}
                        size="lg"
                        class="data-open:bg-sidebar-accent data-open:text-sidebar-accent-foreground"
                      />
                    )}
                  >
                    {card()}
                    <ExpandIcon class="ml-auto size-4" aria-hidden="true" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    side="right"
                    align="end"
                    class="w-(--anchor-width) min-w-56 rounded-lg"
                  >
                    <DropdownMenuGroup>
                      <DropdownMenuLabel class="p-0 font-normal">
                        <div class="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
                          {card()}
                        </div>
                      </DropdownMenuLabel>
                    </DropdownMenuGroup>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem render={(part) => <a {...part} href={paths.account()} />}>
                      <AccountIcon aria-hidden="true" />
                      {m.account_title()}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onSelect={() => signOutForm?.requestSubmit()}>
                      <SignOutIcon aria-hidden="true" />
                      {m.account_sign_out()}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </SidebarMenuItem>
            );
          }}
        </Show>
      </Loading>
    </SidebarMenu>
  );
}
