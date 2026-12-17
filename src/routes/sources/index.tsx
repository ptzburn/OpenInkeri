import { useNavigate, useSearchParams } from '@solidjs/router';
import { defineFileRoute } from '@solidjs/router/fs';
import { For, Show, createMemo, createSignal } from 'solid-js';
import AddIcon from '~icons/ri/add-line';
import RecordsIcon from '~icons/ri/book-open-line';
import ChevronIcon from '~icons/ri/arrow-right-s-line';
import CloseIcon from '~icons/ri/close-line';
import DeleteIcon from '~icons/ri/delete-bin-line';
import EditIcon from '~icons/ri/pencil-line';
import ImageIcon from '~icons/ri/image-line';
import MoreIcon from '~icons/ri/more-fill';

import type { QueryData } from '~/lib/query-data';
import { localName, yearSpan } from '~/lib/format';
import { photoUrl } from '~/lib/photos';
import { stringParams } from '~/lib/route-params';
import { type RecordKind, isRecordKind, recordKinds } from '~/lib/record-kinds';
import { foldForSearch } from '~/lib/search-text';
import {
  type SourceProgress,
  decadesOf,
  isSourceProgress,
  listParam,
  listToParam,
  progressOf,
  sourceProgresses,
} from '~/lib/source-filters';
import { recordKindLabels, sourceProgressLabels } from '~/components/labels';
import FacetFilter, { type FacetOption } from '~/components/facet-filter';
import { DeleteDialog } from '~/components/form-fields';
import ListPage, {
  ActionsHeader,
  CountBadge,
  ListBody,
  TableBox,
  useCanEdit,
  useListBusy,
} from '~/components/list-page';
import { NavTab, NavTabs } from '~/components/nav-tabs';
import SearchBox from '~/components/search-box';
import SourceDialog from '~/components/source-dialog';
import { sourceRecordsHref, transcribedPercent } from '~/components/source-links';
import { Badge } from '~/components/ui/badge';
import { Button } from '~/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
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
import { Progress } from '~/components/ui/progress';
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '~/components/ui/table';
import { getParishOptions } from '~/data/parishes';
import { type SourceRow, deleteSource, getSources } from '~/data/sources';
import { m } from '~/paraglide/messages.js';
import { paths } from '~/router';
import type { Crumbs } from '~/lib/breadcrumbs';

// Signed-in users only: getSources redirects a signed-out visitor to
// sign-in (src/data/sources.ts). A few dozen sources at most: no pages, and
// the list is narrowed here rather than by the server. ?kind= picks a type
// tab, as the records list's tabs do; ?q= searches titles and archive
// references; ?parish=, ?decade= and ?progress= hold the faceted filters'
// values, comma-separated. All of them survive reloads and can be shared.
const crumbs: Crumbs = () => [{ label: m.sources_title() }];

export const route = defineFileRoute('/sources/', {
  info: { crumbs },
  search: stringParams('kind', 'q', 'parish', 'decade', 'progress'),
  preload: () => void getSources(),
});

/** What narrows the list: the type tab, the search and the faceted filters. */
interface Filters {
  kind: RecordKind | null;
  q: string;
  parish: string[];
  decade: string[];
  progress: SourceProgress[];
}

/** The filters a count can leave out: a tab counts as though the type were its own, a facet's value as though its facet were untouched. */
type Facet = 'kind' | 'parish' | 'decade' | 'progress';

/** Whether `source` passes the filters, but for the one `skip` names. */
function passes(source: SourceRow, filters: Filters, skip?: Facet): boolean {
  if (skip !== 'kind' && filters.kind && source.kind !== filters.kind) return false;
  if (
    filters.q &&
    !foldForSearch(`${source.title} ${source.archiveReference ?? ''}`).includes(
      foldForSearch(filters.q),
    )
  ) {
    return false;
  }
  if (
    skip !== 'parish' &&
    filters.parish.length &&
    !filters.parish.includes(String(source.parishId))
  ) {
    return false;
  }
  if (
    skip !== 'decade' &&
    filters.decade.length &&
    !decadesOf(source).some((decade) => filters.decade.includes(String(decade)))
  ) {
    return false;
  }
  if (
    skip !== 'progress' &&
    filters.progress.length &&
    !filters.progress.includes(progressOf(source))
  )
    return false;
  return true;
}

/**
 * The sources: a table of them (on a phone, a list), all or of one type,
 * searched and narrowed by parish, decade and how far each is transcribed,
 * each saying how far it is. A row opens its source; its records count opens
 * its records. Admins add sources (a dialog), and an admin's row has a menu
 * with Show records, Edit source (the same dialog) and Delete source.
 */
export default function Sources() {
  const [search, setSearch] = useSearchParams(paths.sources);
  const list = createMemo((): Promise<QueryData<typeof getSources>> => getSources(), {
    name: 'sources-list',
  });
  // Read first here, on the server as in the browser, so the router sets
  // the search params up under the same owner on both (as the records list
  // does): read first inside the tabs on one side only, they shifted the
  // hydration keys of the tabs after them.
  const filters = createMemo(
    (): Filters => ({
      kind: isRecordKind(search.kind) ? search.kind : null,
      q: search.q?.trim() ?? '',
      parish: listParam(search.parish),
      decade: listParam(search.decade),
      progress: listParam(search.progress).filter(isSourceProgress),
    }),
    { name: 'sources-filters' },
  );
  const all = () => list() ?? [];
  const shown = createMemo(() => all().filter((source) => passes(source, filters())), {
    name: 'sources-shown',
  });
  // What each tab and each facet's value would show, the other filters kept.
  const counted = (facet: Facet, has: (source: SourceRow) => boolean) =>
    all().filter((source) => has(source) && passes(source, filters(), facet)).length;
  const ofKind = (k: RecordKind | null) => counted('kind', (source) => !k || source.kind === k);
  const parishOptions = createMemo(
    (): FacetOption[] => {
      const parishes = new Map<number, string>();
      for (const source of all()) {
        if (source.parishId !== null) parishes.set(source.parishId, localName(source.parish));
      }
      return [...parishes]
        .map(([id, label]) => ({
          value: String(id),
          label,
          count: counted('parish', (source) => source.parishId === id),
        }))
        .sort((a, b) => a.label.localeCompare(b.label));
    },
    { name: 'sources-parish-options' },
  );
  const decadeOptions = createMemo(
    (): FacetOption[] =>
      [...new Set(all().flatMap(decadesOf))]
        .sort((a, b) => a - b)
        .map((decade) => ({
          value: String(decade),
          label: m.sources_decade({ decade }),
          count: counted('decade', (source) => decadesOf(source).includes(decade)),
        })),
    { name: 'sources-decade-options' },
  );
  const progressOptions = createMemo(
    (): FacetOption[] =>
      sourceProgresses.map((progress) => ({
        value: progress,
        label: sourceProgressLabels[progress](),
        count: counted('progress', (source) => progressOf(source) === progress),
      })),
    { name: 'sources-progress-options' },
  );
  const filtered = () => {
    const f = filters();
    return !!(f.q || f.parish.length || f.decade.length || f.progress.length);
  };
  // Filters change the URL in place: the tabs are the list's history.
  const setFilter = (filter: 'parish' | 'decade' | 'progress', values: string[]) =>
    setSearch({ [filter]: listToParam(values) }, { replace: true });
  const searchFor = (value: string) => setSearch({ q: value || undefined }, { replace: true });
  const reset = () =>
    setSearch(
      { q: undefined, parish: undefined, decade: undefined, progress: undefined },
      { replace: true },
    );
  // A tab keeps the search and the filters.
  const tabHref = (kind?: RecordKind) =>
    paths.sources({
      kind,
      q: search.q,
      parish: search.parish,
      decade: search.decade,
      progress: search.progress,
    });
  const busy = useListBusy(list);
  const canEdit = useCanEdit('sources-me');
  // The edit dialog's parish choices, loaded with the page for admins, so
  // the dialog opens on its fields.
  const parishes = createMemo(
    (): Promise<QueryData<typeof getParishOptions>> | undefined =>
      canEdit() ? getParishOptions() : undefined,
    { name: 'sources-parishes' },
  );

  // The source a row's menu picked (none for a new one), and which dialog
  // acts on it. It stays while the dialog closes, so its text doesn't
  // change as it goes.
  const [target, setTarget] = createSignal<SourceRow | null>(null, { name: 'sources-target' });
  const [dialog, setDialog] = createSignal<'edit' | 'delete' | null>(null, {
    name: 'sources-dialog',
  });
  const act = (source: SourceRow | null, kind: 'edit' | 'delete') => {
    setTarget(source);
    setDialog(kind);
  };
  const closeOn = (open: boolean) => {
    if (!open) setDialog(null);
  };
  const actions = (source: SourceRow): SourceActions | undefined =>
    canEdit()
      ? { onEdit: () => act(source, 'edit'), onDelete: () => act(source, 'delete') }
      : undefined;

  return (
    <ListPage
      title={m.sources_title()}
      aside={
        <>
          <CountBadge count={list()?.length} />
          <Show when={canEdit()}>
            <Button size="sm" class="ml-auto" onClick={() => act(null, 'edit')}>
              <AddIcon aria-hidden="true" />
              {m.sources_add()}
            </Button>
          </Show>
        </>
      }
    >
      <NavTabs label={m.sources_kinds_label()} class="self-start">
        <NavTab href={tabHref()} current={!filters().kind}>
          {m.sources_kind_all()}
          <Badge variant="secondary">{list() ? ofKind(null) : ''}</Badge>
        </NavTab>
        <For each={recordKinds}>
          {(k) => (
            <NavTab href={tabHref(k)} current={k === filters().kind}>
              {recordKindLabels[k]()}
              <Badge variant="secondary">{list() ? ofKind(k) : ''}</Badge>
            </NavTab>
          )}
        </For>
      </NavTabs>
      <div class="flex flex-col gap-4">
        <div class="flex flex-wrap items-center gap-2">
          <SearchBox
            value={search.q}
            onSearch={searchFor}
            name="sources-search-input"
            label={m.sources_search_label()}
            placeholder={m.sources_search_placeholder()}
            class="w-full sm:w-64"
          >
            {/* Before JavaScript loads, a search keeps the tab and the filters. */}
            <For each={['kind', 'parish', 'decade', 'progress'] as const}>
              {(param) => (
                <Show when={search[param]}>
                  {(value) => <input type="hidden" name={param} value={value()} />}
                </Show>
              )}
            </For>
          </SearchBox>
          <Show when={parishOptions().length}>
            <FacetFilter
              label={m.sources_col_parish()}
              options={parishOptions()}
              selected={filters().parish}
              onChange={(values) => setFilter('parish', values)}
            />
          </Show>
          <Show when={decadeOptions().length}>
            <FacetFilter
              label={m.sources_col_years()}
              options={decadeOptions()}
              selected={filters().decade}
              onChange={(values) => setFilter('decade', values)}
            />
          </Show>
          <FacetFilter
            label={m.sources_filter_progress()}
            options={progressOptions()}
            selected={filters().progress}
            onChange={(values) => setFilter('progress', values)}
          />
          <Show when={filtered()}>
            <Button variant="ghost" size="sm" onClick={reset}>
              {m.list_filter_reset()}
              <CloseIcon aria-hidden="true" />
            </Button>
          </Show>
        </div>
        <ListBody
          busy={busy()}
          count={shown().length}
          empty={
            filtered()
              ? m.sources_no_match()
              : filters().kind
                ? m.sources_empty_kind()
                : m.sources_empty()
          }
        >
          {/* A table from md up; on a phone, a list. */}
          <div class="max-md:hidden">
            <TableBox>
              <TableHeader>
                <TableRow>
                  <TableHead>{m.sources_col_source()}</TableHead>
                  <TableHead>{m.sources_col_kind()}</TableHead>
                  <TableHead>{m.sources_col_parish()}</TableHead>
                  <TableHead>{m.sources_col_years()}</TableHead>
                  <TableHead class="text-right">{m.sources_col_records()}</TableHead>
                  <TableHead class="text-right">{m.sources_col_pages()}</TableHead>
                  <TableHead>{m.sources_col_transcribed()}</TableHead>
                  <ActionsHeader when={canEdit()} />
                </TableRow>
              </TableHeader>
              <TableBody>
                <For each={shown()} keyed={(source) => source.id}>
                  {(source) => <SourceTableRow source={source()} actions={actions(source())} />}
                </For>
              </TableBody>
            </TableBox>
          </div>
          <ItemGroup class="md:hidden">
            <For each={shown()} keyed={(source) => source.id}>
              {(source) => <SourceItem source={source()} />}
            </For>
          </ItemGroup>
        </ListBody>
      </div>
      <Show when={canEdit()}>
        <SourceDialog
          source={target()}
          parishes={parishes()}
          open={dialog() === 'edit'}
          onOpenChange={closeOn}
        />
        <DeleteDialog
          action={deleteSource}
          id={target()?.id ?? 0}
          version={target()?.version ?? 0}
          title={m.source_delete()}
          text={m.source_delete_text()}
          inUse={
            target()?.records ? m.source_delete_in_use({ count: target()!.records }) : undefined
          }
          deleted={m.source_deleted({ title: target()?.title ?? '' })}
          open={dialog() === 'delete'}
          onOpenChange={closeOn}
        />
      </Show>
    </ListPage>
  );
}

/** What an admin can do with a source from the list: edit it, or ask to delete it. */
interface SourceActions {
  onEdit: () => void;
  onDelete: () => void;
}

// What the source is, after its title: type, parish, years.
const describe = (source: SourceRow) =>
  [
    recordKindLabels[source.kind](),
    localName(source.parish),
    yearSpan(source.yearFrom, source.yearTo),
  ]
    .filter(Boolean)
    .join(' · ');

/** How far a source is transcribed: a bar and its percent, or that it has no photos. */
function Transcribed(props: { source: SourceRow; class?: string }) {
  return (
    <Show
      when={props.source.pages}
      fallback={<span class="text-sm text-muted-foreground">{m.sources_no_photos()}</span>}
    >
      <div class={['flex items-center gap-2', props.class]}>
        <Progress
          value={transcribedPercent(props.source)}
          aria-label={m.sources_transcribed_of({
            done: props.source.transcribed,
            count: props.source.numbered,
          })}
          class="w-24"
        />
        <span class="text-xs text-muted-foreground tabular-nums">
          {transcribedPercent(props.source)}%
        </span>
      </div>
    </Show>
  );
}

function SourceTableRow(props: { source: SourceRow; actions?: SourceActions }) {
  // The row opens the source (its page photos, where an admin transcribes
  // its records): its title is the link, and a click anywhere else on the
  // row follows it, but for the row's own links and buttons (the records
  // count, its menu).
  const sourceHref = () => paths.sources(props.source.id)();
  const navigate = useNavigate();
  const open = (event: MouseEvent) => {
    if (event.target instanceof Element && event.target.closest('a, button, [role=menu]')) return;
    navigate(sourceHref());
  };
  return (
    <TableRow class="cursor-pointer" onClick={open}>
      <TableCell class="min-w-56 whitespace-normal">
        <a href={sourceHref()} class="font-medium underline-offset-4 hover:underline">
          {props.source.title}
        </a>
        <Show when={props.source.archiveReference}>
          {(reference) => (
            <span class="mt-1 block text-xs text-muted-foreground">{reference()}</span>
          )}
        </Show>
      </TableCell>
      <TableCell>
        <Badge variant="outline">{recordKindLabels[props.source.kind]()}</Badge>
      </TableCell>
      <TableCell>{localName(props.source.parish)}</TableCell>
      <TableCell class="tabular-nums">
        {yearSpan(props.source.yearFrom, props.source.yearTo)}
      </TableCell>
      <TableCell class="text-right tabular-nums">
        <Show when={props.source.records} fallback={0}>
          <a
            href={sourceRecordsHref(props.source)}
            class="underline underline-offset-4 hover:text-muted-foreground"
          >
            {props.source.records}
          </a>
        </Show>
      </TableCell>
      <TableCell class="text-right tabular-nums">{props.source.pages}</TableCell>
      <TableCell>
        <Transcribed source={props.source} />
      </TableCell>
      <Show when={props.actions}>
        {(actions) => (
          <TableCell class="w-10 text-right">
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
              <DropdownMenuContent align="end" class="w-48">
                <DropdownMenuItem
                  render={(part) => <a {...part} href={sourceRecordsHref(props.source)} />}
                >
                  <RecordsIcon aria-hidden="true" />
                  {m.sources_show_records()}
                </DropdownMenuItem>
                {/* Picked once the menu has closed: the dialog opens. */}
                <DropdownMenuItem onSelect={() => actions().onEdit()}>
                  <EditIcon aria-hidden="true" />
                  {m.source_edit_menu()}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onSelect={() => actions().onDelete()}>
                  <DeleteIcon aria-hidden="true" />
                  {m.source_delete_menu()}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </TableCell>
        )}
      </Show>
    </TableRow>
  );
}

/** A source on a phone: its first photo, its title and what it is, its counts and how far it is transcribed. */
function SourceItem(props: { source: SourceRow }) {
  return (
    <Item as="a" href={paths.sources(props.source.id)()} variant="outline">
      <ItemMedia variant="image">
        <Show
          when={props.source.cover}
          fallback={
            <span class="flex size-full items-center justify-center bg-muted text-muted-foreground">
              <ImageIcon class="size-5" aria-hidden="true" />
            </span>
          }
        >
          {(key) => <img src={photoUrl('thumbs', key())} alt="" loading="lazy" />}
        </Show>
      </ItemMedia>
      <ItemContent class="min-w-0">
        <ItemTitle class="line-clamp-2">{props.source.title}</ItemTitle>
        <ItemDescription>{describe(props.source)}</ItemDescription>
        <ItemDescription>
          {m.sources_records({ count: props.source.records })} ·{' '}
          {m.sources_pages({ count: props.source.pages })}
        </ItemDescription>
        <Show when={props.source.pages}>
          <Transcribed source={props.source} class="mt-1" />
        </Show>
      </ItemContent>
      <ItemActions>
        <ChevronIcon class="size-4 text-muted-foreground" aria-hidden="true" />
      </ItemActions>
    </Item>
  );
}
