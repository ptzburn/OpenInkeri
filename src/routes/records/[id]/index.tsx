import { Title } from '@solidjs/meta';
import { type RouteProps, useSearchParams } from '@solidjs/router';
import { defineFileRoute } from '@solidjs/router/fs';
import type { JSX } from '@solidjs/web';
import { For, Show, createMemo, isPending } from 'solid-js';
import { env } from 'virtual:solid-env/client';
import PhotoIcon from '~icons/ri/image-line';
import EditIcon from '~icons/ri/pencil-line';

import {
  baptismLocationLabels,
  personaRoleLabels,
  recordDateLabels,
  recordKindLabels,
  recordStatusLabels,
  sexLabels,
  sourceLanguageLabels,
} from '~/components/labels';
import { useCanEdit } from '~/components/list-page';
import { listPlaceOf, recordCrumbs } from '~/components/record-list-place';
import { Badge } from '~/components/ui/badge';
import { Button } from '~/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '~/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '~/components/ui/table';
import {
  type RecordPlace,
  type RecordViewData,
  type RecordViewPerson,
  getRecord,
} from '~/data/records';
import type { Crumbs } from '~/lib/breadcrumbs';
import { formatPartialDate, localName, localTerm } from '~/lib/format';
import type { QueryData } from '~/lib/query-data';
import { idParam, stringParams } from '~/lib/route-params';
import { isListKind } from '~/lib/record-people';
import type { SourceLanguage } from '~/lib/record-kinds';
import { m } from '~/paraglide/messages.js';
import { paths } from '~/router';

// A record as anyone signed in sees it: all it says, nothing to edit
// (getRecord redirects a signed-out visitor to sign-in). Admins also get
// Edit, which opens its form (beside its page's photo, if it has one). The
// list's ?kind=, ?q=, ?page= and ?source= ride along, so the breadcrumbs
// lead back to the same place in the list.
const crumbs: Crumbs = async ({ params, query }) => {
  const id = idParam(params.id);
  const record = id ? await getRecord(id) : null;
  return recordCrumbs(listPlaceOf(query), record ? recordTitle(record) : m.record_edit_record());
};

export const route = defineFileRoute('/records/:id/', {
  info: { crumbs },
  search: stringParams('kind', 'q', 'page', 'source', 'place'),
  preload: ({ params }) => {
    const id = idParam(params.id);
    if (id) void getRecord(id);
  },
});

/** What a record is about, as its page's title: the child, the deceased, the couple, the household. */
function recordTitle(record: RecordViewData): string {
  const named = (role: string) =>
    localName(record.people.find((p) => p.role === role)?.name ?? null);
  const fallback = [m.record_edit_record(), record.entryNo].filter(Boolean).join(' ');
  switch (record.kind) {
    case 'baptisms':
      return named('child') || (record.baptism?.stillborn ? m.records_stillborn() : fallback);
    case 'deaths':
      return named('deceased') || fallback;
    case 'marriages':
      return [named('groom'), named('bride')].filter(Boolean).join(' — ') || fallback;
    default:
      return (
        [placeText(record.place), record.holding?.holdingNo].filter(Boolean).join(' · ') || fallback
      );
  }
}

// A place by the locality it was linked to, else as written.
const placeText = (place: RecordPlace) => localName(place.place) || place.asWritten || '';

export default function RecordPage(props: RouteProps<'/records/:id/'>) {
  const [search] = useSearchParams(paths.records);
  const record = createMemo(
    (): Promise<QueryData<typeof getRecord>> | null => {
      const id = idParam(props.params.id);
      return id ? getRecord(id) : null;
    },
    { name: 'record' },
  );
  const canEdit = useCanEdit('record-me');

  return (
    <main class="flex min-w-0 flex-1 flex-col gap-6 p-4 md:p-6">
      <Show when={record()} fallback={<p>{m.record_edit_missing()}</p>}>
        {(r) => (
          <div
            class="flex max-w-6xl flex-col gap-6 transition-opacity"
            style={{ opacity: isPending(record) ? 0.5 : 1 }}
          >
            <Title>{`${recordTitle(r())} - ${env.VITE_APP_NAME}`}</Title>
            <header class="flex flex-wrap items-start justify-between gap-4">
              <div class="flex min-w-0 flex-col gap-1.5">
                <h1 class="text-2xl font-semibold tracking-tight">{recordTitle(r())}</h1>
                <p class="text-sm text-muted-foreground">
                  {[
                    recordKindLabels[r().kind](),
                    r().date && `${recordDateLabels[r().kind]()} ${formatPartialDate(r().date)}`,
                    r().entryNo && `${m.records_col_entry_no()} ${r().entryNo}`,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                <Marks record={r()} />
              </div>
              <div class="flex flex-wrap gap-2">
                <Show when={r().photo}>
                  {(photo) => (
                    <Button
                      render={(part) => (
                        <a {...part} href={paths.sources(r().source.id).pages(String(photo()))()} />
                      )}
                      variant="outline"
                    >
                      <PhotoIcon aria-hidden="true" />
                      {m.record_view_photo()}
                    </Button>
                  )}
                </Show>
                <Show when={canEdit()}>
                  <Button
                    render={(part) => (
                      <a {...part} href={paths.records(r().id).edit(listPlaceOf(search))} />
                    )}
                  >
                    <EditIcon aria-hidden="true" />
                    {m.record_edit_title()}
                  </Button>
                </Show>
              </div>
            </header>

            <div class="grid items-start gap-6 lg:grid-cols-3">
              <div class="flex min-w-0 flex-col gap-6 lg:col-span-2">
                <section aria-labelledby="record-details">
                  <Card>
                    <CardHeader>
                      <CardTitle>
                        <h2 id="record-details">{m.record_edit_record()}</h2>
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <RecordFacts record={r()} />
                    </CardContent>
                  </Card>
                </section>
                <Show
                  when={isListKind(r().kind)}
                  fallback={
                    // Side by side from md up: most say a few things each.
                    <div class="grid items-start gap-6 md:grid-cols-2">
                      <For each={r().people} keyed={(p) => p.id}>
                        {(p) => <PersonCard person={p()} />}
                      </For>
                    </div>
                  }
                >
                  <MembersCard kind={r().kind} people={r().people} />
                </Show>
              </div>
              <SourceCard record={r()} />
            </div>
          </div>
        )}
      </Show>
    </main>
  );
}

// What sets the record apart, as badges: its state, a stillbirth, a birth
// out of wedlock, twins or triplets.
function Marks(props: { record: RecordViewData }) {
  const stillborn = () => props.record.baptism?.stillborn || props.record.death?.stillborn;
  const multiple = () => props.record.baptism?.multipleBirth ?? 0;
  return (
    <Show
      when={
        props.record.status !== 'ok' ||
        stillborn() ||
        props.record.baptism?.illegitimate ||
        multiple() >= 2
      }
    >
      <div class="flex flex-wrap gap-1.5">
        <Show when={props.record.status !== 'ok'}>
          <Badge variant="destructive">{recordStatusLabels[props.record.status]()}</Badge>
        </Show>
        <Show when={stillborn()}>
          <Badge variant="secondary">{m.records_stillborn()}</Badge>
        </Show>
        <Show when={props.record.baptism?.illegitimate}>
          <Badge variant="secondary">{m.records_illegitimate()}</Badge>
        </Show>
        <Show when={multiple() >= 2}>
          <Badge variant="secondary">
            {multiple() >= 3 ? m.records_triplets() : m.records_twins()}
          </Badge>
        </Show>
      </div>
    </Show>
  );
}

/** A list of facts: each a label over its value, two to a row from sm up unless `single`. */
function Facts(props: { single?: boolean; children: JSX.Element }) {
  return (
    <dl class={['grid gap-x-6 gap-y-4', { 'sm:grid-cols-2': !props.single }]}>{props.children}</dl>
  );
}

/** One fact, left out when it has no value. */
function Fact(props: { label: string; value: JSX.Element; wide?: boolean }) {
  return (
    <Show when={props.value}>
      <div class={['flex min-w-0 flex-col gap-1', { 'sm:col-span-2': props.wide }]}>
        <dt class="text-sm text-muted-foreground">{props.label}</dt>
        <dd class="text-sm font-medium whitespace-pre-line">{props.value}</dd>
      </div>
    </Show>
  );
}

// A place: the locality it was linked to, with how the record writes it
// after it when that differs.
function placeValue(place: RecordPlace): string {
  const linked = localName(place.place);
  if (!linked) return place.asWritten ?? '';
  return place.asWritten && place.asWritten !== place.place?.ru && place.asWritten !== linked
    ? `${linked} (${m.records_as_written({ text: place.asWritten })})`
    : linked;
}

// The entry's own facts, by its kind, in the order its register reads.
function RecordFacts(props: { record: RecordViewData }) {
  const r = () => props.record;
  const date = (value: string | null | undefined) => (value ? formatPartialDate(value) : '');
  return (
    <Facts>
      <Show when={r().baptism}>
        {(b) => (
          <>
            <Fact label={m.records_col_born()} value={date(b().birthDate)} />
            <Fact label={m.records_col_baptised()} value={date(r().date)} />
            <Fact
              label={m.record_edit_location()}
              value={[
                b().location && baptismLocationLabels[b().location!](),
                localName(b().locationPlace),
              ]
                .filter(Boolean)
                .join(', ')}
            />
            <Fact
              label={m.record_edit_officiant()}
              value={localName(b().officiant.clergy) || b().officiant.asWritten}
            />
            <Fact label={m.record_edit_emergency_date()} value={date(b().emergencyDate)} />
          </>
        )}
      </Show>
      <Show when={r().death}>
        {(d) => (
          <>
            <Fact label={m.records_col_died()} value={date(r().date)} />
            <Fact label={m.records_col_buried()} value={date(d().burialDate)} />
            <Fact label={m.record_edit_burial_place()} value={d().burialPlace} />
            <Fact
              label={m.records_col_cause()}
              value={localTerm(d().cause.term) || d().cause.asWritten}
            />
          </>
        )}
      </Show>
      <Show when={r().kind === 'marriages'}>
        <Fact label={m.records_col_married()} value={date(r().date)} />
      </Show>
      <Show when={r().holding}>
        {(h) => (
          <>
            <Fact label={m.records_col_list_date()} value={date(r().date)} />
            <Fact
              label={r().kind === 'taxpayers' ? m.records_col_farm() : m.records_col_household()}
              value={h().holdingNo}
            />
            <Fact label={m.records_col_estate()} value={placeValue(h().estate)} />
            <Fact label={m.record_edit_tenant()} value={h().tenant} />
          </>
        )}
      </Show>
      <Fact
        label={r().kind === 'deaths' ? m.records_col_death_place() : m.record_edit_village()}
        value={placeValue(r().place)}
      />
      <Fact label={m.records_col_note()} value={r().note} wide />
    </Facts>
  );
}

// A person a register names: their role, their names (and the person
// they are linked to), and all it says about them.
function PersonCard(props: { person: RecordViewPerson }) {
  const p = () => props.person;
  const id = () => `record-person-${p().id}`;
  // The name in the other language, under the one in the reader's.
  const other = () => {
    const shown = localName(p().name);
    return [p().name.ru, p().name.fi].find((n) => n && n !== shown) ?? null;
  };
  return (
    <section aria-labelledby={id()}>
      <Card>
        <CardHeader>
          <CardDescription>
            <h2 id={id()}>{personaRoleLabels[p().role]()}</h2>
          </CardDescription>
          <CardTitle class="text-lg">{localName(p().name) || '—'}</CardTitle>
          <Show when={other()}>{(name) => <CardDescription>{name()}</CardDescription>}</Show>
        </CardHeader>
        <CardContent>
          <Facts single>
            <Fact
              label={m.record_edit_person()}
              value={
                p().person && (
                  <a
                    href={paths.people(p().person!.id)()}
                    class="underline-offset-4 hover:underline"
                  >
                    {localName(p().person!.name)}
                  </a>
                )
              }
            />
            <PersonFacts person={p()} />
          </Facts>
        </CardContent>
      </Card>
    </section>
  );
}

// What a record says of a person besides their name.
function PersonFacts(props: { person: RecordViewPerson }) {
  const p = () => props.person;
  const date = (value: string | null) => (value ? formatPartialDate(value) : '');
  return (
    <>
      <Fact label={m.record_edit_sex()} value={p().sex && sexLabels[p().sex!]()} />
      <Fact label={m.records_col_age()} value={p().age} />
      <Fact label={m.records_col_born()} value={date(p().birthDate)} />
      <Fact label={m.record_edit_death_date()} value={date(p().deathDate)} />
      <Fact label={m.record_edit_birthplace()} value={placeValue(p().birthplace)} />
      <Fact label={m.record_edit_residence()} value={placeValue(p().residence)} />
      <Fact label={m.record_edit_origin()} value={p().origin} />
      <Fact label={m.record_edit_rank()} value={p().rank} />
      <Fact label={m.record_edit_religion()} value={p().religion} />
      <Fact label={m.record_edit_civil_status()} value={p().civilStatus} />
      <Fact label={m.records_col_note()} value={p().note} wide />
      <Fact label={m.record_edit_note_original()} value={p().noteOriginal} wide />
    </>
  );
}

// A household's or farm's people, a row each, with what the list says of
// each.
function MembersCard(props: { kind: RecordViewData['kind']; people: RecordViewPerson[] }) {
  const date = (value: string | null) => (value ? formatPartialDate(value) : '');
  const households = () => props.kind === 'households';
  return (
    <section aria-labelledby="record-people">
      <Card>
        <CardHeader>
          <CardTitle>
            <h2 id="record-people">{m.records_col_people()}</h2>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div class="overflow-hidden rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{m.people_col_name()}</TableHead>
                  <TableHead>{m.record_edit_relation()}</TableHead>
                  <TableHead>{m.record_edit_sex()}</TableHead>
                  <Show
                    when={households()}
                    fallback={<TableHead>{m.record_edit_has_wife()}</TableHead>}
                  >
                    <TableHead>{m.records_col_born()}</TableHead>
                    <TableHead>{m.record_edit_death_date()}</TableHead>
                    <TableHead>{m.record_edit_birthplace()}</TableHead>
                  </Show>
                  <TableHead>{m.records_col_note()}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <For each={props.people} keyed={(p) => p.id}>
                  {(p) => (
                    <TableRow>
                      <TableCell class="font-medium whitespace-normal">
                        <Show when={p().person} fallback={localName(p().name)}>
                          {(person) => (
                            <a
                              href={paths.people(person().id)()}
                              class="underline-offset-4 hover:underline"
                            >
                              {localName(p().name)}
                            </a>
                          )}
                        </Show>
                      </TableCell>
                      <TableCell class="whitespace-normal">
                        {localTerm(p().relation.term) || p().relation.asWritten}
                      </TableCell>
                      <TableCell>{p().sex && sexLabels[p().sex!]()}</TableCell>
                      <Show
                        when={households()}
                        fallback={<TableCell>{p().hasWife ? '✓' : ''}</TableCell>}
                      >
                        <TableCell class="tabular-nums">{date(p().birthDate)}</TableCell>
                        <TableCell class="tabular-nums">{date(p().deathDate)}</TableCell>
                        <TableCell class="whitespace-normal">
                          {placeValue(p().birthplace)}
                        </TableCell>
                      </Show>
                      <TableCell class="min-w-48 whitespace-normal text-muted-foreground">
                        {[p().note, p().noteOriginal].filter(Boolean).join(' · ')}
                      </TableCell>
                    </TableRow>
                  )}
                </For>
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </section>
  );
}

// Where the record is: its source (a link to its photos), the source's
// parish and archive reference, the page and the entry's number, and the
// page's photo where there is one.
function SourceCard(props: { record: RecordViewData }) {
  const r = () => props.record;
  return (
    <section aria-labelledby="record-source">
      <Card>
        <CardHeader>
          <CardTitle>
            <h2 id="record-source">{m.record_edit_source()}</h2>
          </CardTitle>
          <CardDescription>
            <a href={paths.sources(r().source.id)()} class="underline-offset-4 hover:underline">
              {r().source.title}
            </a>
          </CardDescription>
        </CardHeader>
        <CardContent>
          <dl class="grid gap-y-4">
            <Fact label={m.sources_col_parish()} value={localName(r().source.parish)} />
            <Fact label={m.source_archive()} value={r().source.archiveReference} />
            <Fact
              label={m.sources_col_language()}
              value={
                r().source.language &&
                (sourceLanguageLabels[r().source.language as SourceLanguage]?.() ??
                  r().source.language)
              }
            />
            <Fact label={m.record_edit_page()} value={r().page} />
            <Fact label={m.record_edit_entry_no()} value={r().entryNo} />
          </dl>
        </CardContent>
        <Show when={r().photo}>
          {(photo) => (
            <CardFooter class="border-t">
              <Button
                render={(part) => (
                  <a {...part} href={paths.sources(r().source.id).pages(String(photo()))()} />
                )}
                variant="outline"
                class="w-full"
              >
                <PhotoIcon aria-hidden="true" />
                {m.record_view_photo()}
              </Button>
            </CardFooter>
          )}
        </Show>
      </Card>
    </section>
  );
}
