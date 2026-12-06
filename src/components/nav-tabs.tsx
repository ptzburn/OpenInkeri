import type { JSX } from '@solidjs/web';

import { buttonVariants } from '~/components/ui/button';
import { tabsListVariants } from '~/components/ui/tabs';
import { cn } from '~/lib/utils';

// Tabs that are links to pages (a list's sections, each its own URL): shadcn's
// tabs look, from the registry's own variants, over plain links rather than
// Kobalte's Tabs, whose roving focus can't leave a tab the route keeps
// selected. So each tab is a link the keyboard tabs to, that works before
// JavaScript loads and opens in a new tab; the current one says so with
// aria-current="page" (the router sets it on an exact match, or `current`).

/** The row of tabs, `label` naming it for screen readers. */
export function NavTabs(props: { label: string; class?: string; children: JSX.Element }) {
  return (
    <nav
      aria-label={props.label}
      class={cn(tabsListVariants(), 'h-9 max-w-full justify-start overflow-x-auto', props.class)}
    >
      {props.children}
    </nav>
  );
}

/** A tab: a link, lit while it is the page (`current`, else the router's exact match). */
export function NavTab(props: { href: string; current?: boolean; children: JSX.Element }) {
  return (
    <a
      href={props.href}
      aria-current={props.current ? 'page' : undefined}
      class={cn(
        buttonVariants({ variant: 'ghost', size: 'sm' }),
        'h-full flex-1 gap-1.5 border border-transparent px-2 text-foreground/60 hover:bg-transparent hover:text-foreground dark:text-muted-foreground dark:hover:bg-transparent dark:hover:text-foreground',
        'aria-[current=page]:bg-background aria-[current=page]:text-foreground aria-[current=page]:shadow-sm dark:aria-[current=page]:border-input dark:aria-[current=page]:bg-input/30',
      )}
    >
      {props.children}
    </a>
  );
}
