import { useNavigate } from '@solidjs/router';
import { defineFileRoute } from '@solidjs/router/fs';
import { For, Show, createMemo } from 'solid-js';

import type { QueryData } from '~/lib/query-data';
import { localName, yearSpan } from '~/lib/format';
import { type SourceLanguage, sourceLanguages } from '~/lib/record-kinds';
import { recordKindLabels, sourceLanguageLabels } from '~/components/labels';
import EditLinkCell from '~/components/edit-link-cell';
import ListPage, {
  ActionsHeader,
  AddLink,
  ListBody,
  TableBox,
  useCanEdit,
  useListBusy,
} from '~/components/list-page';
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '~/components/ui/table';
import { type SourceRow, getSources } from '~/data/sources';
import { m } from '~/paraglide/messages.js';
import { paths } from '~/router';
import type { Crumbs } from '~/lib/breadcrumbs';

// Signed-in users only: getSources redirects a signed-out visitor to
// sign-in (src/data/sources.ts). A few dozen sources at most: no search and
// no pages.
const crumbs: Crumbs = () => [{ label: m.sources_title() }];

export const route = defineFileRoute('/sources/', {
  info: { crumbs },
  preload: () => void getSources(),
});

export default function Sources() {
  const list = createMemo((): Promise<QueryData<typeof getSources>> => getSources(), {
    name: 'sources-list',
  });
  const busy = useListBusy(list);
  const canEdit = useCanEdit('sources-me');

  return (
    <ListPage
      title={m.sources_title()}
      aside={
        <Show when={canEdit()}>
          <AddLink href={paths.sources.new()} label={m.sources_add()} />
        </Show>
      }
    >
      <ListBody busy={busy()} count={list()?.length} empty={m.sources_empty()}>
        <TableBox>
          <TableHeader>
            <TableRow>
              <TableHead>{m.sources_col_title()}</TableHead>
              <TableHead>{m.sources_col_kind()}</TableHead>
              <TableHead>{m.sources_col_parish()}</TableHead>
              <TableHead>{m.sources_col_years()}</TableHead>
              <TableHead>{m.sources_col_language()}</TableHead>
              <TableHead class="text-right">{m.sources_col_records()}</TableHead>
              <TableHead class="text-right">{m.sources_col_pages()}</TableHead>
              <TableHead>{m.form_note()}</TableHead>
              <ActionsHeader when={canEdit()} />
            </TableRow>
          </TableHeader>
          <TableBody>
            <For each={list() ?? []} keyed={(source) => source.id}>
              {(source) => (
                <SourceTableRow
                  source={source()}
                  canEdit={canEdit()}
                  editHref={canEdit() ? paths.sources(source().id).edit() : undefined}
                />
              )}
            </For>
          </TableBody>
        </TableBox>
      </ListBody>
    </ListPage>
  );
}

// A language's name, or its code when the app has no name for it.
const languageName = (code: string | null) =>
  sourceLanguages.find((l) => l === code) ? sourceLanguageLabels[code as SourceLanguage]() : code;

function SourceTableRow(props: { source: SourceRow; canEdit: boolean; editHref?: string }) {
  // The row opens the source (its page photos, where an admin transcribes
  // its records): its title is the link, and a click anywhere else on the
  // row follows it, but for the row's own links (the records count, Edit).
  // The records count opens the source's records.
  const recordsHref = () =>
    paths.records({
      kind: props.source.kind === 'baptisms' ? undefined : props.source.kind,
      source: String(props.source.id),
    });
  const sourceHref = () => paths.sources(props.source.id)();
  const navigate = useNavigate();
  const open = (event: MouseEvent) => {
    if (event.target instanceof Element && event.target.closest('a, button')) return;
    navigate(sourceHref());
  };
  return (
    <TableRow class="cursor-pointer" onClick={open}>
      <TableCell class="min-w-56 whitespace-normal">
        <a href={sourceHref()} class="font-medium underline-offset-4 hover:underline">
          {props.source.title}
        </a>
        <Show when={props.source.archiveReference}>
          {(reference) => <span class="block text-xs text-muted-foreground">{reference()}</span>}
        </Show>
      </TableCell>
      <TableCell>{recordKindLabels[props.source.kind]()}</TableCell>
      <TableCell>{localName(props.source.parish)}</TableCell>
      <TableCell class="tabular-nums">
        {yearSpan(props.source.yearFrom, props.source.yearTo)}
      </TableCell>
      <TableCell>{languageName(props.source.language)}</TableCell>
      <TableCell class="text-right tabular-nums">
        <Show when={props.source.records} fallback={0}>
          <a href={recordsHref()} class="underline underline-offset-4 hover:text-muted-foreground">
            {props.source.records}
          </a>
        </Show>
      </TableCell>
      <TableCell class="text-right tabular-nums">{props.source.pages}</TableCell>
      <TableCell
        class="max-w-64 truncate text-muted-foreground"
        title={props.source.note ?? undefined}
      >
        {props.source.note}
      </TableCell>
      <EditLinkCell href={props.editHref} label={m.source_edit_open()} />
    </TableRow>
  );
}
