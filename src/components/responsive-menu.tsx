import type { JSX } from '@solidjs/web';
import { Show, createContext, createSignal, onFlush, untrack, useContext } from 'solid-js';
import CheckIcon from '~icons/ri/check-line';

import { DESKTOP_QUERY } from '~/components/responsive-dialog';
import { Button, buttonVariants } from '~/components/ui/button';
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
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from '~/components/ui/drawer';
import { Separator } from '~/components/ui/separator';
import { useMediaQuery } from '~/lib/hooks/use-media-query';
import { cn } from '~/lib/utils';

// A menu behind a button: shadcn's DropdownMenu from md up, a Drawer from the
// bottom on a phone, its items full-width buttons there (a finger's size, the
// thumb's reach). The items read which from the menu.

type Side = 'top' | 'right' | 'bottom' | 'left';
type Align = 'start' | 'center' | 'end';

interface MenuContext {
  desktop: () => boolean;
  /** Closes the drawer (the dropdown closes itself on a pick). */
  close: () => void;
}

const MenuContext = createContext<MenuContext>({ desktop: () => true, close: () => {} });

/**
 * The menu behind a ghost icon button: `icon` in it, `label` its name (and
 * title) and the drawer's heading. Or behind a button of the caller's
 * (`renderTrigger`, given the trigger's props to spread, with `icon` as its
 * content, which then names it), as shadcn's sidebar user menu is. `header`
 * heads the list (a dropdown's label, the drawer's header); the items are
 * `children` (ResponsiveMenuItem, ResponsiveMenuSeparator). The dropdown
 * opens at `placement`, under the button with its end at the button's by
 * default.
 */
export function ResponsiveMenu(props: {
  label: string;
  icon: JSX.Element;
  /** The button's size: shadcn's icon sizes. */
  size?: 'icon' | 'icon-sm' | 'icon-xs';
  renderTrigger?: (part: Record<string, unknown>) => JSX.Element;
  header?: JSX.Element;
  placement?: 'bottom-start' | 'bottom-end' | 'right-end' | 'top-end';
  /** The dropdown's classes, e.g. its width. */
  contentClass?: string;
  children: JSX.Element;
}) {
  const desktop = useMediaQuery(DESKTOP_QUERY);
  const [open, setOpen] = createSignal(false, { name: 'responsive-menu-open' });
  // The default button, named by `label`; a caller's button names itself.
  // Which, read once: a menu's button doesn't change.
  const trigger: Record<string, unknown> = untrack(() => {
    const render = props.renderTrigger;
    return render
      ? { render }
      : {
          class: buttonVariants({ variant: 'ghost', size: props.size ?? 'icon' }),
          'aria-label': props.label,
          title: props.label,
        };
  });
  const placement = () => (props.placement ?? 'bottom-end').split('-') as [Side, Align];
  return (
    <MenuContext value={{ desktop, close: () => setOpen(false) }}>
      <Show
        when={desktop()}
        fallback={
          <Drawer open={open()} onOpenChange={setOpen}>
            <DrawerTrigger {...trigger}>{props.icon}</DrawerTrigger>
            <DrawerContent>
              <DrawerHeader>
                <DrawerTitle class={props.header ? 'sr-only' : undefined}>
                  {props.label}
                </DrawerTitle>
                {props.header}
              </DrawerHeader>
              <div role="menu" aria-label={props.label} class="flex flex-col gap-1 px-4 pb-6">
                {props.children}
              </div>
            </DrawerContent>
          </Drawer>
        }
      >
        <DropdownMenu>
          <DropdownMenuTrigger {...trigger}>{props.icon}</DropdownMenuTrigger>
          <DropdownMenuContent
            side={placement()[0]}
            align={placement()[1]}
            class={cn('w-48', props.contentClass)}
          >
            <Show when={props.header}>
              <DropdownMenuGroup>
                <DropdownMenuLabel class="p-0 font-normal">{props.header}</DropdownMenuLabel>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
            </Show>
            {props.children}
          </DropdownMenuContent>
        </DropdownMenu>
      </Show>
    </MenuContext>
  );
}

/** A line between groups of a ResponsiveMenu's items. */
export function ResponsiveMenuSeparator() {
  const menu = useContext(MenuContext);
  return (
    <Show when={menu.desktop()} fallback={<Separator class="my-1" />}>
      <DropdownMenuSeparator />
    </Show>
  );
}

/**
 * An item of a ResponsiveMenu: a link (`href`) or an action (`onSelect`,
 * called once the menu has closed). `current` marks the one in use with a
 * tick; `variant="destructive"` is a delete.
 */
export function ResponsiveMenuItem(props: {
  href?: string;
  onSelect?: () => void;
  icon?: JSX.Element;
  variant?: 'default' | 'destructive';
  current?: boolean;
  lang?: string;
  children: JSX.Element;
}) {
  const menu = useContext(MenuContext);
  const content = () => (
    <>
      {props.icon}
      <span class="flex-1 text-left">{props.children}</span>
      <Show when={props.current}>
        <CheckIcon class="size-4" aria-hidden="true" />
      </Show>
    </>
  );
  const ariaCurrent = () => (props.current ? 'true' : undefined);
  const drawerClass = () =>
    cn(
      'w-full justify-start',
      props.variant === 'destructive' && 'text-destructive hover:text-destructive',
    );
  // Closes now, even if the pick navigates or opens a dialog.
  const picked = () => {
    onFlush(() => menu.close());
    props.onSelect?.();
  };
  return (
    <Show
      when={menu.desktop()}
      fallback={
        <Show
          when={props.href}
          fallback={
            <Button
              role="menuitem"
              variant="ghost"
              size="lg"
              lang={props.lang}
              aria-current={ariaCurrent()}
              class={drawerClass()}
              onClick={picked}
            >
              {content()}
            </Button>
          }
        >
          {(href) => (
            <Button
              render={(part) => <a {...part} href={href()} />}
              role="menuitem"
              variant="ghost"
              size="lg"
              lang={props.lang}
              aria-current={ariaCurrent()}
              class={drawerClass()}
              onClick={picked}
            >
              {content()}
            </Button>
          )}
        </Show>
      }
    >
      <Show
        when={props.href}
        fallback={
          <DropdownMenuItem
            lang={props.lang}
            aria-current={ariaCurrent()}
            variant={props.variant}
            onSelect={() => props.onSelect?.()}
          >
            {content()}
          </DropdownMenuItem>
        }
      >
        {(href) => (
          <DropdownMenuItem
            render={(part) => <a {...part} href={href()} />}
            lang={props.lang}
            aria-current={ariaCurrent()}
            variant={props.variant}
          >
            {content()}
          </DropdownMenuItem>
        )}
      </Show>
    </Show>
  );
}
