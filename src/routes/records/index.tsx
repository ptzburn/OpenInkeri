import { useSearchParams } from '@solidjs/router';
import { defineFileRoute } from '@solidjs/router/fs';
import { For, Show, createMemo } from 'solid-js';

import type { QueryData } from '~/lib/query-data';
import { recordKindLabels } from '~/components/labels';
import ListPage, { CountBadge, ListBody, useCanEdit, useListBusy } from '~/components/list-page';
import { NavTab, NavTabs } from '~/components/nav-tabs';
import RecordTable from '~/components/record-table';
import Pagination from '~/components/pagination';
import SearchBox from '~/components/search-box';
import { Badge } from '~/components/ui/badge';
import { type RecordKind, isRecordKind, recordKinds } from '~/lib/record-kinds';
import { getRecords } from '~/data/records';
import { localName } from '~/lib/format';
import { idParam, stringParams } from '~/lib/route-params';
import { m } from '~/paraglide/messages.js';
import { paths } from '~/router';
import type { Crumbs } from '~/lib/breadcrumbs';

const pageNumber = (page: string | undefined) => Number(page) || 1;
// Baptisms unless ?kind= names another kind.
const kindOf = (kind: string | undefined): RecordKind => (isRecordKind(kind) ? kind : 'baptisms');

// Signed-in users only: getRecords redirects a signed-out visitor to
// sign-in (src/data/records.ts). ?kind= is the kind of record, ?source= the
// source of that kind the list is narrowed to (the sources list links
// there), ?place= the locality it is narrowed to (the map links there), ?q=
// the search and ?page= the page, so all survive reloads and can be shared.
const crumbs: Crumbs = () => [{ label: m.records_title() }];

export const route = defineFileRoute('/records/', {
  info: { crumbs },
  search: stringParams('kind', 'q', 'page', 'source', 'place'),
  preload: ({ location }) => {
    const { kind, q, page, source, place } = location.query;
    const text = (value: unknown) => (typeof value === 'string' ? value : undefined);
    void getRecords(
      kindOf(text(kind)),
      text(q) ?? '',
      pageNumber(text(page)),
      idParam(text(source)),
      idParam(text(place)),
    );
  },
});

export default function Records() {
  const [search, setSearch] = useSearchParams(paths.records);
  const kind = createMemo(() => kindOf(search.kind), { name: 'records-kind' });
  const list = createMemo(
    (): Promise<QueryData<typeof getRecords>> =>
      getRecords(
        kind(),
        search.q ?? '',
        pageNumber(search.page),
        idParam(search.source),
        idParam(search.place),
      ),
    { name: 'records-list' },
  );
  const busy = useListBusy(list);
  const canEdit = useCanEdit('records-me');

  // A search goes in the URL in place of the current entry, from page 1.
  const searchFor = (value: string) =>
    setSearch({ q: value || undefined, page: undefined }, { replace: true });

  // Links keep the search and the locality; baptisms, the default kind,
  // and page 1 stay out of the URL. Pages keep the source too; another
  // kind's tab has none of its records.
  const link = (to: RecordKind, page = 1) =>
    paths.records({
      kind: to === 'baptisms' ? undefined : to,
      q: search.q,
      page: page > 1 ? String(page) : undefined,
      source: to === kind() ? search.source : undefined,
      place: search.place,
    });
  const pageLink = (page: number) => link(kind(), page);
  // Where the edit pages return to: this list as it is now.
  const listPlace = () => ({
    kind: search.kind,
    q: search.q,
    page: search.page,
    source: search.source,
    place: search.place,
  });

  return (
    <ListPage
      title={m.records_title()}
      aside={
        // No Add record: records are transcribed beside their page's photo.
        <CountBadge count={list()?.total} />
      }
    >
      {/* Every tab links to /records, so the current one is marked by kind.
          On a phone the row scrolls, from its start (centred, its start
          would be out of reach). */}
      <NavTabs label={m.records_kinds_label()}>
        <For each={recordKinds}>
          {(k) => (
            <NavTab href={link(k)} current={k === kind()}>
              {recordKindLabels[k]()}
              <Badge variant="secondary">{list()?.counts[k] ?? ''}</Badge>
            </NavTab>
          )}
        </For>
      </NavTabs>
      {/* The search form carries the kind along. */}
      <SearchBox
        value={search.q}
        onSearch={searchFor}
        name="records-search-input"
        label={m.records_search_label()}
        placeholder={m.records_search_placeholder()}
        class="max-w-md"
      >
        <Show when={kind() !== 'baptisms'}>
          <input type="hidden" name="kind" value={kind()} />
        </Show>
        <Show when={search.source}>
          {(source) => <input type="hidden" name="source" value={source()} />}
        </Show>
        <Show when={search.place}>
          {(place) => <input type="hidden" name="place" value={place()} />}
        </Show>
      </SearchBox>
      {/* The source the list is narrowed to, and the way back to all. */}
      <Show when={list()?.source}>
        {(source) => (
          <div class="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">{m.records_source({ title: source().title })}</Badge>
            <a
              href={paths.records({ kind: search.kind, q: search.q, place: search.place })}
              class="text-sm underline underline-offset-4 hover:text-muted-foreground"
            >
              {m.records_source_clear()}
            </a>
          </div>
        )}
      </Show>
      {/* The locality the list is narrowed to, and the way back to all. */}
      <Show when={list()?.place}>
        {(place) => (
          <div class="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">{m.records_place({ name: localName(place().names) })}</Badge>
            <a
              href={paths.records({ kind: search.kind, q: search.q, source: search.source })}
              class="text-sm underline underline-offset-4 hover:text-muted-foreground"
            >
              {m.records_place_clear()}
            </a>
          </div>
        )}
      </Show>
      <ListBody
        busy={busy()}
        count={list()?.records.length}
        empty={
          !list()?.counts[kind()]
            ? m.records_kind_empty()
            : search.q
              ? m.records_no_match({ search: search.q })
              : m.records_empty()
        }
      >
        <RecordTable
          kind={kind()}
          rows={list()?.records ?? []}
          canEdit={canEdit()}
          // The link carries the list's place, to return to it.
          viewHref={(row) => paths.records(row.id)(listPlace())}
          editHref={(row) => paths.records(row.id).edit(listPlace())}
        />
        <Pagination
          page={list()?.page ?? 1}
          pages={list()?.pages ?? 1}
          link={pageLink}
          label={m.records_pagination_label()}
        />
      </ListBody>
    </ListPage>
  );
}
