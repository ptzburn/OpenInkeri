// The villages pages' data: server functions ('use server') behind router
// queries, like ./records.ts. The list and the map's markers are for anyone
// (the map is the home page); creating and editing places is for admins.
//
// A save writes the place, its spellings, a change_log entry and the
// records it touches in one D1 batch. Records it touches:
//   - a rename refreshes the search_text of the records linked to the place,
//     as their place or where one of their people lived (it holds the
//     place's name, see ~/lib/search-text);
//   - a spelling added to the place links the records, and the people's
//     residences, that have that village as written but no place yet,
//     unless another place has the same spelling (then which one is meant
//     stays for an admin to pick).
import { formAction, query } from '@solidjs/router';
import { redirect } from '@solidjs/web';
import { and, count, eq, inArray, isNotNull, isNull, or, sql } from 'drizzle-orm';
import * as v from 'valibot';

import { FIELD_MAX } from '~/lib/field-limits';
import { type Names, byRussianName, namesOf, placeInUse } from '~/lib/format';
import {
  type CoordinateStatus,
  type PlaceKind,
  coordinateStatuses,
  placeKinds,
} from '~/lib/place-kinds';
import { searchTextOf } from '~/lib/search-text';
import { spellingsOf } from '~/lib/spellings';
import { m } from '~/paraglide/messages.js';
import { paths } from '~/router';
import { db } from '~/server/database';
import {
  parish,
  persona,
  place,
  placeAlias,
  record,
  recordBaptism,
  recordHolding,
} from '~/server/database/schema';
import {
  type Refusals,
  deleteRow,
  deletionForm,
  logChange,
  lookupRow,
  parseDeletion,
  rowForEdit,
  writing,
} from '~/server/edits';
import {
  collapse,
  coordinates,
  finnishName,
  line,
  listParam,
  optionalId,
  parseOrRefuse,
  refuse,
  rowId,
  russianName,
  text,
  version,
} from '~/server/forms';
import { adminOnly, byAdmin } from '~/server/guards';
import {
  type Created,
  createFlag,
  createParish,
  deleteCreated,
  insertPlace,
  newParish,
  parishNamed,
} from '~/server/linked-rows';

// The read functions' results, spelled out: the pages' types feed the
// routes' and so `paths`, which this module uses, so inferred types would be
// circular (see AccountData in ./account.ts).
export interface PlaceRow {
  id: number;
  /** As loaded, for a delete from the list to be refused once the place changed. */
  version: number;
  kind: PlaceKind;
  nameRu: string;
  nameFi: string | null;
  parishId: number | null;
  parish: { ru: string; fi: string | null } | null;
  latitude: number | null;
  longitude: number | null;
  coordinateStatus: CoordinateStatus;
  spellings: string[];
  records: number;
}

export interface PlaceListData {
  places: PlaceRow[];
  /** Villages as written in records that link to no place, most frequent first. */
  unlinked: { text: string; records: number }[];
}

export interface PlaceEditData {
  id: number;
  version: number;
  kind: PlaceKind;
  nameRu: string;
  nameFi: string | null;
  parishId: number | null;
  latitude: number | null;
  longitude: number | null;
  coordinateStatus: CoordinateStatus;
  note: string | null;
  spellings: string[];
  /** What still links to it: while anything does, it can't be deleted. */
  records: number;
  birthplaces: number;
  /** Parishes whose church stands here. */
  churches: number;
}

export interface PlaceOption {
  id: number;
  name: Names;
  parishId: number | null;
  parish: Names | null;
  /** Its names and the spellings records use for it, for a lookup field to link a locality as typed. */
  spellings: string[];
}

/**
 * Every place, by Russian name, with its spellings and how many records link
 * to it, for anyone: the map is the home page. The places as records write
 * them but link to no locality, for admins to link, are an admin's only.
 */
export const getPlaces = query(async (): Promise<PlaceListData> => {
  'use server';
  const admin = byAdmin();
  const [places, linked, unlinked] = await Promise.all([
    db.query.place.findMany({
      columns: {
        id: true,
        version: true,
        kind: true,
        nameRu: true,
        nameFi: true,
        parishId: true,
        latitude: true,
        longitude: true,
        coordinateStatus: true,
      },
      with: {
        parish: { columns: { nameRu: true, nameFi: true } },
        aliases: { columns: { name: true }, orderBy: { name: 'asc' } },
      },
    }),
    db
      .select({ placeId: record.placeId, records: count() })
      .from(record)
      .where(isNotNull(record.placeId))
      .groupBy(record.placeId),
    admin
      ? db
          .select({ text: record.placeText, records: count() })
          .from(record)
          .where(and(isNull(record.placeId), isNotNull(record.placeText)))
          .groupBy(record.placeText)
      : ([] as { text: string | null; records: number }[]),
  ]);
  const counts = new Map(linked.map((row) => [row.placeId, row.records]));
  return {
    places: places
      .map(({ parish, aliases, ...p }) => ({
        ...p,
        parish: namesOf(parish),
        spellings: aliases.map((a) => a.name),
        records: counts.get(p.id) ?? 0,
      }))
      .sort(byRussianName),
    unlinked: unlinked
      .filter((row): row is { text: string; records: number } => !!row.text)
      .sort((a, b) => b.records - a.records || a.text.localeCompare(b.text, 'ru')),
  };
}, 'places');

/** How many localities and parishes there are: the places tabs' totals. For anyone. */
export const getPlaceTotals = query(async (): Promise<{ localities: number; parishes: number }> => {
  'use server';
  const [[localities], [parishes]] = await Promise.all([
    db.select({ n: count() }).from(place),
    db.select({ n: count() }).from(parish),
  ]);
  return { localities: localities.n, parishes: parishes.n };
}, 'place-totals');

async function loadPlace(id: number) {
  return db.query.place.findFirst({
    where: { id },
    columns: {
      id: true,
      version: true,
      kind: true,
      nameRu: true,
      nameFi: true,
      parishId: true,
      latitude: true,
      longitude: true,
      coordinateStatus: true,
      note: true,
    },
    with: { aliases: { columns: { name: true }, orderBy: { name: 'asc' } } },
  });
}

/**
 * What links to a place: records (as their village, their baptism's place
 * or a household's estate) and personas born there. Deleting the place would
 * set all of these to null.
 */
async function countUses(id: number) {
  const [records, birthplaces, churches] = await Promise.all([
    db.$count(
      record,
      or(
        eq(record.placeId, id),
        inArray(
          record.id,
          db
            .select({ id: recordBaptism.recordId })
            .from(recordBaptism)
            .where(eq(recordBaptism.locationPlaceId, id)),
        ),
        inArray(
          record.id,
          db
            .select({ id: recordHolding.recordId })
            .from(recordHolding)
            .where(eq(recordHolding.estatePlaceId, id)),
        ),
        // A bride or groom who lived there.
        inArray(
          record.id,
          db.select({ id: persona.recordId }).from(persona).where(eq(persona.residenceId, id)),
        ),
      ),
    ),
    db.$count(persona, eq(persona.birthplaceId, id)),
    db.$count(parish, eq(parish.churchPlaceId, id)),
  ]);
  return { records, birthplaces, churches };
}

/** One place for its edit page, with what still links to it, or null if there is none. */
export const getPlaceEdit = query(async (id: number): Promise<PlaceEditData | null> => {
  'use server';
  adminOnly();
  const placeId = v.parse(rowId, id);
  const [found, uses] = await Promise.all([loadPlace(placeId), countUses(placeId)]);
  if (!found) return null;
  const { aliases, ...rest } = found;
  return { ...rest, spellings: aliases.map((a) => a.name), ...uses };
}, 'place-edit');

/** A located place as the locality form's map shows it: its parish, and the parish whose church stands there, when one does. */
export interface PlaceMarker {
  id: number;
  name: Names;
  latitude: number;
  longitude: number;
  parishId: number | null;
  parish: Names | null;
  church: { id: number; name: Names } | null;
}

/**
 * Every place with coordinates, and which of them are parish churches: the
 * maps show them, the places lists' and the forms' (around the one being
 * edited). For anyone, as the localities list (getPlaces) is.
 */
export const getPlaceMarkers = query(async (): Promise<PlaceMarker[]> => {
  'use server';
  const [places, parishes] = await Promise.all([
    db.query.place.findMany({
      columns: {
        id: true,
        nameRu: true,
        nameFi: true,
        latitude: true,
        longitude: true,
        parishId: true,
      },
      where: { latitude: { isNotNull: true as const }, longitude: { isNotNull: true as const } },
    }),
    db.query.parish.findMany({
      columns: { id: true, nameRu: true, nameFi: true, churchPlaceId: true },
    }),
  ]);
  const parishNames = new Map(parishes.map((p) => [p.id, namesOf(p)]));
  const churchOf = new Map(
    parishes
      .filter((p) => p.churchPlaceId !== null)
      .map((p) => [p.churchPlaceId!, { id: p.id, name: namesOf(p) }]),
  );
  return places.map((p) => ({
    id: p.id,
    name: namesOf(p),
    latitude: p.latitude!,
    longitude: p.longitude!,
    parishId: p.parishId,
    parish: (p.parishId !== null && parishNames.get(p.parishId)) || null,
    church: churchOf.get(p.id) ?? null,
  }));
}, 'place-markers');

/** Every place, by both names, with its parish: a form's choices of locality. */
export const getPlaceOptions = query(async (): Promise<PlaceOption[]> => {
  'use server';
  adminOnly();
  const places = await db.query.place.findMany({
    columns: { id: true, nameRu: true, nameFi: true, parishId: true },
    with: {
      parish: { columns: { nameRu: true, nameFi: true } },
      aliases: { columns: { name: true } },
    },
    orderBy: { nameRu: 'asc' },
  });
  return places.map((p) => ({
    id: p.id,
    name: namesOf(p),
    parishId: p.parishId,
    parish: namesOf(p.parish),
    spellings: spellingsOf(p.nameRu, p.nameFi, ...p.aliases.map((a) => a.name)),
  }));
}, 'place-options');

// --- The form ----------------------------------------------------------------------

// Where the list was (search, parish filter), to return there after saving
// or deleting. The redirect is built from these, never taken whole from the
// request.
const returnTo = {
  returnQ: listParam(v.pipe(v.string(), v.maxLength(FIELD_MAX.search))),
  returnParish: listParam(v.pipe(v.string(), v.regex(/^[1-9]\d{0,8}$/))),
};

/** The localities list (the home page's map) as the form came from it. */
const backToList = (input: { returnQ?: string; returnParish?: string }) =>
  paths({
    q: input.returnQ || undefined,
    parish: input.returnParish || undefined,
  });

const form = v.object({
  ...returnTo,
  id: optionalId, // empty for a new place
  version,
  nameRu: russianName(),
  nameFi: finnishName(),
  kind: v.picklist(placeKinds),
  // The parish as typed, the one it is linked to, and the box asking to
  // add it (its fields are read apart, see savePlace).
  parishText: line(),
  parishId: optionalId,
  parishCreate: createFlag,
  /** The box saying the parish church stands in this locality. */
  church: createFlag,
  coordinates,
  coordinateStatus: v.picklist(coordinateStatuses),
  note: text,
  // One spelling a line, as written in the sources.
  spellings: v.pipe(
    v.optional(v.string(), ''),
    v.transform((s) => [...new Set(s.split('\n').map(collapse).filter(Boolean))]),
    v.check(
      (list) => list.every((s) => s.length <= FIELD_MAX.line),
      () => m.place_edit_spellings_too_long({ max: FIELD_MAX.line }),
    ),
  ),
});

const placeRefusals: Refusals = { missing: m.place_edit_missing, conflict: m.place_edit_conflict };

/**
 * Creates a place (no id in the form) or saves the edit page's form over
 * one, then redirects to the villages list (with the search and parish
 * filter it came from). The parish typed by name links to the one it
 * names; one not known yet is created first when the form asks. The parish
 * church stands in this place when the form's box says so, and no longer
 * does when it is unticked (or the place leaves the parish): the parish's
 * church is set or unset with it, moving the parish on a version.
 * Refused, with the fields at fault, when a value doesn't read; and when the
 * place changed since the page loaded it (its version moved on).
 *
 * Coordinates without a status count as approximate; no coordinates are
 * always unknown.
 */
export const savePlace = formAction(async (formData: FormData) => {
  'use server';
  const user = adminOnly();
  const entries = Object.fromEntries(formData);
  const input = parseOrRefuse(form, entries);
  const before = input.id
    ? await rowForEdit(loadPlace, input.id, input.version, placeRefusals)
    : null;
  // The parish: the one linked, the one the text names, or the one to add.
  const linked = await lookupRow(
    { text: input.parishText, id: input.parishId, create: input.parishCreate },
    {
      idName: 'parishId',
      prefix: 'parishNew',
      table: parish,
      named: parishNamed,
      columns: newParish,
      entries,
    },
  );
  let parishId = linked.id;
  const now = new Date();
  const by = { userId: user.id, now };
  const createdRows: Created[] = [];
  if (linked.add) {
    const created = await createParish(linked.add, by);
    createdRows.push(created);
    parishId = created.id;
  }

  // "Not located" unsets the coordinates (the form does that as the status
  // is chosen; this covers a form posted before JavaScript loaded), and no
  // coordinates means not located.
  const located = input.coordinateStatus === 'unknown' ? null : input.coordinates;
  const coordinateStatus: CoordinateStatus = located ? input.coordinateStatus : 'unknown';
  const fields = {
    kind: input.kind,
    nameRu: input.nameRu,
    nameFi: input.nameFi,
    parishId,
    latitude: located?.lat ?? null,
    longitude: located?.lng ?? null,
    coordinateStatus,
    note: input.note,
  };
  const stamp = { updatedAt: now, updatedBy: user.id };

  // A new place gets its id first: its spellings and records point to it.
  // Were the insert to fail, a parish just created for it goes too.
  const id =
    input.id ??
    (await writing('Saving a place', () => insertPlace(fields, by), {
      undo: () => deleteCreated(createdRows),
    }));

  const statements = createdRows.flatMap((row) => row.statements);
  if (before) {
    statements.push(
      db
        .update(place)
        .set({ ...fields, version: before.version + 1, ...stamp })
        .where(and(eq(place.id, id), eq(place.version, before.version))),
    );
  }

  // The parish church: ticked, it stands here; unticked, it no longer does
  // where it did, and a parish the place leaves keeps no church here either.
  // The parish is read just now, not as the page loaded it, so the writes
  // go by its church rather than its version: setting lands whatever the
  // church was by then, and unsetting clears only this place. Each moves
  // the parish on a version, for its own open edit page to refuse.
  const church = input.church === 'on';
  const parishIds = [...new Set([parishId, before?.parishId])].filter((n): n is number => !!n);
  const parishRows = parishIds.length
    ? await db.query.parish.findMany({
        where: { id: { in: parishIds } },
        columns: { id: true, version: true, churchPlaceId: true },
      })
    : [];
  for (const row of parishRows) {
    const churchPlaceId =
      row.id === parishId && church ? id : row.churchPlaceId === id ? null : row.churchPlaceId;
    if (churchPlaceId === row.churchPlaceId) continue;
    statements.push(
      db
        .update(parish)
        .set({ churchPlaceId, version: sql`${parish.version} + 1`, ...stamp })
        .where(
          churchPlaceId === id
            ? eq(parish.id, row.id)
            : and(eq(parish.id, row.id), eq(parish.churchPlaceId, id)),
        ),
      logChange(
        by,
        'parish',
        row.id,
        'update',
        { churchPlaceId: row.churchPlaceId, version: row.version },
        { churchPlaceId, version: row.version + 1 },
      ),
    );
  }

  const oldSpellings = new Set(before?.aliases.map((a) => a.name) ?? []);
  const removed = [...oldSpellings].filter((s) => !input.spellings.includes(s));
  const added = input.spellings.filter((s) => !oldSpellings.has(s));
  if (removed.length) {
    statements.push(
      db
        .delete(placeAlias)
        .where(and(eq(placeAlias.placeId, id), inArray(placeAlias.name, removed))),
    );
  }
  for (const name of added) statements.push(db.insert(placeAlias).values({ placeId: id, name }));

  // Records whose search_text changes: those linked to a renamed place (as
  // the record's place or where one of its people lived), and those an added
  // spelling links. Only spellings no other place has link.
  const others = added.length
    ? await db.query.placeAlias.findMany({
        where: { name: { in: added }, placeId: { ne: id } },
        columns: { name: true },
      })
    : [];
  const linking = added.filter((s) => !others.some((o) => o.name === s));
  const renamed = !!before && before.nameRu !== input.nameRu;
  const touched =
    renamed || linking.length
      ? await db.query.record.findMany({
          where: {
            OR: [
              ...(renamed ? [{ placeId: id }, { personas: { residenceId: id } }] : []),
              ...(linking.length
                ? [
                    { placeId: { isNull: true as const }, placeText: { in: linking } },
                    {
                      personas: {
                        residenceId: { isNull: true as const },
                        residenceText: { in: linking },
                      },
                    },
                  ]
                : []),
            ],
          },
          columns: { id: true, version: true, placeId: true, placeText: true },
          with: {
            place: { columns: { nameRu: true } },
            personas: {
              columns: {
                id: true,
                nameRu: true,
                nameFi: true,
                residenceId: true,
                residenceText: true,
              },
              with: { residence: { columns: { nameRu: true } } },
              orderBy: { id: 'asc' },
            },
          },
        })
      : [];
  const links = (placeId: number | null, text: string | null) =>
    placeId === null && text !== null && linking.includes(text);
  // A place's name as it will be: this place's is the one being saved.
  const nameOf = (placeId: number | null, current: string | undefined) =>
    placeId === id ? input.nameRu : (current ?? null);
  const linkedRecords: number[] = [];
  for (const r of touched) {
    const placeId = links(r.placeId, r.placeText) ? id : r.placeId;
    const residents = r.personas.filter((p) => links(p.residenceId, p.residenceText));
    const searchText = searchTextOf({
      placeText: r.placeText,
      placeName: nameOf(placeId, r.place?.nameRu),
      people: r.personas.map((p) => {
        const residenceId = residents.includes(p) ? id : p.residenceId;
        return { ...p, residenceName: nameOf(residenceId, p.residence?.nameRu) };
      }),
    });
    // A rename changes no field of the record itself: only its search text
    // follows, without a new version. Linking changes the record.
    if (placeId === r.placeId && !residents.length) {
      statements.push(
        db
          .update(record)
          .set({ searchText, ...stamp })
          .where(eq(record.id, r.id)),
      );
      continue;
    }
    linkedRecords.push(r.id);
    statements.push(
      db
        .update(record)
        .set({ placeId, searchText, version: r.version + 1, ...stamp })
        .where(eq(record.id, r.id)),
    );
    if (residents.length) {
      statements.push(
        db
          .update(persona)
          .set({ residenceId: id, ...stamp })
          .where(
            inArray(
              persona.id,
              residents.map((p) => p.id),
            ),
          ),
      );
    }
    statements.push(
      logChange(
        by,
        'record',
        r.id,
        'update',
        {
          placeId: r.placeId,
          version: r.version,
          ...(residents.length && {
            residences: residents.map((p) => ({ id: p.id, residenceId: null })),
          }),
        },
        {
          placeId,
          version: r.version + 1,
          ...(residents.length && {
            residences: residents.map((p) => ({ id: p.id, residenceId: id })),
          }),
        },
      ),
    );
  }

  const after = { ...fields, spellings: input.spellings, linkedRecords: linkedRecords };
  statements.push(
    logChange(
      by,
      'place',
      id,
      before ? 'update' : 'create',
      before
        ? { ...before, aliases: undefined, spellings: before.aliases.map((a) => a.name) }
        : null,
      before ? { ...after, version: before.version + 1 } : after,
    ),
  );

  await writing(
    'Saving a place',
    () => db.batch(statements as unknown as Parameters<typeof db.batch>[0]),
    {
      // A new place whose spellings couldn't be written goes again, and so
      // does a parish created for it (after the place, which points to it).
      undo: async () => {
        if (!before) await db.delete(place).where(eq(place.id, id));
        await deleteCreated(createdRows);
      },
    },
  );
  throw redirect(backToList(input));
}, 'save-place');

const deletion = deletionForm(returnTo);

/**
 * Deletes the edit page's place, with its spellings, once confirmed in its
 * dialog, then redirects to the villages list it came from. Refused while
 * records, birthplaces or parish churches still link to it (the links would quietly go
 * blank), and, like a save, when the place changed since the page loaded it.
 */
export const deletePlace = formAction(async (formData: FormData) => {
  'use server';
  const user = adminOnly();
  const input = parseDeletion(deletion, formData, m.place_delete_unconfirmed);
  const before = await rowForEdit(loadPlace, input.id, input.version, placeRefusals);
  const inUse = placeInUse(await countUses(input.id));
  if (inUse) throw refuse({ message: inUse }, 409);
  // The spellings go with the place (on delete cascade).
  await deleteRow({
    table: place,
    entity: 'place',
    row: before,
    by: { userId: user.id },
    logged: { ...before, aliases: undefined, spellings: before.aliases.map((a) => a.name) },
    failed: m.place_delete_failed,
  });
  throw redirect(backToList(input));
}, 'delete-place');
