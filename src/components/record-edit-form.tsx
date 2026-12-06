import type { JSX } from '@solidjs/web';
import { For, Show, createMemo, createSignal, createUniqueId } from 'solid-js';
import AddIcon from '~icons/ri/add-line';
import ChevronIcon from '~icons/ri/arrow-down-s-line';
import MarkedIcon from '~icons/ri/checkbox-circle-line';
import CrosshairIcon from '~icons/ri/focus-3-line';

import type { QueryData } from '~/lib/query-data';
import { FIELD_MAX } from '~/lib/field-limits';
import {
  CheckboxField,
  DeleteSection,
  type Fault,
  FormActions,
  Select,
  TextArea,
  TextInput,
  saveBarClass,
  useEditForm,
} from '~/components/form-fields';
import { type Lookup, LookupField, lookupRows } from '~/components/lookup-field';
import NameFields from '~/components/name-fields';
import PersonLinkField from '~/components/person-link-field';
import { NewClergyFields, NewRelationFields, placeLookup } from '~/components/new-row-fields';
import {
  baptismLocationLabels,
  editedRoleLabels,
  recordStatusLabels,
  sexLabels,
} from '~/components/labels';
import LeaveGuard from '~/components/leave-guard';
import { Alert, AlertAction, AlertDescription } from '~/components/ui/alert';
import { Button } from '~/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '~/components/ui/card';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '~/components/ui/collapsible';
import { Field, FieldLegend, FieldSet, FieldTitle } from '~/components/ui/field';
import { ToggleGroup, ToggleGroupItem } from '~/components/ui/toggle-group';
import { PARTIAL_DATE_PATTERN, formatPartialDate, localName, localTerm } from '~/lib/format';
import {
  type RecordEditData,
  type RecordEditPerson,
  deleteRecord,
  getRecordEdit,
  getRecordEditOptions,
  saveRecord,
} from '~/data/records';
import { getSourcePages } from '~/data/sources';
import type { PhotoMarks } from '~/lib/photo-bands';
import type { Crumb } from '~/lib/breadcrumbs';
import { idParam } from '~/lib/route-params';
import { type RecordKind, baptismLocations, recordStatuses, sexes } from '~/lib/record-kinds';
import {
  type EditedRole,
  type ListKind,
  type PersonField,
  editedRoles,
  isListKind,
  listFields,
  personFieldsOf,
  sexOfRole,
} from '~/lib/record-people';
import { cn } from '~/lib/utils';
import { m } from '~/paraglide/messages.js';
import { paths } from '~/router';

// The record's date, by kind.
const dateLabels: Record<RecordKind, () => string> = {
  baptisms: m.records_col_baptised,
  marriages: m.records_col_married,
  deaths: m.records_col_died,
  households: m.records_col_list_date,
  taxpayers: m.records_col_list_date,
};

/**
 * Where the records list was, to return there after saving; or, with
 * `photo` (a photo's position in `source`), the source's page photo the
 * form was opened from.
 */
export interface ListPlace {
  kind?: string;
  q?: string;
  page?: string;
  source?: string;
  photo?: string;
}

/** Where the records list was, from a page's search params (or a crumb's query). */
export const listPlaceOf = (search: ListPlace): ListPlace => ({
  kind: search.kind,
  q: search.q,
  page: search.page,
  source: search.source,
});

// The source's page photo a form was opened from, if any.
const photoOf = (place: ListPlace) => {
  const source = idParam(place.source);
  const position = idParam(place.photo);
  return source && position ? { source, position } : null;
};

/** Where a record's own edit page returns to: the records list. */
export function returnHref(place: ListPlace): string {
  const { kind, q, page, source } = place;
  return paths.records({ kind, q, page, source });
}

/** The breadcrumbs of a record's own edit page (`label`, its own step), from the records list. */
export const recordFormCrumbs = (place: ListPlace, label: string): Crumb[] => [
  { label: m.records_title(), href: returnHref(place) },
  { label },
];

// What a new record's form starts from: empty, of the list's type, in the
// source the list shows if any.
const blank = (kind: RecordKind, sourceId: number | null = null): RecordEditData => ({
  id: 0,
  kind,
  sourceId,
  page: null,
  entryNo: null,
  photoTop: null,
  photoBottom: null,
  language: null,
  version: 0,
  status: 'ok',
  date: null,
  placeText: null,
  placeId: null,
  note: null,
  baptism: null,
  death: null,
  holding: null,
  people: {},
  members: [],
});

// The number after an entry's, when it is a plain number ("41" → "42"):
// a register's entries follow on. Otherwise ("12а", "12, 13") none.
const nextEntryNo = (entryNo: string | null) =>
  entryNo && /^\d+$/.test(entryNo) ? String(Number(entryNo) + 1) : null;

// The record after `previous` (Save and add next): on the same page of the
// same source. A list's next household or farm is usually in the same
// village, estate and list date; a register's next baptism usually has the
// same officiant. Dates and villages of register entries differ, so they
// start empty rather than risk staying unchanged.
const nextAfter = (previous: RecordEditData): RecordEditData => {
  const next = blank(previous.kind, previous.sourceId);
  next.page = previous.page;
  next.entryNo = nextEntryNo(previous.entryNo);
  next.language = previous.language;
  if (isListKind(previous.kind)) {
    next.date = previous.date;
    next.placeId = previous.placeId;
    next.placeText = previous.placeText;
    next.holding = previous.holding && {
      holdingNo: null,
      estateText: previous.holding.estateText,
      estatePlaceId: previous.holding.estatePlaceId,
      tenantText: null,
    };
  }
  if (previous.baptism) {
    next.baptism = {
      birthDate: null,
      officiantText: previous.baptism.officiantText,
      officiantId: previous.baptism.officiantId,
      location: null,
      locationPlaceId: null,
      emergencyDate: null,
      multipleBirth: null,
      illegitimate: false,
      stillborn: false,
    };
  }
  return next;
};

/**
 * The admin's form for one record, or for a new one without `id`, which is
 * transcribed beside its page's photo (`returnTo.source` and
 * `returnTo.photo`): of the source's type and in it (the source isn't asked
 * again, and Save and add next leads), on that page, or following record
 * `after` on its page. Its source and page, the record, its kind's details
 * and the people it names (~/lib/record-people). A register's form has one
 * person in each role; a list's (a household, a farm) has all its people,
 * and more can be added: one blank person is always at the end (also
 * before JavaScript loads), and Add person brings another. A locality,
 * clergyman or relation the record names that isn't known yet can be added
 * in its field (LookupField). It posts to the saveRecord action (and works
 * before JavaScript loads); a save redirects with a toast, a new record to
 * its page's photo (Save and add next with the form of the record that
 * follows it), an edit to the list at `returnTo` or the photo it was opened
 * from; Cancel goes to `cancelHref`. A save the server refuses keeps the
 * form as typed, says why and marks the fields at fault. An existing
 * record's form is followed by its Delete section. Its fields lay out by the
 * form's own width (container queries), so it fits a page or, with `panel`,
 * the column beside a page photo, whose bottom its save bar keeps to. There
 * it also posts where the entry starts and ends on the photo: `marks`, just
 * clicked (nulls: taken off with `onClearMarks`), else the record's own;
 * and says at its top how far the record is marked and what to click next.
 */
export default function RecordEditForm(props: {
  id?: number;
  after?: number;
  returnTo: ListPlace;
  panel?: boolean;
  marks?: PhotoMarks;
  onClearMarks?: () => void;
  cancelHref: string;
}) {
  const options = createMemo(
    (): Promise<QueryData<typeof getRecordEditOptions>> => getRecordEditOptions(),
    { name: 'edit-options' },
  );
  // The source the list shows, which a new record is added to.
  const startSource = createMemo(
    () => options()?.sources.find((s) => String(s.id) === props.returnTo.source),
    { name: 'edit-start-source' },
  );
  const inSource = () => !props.id && !!startSource();
  // The page, as the source numbers it, of the photo the form was opened
  // from: where a new record starts.
  const photoLabel = createMemo(
    (): Promise<string | null> | null => {
      const photo = photoOf(props.returnTo);
      if (props.id || !photo) return null;
      return getSourcePages(photo.source).then(
        (source) => source?.pages.find((p) => p.position === photo.position)?.label ?? null,
      );
    },
    { name: 'edit-photo-label' },
  );
  const record = createMemo(
    (): Promise<QueryData<typeof getRecordEdit>> | RecordEditData => {
      if (props.id) return getRecordEdit(props.id);
      const source = startSource();
      const kind = source?.kind ?? 'baptisms';
      const after = props.after;
      // A record of another type than the source's starts empty.
      if (after) {
        return getRecordEdit(after).then((previous) =>
          previous?.kind === kind ? nextAfter(previous) : blank(kind, source?.id ?? null),
        );
      }
      return { ...blank(kind, source?.id ?? null), page: photoLabel() ?? null };
    },
    { name: 'record-edit' },
  );
  // This form's refused saves (the latest shown, its fields marked), and a
  // save landing on the records list with a toast.
  const { error, invalid } = useEditForm(
    saveRecord,
    () => props.id,
    () => (props.id ? m.record_saved() : m.record_created()),
  );
  // A baptism's Stillborn box as ticked, kept with the record it was ticked
  // in (the form is keyed by its record): the child's death date then needs
  // no field.
  const [stillborn, setStillborn] = createSignal<{ record: RecordEditData; value: boolean } | null>(
    null,
    { name: 'edit-stillborn' },
  );
  const stillbornNow = (r: RecordEditData) => {
    const ticked = stillborn();
    return ticked && ticked.record === r ? ticked.value : !!r.baptism?.stillborn;
  };
  // The parish of the source the record is (or starts) in: where a locality
  // added in the form starts.
  const sourceParishId = () => {
    const sourceId = startSource()?.id ?? record()?.sourceId ?? null;
    return options()?.sources.find((s) => s.id === sourceId)?.parishId ?? null;
  };
  // The places to link to, with their parish when it isn't their namesake;
  // the relations of a list's people; the clergy. Each can be added in its
  // field: a new locality starts in the source's parish, an estate as a manor.
  const places = createMemo(
    (): Lookup =>
      placeLookup(options()?.places, invalid, {
        kind: (prefix) => (prefix.startsWith('estate') ? 'manor' : 'village'),
        parishes: () => options()?.parishes ?? [],
        parishId: sourceParishId,
      }),
    { name: 'edit-places' },
  );
  const relations = createMemo(
    (): Lookup =>
      lookupRows(options()?.relations, (t) => localTerm(t.name), {
        label: m.lookup_create_relation(),
        fields: (prefix, text) => (
          <NewRelationFields prefix={prefix} text={text()} invalid={invalid} />
        ),
      }),
    { name: 'edit-relations' },
  );
  const clergy = createMemo(
    (): Lookup =>
      lookupRows(options()?.clergy, (c) => localName(c.name), {
        label: m.lookup_create_clergy(),
        fields: (prefix, text) => (
          <NewClergyFields prefix={prefix} text={text()} invalid={invalid} />
        ),
      }),
    { name: 'edit-clergy' },
  );
  // The sources of the record's type, and the language of the one picked
  // first (a new record's names are labelled by it).
  const sourcesOf = (kind: RecordKind) =>
    (options()?.sources ?? []).filter((source) => source.kind === kind);
  const languageOf = (r: RecordEditData) =>
    r.language ??
    sourcesOf(r.kind).find((s) => s.id === r.sourceId)?.language ??
    sourcesOf(r.kind)[0]?.language ??
    null;

  // The source the record is in: fixed when the form was opened from one
  // (a record added to the list's source stays in it), else to pick.
  const sourceField = (r: RecordEditData) => (
    <Show
      when={inSource() ? startSource() : undefined}
      fallback={
        <Select
          name="sourceId"
          label={m.record_edit_source()}
          value={r.sourceId}
          options={sourcesOf(r.kind).map((s) => ({ value: s.id, label: s.title }))}
          invalid={invalid('sourceId')}
          class="@sm:col-span-2"
        />
      }
    >
      {(source) => (
        <Field class="@sm:col-span-2">
          <FieldTitle>{m.record_edit_source()}</FieldTitle>
          <input type="hidden" name="sourceId" value={source().id} />
          <p class="flex min-h-9 items-center text-sm font-medium">{source().title}</p>
        </Field>
      )}
    </Show>
  );

  // A baptism, in the order its register reads: the printed columns left to
  // right (the dates, the number and the child, the parents, where and by
  // whom, the marks of the last columns), then notes and the entry's state.
  const baptismSections = (r: RecordEditData) => (
    <>
      <Card size="sm">
        <CardContent>
          <div class={fieldGrid}>
            {sourceField(r)}
            <TextInput
              name="page"
              label={m.record_edit_page()}
              value={r.page}
              hint={m.record_edit_page_hint()}
              maxlength={FIELD_MAX.line}
              invalid={invalid('page')}
            />
          </div>
        </CardContent>
      </Card>
      <RegisterSection n={1} title={m.record_section_dates()}>
        <DateInput
          name="birthDate"
          label={m.records_col_born()}
          value={r.baptism?.birthDate}
          invalid={invalid('birthDate')}
        />
        <DateInput
          name="date"
          label={m.records_col_baptised()}
          value={r.date}
          invalid={invalid('date')}
        />
      </RegisterSection>
      <RegisterSection n={2} title={m.record_section_child()}>
        <TextInput
          name="entryNo"
          label={m.record_edit_entry_no()}
          value={r.entryNo}
          hint={m.record_edit_entry_no_hint()}
          maxlength={FIELD_MAX.line}
          invalid={invalid('entryNo')}
        />
        <div class="@sm:col-span-2 @3xl:col-span-4">
          <PersonFields
            plain
            prefix="child"
            legend={editedRoleLabels.child()}
            fields={[]}
            person={r.people.child ?? null}
            latin={languageOf(r)}
            places={places()}
            relations={relations()}
            invalid={invalid}
          />
        </div>
      </RegisterSection>
      <RegisterSection n={3} title={m.record_section_parents()}>
        <For each={['father', 'mother'] as const}>
          {(role) => (
            <div class="@sm:col-span-2 @3xl:col-span-4">
              <PersonFields
                plain
                prefix={role}
                legend={editedRoleLabels[role]()}
                fields={personFieldsOf('baptisms', role)}
                person={r.people[role] ?? null}
                latin={languageOf(r)}
                places={places()}
                relations={relations()}
                invalid={invalid}
              />
            </div>
          )}
        </For>
        <div class="@sm:col-span-2">
          <LookupField
            textName="placeText"
            idName="placeId"
            label={`${m.record_edit_village()} ${m.record_edit_village_hint()}`}
            text={r.placeText}
            id={r.placeId}
            lookup={places()}
            invalid={invalid}
          />
        </div>
        <p class="text-sm text-muted-foreground @sm:col-span-2 @3xl:col-span-4">
          {m.record_edit_remove_hint()}
        </p>
      </RegisterSection>
      <RegisterSection n={4} title={m.record_section_where()}>
        <Choice
          name="location"
          label={m.record_edit_location()}
          value={r.baptism?.location ?? ''}
          chips
          options={[
            { value: '', label: m.record_edit_location_none() },
            ...baptismLocations.map((l) => ({ value: l, label: baptismLocationLabels[l]() })),
          ]}
          class="@sm:col-span-2 @3xl:col-span-4"
        />
        <div class="@sm:col-span-2">
          <LookupField
            textName="officiantText"
            idName="officiantId"
            label={m.record_edit_officiant()}
            text={r.baptism?.officiantText}
            id={r.baptism?.officiantId}
            lookup={clergy()}
            invalid={invalid}
          />
        </div>
        <Fold
          title={m.record_edit_emergency()}
          open={!!r.baptism?.emergencyDate}
          class="text-sm @sm:col-span-2 @3xl:col-span-4"
        >
          <div class="grid gap-4 pt-2 @sm:grid-cols-2">
            <DateInput
              name="emergencyDate"
              label={m.record_edit_emergency_date()}
              value={r.baptism?.emergencyDate}
              invalid={invalid('emergencyDate')}
            />
          </div>
        </Fold>
      </RegisterSection>
      <RegisterSection n={5} title={m.record_section_marks()}>
        <Choice
          name="child.sex"
          label={m.record_edit_sex()}
          value={r.people.child?.sex ?? ''}
          options={[
            { value: '', label: m.record_edit_sex_unknown() },
            ...sexes.map((x) => ({ value: x, label: sexLabels[x]() })),
          ]}
          class="@sm:col-span-2"
        />
        <Choice
          name="illegitimate"
          label={m.record_edit_legitimacy()}
          value={r.baptism?.illegitimate ? 'on' : ''}
          options={[
            { value: '', label: m.record_edit_legitimate() },
            { value: 'on', label: m.record_edit_illegitimate_short() },
          ]}
          class="@sm:col-span-2"
        />
        <Select
          name="multipleBirth"
          label={m.record_edit_multiple_birth()}
          value={r.baptism?.multipleBirth}
          none={m.record_edit_single()}
          options={[
            { value: 2, label: m.records_twins() },
            { value: 3, label: m.records_triplets() },
          ]}
          invalid={invalid('multipleBirth')}
        />
        <CheckboxField
          class={checkClass}
          name="stillborn"
          label={m.records_stillborn()}
          defaultChecked={r.baptism?.stillborn ?? false}
          onChange={(value) => setStillborn({ record: r, value })}
        />
        {/* Stillborn: the death date is the birth, so it is said instead of
            asked, keeping any date stored. */}
        <Show
          when={stillbornNow(r)}
          fallback={
            <DateInput
              name="child.deathDate"
              label={m.record_edit_death_date()}
              value={r.people.child?.deathDate}
              invalid={invalid('child.deathDate')}
            />
          }
        >
          <Field>
            <FieldTitle>{m.record_edit_death_date()}</FieldTitle>
            <input
              type="hidden"
              name="child.deathDate"
              value={formatPartialDate(r.people.child?.deathDate)}
            />
            <p class="flex min-h-9 items-center text-sm text-muted-foreground">
              {m.record_edit_death_stillborn()}
            </p>
          </Field>
        </Show>
      </RegisterSection>
      <RegisterSection title={m.record_section_rest()}>
        <TextArea
          name="note"
          label={m.records_col_note()}
          value={r.note}
          rows={3}
          maxlength={FIELD_MAX.text}
          invalid={invalid('note')}
          class="@sm:col-span-2 @3xl:col-span-4"
        />
        <Choice
          name="status"
          label={m.record_edit_status()}
          value={r.status}
          options={recordStatuses.map((x) => ({ value: x, label: recordStatusLabels[x]() }))}
          class="@sm:col-span-2"
        />
      </RegisterSection>
    </>
  );

  return (
    // Keyed: each record (and each fresh read of it) gets a fresh form. A
    // refused save revalidates nothing, so what was typed stays.
    <Show when={record()} keyed fallback={<p>{m.record_edit_missing()}</p>}>
      {(r) => (
        <>
          {/* While a save is in flight the router marks the form aria-busy. */}
          <form
            method="post"
            action={saveRecord}
            class="group @container flex max-w-5xl flex-col gap-6"
          >
            <LeaveGuard />
            <input type="hidden" name="returnKind" value={props.returnTo.kind ?? ''} />
            <input type="hidden" name="returnQ" value={props.returnTo.q ?? ''} />
            <input type="hidden" name="returnPage" value={props.returnTo.page ?? ''} />
            <input type="hidden" name="returnSource" value={props.returnTo.source ?? ''} />
            <input type="hidden" name="returnPhoto" value={props.returnTo.photo ?? ''} />
            <input type="hidden" name="id" value={r.id || ''} />
            <Show when={props.panel}>
              <input
                type="hidden"
                name="photoTop"
                value={(props.marks ? props.marks.top : r.photoTop) ?? ''}
              />
              <input
                type="hidden"
                name="photoBottom"
                value={(props.marks ? props.marks.bottom : r.photoBottom) ?? ''}
              />
              <PhotoMarkStatus
                marks={props.marks ?? { top: r.photoTop, bottom: r.photoBottom }}
                fault={invalid('photoTop')}
                onClear={props.onClearMarks}
              />
            </Show>
            <input type="hidden" name="version" value={r.version} />

            {/* A baptism reads as its register does (see BaptismSections);
                the other records keep their own order. */}
            <Show when={r.kind !== 'baptisms'} fallback={baptismSections(r)}>
              {/* In the order a register entry reads: the entry (where and
                when), the people it names, then what else the entry says.
                Status, notes and the rarer details fold away at the end. */}
              <Section title={m.record_edit_record()} wide>
                {sourceField(r)}
                <TextInput
                  name="page"
                  label={m.record_edit_page()}
                  value={r.page}
                  hint={m.record_edit_page_hint()}
                  maxlength={FIELD_MAX.line}
                  invalid={invalid('page')}
                />
                <Show when={!isListKind(r.kind)}>
                  <TextInput
                    name="entryNo"
                    label={m.record_edit_entry_no()}
                    value={r.entryNo}
                    hint={m.record_edit_entry_no_hint()}
                    maxlength={FIELD_MAX.line}
                    invalid={invalid('entryNo')}
                  />
                </Show>
                <Show when={isListKind(r.kind)}>
                  <TextInput
                    name="holdingNo"
                    label={
                      r.kind === 'households'
                        ? m.records_col_household()
                        : `${m.records_col_farm()}: ${m.record_edit_holding_no()}`
                    }
                    value={r.holding?.holdingNo}
                    maxlength={FIELD_MAX.line}
                    invalid={invalid('holdingNo')}
                  />
                </Show>
                <DateInput
                  name="date"
                  label={dateLabels[r.kind]()}
                  value={r.date}
                  invalid={invalid('date')}
                />
                <Show when={r.kind === 'deaths'}>
                  <DateInput
                    name="burialDate"
                    label={m.records_col_buried()}
                    value={r.death?.burialDate}
                    invalid={invalid('burialDate')}
                  />
                </Show>
                {/* A marriage has no place of its own: the bride and groom
                each have where they lived. */}
                <Show when={r.kind !== 'marriages'}>
                  <LookupField
                    textName="placeText"
                    idName="placeId"
                    label={
                      r.kind === 'deaths' ? m.records_col_death_place() : m.record_edit_village()
                    }
                    text={r.placeText}
                    id={r.placeId}
                    lookup={places()}
                    class="@sm:col-span-2"
                    invalid={invalid}
                  />
                </Show>
                <Show when={r.kind === 'taxpayers'}>
                  <LookupField
                    textName="estateText"
                    idName="estatePlaceId"
                    label={m.records_col_estate()}
                    text={r.holding?.estateText}
                    id={r.holding?.estatePlaceId}
                    lookup={places()}
                    class="@sm:col-span-2"
                    invalid={invalid}
                  />
                  <TextInput
                    name="tenantText"
                    label={m.record_edit_tenant()}
                    value={r.holding?.tenantText}
                    invalid={invalid('tenantText')}
                  />
                </Show>
              </Section>

              <section class="flex flex-col gap-4">
                <div class="flex flex-col gap-1">
                  <h2 class="text-lg font-semibold">{m.record_edit_people()}</h2>
                  <p class="text-sm text-muted-foreground">{m.record_edit_remove_hint()}</p>
                </div>
                {/* A list's people, numbered in the form; then a register's,
                one in each role. */}
                <Show
                  when={isListKind(r.kind) ? r.kind : undefined}
                  fallback={
                    <For
                      each={
                        editedRoles[r.kind as keyof typeof editedRoles] as readonly EditedRole[]
                      }
                    >
                      {(role) => (
                        <PersonFields
                          prefix={role}
                          legend={editedRoleLabels[role]()}
                          fields={personFieldsOf(r.kind as keyof typeof editedRoles, role)}
                          person={r.people[role] ?? null}
                          latin={languageOf(r)}
                          places={places()}
                          relations={relations()}
                          invalid={invalid}
                        />
                      )}
                    </For>
                  }
                >
                  {(kind) => (
                    <ListPeople
                      kind={kind()}
                      members={r.members}
                      latin={languageOf(r)}
                      places={places()}
                      relations={relations()}
                      invalid={invalid}
                    />
                  )}
                </Show>
              </section>

              {/* What else a death entry says, as a rule. */}
              <Show when={r.kind === 'deaths'}>
                <Section title={m.record_edit_death()} wide>
                  <div class="@sm:col-span-2">
                    <TextInput
                      name="causeText"
                      label={m.records_col_cause()}
                      value={r.death?.causeText}
                      invalid={invalid('causeText')}
                    />
                  </div>
                </Section>
              </Show>

              {/* The rest: open when any of it is set, so nothing hides. */}
              <Card size="sm">
                <CardContent>
                  <Fold title={m.record_edit_more()} open={hasMore(r)} large>
                    <div class={cn(fieldGrid, 'pt-4')}>
                      <Select
                        name="status"
                        label={m.record_edit_status()}
                        value={r.status}
                        options={recordStatuses.map((s) => ({
                          value: s,
                          label: recordStatusLabels[s](),
                        }))}
                        invalid={invalid('status')}
                      />
                      <Show when={r.kind === 'deaths'}>
                        <TextInput
                          name="burialPlaceText"
                          label={m.record_edit_burial_place()}
                          value={r.death?.burialPlaceText}
                          invalid={invalid('burialPlaceText')}
                        />
                        <CheckboxField
                          class={checkClass}
                          name="stillborn"
                          label={m.records_stillborn()}
                          defaultChecked={r.death?.stillborn ?? false}
                        />
                      </Show>
                      <TextArea
                        name="note"
                        label={m.records_col_note()}
                        value={r.note}
                        rows={3}
                        maxlength={FIELD_MAX.text}
                        invalid={invalid('note')}
                        class="@sm:col-span-2 @3xl:col-span-4"
                      />
                    </div>
                  </Fold>
                </CardContent>
              </Card>
            </Show>

            {/* Kept in view at the bottom of the window while scrolling. */}
            {/* A new record can be followed by the next one on its page: in
                a source, that is the usual way on. */}
            <FormActions
              error={error()}
              cancelHref={props.cancelHref}
              saveAndNext={!r.id}
              primary={inSource() ? 'next' : 'save'}
              class={props.panel ? panelSaveBarClass : saveBarClass(!r.id)}
              // Beside a page photo the column's tabs lead back to the list.
              noCancel={props.panel}
            />
          </form>
          <Show when={r.id}>
            <DeleteSection
              action={deleteRecord}
              id={r.id}
              version={r.version}
              title={m.record_delete()}
              text={m.record_delete_text()}
              inUse={undefined}
              deleted={m.record_deleted()}
            >
              <input type="hidden" name="returnKind" value={props.returnTo.kind ?? ''} />
              <input type="hidden" name="returnQ" value={props.returnTo.q ?? ''} />
              <input type="hidden" name="returnPage" value={props.returnTo.page ?? ''} />
              <input type="hidden" name="returnSource" value={props.returnTo.source ?? ''} />
              <input type="hidden" name="returnPhoto" value={props.returnTo.photo ?? ''} />
            </DeleteSection>
          </Show>
        </>
      )}
    </Show>
  );
}

// A list's people, numbered in the form ("members.0.nameRu"), then blank
// ones to add: one, and another for each click on Add person. It is drawn
// inside the form's keyed Show, so each record starts again with one blank.
function ListPeople(props: {
  kind: ListKind;
  members: RecordEditPerson[];
  latin: string | null;
  places: Lookup;
  relations: Lookup;
  invalid: (field: string) => Fault;
}) {
  const [added, setAdded] = createSignal(1, { name: 'edit-added-people' });
  // The blanks' numbers, after the people already on the record.
  const blanks = createMemo(
    () => {
      const first = props.members.length;
      return Array.from({ length: added() }, (_, k) => first + k);
    },
    { name: 'edit-blank-people' },
  );

  return (
    <>
      <For each={props.members}>
        {(person, i) => (
          <PersonFields
            prefix={`members.${i()}`}
            legend={`${i() + 1}. ${
              props.relations.options.find((t) => t.value === person.relationTermId)?.label ??
              person.relationText ??
              ''
            }`}
            fields={listFields[props.kind]}
            person={person}
            latin={props.latin}
            places={props.places}
            relations={props.relations}
            invalid={props.invalid}
          />
        )}
      </For>
      <For each={blanks()}>
        {(n) => (
          <PersonFields
            prefix={`members.${n}`}
            legend={`${n + 1}. ${m.record_edit_new_person()}`}
            fields={listFields[props.kind]}
            person={null}
            latin={props.latin}
            places={props.places}
            relations={props.relations}
            invalid={props.invalid}
          />
        )}
      </For>
      <Button variant="outline" class="self-start" onClick={() => setAdded((n) => n + 1)}>
        <AddIcon aria-hidden="true" />
        {m.record_edit_add_person()}
      </Button>
    </>
  );
}

// The text fields a person may have, by field.
const textFieldLabels: Partial<Record<PersonField, () => string>> = {
  origin: m.record_edit_origin,
  ageText: m.records_col_age,
  rankText: m.record_edit_rank,
  religionText: m.record_edit_religion,
  civilStatusText: m.record_edit_civil_status,
  note: m.records_col_note,
  noteOriginal: m.record_edit_note_original,
};

/**
 * One person's fields, named "<prefix>.<field>": their names as written and
 * in parts, then `fields`. A person already on the record posts its id (a
 * list's people are told apart by it). The Latin-script name is Swedish in a
 * Swedish register, Finnish otherwise.
 */
function PersonFields(props: {
  prefix: string;
  legend: string;
  /** Without its own box: inside a section that has one (a baptism's). */
  plain?: boolean;
  fields: readonly PersonField[];
  person: RecordEditPerson | null;
  latin: string | null;
  places: Lookup;
  relations: Lookup;
  invalid: (field: string) => Fault;
}) {
  const field = (name: string) => `${props.prefix}.${name}`;
  const value = (name: string) =>
    ((props.person as Record<string, unknown> | null)?.[name] ?? null) as string | null;
  const swedish = () => props.latin === 'sv';

  // One field's input; a place or a relation takes its id and text fields
  // together, drawn at the id. A place is two columns wide: a name may be
  // long, and a new one's fields open under it.
  const input = (f: PersonField) => {
    switch (f) {
      case 'sex':
        return (
          <Select
            name={field('sex')}
            label={m.record_edit_sex()}
            value={value('sex')}
            none={m.form_none()}
            options={sexes.map((s) => ({ value: s, label: sexLabels[s]() }))}
            invalid={props.invalid(field('sex'))}
          />
        );
      case 'birthDate':
      case 'deathDate':
        return (
          <DateInput
            name={field(f)}
            label={f === 'birthDate' ? m.records_col_born() : m.record_edit_death_date()}
            value={value(f)}
            invalid={props.invalid(field(f))}
          />
        );
      case 'hasWife':
        return (
          <CheckboxField
            class={checkClass}
            name={field('hasWife')}
            label={m.record_edit_has_wife()}
            defaultChecked={props.person?.hasWife ?? false}
          />
        );
      case 'relationTermId':
        return (
          <LookupField
            textName={field('relationText')}
            idName={field('relationTermId')}
            label={m.record_edit_relation()}
            text={value('relationText')}
            id={props.person?.relationTermId}
            lookup={props.relations}
            invalid={props.invalid}
          />
        );
      case 'residenceId':
      case 'birthplaceId': {
        const place = f === 'residenceId' ? 'residence' : 'birthplace';
        return (
          <LookupField
            textName={field(`${place}Text`)}
            idName={field(`${place}Id`)}
            label={place === 'residence' ? m.record_edit_residence() : m.record_edit_birthplace()}
            text={props.person?.[`${place}Text`]}
            id={props.person?.[`${place}Id`]}
            lookup={props.places}
            class="@sm:col-span-2"
            invalid={props.invalid}
          />
        );
      }
      case 'residenceText':
      case 'birthplaceText':
      case 'relationText':
        return null;
      default:
        return (
          <TextInput
            name={field(f)}
            label={textFieldLabels[f]?.() ?? f}
            value={value(f)}
            invalid={props.invalid(field(f))}
          />
        );
    }
  };

  const fieldSet = () => (
    <FieldSet class="gap-4">
      <FieldLegend
        variant={props.plain ? 'label' : 'legend'}
        class={cn(props.plain && 'text-xs tracking-wide text-muted-foreground uppercase')}
      >
        {props.legend}
      </FieldLegend>
      <Show when={props.person}>
        {(person) => <input type="hidden" name={field('id')} value={person().id} />}
      </Show>
      {/* The person this mention is linked to. */}
      <Show when={props.person?.person}>
        {(linked) => (
          <p class="text-sm">
            {m.record_edit_person()}:{' '}
            <a
              href={paths.people(linked().id)()}
              class="font-medium underline underline-offset-4 hover:text-muted-foreground"
            >
              {localName(linked().name)}
            </a>
          </p>
        )}
      </Show>
      <div class={fieldGrid}>
        <NameFields
          prefix={props.prefix}
          value={value}
          swedish={swedish()}
          sex={props.person?.sex ?? sexOfRole[props.prefix as EditedRole] ?? 'male'}
          invalid={props.invalid}
        />
        <For each={props.fields}>{(f) => input(f)}</For>
        {/* Or who they are, decided with the save. */}
        <Show when={!props.person?.person}>
          <PersonLinkField prefix={props.prefix} />
        </Show>
      </div>
    </FieldSet>
  );

  // In a box of its own, unless its section is one.
  return (
    <Show when={!props.plain} fallback={fieldSet()}>
      <Card size="sm">
        <CardContent>{fieldSet()}</CardContent>
      </Card>
    </Show>
  );
}

// The grid of a form's fields, laid out by the form's width: one column,
// then two, then four.
const fieldGrid = 'grid gap-4 @sm:grid-cols-2 @3xl:grid-cols-4';

// A section of a register's form: its place in the register's order (`n`;
// none for what follows the columns) and what it asks.
function RegisterSection(props: { n?: number; title: string; children: JSX.Element }) {
  const id = createUniqueId();
  return (
    <section aria-labelledby={id}>
      <Card size="sm">
        <CardHeader>
          <CardTitle class="flex items-center gap-3">
            <span
              aria-hidden="true"
              class={cn(
                'flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold',
                props.n ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground',
              )}
            >
              {props.n ?? '+'}
            </span>
            <h2 id={id} class="font-semibold">
              {props.title}
            </h2>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div class={fieldGrid}>{props.children}</div>
        </CardContent>
      </Card>
    </section>
  );
}

/**
 * One of a few values as a row of toggle buttons that picks one, like
 * radios: joined, or, with `chips`, apart and wrapping. The value goes in a
 * hidden field named `name`; a click on the chosen one leaves it chosen.
 * Before JavaScript loads it posts the record's value.
 */
function Choice(props: {
  name: string;
  label: string;
  value: string;
  options: { value: string; label: string }[];
  chips?: boolean;
  class?: string;
}) {
  // The record's value (the form is keyed by its record), then as clicked.
  const [value, setValue] = createSignal(() => props.value, { name: 'choice' });
  // The buttons are told apart by their place: a value may be ''.
  const picked = () => String(props.options.findIndex((option) => option.value === value()));
  return (
    <FieldSet class={cn('gap-0', props.class)}>
      <FieldLegend variant="label">{props.label}</FieldLegend>
      <input type="hidden" name={props.name} value={value()} />
      <ToggleGroup
        value={picked()}
        onChange={(key: string | null) => {
          if (key !== null) setValue(props.options[Number(key)].value);
        }}
        variant="outline"
        size="sm"
        spacing={props.chips ? 1.5 : 0}
        class={props.chips ? 'flex-wrap' : 'w-full'}
      >
        <For each={props.options}>
          {(option, i) => (
            <ToggleGroupItem
              value={String(i())}
              class={props.chips ? undefined : 'min-w-0 flex-1 basis-0 truncate'}
            >
              {option.label}
            </ToggleGroupItem>
          )}
        </For>
      </ToggleGroup>
    </FieldSet>
  );
}

// A box to tick in a grid of fields: level with the inputs of its row from
// two columns up.
const checkClass = 'self-start @sm:mt-8 @sm:h-9';

// `wide` lays short fields four to a row on large screens.
function Section(props: { title: string; children: JSX.Element; wide?: boolean }) {
  const id = createUniqueId();
  return (
    <section aria-labelledby={id}>
      <Card size="sm">
        <CardHeader>
          <CardTitle>
            <h2 id={id}>{props.title}</h2>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div class={cn('grid gap-4 @sm:grid-cols-2', props.wide && '@3xl:grid-cols-4')}>
            {props.children}
          </div>
        </CardContent>
      </Card>
    </section>
  );
}

/**
 * What folds away until opened (`open`: it starts open), its fields staying
 * in the form meanwhile, so they still post: a title that toggles it, with a
 * chevron; `large` for a box's own title.
 */
function Fold(props: {
  title: string;
  open: boolean;
  large?: boolean;
  class?: string;
  children: JSX.Element;
}) {
  return (
    <Collapsible forceMount defaultOpen={props.open} class={props.class}>
      <CollapsibleTrigger
        as={Button}
        variant="ghost"
        size={props.large ? 'default' : 'sm'}
        class={cn('group/trigger -ml-2.5', props.large && 'text-base font-semibold')}
      >
        {props.title}
        <ChevronIcon
          class="text-muted-foreground transition-transform group-data-expanded/trigger:rotate-180"
          aria-hidden="true"
        />
      </CollapsibleTrigger>
      <CollapsibleContent class="data-closed:hidden">{props.children}</CollapsibleContent>
    </Collapsible>
  );
}

// How far the record is marked on its page's photo, and what to click next:
// the form's first step beside the photo. Its start and end, or neither; a
// save with only the start is refused, and says why here (`fault`) until
// the end is marked. A status, not an alert: it changes with each click.
function PhotoMarkStatus(props: { marks: PhotoMarks; fault?: Fault; onClear?: () => void }) {
  const step = () =>
    props.marks.top === null ? 'none' : props.marks.bottom === null ? 'start' : 'both';
  const fault = () => (step() === 'both' ? undefined : props.fault);
  return (
    <Alert role={undefined} aria-live="polite" variant={fault() ? 'destructive' : 'default'}>
      <Show when={step() === 'both'} fallback={<CrosshairIcon aria-hidden="true" />}>
        <MarkedIcon aria-hidden="true" />
      </Show>
      <AlertDescription>
        {fault() ??
          {
            none: m.record_mark_none(),
            start: m.record_mark_start(),
            both: m.record_mark_set(),
          }[step()]}
      </AlertDescription>
      <Show when={step() !== 'none'}>
        <AlertAction>
          <Button variant="outline" size="xs" onClick={() => props.onClear?.()}>
            {m.record_mark_clear()}
          </Button>
        </AlertAction>
      </Show>
    </Alert>
  );
}

// The save bar in the column beside a page photo, which pads its content
// by 1rem but at the bottom, where the bar keeps to its edge (a sticky bar
// stops short of a scroller's padding, and the form showed under it).
const panelSaveBarClass =
  'sticky bottom-0 z-10 -mx-4 min-h-16 justify-center border-t bg-background px-4 py-2';

// Whether any of what the form folds away is set: then it starts open.
const hasMore = (r: RecordEditData) =>
  r.status !== 'ok' || !!r.note || !!r.death?.burialPlaceText || !!r.death?.stillborn;

// A date as the page shows it (12.3.1895, 3.1895, 1895); the server reads
// it back (parsePartialDate) and the pattern catches typos before sending.
function DateInput(props: {
  name: string;
  label: string;
  value: string | null | undefined;
  invalid: Fault;
}) {
  return (
    <TextInput
      name={props.name}
      label={props.label}
      value={formatPartialDate(props.value)}
      pattern={PARTIAL_DATE_PATTERN}
      inputmode="numeric"
      maxlength={FIELD_MAX.line}
      hint={m.record_edit_date_hint()}
      invalid={props.invalid}
    />
  );
}
