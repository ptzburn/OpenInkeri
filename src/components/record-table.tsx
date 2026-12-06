// The records table, as the records list shows one kind's page of it: one
// row per record, with the kind's columns, opening the record's page (its
// main name a link to it, the rest of the row a click away) and, for those
// who may edit, an edit link.
import { useNavigate } from '@solidjs/router';
import { For, Show } from 'solid-js';
import { dynamic } from '@solidjs/web';
import TwinsIcon from '~icons/ri/group-line';
import TripletsIcon from '~icons/ri/team-line';
import UnwedIcon from '~icons/ri/link-unlink';

import EditLinkCell from '~/components/edit-link-cell';
import { ActionsHeader, TableBox } from '~/components/list-page';
import { Badge } from '~/components/ui/badge';
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '~/components/ui/table';
import type { RecordRow } from '~/data/records';
import { formatPartialDate, localName, localTerm } from '~/lib/format';
import type { RecordKind } from '~/lib/record-kinds';
import { cn } from '~/lib/utils';
import { m } from '~/paraglide/messages.js';

/**
 * The table of `rows`, all of `kind`; `viewHref` gives a row's page, and
 * `editHref` its edit link, for those who may edit.
 */
export default function RecordTable(props: {
  kind: RecordKind;
  rows: RecordRow[];
  canEdit: boolean;
  viewHref: (row: RecordRow) => string;
  editHref: (row: RecordRow) => string;
}) {
  return (
    <TableBox>
      <TableHeader>
        <TableRow>
          <For each={columns[props.kind]}>{(label) => <TableHead>{label()}</TableHead>}</For>
          <ActionsHeader when={props.canEdit} />
        </TableRow>
      </TableHeader>
      <TableBody>
        {/* Keyed by id: a row already shown keeps its DOM across pages
            and searches. */}
        <For each={props.rows} keyed={(row) => row.id}>
          {(row) => (
            <RecordTableRow
              kind={props.kind}
              row={row()}
              viewHref={props.viewHref(row())}
              editHref={props.canEdit ? props.editHref(row()) : undefined}
            />
          )}
        </For>
      </TableBody>
    </TableBox>
  );
}

// The columns of each kind's table, before the edit link's.
const columns: Record<RecordKind, (() => string)[]> = {
  baptisms: [
    m.records_col_entry_no,
    m.records_col_born,
    m.records_col_baptised,
    m.records_col_child,
    m.records_col_father,
    m.records_col_mother,
    m.records_col_village,
    m.records_col_note,
  ],
  marriages: [
    m.records_col_entry_no,
    m.records_col_married,
    m.records_col_groom,
    m.records_col_bride,
    m.records_col_note,
  ],
  deaths: [
    m.records_col_entry_no,
    m.records_col_died,
    m.records_col_buried,
    m.records_col_deceased,
    m.records_col_age,
    m.records_col_death_place,
    m.records_col_cause,
    m.records_col_note,
  ],
  households: [m.records_col_village, m.records_col_household, m.records_col_people],
  taxpayers: [
    m.records_col_estate,
    m.records_col_village,
    m.records_col_farm,
    m.records_col_people,
  ],
};

// A status shown as an icon beside the name, its meaning in the tooltip and
// the accessible name, so a row of a parish register stays one line. Twins
// and triplets are tinted (`info`); being born out of wedlock isn't.
function StatusIcon(props: { icon: typeof TwinsIcon; label: string; class?: string }) {
  const Icon = dynamic(() => props.icon);
  return (
    <span class={['inline-flex shrink-0 text-muted-foreground', props.class]} title={props.label}>
      <Icon class="size-4" role="img" aria-label={props.label} />
    </span>
  );
}

const info = 'text-sky-600 dark:text-sky-500';
// A cell of names, places or words, which wraps (the dates and numbers
// don't), so the table fits the page as far as it can.
const wrap = 'min-w-28 whitespace-normal';

// The link to a record's page from its main name (or number): the name, or
// for a record without one a name for screen readers.
function Lead(props: { href: string; text: string }) {
  return (
    <a href={props.href} class="font-medium underline-offset-4 hover:underline">
      <Show when={props.text} fallback={<span class="sr-only">{m.record_view_open()}</span>}>
        {props.text}
      </Show>
    </a>
  );
}

function RecordTableRow(props: {
  kind: RecordKind;
  row: RecordRow;
  viewHref: string;
  editHref?: string;
}) {
  const navigate = useNavigate();
  const entryNo = () => <TableCell class="tabular-nums">{props.row.entryNo}</TableCell>;
  const date = (value: string | null) => (
    <TableCell class="tabular-nums">{formatPartialDate(value)}</TableCell>
  );
  const lost = () => (
    <Show when={props.row.lost}>
      <Badge variant="secondary">{m.records_lost()}</Badge>
    </Show>
  );
  const stillborn = () => (
    <Show when={props.row.stillborn}>
      <span class="text-muted-foreground italic">{m.records_stillborn()}</span>
    </Show>
  );
  // One line, cut short: all of it on hover. (A cell's own max-width doesn't
  // hold in a table's layout; a box inside it does.)
  const note = () => (
    <TableCell class="text-muted-foreground">
      <div class="max-w-56 truncate" title={props.row.note ?? undefined}>
        {props.row.note}
      </div>
    </TableCell>
  );

  return (
    // A click anywhere on the row but its links opens the record; the
    // keyboard has the main name's link.
    <TableRow
      class={cn('cursor-pointer', props.row.lost && 'text-muted-foreground')}
      onClick={(event: MouseEvent) => {
        if (!(event.target as Element).closest('a, button')) navigate(props.viewHref);
      }}
    >
      <Show when={props.kind === 'baptisms'}>
        {entryNo()}
        {date(props.row.birthDate)}
        {date(props.row.date)}
        <TableCell class={wrap}>
          <div class="flex flex-wrap items-center gap-1">
            {lost()}
            {stillborn()}
            <Lead href={props.viewHref} text={localName(props.row.child)} />
            <Show when={props.row.multipleBirth}>
              {(count) => (
                <Show
                  when={count() >= 3}
                  fallback={<StatusIcon icon={TwinsIcon} label={m.records_twins()} class={info} />}
                >
                  <StatusIcon icon={TripletsIcon} label={m.records_triplets()} class={info} />
                </Show>
              )}
            </Show>
            <Show when={props.row.illegitimate}>
              <StatusIcon icon={UnwedIcon} label={m.records_illegitimate()} />
            </Show>
          </div>
        </TableCell>
        <TableCell class={wrap}>{localName(props.row.father)}</TableCell>
        <TableCell class={wrap}>{localName(props.row.mother)}</TableCell>
        <TableCell class={wrap}>
          <Place place={props.row.village} asWritten={props.row.villageAsWritten} />
        </TableCell>
        {note()}
      </Show>
      <Show when={props.kind === 'marriages'}>
        {entryNo()}
        {date(props.row.date)}
        <TableCell class={wrap}>
          {lost()}
          <Spouse person={props.row.groom} href={props.viewHref} />
        </TableCell>
        <TableCell class={wrap}>
          <Spouse person={props.row.bride} />
        </TableCell>
        {note()}
      </Show>
      <Show when={props.kind === 'deaths'}>
        {entryNo()}
        {date(props.row.date)}
        {date(props.row.burialDate)}
        <TableCell class={wrap}>
          <div class="flex flex-wrap items-center gap-1">
            {lost()}
            {stillborn()}
            <Lead href={props.viewHref} text={localName(props.row.deceased)} />
          </div>
        </TableCell>
        <TableCell>{props.row.deceased?.age}</TableCell>
        <TableCell class={wrap}>
          <Place place={props.row.village} asWritten={props.row.villageAsWritten} />
        </TableCell>
        <TableCell class={wrap}>{props.row.cause}</TableCell>
        {note()}
      </Show>
      <Show when={props.kind === 'households'}>
        <TableCell class={wrap}>
          {lost()}
          <Place place={props.row.village} asWritten={props.row.villageAsWritten} />
        </TableCell>
        <TableCell class="tabular-nums">
          <Lead href={props.viewHref} text={props.row.holding?.holdingNo ?? ''} />
        </TableCell>
        <TableCell class="min-w-64 whitespace-normal">
          <Members members={props.row.members} />
        </TableCell>
      </Show>
      <Show when={props.kind === 'taxpayers'}>
        <TableCell class={wrap}>{props.row.holding?.estateText}</TableCell>
        <TableCell class={wrap}>
          {lost()}
          <Place place={props.row.village} asWritten={props.row.villageAsWritten} />
        </TableCell>
        <TableCell class="tabular-nums">
          <Lead href={props.viewHref} text={props.row.holding?.holdingNo ?? ''} />
        </TableCell>
        <TableCell class="min-w-64 whitespace-normal">
          <Members members={props.row.members} />
        </TableCell>
      </Show>
      <EditLinkCell href={props.editHref} label={m.record_edit_open()} />
    </TableRow>
  );
}

type Names = { ru: string | null; fi: string | null };

// The canonical place; the spelling in the source shows on hover when it
// differs, and stands in for the place when none was resolved.
function Place(props: { place: Names | null; asWritten: string | null }) {
  return (
    <span
      title={
        props.asWritten && props.asWritten !== props.place?.ru
          ? m.records_as_written({ text: props.asWritten })
          : undefined
      }
    >
      {localName(props.place) || props.asWritten}
    </span>
  );
}

// A bride or groom: the name (with `href`, a link to the record's page),
// then their age and where they lived.
function Spouse(props: { person: RecordRow['groom']; href?: string }) {
  return (
    <Show when={props.person}>
      {(p) => (
        <div class="flex flex-col">
          <Show when={props.href} fallback={<span class="font-medium">{localName(p())}</span>}>
            {(href) => <Lead href={href()} text={localName(p())} />}
          </Show>
          <span class="text-xs text-muted-foreground">
            <Show when={p().age}>{(age) => <>{m.records_age({ age: age() })}</>}</Show>
            <Show when={p().age && (p().residence || p().residenceAsWritten)}> · </Show>
            <Place place={p().residence} asWritten={p().residenceAsWritten} />
          </span>
        </div>
      )}
    </Show>
  );
}

// A household's or farm's people, one a line: the name, how they belong to
// it, and what the list says of them.
function Members(props: { members: RecordRow['members'] }) {
  return (
    <ul class="flex flex-col gap-0.5">
      <For each={props.members} keyed={(p) => p.id}>
        {(p) => (
          <li>
            <span class="font-medium">{localName(p())}</span>
            <Show when={localTerm(p().relation) || p().relationAsWritten}>
              {(relation) => (
                <span
                  class="text-muted-foreground"
                  title={
                    p().relation && p().relationAsWritten !== p().relation?.ru
                      ? (p().relationAsWritten ?? undefined)
                      : undefined
                  }
                >
                  {` — ${relation()}`}
                </span>
              )}
            </Show>
            <Show when={p().hasWife}>
              <span class="text-muted-foreground">{`, ${m.records_with_wife()}`}</span>
            </Show>
            <Show when={p().birthDate || p().deathDate}>
              <span class="text-xs whitespace-nowrap text-muted-foreground tabular-nums">
                {` · ${formatPartialDate(p().birthDate)} – ${formatPartialDate(p().deathDate)}`}
              </span>
            </Show>
            <Show when={p().note}>
              {(note) => <span class="block text-xs text-muted-foreground">{note()}</span>}
            </Show>
          </li>
        )}
      </For>
    </ul>
  );
}
