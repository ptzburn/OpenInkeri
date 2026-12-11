import { Title } from '@solidjs/meta';
import { useIsRouting } from '@solidjs/router';
import type { JSX } from '@solidjs/web';
import { Show, createMemo, isPending } from 'solid-js';
import { env } from 'virtual:solid-env/client';
import AddIcon from '~icons/ri/add-line';

import { Badge } from '~/components/ui/badge';
import { Button } from '~/components/ui/button';
import { Table, TableHead } from '~/components/ui/table';
import { getCurrentUser } from '~/data/session';
import { cn } from '~/lib/utils';
import { m } from '~/paraglide/messages.js';

// What the list pages share: the page frame (records, people, sources),
// what goes beside the heading, the dimming while the list is on its way
// (the places lists' too), the table's box and the header cell over its
// edit links. The edit pages have ./edit-page.tsx.

/** A list page: the tab title, the heading with what goes beside it (`aside`: a count, an Add button), the content. */
export default function ListPage(props: {
  title: string;
  /** The heading, when not the title (the Places pages are titled by their tab). */
  heading?: string;
  aside?: JSX.Element;
  children: JSX.Element;
}) {
  return (
    <main class="flex min-w-0 flex-1 flex-col gap-6 p-4 md:p-6">
      <Title>{`${props.title} - ${env.VITE_APP_NAME}`}</Title>
      <header class="flex flex-wrap items-center gap-2">
        <h1 class="text-2xl font-semibold tracking-tight">{props.heading ?? props.title}</h1>
        {props.aside}
      </header>
      {props.children}
    </main>
  );
}

/** How many the list has, beside the heading. */
export function CountBadge(props: { count: number | undefined }) {
  return <Badge variant="secondary">{props.count}</Badge>;
}

/** The list's Add button, at the header's right (unless `class` places it), for those who may add. */
export function AddLink(props: { href: string; label: string; class?: string }) {
  return (
    <Button
      render={(part) => <a {...part} href={props.href} />}
      size="sm"
      class={cn(props.class ?? 'ml-auto')}
    >
      <AddIcon aria-hidden="true" />
      {props.label}
    </Button>
  );
}

/**
 * Whether the reader may add and edit rows: an admin. The server functions
 * check the role again, so this only decides what is offered. `name` names
 * the memo for diagnostics.
 */
export function useCanEdit(name: string): () => boolean {
  const me = createMemo(() => getCurrentUser(), { name });
  return () => !!me()?.isAdmin;
}

/**
 * Whether the list is on its way: reloading (after a save), or a link from
 * it opening the next page, so a click shows at once. The list dims
 * meanwhile (ListBody).
 */
export function useListBusy(list: () => unknown): () => boolean {
  const isRouting = useIsRouting();
  return () => isRouting() || isPending(list);
}

/** The list's content, dimmed while `busy`; with nothing to show (`count` 0 or unknown), `empty` says so instead. */
export function ListBody(props: {
  busy: boolean;
  count: number | undefined;
  empty: JSX.Element;
  children: JSX.Element;
}) {
  return (
    <div class="transition-opacity" style={{ opacity: props.busy ? 0.5 : 1 }}>
      <Show
        when={props.count}
        fallback={<p class="py-6 text-center text-muted-foreground">{props.empty}</p>}
      >
        {props.children}
      </Show>
    </div>
  );
}

/** A table (shadcn's, scrolling sideways in its own box) in a bordered frame. */
export function TableBox(props: { children: JSX.Element }) {
  return (
    <div class="overflow-hidden rounded-lg border">
      <Table>{props.children}</Table>
    </div>
  );
}

/** The header cell over the edit links (EditLinkCell), for those who may edit. */
export function ActionsHeader(props: { when: boolean }) {
  return (
    <Show when={props.when}>
      <TableHead>
        <span class="sr-only">{m.records_col_actions()}</span>
      </TableHead>
    </Show>
  );
}
