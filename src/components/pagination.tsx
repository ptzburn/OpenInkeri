import type { JSX } from '@solidjs/web';
import { Show } from 'solid-js';
import PreviousIcon from '~icons/ri/arrow-left-s-line';
import NextIcon from '~icons/ri/arrow-right-s-line';

import { Button } from '~/components/ui/button';
import { m } from '~/paraglide/messages.js';

/**
 * A long list's pages, as shadcn's data table ends: "Page 2 of 7" and the
 * previous and next links at the bottom right; nothing when it has a single
 * page. `link` builds a page's URL (keeping the list's search and filters).
 * Links, not buttons, so paging works before JavaScript loads.
 */
export default function Pagination(props: {
  page: number;
  pages: number;
  link: (page: number) => string;
  label: string;
}) {
  return (
    <Show when={props.pages > 1}>
      <nav aria-label={props.label} class="flex items-center justify-end gap-2">
        <span class="text-sm font-medium tabular-nums">
          {m.records_page_of({ page: props.page, pages: props.pages })}
        </span>
        <PageLink
          href={props.link(props.page - 1)}
          disabled={props.page <= 1}
          label={m.records_previous()}
        >
          <PreviousIcon aria-hidden="true" />
        </PageLink>
        <PageLink
          href={props.link(props.page + 1)}
          disabled={props.page >= props.pages}
          label={m.records_next()}
        >
          <NextIcon aria-hidden="true" />
        </PageLink>
      </nav>
    </Show>
  );
}

function PageLink(props: {
  href: string;
  disabled: boolean;
  label: string;
  children: JSX.Element;
}) {
  return (
    <Show
      when={!props.disabled}
      fallback={
        <Button variant="outline" size="icon-sm" disabled aria-label={props.label}>
          {props.children}
        </Button>
      }
    >
      <Button
        render={(part) => <a {...part} href={props.href} />}
        variant="outline"
        size="icon-sm"
        aria-label={props.label}
      >
        {props.children}
      </Button>
    </Show>
  );
}
