import { useNavigate, useSearchParams } from '@solidjs/router';
import { defineFileRoute } from '@solidjs/router/fs';
import { For, Show, createMemo, createSignal } from 'solid-js';
import RecordsIcon from '~icons/ri/book-open-line';
import ChevronIcon from '~icons/ri/arrow-right-s-line';
import DeleteIcon from '~icons/ri/delete-bin-line';
import EditIcon from '~icons/ri/pencil-line';
import ImageIcon from '~icons/ri/image-line';
import MoreIcon from '~icons/ri/more-fill';

import type { QueryData } from '~/lib/query-data';
import { localName, yearSpan } from '~/lib/format';
import { photoUrl } from '~/lib/photos';
import { stringParams } from '~/lib/route-params';
import { type RecordKind, isRecordKind, recordKinds } from '~/lib/record-kinds';
import { recordKindLabels } from '~/components/labels';
import { DeleteDialog } from '~/components/form-fields';
import ListPage, {
  ActionsHeader,
  AddLink,
  ListBody,
  TableBox,
  useCanEdit,
  useListBusy,
} from '~/components/list-page';
import { NavTab, NavTabs } from '~/components/nav-tabs';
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
import { type SourceRow, deleteSource, getSources } from '~/data/sources';
import { m } from '~/paraglide/messages.js';
import { paths } from '~/router';
import type { Crumbs } from '~/lib/breadcrumbs';

// Signed-in users only: getSources redirects a signed-out visitor to
// sign-in (src/data/sources.ts). A few dozen sources at most: no search and
// no pages; ?kind= narrows the list to one type, as the records list's tabs
// do.
const crumbs: Crumbs = () => [{ label: m.sources_title() }];

export const route = defineFileRoute('/sources/', {
  info: { crumbs },
  search: stringParams('kind'),
  preload: () => void getSources(),
});

/**
 * The sources: a table of them (on a phone, a list), all or of one type,
 * each saying how far it is transcribed: its numbered page photos with
 * records. A row opens its source; its records count opens its records. An
 * admin's row has a menu with Show records, Edit and Delete, the list's one
 * confirmation.
 */
export default function Sources() {
  const [search] = useSearchParams(paths.sources);
  const list = createMemo((): Promise<QueryData<typeof getSources>> => getSources(), {
    name: 'sources-list',
  });
  // Read first here, on the server as in the browser, so the router sets
  // the search params up under the same owner on both (as the records list
  // does): read first inside the tabs on one side only, they shifted the
  // hydration keys of the tabs after them.
  const kind = createMemo(
    (): RecordKind | null => (isRecordKind(search.kind) ? search.kind : null),
    {
      name: 'sources-kind',
    },
  );
  const shown = () => {
    const narrowed = kind();
    const all = list() ?? [];
    return narrowed ? all.filter((source) => source.kind === narrowed) : all;
  };
  const ofKind = (k: RecordKind) => (list() ?? []).filter((source) => source.kind === k).length;
  const busy = useListBusy(list);
  const canEdit = useCanEdit('sources-me');
  // The source an admin asked to delete, which the one dialog confirms.
  const [deleting, setDeleting] = createSignal<SourceRow | null>(null, {
    name: 'sources-deleting',
  });
  const [deleteOpen, setDeleteOpen] = createSignal(false, { name: 'sources-delete-open' });
  const askDelete = (source: SourceRow) => {
    setDeleting(source);
    setDeleteOpen(true);
  };
  const actions = (source: SourceRow): SourceActions | undefined =>
    canEdit()
      ? {
          editHref: paths.sources(source.id).edit(),
          onDelete: () => askDelete(source),
        }
      : undefined;

  return (
    <ListPage
      title={m.sources_title()}
      aside={
        <Show when={canEdit()}>
          <AddLink href={paths.sources.new()} label={m.sources_add()} />
        </Show>
      }
    >
      <NavTabs label={m.sources_kinds_label()} class="self-start">
        <NavTab href={paths.sources()} current={!kind()}>
          {m.sources_kind_all()}
          <Badge variant="secondary">{list()?.length ?? ''}</Badge>
        </NavTab>
        <For each={recordKinds}>
          {(k) => (
            <NavTab href={paths.sources({ kind: k })} current={k === kind()}>
              {recordKindLabels[k]()}
              <Badge variant="secondary">{list() ? ofKind(k) : ''}</Badge>
            </NavTab>
          )}
        </For>
      </NavTabs>
      <ListBody
        busy={busy()}
        count={shown().length}
        empty={kind() ? m.sources_empty_kind() : m.sources_empty()}
      >
        {/* A table from md up; on a phone, a list. */}
        <div class="max-md:hidden">
          <TableBox>
            <TableHeader>
              <TableRow>
                <TableHead>{m.sources_col_title()}</TableHead>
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
      {/* One confirmation for the list, for the row whose menu asked. */}
      <Show when={canEdit()}>
        <DeleteDialog
          action={deleteSource}
          id={deleting()?.id ?? 0}
          version={deleting()?.version ?? 0}
          title={m.source_delete()}
          text={m.source_delete_text()}
          inUse={
            deleting()?.records ? m.source_delete_in_use({ count: deleting()!.records }) : undefined
          }
          deleted={m.source_deleted({ title: deleting()?.title ?? '' })}
          open={deleteOpen()}
          onOpenChange={setDeleteOpen}
        />
      </Show>
    </ListPage>
  );
}

/** What an admin can do with a source from the list: edit it, or ask to delete it. */
interface SourceActions {
  editHref: string;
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
        <div class="flex items-center gap-2">
          <Badge variant="outline">{recordKindLabels[props.source.kind]()}</Badge>
          <a href={sourceHref()} class="font-medium underline-offset-4 hover:underline">
            {props.source.title}
          </a>
        </div>
        <Show when={props.source.archiveReference}>
          {(reference) => (
            <span class="mt-1 block text-xs text-muted-foreground">{reference()}</span>
          )}
        </Show>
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
                <DropdownMenuItem render={(part) => <a {...part} href={actions().editHref} />}>
                  <EditIcon aria-hidden="true" />
                  {m.source_edit_open()}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                {/* Picked once the menu has closed: the dialog opens. */}
                <DropdownMenuItem variant="destructive" onSelect={() => actions().onDelete()}>
                  <DeleteIcon aria-hidden="true" />
                  {m.source_delete()}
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
