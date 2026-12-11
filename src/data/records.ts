// The records pages' data: server functions ('use server') behind router
// queries and actions, like ./users.ts. Reading records is for signed-in
// users: a signed-out visitor is redirected to sign-in, which also makes the
// read the page's guard. Editing is for admins.
//
// The edit page's form (src/components/record-edit-form.tsx) reads a
// record of any kind with getRecordEdit and the places, clergy and
// relations to choose from with getRecordEditOptions, and saves through
// saveRecord. A save covers the record, its kind's details (record_baptism,
// record_death, record_holding) and the people the form edits
// (~/lib/record-people), and goes to D1 as one batch (one transaction) with
// a change_log entry holding the record before and after. record.raw, the
// row as first transcribed, is never edited.
import { formAction, query } from '@solidjs/router';
import { redirect } from '@solidjs/web';
import { type SQL, and, count, eq, inArray, sql } from 'drizzle-orm';
import * as v from 'valibot';

import { FIELD_MAX } from '~/lib/field-limits';
import {
  type BaptismLocation,
  type RecordKind,
  type Sex,
  baptismLocations,
  recordKinds,
  recordStatuses,
  sexes,
} from '~/lib/record-kinds';
import {
  type EditedRole,
  type NameField,
  type PersonField,
  editedRoles,
  isListKind,
  listFields,
  listRoles,
  nameFields,
  personFieldsOf,
  sexOfRole,
} from '~/lib/record-people';
import { type NameLanguage, lastWord, splitName } from '~/lib/name-split';
import { foldForSearch, searchTextOf } from '~/lib/search-text';
import { rowsSpelled, spellingIndex, spellingsOf } from '~/lib/spellings';
import { type Names, namesOf } from '~/lib/format';
import { m } from '~/paraglide/messages.js';
import { paths } from '~/router';
import { db } from '~/server/database';
import {
  type PersonaRole,
  persona,
  record,
  recordBaptism,
  recordDeath,
  recordHolding,
  source,
} from '~/server/database/schema';
import {
  type Refusals,
  deleteRow,
  deletionForm,
  logChange,
  parseDeletion,
  rowForEdit,
  writing,
} from '~/server/edits';
import {
  line,
  listParam,
  optionalId,
  parseOrRefuse,
  partialDate,
  refuse,
  refuseFields,
  rowId,
  text,
  version,
} from '~/server/forms';
import { adminOnly, signedIn } from '~/server/guards';
import {
  type By,
  type Created,
  createClergy,
  createFlag,
  createPlace,
  createRelation,
  deleteCreated,
  newClergy,
  newPlace,
  newRelation,
  parseNewRow,
} from '~/server/linked-rows';
import {
  type LinkTarget,
  createPersonFrom,
  linkStatements,
  optionalLinkTarget,
} from '~/server/link-person';

export const RECORDS_PAGE_SIZE = 50;

/**
 * One page of records of one kind, in register order, optionally narrowed to
 * one source (`sourceId`, a source of that kind), to one locality (`placeId`,
 * the records linked to it: the map's "Show records") and to those whose
 * names or village contain `search` (case-insensitive, ё = е). `page` counts
 * from 1 and is clamped to the pages there are. Also returns how many records
 * each kind has, whatever the search but of the locality when there is one,
 * for the kind tabs, and the source and the locality the list is narrowed to
 * (null when there is none, or no source of that kind).
 *
 * Each row carries the fields of every kind; the page shows the current
 * kind's. A list's rows (households, taxpayers' farms) carry their people.
 */
export const getRecords = query(
  async (
    kind: RecordKind,
    search: string,
    page: number,
    sourceId: number | null,
    placeId: number | null = null,
  ) => {
    'use server';
    signedIn();
    kind = v.parse(v.picklist(recordKinds), kind);
    sourceId = v.parse(v.nullable(rowId), sourceId);
    placeId = v.parse(v.nullable(rowId), placeId);
    const narrowed = sourceId
      ? ((await db.query.source.findFirst({
          where: { id: sourceId, kind },
          columns: { id: true, title: true },
        })) ?? null)
      : null;
    const place = placeId
      ? ((await db.query.place.findFirst({
          where: { id: placeId },
          columns: { id: true, nameRu: true, nameFi: true },
        })) ?? null)
      : null;
    const folded = foldForSearch(search);
    // %, _ and \ in the search are literal characters, not patterns.
    const pattern = `%${folded.replace(/[\\%_]/g, '\\$&')}%`;
    // The relational query aliases its tables, so the filter takes the table
    // it is applied to.
    const filter = (table: typeof record) =>
      and(
        narrowed
          ? eq(table.sourceId, narrowed.id)
          : sql`${table.sourceId} in (select ${source.id} from ${source} where ${source.kind} = ${kind})`,
        place ? eq(table.placeId, place.id) : undefined,
        folded ? sql`${table.searchText} like ${pattern} escape '\\'` : undefined,
      )!;

    const totals = await db
      .select({ kind: source.kind, records: count() })
      .from(record)
      .innerJoin(source, eq(record.sourceId, source.id))
      .where(place ? eq(record.placeId, place.id) : undefined)
      .groupBy(source.kind);
    const counts = Object.fromEntries(
      recordKinds.map((k) => [k, totals.find((t) => t.kind === k)?.records ?? 0]),
    ) as Record<RecordKind, number>;

    const total = await db.$count(record, filter(record));
    const pages = Math.max(1, Math.ceil(total / RECORDS_PAGE_SIZE));
    const current = Math.min(Math.max(1, Math.trunc(page) || 1), pages);

    return {
      kind,
      source: narrowed,
      place: place ? { id: place.id, names: namesOf(place) } : null,
      counts,
      total,
      page: current,
      pages,
      records: await recordRows(kind, filter, {
        limit: RECORDS_PAGE_SIZE,
        offset: (current - 1) * RECORDS_PAGE_SIZE,
      }),
    };
  },
  'records',
);

/**
 * The rows of a records table, all of `kind`: the records `filter` picks
 * (it takes the table, which the relational query aliases), in register
 * order, a page of them when `page` says which.
 */
async function recordRows(
  kind: RecordKind,
  filter: (table: typeof record) => SQL,
  page?: { limit: number; offset: number },
) {
  const rows = await db.query.record.findMany({
    where: { RAW: filter },
    orderBy: { id: 'asc' },
    ...page,
    columns: {
      id: true,
      status: true,
      date: true,
      placeText: true,
      note: true,
      entryNo: true,
      photoTop: true,
      photoBottom: true,
    },
    with: {
      place: { columns: { nameRu: true, nameFi: true } },
      baptism: {
        columns: { birthDate: true, stillborn: true, multipleBirth: true, illegitimate: true },
      },
      death: { columns: { burialDate: true, causeText: true, stillborn: true } },
      holding: { columns: { holdingNo: true, estateText: true, tenantText: true } },
      personas: {
        columns: {
          id: true,
          role: true,
          nameRu: true,
          nameFi: true,
          ageText: true,
          residenceText: true,
          relationText: true,
          hasWife: true,
          birthDate: true,
          deathDate: true,
          note: true,
          noteOriginal: true,
        },
        with: {
          residence: { columns: { nameRu: true, nameFi: true } },
          relation: { columns: { ru: true, fi: true, en: true } },
        },
        orderBy: { id: 'asc' },
      },
    },
  });

  // The first person in a role: names, age and where they lived.
  const named = (personas: (typeof rows)[number]['personas'], role: PersonaRole) => {
    const p = personas.find((p) => p.role === role);
    return p
      ? {
          ru: p.nameRu,
          fi: p.nameFi,
          age: p.ageText,
          residence: namesOf(p.residence),
          residenceAsWritten: p.residenceText,
        }
      : null;
  };

  return rows.map((r) => ({
    id: r.id,
    // Its number in the register, as written.
    entryNo: r.entryNo,
    lost: r.status === 'lost',
    // Baptised, married or died.
    date: r.date,
    birthDate: r.baptism?.birthDate ?? null,
    stillborn: r.baptism?.stillborn ?? r.death?.stillborn ?? false,
    multipleBirth: r.baptism?.multipleBirth ?? null,
    illegitimate: r.baptism?.illegitimate ?? false,
    burialDate: r.death?.burialDate ?? null,
    cause: r.death?.causeText ?? null,
    // Where the people lived; for a death, where it happened.
    village: namesOf(r.place),
    villageAsWritten: r.placeText,
    child: named(r.personas, 'child'),
    father: named(r.personas, 'father'),
    mother: named(r.personas, 'mother'),
    groom: named(r.personas, 'groom'),
    bride: named(r.personas, 'bride'),
    deceased: named(r.personas, 'deceased'),
    // A household or farm: its number, estate and tenant, and its people.
    holding: r.holding,
    members: isListKind(kind)
      ? r.personas.map((p) => ({
          id: p.id,
          ru: p.nameRu,
          fi: p.nameFi,
          relation: p.relation,
          relationAsWritten: p.relationText,
          hasWife: p.hasWife,
          birthDate: p.birthDate,
          deathDate: p.deathDate,
          note: p.note ?? p.noteOriginal,
        }))
      : [],
    note: r.note,
    // Where it starts and ends on its page's photo (0 the top, 1 the bottom).
    photoTop: r.photoTop,
    photoBottom: r.photoBottom,
  }));
}

/** One row of a records table. */
export type RecordRow = Awaited<ReturnType<typeof recordRows>>[number];

/**
 * The records transcribed from one page of a source, for its photo's page:
 * those whose page is `label` as the source numbers it ("5", "221об"), in
 * register order, with the source's kind; null when there is no source.
 */
export const getPageRecords = query(async (sourceId: number, label: string) => {
  'use server';
  signedIn();
  const id = v.parse(rowId, sourceId);
  const page = v.parse(v.pipe(v.string(), v.maxLength(FIELD_MAX.line)), label);
  const found = await db.query.source.findFirst({ where: { id }, columns: { kind: true } });
  if (!found) return null;
  return {
    kind: found.kind,
    records: await recordRows(found.kind, (table) =>
      and(eq(table.sourceId, id), eq(table.page, page))!,
    ),
  };
}, 'page-records');

// --- Reading one record ----------------------------------------------------------

// Spelled out, as the edit page's are (see RecordEditData): the record's
// page uses it in its crumbs, which feed the routes' types.

/** A place as a record writes it, and the locality it was linked to, if any. */
export interface RecordPlace {
  asWritten: string | null;
  place: Names | null;
}

/** A term (a relation, a cause of death) in each language. */
export interface RecordTerm {
  ru: string;
  fi: string | null;
  en: string | null;
}

/** One person a record names, with everything it says about them. */
export interface RecordViewPerson {
  id: number;
  role: PersonaRole;
  name: { ru: string | null; fi: string | null };
  sex: Sex | null;
  birthDate: string | null;
  deathDate: string | null;
  origin: string | null;
  age: string | null;
  rank: string | null;
  religion: string | null;
  civilStatus: string | null;
  residence: RecordPlace;
  birthplace: RecordPlace;
  /** How they belong to a household or farm. */
  relation: { asWritten: string | null; term: RecordTerm | null };
  hasWife: boolean | null;
  note: string | null;
  noteOriginal: string | null;
  /** The person this mention is linked to. */
  person: { id: number; name: { ru: string | null; fi: string | null } } | null;
}

/** One record as its page shows it to anyone signed in: all it says, nothing to edit. */
export interface RecordViewData {
  id: number;
  kind: RecordKind;
  status: (typeof recordStatuses)[number];
  source: {
    id: number;
    title: string;
    archiveReference: string | null;
    language: string | null;
    parish: Names | null;
  };
  /** The page as the source numbers it ("221об"). */
  page: string | null;
  /** Its page's photo, by position among the source's, when there is one. */
  photo: number | null;
  /** The entry's number as the register gives it. */
  entryNo: string | null;
  /** Baptised, married, died, or the list's date. */
  date: string | null;
  /** Where the people lived; for a death, where it happened. */
  place: RecordPlace;
  note: string | null;
  baptism: {
    birthDate: string | null;
    officiant: { asWritten: string | null; clergy: Names | null };
    location: BaptismLocation | null;
    locationPlace: Names | null;
    emergencyDate: string | null;
    multipleBirth: number | null;
    illegitimate: boolean;
    stillborn: boolean;
  } | null;
  death: {
    burialDate: string | null;
    burialPlace: string | null;
    cause: { asWritten: string | null; term: RecordTerm | null };
    stillborn: boolean;
  } | null;
  holding: { holdingNo: string | null; estate: RecordPlace; tenant: string | null } | null;
  /** Everyone it names: a register's roles in their order, then the rest; a list's people in order. */
  people: RecordViewPerson[];
}

const placeNames = { columns: { nameRu: true, nameFi: true } } as const;
const termNames = { columns: { ru: true, fi: true, en: true } } as const;

/**
 * One record with all it says, for its read-only page, or null when there
 * is none. Signed-in users, as for the list.
 */
export const getRecord = query(async (id: number): Promise<RecordViewData | null> => {
  'use server';
  signedIn();
  const found = await db.query.record.findFirst({
    where: { id: v.parse(rowId, id) },
    columns: {
      id: true,
      sourceId: true,
      page: true,
      entryNo: true,
      status: true,
      date: true,
      placeText: true,
      note: true,
    },
    with: {
      source: {
        columns: { title: true, kind: true, language: true, archiveReference: true },
        with: { parish: placeNames },
      },
      place: placeNames,
      baptism: { with: { officiant: placeNames, locationPlace: placeNames } },
      death: { with: { cause: termNames } },
      holding: { with: { estate: placeNames } },
      personas: {
        columns: { ...personaColumns, personId: false },
        with: {
          person: { columns: { id: true, nameRu: true, nameFi: true } },
          residence: placeNames,
          birthplace: placeNames,
          relation: termNames,
        },
        orderBy: { id: 'asc' },
      },
    },
  });
  if (!found) return null;
  const kind = found.source.kind;
  // A register's roles in their form's order, then any others (a lay
  // baptizer); a list's people as listed.
  const order: readonly PersonaRole[] = isListKind(kind) ? [] : editedRoles[kind];
  const rank = (role: PersonaRole) => (order.includes(role) ? order.indexOf(role) : order.length);
  const people = [...found.personas]
    .sort((a, b) => rank(a.role) - rank(b.role))
    .map((p): RecordViewPerson => ({
      id: p.id,
      role: p.role,
      name: { ru: p.nameRu, fi: p.nameFi },
      sex: p.sex,
      birthDate: p.birthDate,
      deathDate: p.deathDate,
      origin: p.origin,
      age: p.ageText,
      rank: p.rankText,
      religion: p.religionText,
      civilStatus: p.civilStatusText,
      residence: { asWritten: p.residenceText, place: namesOf(p.residence) },
      birthplace: { asWritten: p.birthplaceText, place: namesOf(p.birthplace) },
      relation: { asWritten: p.relationText, term: p.relation },
      hasWife: p.hasWife,
      note: p.note,
      noteOriginal: p.noteOriginal,
      person: p.person ? { id: p.person.id, name: namesOf(p.person) } : null,
    }));
  const { baptism, death, holding } = found;
  return {
    id: found.id,
    kind,
    status: found.status,
    source: {
      id: found.sourceId,
      title: found.source.title,
      archiveReference: found.source.archiveReference,
      language: found.source.language,
      parish: namesOf(found.source.parish),
    },
    page: found.page,
    photo: await photoOfPage(found.sourceId, found.page),
    entryNo: found.entryNo,
    date: found.date,
    place: { asWritten: found.placeText, place: namesOf(found.place) },
    note: found.note,
    baptism: baptism && {
      birthDate: baptism.birthDate,
      officiant: { asWritten: baptism.officiantText, clergy: namesOf(baptism.officiant) },
      location: baptism.location,
      locationPlace: namesOf(baptism.locationPlace),
      emergencyDate: baptism.emergencyDate,
      multipleBirth: baptism.multipleBirth,
      illegitimate: baptism.illegitimate,
      stillborn: baptism.stillborn,
    },
    death: death && {
      burialDate: death.burialDate,
      burialPlace: death.burialPlaceText,
      cause: { asWritten: death.causeText, term: death.cause },
      stillborn: death.stillborn,
    },
    holding: holding && {
      holdingNo: holding.holdingNo,
      estate: { asWritten: holding.estateText, place: namesOf(holding.estate) },
      tenant: holding.tenantText,
    },
    people,
  };
}, 'record');

// --- Editing a record --------------------------------------------------------------

// The read functions' results, spelled out: the edit page's types feed the
// routes' and so `paths`, which this module uses, so inferred types would be
// circular (see AccountData in ./account.ts).
export interface RecordEditPerson extends Record<NameField, string | null> {
  id: number;
  role: string;
  sex: (typeof sexes)[number] | null;
  birthDate: string | null;
  deathDate: string | null;
  origin: string | null;
  ageText: string | null;
  rankText: string | null;
  religionText: string | null;
  civilStatusText: string | null;
  residenceText: string | null;
  residenceId: number | null;
  birthplaceText: string | null;
  birthplaceId: number | null;
  relationText: string | null;
  relationTermId: number | null;
  hasWife: boolean | null;
  note: string | null;
  noteOriginal: string | null;
  /** The person this mention is linked to, by the names on their page. */
  person: { id: number; name: { ru: string | null; fi: string | null } } | null;
}

export interface RecordEditData {
  /** 0 for a record not created yet. */
  id: number;
  kind: RecordKind;
  sourceId: number | null;
  /** The page as the source numbers it ("221об"). */
  page: string | null;
  /** The entry's number as the register gives it ("41", "12а"). */
  entryNo: string | null;
  /** Where it starts and ends on its page's photo, as fractions of its height. */
  photoTop: number | null;
  photoBottom: number | null;
  /** The language of the original register: ru, fi, sv… */
  language: string | null;
  version: number;
  status: (typeof recordStatuses)[number];
  date: string | null;
  placeText: string | null;
  placeId: number | null;
  note: string | null;
  baptism: {
    birthDate: string | null;
    officiantText: string | null;
    officiantId: number | null;
    location: (typeof baptismLocations)[number] | null;
    locationPlaceId: number | null;
    emergencyDate: string | null;
    multipleBirth: number | null;
    illegitimate: boolean;
    stillborn: boolean;
  } | null;
  death: {
    burialDate: string | null;
    burialPlaceText: string | null;
    causeText: string | null;
    causeTermId: number | null;
    stillborn: boolean;
  } | null;
  holding: {
    holdingNo: string | null;
    estateText: string | null;
    estatePlaceId: number | null;
    tenantText: string | null;
  } | null;
  /** A register's people: the first person in each role its form edits. */
  people: Partial<Record<EditedRole, RecordEditPerson | null>>;
  /** A list's people, all of them, in order. */
  members: RecordEditPerson[];
}

export interface RecordEditOptionsData {
  /** With the spellings records use for them (place_alias), their names among them. */
  places: { id: number; name: Names; parish: Names | null; spellings: string[] }[];
  clergy: { id: number; name: Names; spellings: string[] }[];
  /** How a person belongs to a household or farm ("Сын", "Боболь"), with its names in each language. */
  relations: {
    id: number;
    name: { ru: string; fi: string | null; en: string | null };
    spellings: string[];
  }[];
  /** The sources a record can be in: one of its own type. Its parish is where a new locality starts. */
  sources: {
    id: number;
    title: string;
    kind: RecordKind;
    language: string | null;
    parishId: number | null;
  }[];
  /** The parishes a locality added in the form can belong to. */
  parishes: { id: number; name: Names }[];
}

const personaColumns = {
  id: true,
  role: true,
  sex: true,
  ...(Object.fromEntries(nameFields.map((f) => [f, true])) as Record<NameField, true>),
  birthDate: true,
  deathDate: true,
  origin: true,
  ageText: true,
  rankText: true,
  religionText: true,
  civilStatusText: true,
  residenceText: true,
  residenceId: true,
  birthplaceText: true,
  birthplaceId: true,
  relationText: true,
  relationTermId: true,
  hasWife: true,
  note: true,
  noteOriginal: true,
  personId: true,
} as const;

// A record as the edit form edits it, and as change_log records it.
async function loadRecord(id: number) {
  return db.query.record.findFirst({
    where: { id },
    columns: {
      id: true,
      version: true,
      sourceId: true,
      page: true,
      entryNo: true,
      photoTop: true,
      photoBottom: true,
      status: true,
      date: true,
      placeText: true,
      placeId: true,
      note: true,
    },
    with: {
      source: { columns: { kind: true, language: true } },
      baptism: { columns: { recordId: false } },
      death: { columns: { recordId: false } },
      holding: { columns: { recordId: false } },
      personas: { columns: personaColumns, orderBy: { id: 'asc' } },
    },
  });
}

/** One record for the edit page, or null if there is none. */
export const getRecordEdit = query(async (id: number): Promise<RecordEditData | null> => {
  'use server';
  adminOnly();
  const found = await loadRecord(v.parse(rowId, id));
  if (!found) return null;
  const { source, personas: mentions, ...rest } = found;
  const kind = source.kind;
  // Each mention with the person it is linked to.
  const personIds = [
    ...new Set(mentions.flatMap((p) => (p.personId === null ? [] : [p.personId]))),
  ];
  const linked = new Map(
    personIds.length
      ? (
          await db.query.person.findMany({
            where: { id: { in: personIds } },
            columns: { id: true, nameRu: true, nameFi: true },
          })
        ).map((p) => [p.id, { id: p.id, name: namesOf(p) }])
      : [],
  );
  const personas: RecordEditPerson[] = mentions.map(({ personId, ...p }) => ({
    ...p,
    person: personId === null ? null : (linked.get(personId) ?? null),
  }));
  if (isListKind(kind)) {
    const members = personas.filter((p) => p.role === listRoles[kind]);
    return { ...rest, kind, language: source.language, people: {}, members };
  }
  const people = Object.fromEntries(
    editedRoles[kind].map((role: EditedRole) => [
      role,
      personas.find((p) => p.role === role) ?? null,
    ]),
  );
  return { ...rest, kind, language: source.language, people, members: [] };
}, 'record-edit');

// The position of the photo of page `label` among its source's, if the
// source has one.
async function photoOfPage(sourceId: number, label: string | null) {
  if (!label) return null;
  const found = await db.query.sourcePage.findFirst({
    where: { sourceId, label },
    columns: { position: true },
  });
  return found?.position ?? null;
}

/**
 * For a record's own edit page, which is for records whose page has no
 * photo (those imported from transcriptions): a record on a photographed
 * page is edited beside its photo, so this redirects there with its form
 * open. True otherwise, also when there is no such record.
 */
export const requireRecordOffPhoto = query(async (id: number) => {
  'use server';
  adminOnly();
  const rid = v.parse(rowId, id);
  const found = await db.query.record.findFirst({
    where: { id: rid },
    columns: { sourceId: true, page: true },
  });
  const photo = found && (await photoOfPage(found.sourceId, found.page));
  if (photo) {
    throw redirect(paths.sources(found.sourceId).pages(String(photo))({ record: String(rid) }));
  }
  return true;
}, 'record-off-photo');

/**
 * The sources, places, clergy and relations an edited record can point to,
 * by name, with the spellings that name them (the form links a value as
 * written to the one it names).
 */
export const getRecordEditOptions = query(async (): Promise<RecordEditOptionsData> => {
  'use server';
  adminOnly();
  const [places, clergy, relations, sources, parishes] = await Promise.all([
    db.query.place.findMany({
      columns: { id: true, nameRu: true, nameFi: true },
      with: {
        parish: { columns: { nameRu: true, nameFi: true } },
        aliases: { columns: { name: true } },
      },
      orderBy: { nameRu: 'asc' },
    }),
    db.query.clergy.findMany({
      columns: { id: true, nameRu: true, nameFi: true },
      orderBy: { nameRu: 'asc' },
    }),
    db.query.term.findMany({
      where: { vocabulary: 'relation' },
      columns: { id: true, ru: true, fi: true, en: true },
      orderBy: { ru: 'asc' },
    }),
    db.query.source.findMany({
      columns: { id: true, title: true, kind: true, language: true, parishId: true },
      orderBy: { title: 'asc' },
    }),
    db.query.parish.findMany({
      columns: { id: true, nameRu: true, nameFi: true },
      orderBy: { nameRu: 'asc' },
    }),
  ]);
  return {
    places: places.map((p) => ({
      id: p.id,
      name: namesOf(p),
      parish: namesOf(p.parish),
      spellings: spellingsOf(p.nameRu, p.nameFi, ...p.aliases.map((a) => a.name)),
    })),
    clergy: clergy.map((c) => ({
      id: c.id,
      name: namesOf(c),
      spellings: spellingsOf(c.nameRu, c.nameFi),
    })),
    relations: relations.map((t) => ({
      id: t.id,
      name: { ru: t.ru, fi: t.fi, en: t.en },
      spellings: spellingsOf(t.ru, t.fi, t.en),
    })),
    sources,
    parishes: parishes.map((p) => ({ id: p.id, name: namesOf(p) })),
  };
}, 'record-edit-options');

// A row's names and spellings, each once.
// --- The form ----------------------------------------------------------------------

const recordRefusals: Refusals = {
  missing: m.record_edit_missing,
  conflict: m.record_edit_conflict,
};

// A <select> of fixed values, where '' is "none".
const choice = <T extends readonly [string, ...string[]]>(options: T) =>
  v.pipe(
    v.optional(v.string(), ''),
    v.transform((s) => s || null),
    v.nullable(v.picklist(options)),
  );
// An unticked box isn't posted at all: its default makes it false, where
// a bare optional would leave the key out and the update would skip it.
const checkbox = v.pipe(
  v.optional(v.string(), ''),
  v.transform((s) => s === 'on'),
);
const recordId = v.pipe(v.string(), v.transform(Number), rowId);

// A height on a page's photo (0 its top, 1 its bottom), or empty for none.
const photoHeight = v.optional(
  v.pipe(
    v.string(),
    v.transform((s) => (s === '' ? null : Number(s))),
    v.nullable(v.pipe(v.number(), v.minValue(0), v.maxValue(1))),
  ),
);

// What every kind's form posts.
const common = {
  // Where the list was (kind, search, page, source, locality), or the source's page
  // photo (source, photo) the form was opened from, to return there after
  // saving. The redirect is built from these, never taken whole from the
  // request.
  returnKind: listParam(v.picklist(recordKinds)),
  returnQ: listParam(v.pipe(v.string(), v.maxLength(FIELD_MAX.search))),
  returnPage: listParam(v.pipe(v.string(), v.regex(/^[1-9]\d{0,5}$/))),
  returnSource: optionalId,
  returnPlace: optionalId,
  returnPhoto: listParam(v.pipe(v.string(), v.regex(/^[1-9]\d{0,5}$/))),
  // Save and add next: a new record's form follows, carrying this one's
  // source and page.
  next: v.optional(v.literal('on')),
  id: optionalId, // empty for a new record
  version,
  sourceId: v.pipe(v.string(), v.transform(Number), rowId),
  page: line(),
  entryNo: line(),
  // Where it starts and ends on its page's photo, posted only by the form
  // beside the photo: absent leaves them as they are, empty clears them.
  photoTop: photoHeight,
  photoBottom: photoHeight,
  status: v.picklist(recordStatuses),
  date: partialDate,
  note: text,
};

const place = { placeId: optionalId, placeText: text };

// The record's own fields and its details, by kind. A marriage has no
// place of its own: the bride and groom each have where they lived.
const kindFields = {
  baptisms: {
    ...place,
    birthDate: partialDate,
    emergencyDate: partialDate,
    officiantId: optionalId,
    officiantText: text,
    location: choice(baptismLocations),
    multipleBirth: v.pipe(
      v.optional(v.string(), ''),
      v.transform((s) => (s === '' ? null : Number(s))),
      v.nullable(v.picklist([2, 3])),
    ),
    illegitimate: checkbox,
    stillborn: checkbox,
  },
  marriages: {},
  deaths: {
    ...place,
    burialDate: partialDate,
    burialPlaceText: text,
    causeText: text,
    stillborn: checkbox,
  },
  households: { ...place, holdingNo: line() },
  taxpayers: {
    ...place,
    holdingNo: line(),
    estatePlaceId: optionalId,
    estateText: text,
    tenantText: text,
  },
} satisfies Record<RecordKind, v.ObjectEntries>;

const personField = {
  sex: choice(sexes),
  birthDate: partialDate,
  deathDate: partialDate,
  origin: text,
  ageText: text,
  rankText: text,
  religionText: text,
  civilStatusText: text,
  residenceId: optionalId,
  residenceText: text,
  birthplaceId: optionalId,
  birthplaceText: text,
  relationTermId: optionalId,
  relationText: text,
  hasWife: checkbox,
  note: text,
  noteOriginal: text,
} satisfies Record<PersonField, v.GenericSchema>;

// A list's form numbers its people: "members.0.nameRu", "members.0.id" (empty
// for a person added in the form). At most this many in one save.
const MAX_MEMBERS = 200;
const memberIndexes = (entries: Record<string, unknown>) =>
  [...new Set(Object.keys(entries).flatMap((key) => key.match(/^members\.(\d{1,3})\./)?.[1] ?? []))]
    .map(Number)
    .sort((a, b) => a - b);

// One person's fields, named "<prefix>.<field>", and who they are linked to
// as the record is saved ("<prefix>.personId": nobody, 'new' or a person).
const personEntries = (prefix: string, fields: readonly PersonField[]) => [
  ...nameFields.map((f) => [`${prefix}.${f}`, text] as const),
  ...fields.map((f) => [`${prefix}.${f}`, personField[f]] as const),
  [`${prefix}.personId`, optionalLinkTarget] as const,
];

// Beside each value as written, the box that asks to add the row it names
// (see createLinked): "placeText" → "placeCreate", "members.0.relationText"
// → "members.0.relationCreate".
const createFlags = (entries: Record<string, unknown>) =>
  Object.fromEntries(
    Object.keys(entries)
      .filter((key) => key.slice(key.lastIndexOf('.') + 1) in linkedFields)
      .map((key) => [key.replace(/Text$/, 'Create'), createFlag]),
  );

// A kind's whole form: a register's people are named "role.field", a
// list's "members.N.field".
const formOf = (kind: RecordKind, members: number[]) => {
  const people: Record<string, v.GenericSchema> = Object.fromEntries(
    isListKind(kind)
      ? members.flatMap((n) => [
          [`members.${n}.id`, optionalId] as const,
          ...personEntries(`members.${n}`, listFields[kind]),
        ])
      : editedRoles[kind].flatMap((role: EditedRole) =>
          personEntries(role, personFieldsOf(kind, role)),
        ),
  );
  const fields = { ...common, ...kindFields[kind], ...people };
  return v.object({ ...fields, ...createFlags(fields) });
};

type Values = Record<string, string | number | boolean | null>;

// The values of one person in the parsed form.
const personValues = (input: Values, prefix: string, fields: readonly PersonField[]): Values =>
  Object.fromEntries([...nameFields, ...fields].map((f) => [f, input[`${prefix}.${f}`] ?? null]));

type NameSplit = {
  values: Values;
  lang: 'Ru' | 'Fi';
  language: NameLanguage;
  sex: 'male' | 'female';
};

/**
 * Sets the name parts of each of `splits` (given, patronymic, surname and
 * maiden, in `lang`) from the whole name in `values`, by ~/lib/name-split.
 * A woman's last word counts as a given name when some mention has it as
 * theirs, as the imports counted the registers' given names.
 */
async function splitNames(splits: NameSplit[]) {
  const nameOf = (s: NameSplit) => s.values[`name${s.lang}`];
  const words = [
    ...new Set(
      splits.flatMap((s) => {
        const name = nameOf(s);
        const word = s.sex === 'female' && typeof name === 'string' ? lastWord(name) : null;
        return word ? [foldForSearch(word)] : [];
      }),
    ),
  ];
  const known = new Set<string | null>();
  if (words.length) {
    const [ru, fi] = await Promise.all([
      db
        .selectDistinct({ given: persona.givenRuFolded })
        .from(persona)
        .where(inArray(persona.givenRuFolded, words)),
      db
        .selectDistinct({ given: persona.givenFiFolded })
        .from(persona)
        .where(inArray(persona.givenFiFolded, words)),
    ]);
    for (const row of [...ru, ...fi]) known.add(row.given);
  }
  for (const s of splits) {
    const name = nameOf(s);
    const parts =
      typeof name === 'string'
        ? splitName(name, s.language, s.sex, (word) => known.has(foldForSearch(word)))
        : null;
    for (const part of ['given', 'patronymic', 'surname', 'maiden'] as const) {
      s.values[`${part}${s.lang}`] = parts?.[part] ?? null;
    }
  }
}

// A value as written and its link, by the as-written field: a place, a
// household or farm relation, or the clergyman who baptised.
const linkedFields = {
  placeText: ['placeId', 'place'],
  estateText: ['estatePlaceId', 'place'],
  residenceText: ['residenceId', 'place'],
  birthplaceText: ['birthplaceId', 'place'],
  relationText: ['relationTermId', 'relation'],
  officiantText: ['officiantId', 'clergy'],
} as const;
type LinkedTable = (typeof linkedFields)[keyof typeof linkedFields][1];

// The values posted as written without a link: each with the key of its
// link, the key its "add this" box and fields are named after, and the
// table it names.
const unlinkedValues = (input: Values) =>
  Object.entries(input).flatMap(([key, value]) => {
    const dot = key.lastIndexOf('.');
    const field = key.slice(dot + 1);
    if (!(field in linkedFields) || typeof value !== 'string') return [];
    const [idField, table] = linkedFields[field as keyof typeof linkedFields];
    const prefix = key.slice(0, dot + 1);
    const idKey = prefix + idField;
    return idKey in input && input[idKey] === null
      ? [{ idKey, base: prefix + field.slice(0, -'Text'.length), text: value, table }]
      : [];
  });

/**
 * Links the values posted as written without a link to the place, relation
 * or clergyman they name, when exactly one has that spelling
 * (~/lib/spellings). The form does this while the admin types; this covers
 * a form posted before JavaScript loaded. A value several rows are spelled
 * as stays unlinked for the admin to choose.
 */
async function linkSpellings(input: Values) {
  const unlinked = unlinkedValues(input);
  if (!unlinked.length) return;
  const wants = (table: LinkedTable) => unlinked.some((u) => u.table === table);
  const [places, relations, clergymen] = await Promise.all([
    wants('place')
      ? db.query.place.findMany({
          columns: { id: true, nameRu: true, nameFi: true },
          with: { aliases: { columns: { name: true } } },
        })
      : [],
    wants('relation')
      ? db.query.term.findMany({
          where: { vocabulary: 'relation' },
          columns: { id: true, ru: true, fi: true, en: true },
        })
      : [],
    wants('clergy')
      ? db.query.clergy.findMany({ columns: { id: true, nameRu: true, nameFi: true } })
      : [],
  ]);
  const indexes = {
    place: spellingIndex(
      places.map((p) => ({
        id: p.id,
        spellings: spellingsOf(p.nameRu, p.nameFi, ...p.aliases.map((a) => a.name)),
      })),
    ),
    relation: spellingIndex(
      relations.map((t) => ({ id: t.id, spellings: spellingsOf(t.ru, t.fi, t.en) })),
    ),
    clergy: spellingIndex(
      clergymen.map((c) => ({ id: c.id, spellings: spellingsOf(c.nameRu, c.nameFi) })),
    ),
  };
  for (const { idKey, text, table } of unlinked) {
    const ids = rowsSpelled(indexes[table], text);
    if (ids.length === 1) input[idKey] = ids[0];
  }
}

// How each kind of row is read from the form and created (src/server/linked-rows.ts).
const creators: Record<
  LinkedTable,
  (prefix: string, entries: Record<string, unknown>, text: string, by: By) => Promise<Created>
> = {
  place: async (prefix, entries, text, by) => {
    const parsed = parseNewRow(newPlace, prefix, entries);
    if (!parsed.success) throw refuseFields(parsed.issues);
    return createPlace(parsed.output, by, text);
  },
  clergy: async (prefix, entries, _text, by) => {
    const parsed = parseNewRow(newClergy, prefix, entries);
    if (!parsed.success) throw refuseFields(parsed.issues);
    return createClergy(parsed.output, by);
  },
  relation: async (prefix, entries, _text, by) => {
    const parsed = parseNewRow(newRelation, prefix, entries);
    if (!parsed.success) throw refuseFields(parsed.issues);
    return createRelation(parsed.output, by);
  },
};

/**
 * Creates the rows the form asks to add for values still unlinked after
 * linkSpellings (their "<field>Create" box ticked), from the fields posted
 * as "<field>New.<column>", and links the values to them; a second value in
 * the form spelled like a row just created links to it instead. Refused,
 * with the fields at fault, when a new row's fields don't read. Returns the
 * rows, with the statements for the save's batch (their change_log entries,
 * a locality's spelling as written).
 */
async function createLinked(entries: Record<string, unknown>, input: Values, by: By) {
  const created: { table: LinkedTable; row: Created }[] = [];
  for (const { idKey, base, text, table } of unlinkedValues(input)) {
    if (entries[`${base}Create`] !== 'on') continue;
    const same = created.find(
      (c) =>
        c.table === table && c.row.spellings.some((s) => foldForSearch(s) === foldForSearch(text)),
    );
    const row = same?.row ?? (await creators[table](`${base}New`, entries, text, by));
    if (!same) created.push({ table, row });
    input[idKey] = row.id;
  }
  return created.map((c) => c.row);
}

/**
 * Saves a record's form over it, then redirects (which revalidates, so the
 * list shows the change): a new record to its page's photo, with Save and
 * add next to the next record's form beside it, which starts from this one
 * (see getRecordEdit's use in the form); an edit to the records list where
 * the admin came from, or to the page photo it was opened from. The
 * record's kind comes from the database, not the form. Refused, with the
 * fields at fault, when a value doesn't read; when a new record's page has
 * no photo in its source, since records are transcribed beside their
 * page's photo; when its start is marked on that photo without an end
 * below it; and when the record changed since the page loaded it (its
 * version moved on), so one admin's save doesn't silently undo another's.
 * The check reads the version just before the batch, so two saves within
 * the same moment could still both pass.
 *
 * A place or relation as written is linked to the one it names (see
 * linkSpellings) when the form didn't link it.
 *
 * A person whose fields are all emptied is removed from the record; one
 * given a name where there was none is added (in a list, as many as the
 * form brings).
 */
export const saveRecord = formAction(async (formData: FormData) => {
  'use server';
  const user = adminOnly();
  const entries = Object.fromEntries(formData);
  const id = v.safeParse(optionalId, entries.id);
  if (!id.success) throw refuse({ message: m.form_invalid(), fields: { id: '' } }, 400);
  const sourceId = v.safeParse(recordId, entries.sourceId);
  const chosen = sourceId.success
    ? await db.query.source.findFirst({
        where: { id: sourceId.output },
        columns: { id: true, kind: true, language: true },
      })
    : null;
  if (!chosen) throw refuse({ message: m.form_invalid(), fields: { sourceId: '' } }, 400);

  // An existing record keeps its type: it can move only to another source
  // of the same type. A new one takes its source's.
  const existing = id.output ? await loadRecord(id.output) : null;
  if (id.output && !existing) throw refuse({ message: recordRefusals.missing() }, 404);
  const kind = existing?.source.kind ?? chosen.kind;
  if (chosen.kind !== kind) {
    throw refuse(
      { message: m.form_invalid(), fields: { sourceId: m.record_edit_source_kind() } },
      400,
    );
  }
  const indexes = memberIndexes(entries);
  if (indexes.length > MAX_MEMBERS) throw refuse({ message: m.form_invalid() }, 400);
  const parsedInput = parseOrRefuse(formOf(kind, indexes), entries);
  const input = parsedInput as typeof parsedInput & Values;
  // A new record is transcribed beside its page's photo, where it returns.
  const photo = existing ? null : await photoOfPage(chosen.id, input.page as string | null);
  if (!existing && !photo) {
    throw refuse({ message: m.form_invalid(), fields: { page: m.record_new_needs_photo() } }, 400);
  }
  // Marked on its page's photo: its start and its end, the end below.
  if (input.photoTop !== undefined && !marksRead(input.photoTop, input.photoBottom)) {
    throw refuse(
      { message: m.form_invalid(), fields: { photoTop: m.record_mark_unfinished() } },
      400,
    );
  }
  if (existing && existing.version !== input.version) {
    throw refuse({ message: recordRefusals.conflict() }, 409);
  }
  await linkSpellings(input);
  const now = new Date();
  // The localities, clergy and relations the form adds exist before the
  // record points to them; their log entries go in the record's batch.
  const added = await createLinked(entries, input, { userId: user.id, now });

  // A new record gets its id first: its details and people point to it.
  // Then the save goes on as for any record, from the empty one.
  const stamp = { updatedAt: now, updatedBy: user.id };
  let before = existing;
  if (!before) {
    const [created] = await db
      .insert(record)
      .values({ sourceId: chosen.id, status: input.status, createdBy: user.id, ...stamp })
      .returning({ id: record.id });
    before = (await loadRecord(created.id))!;
  }
  const created = !existing;
  const rid = before.id;

  // Who the form edits: a register's roles, or a list's people by index.
  type Edited = {
    key: string;
    /** Their fields' names start "<prefix>.". */
    prefix: string;
    role: PersonaRole;
    values: Values;
    current: (typeof before.personas)[number] | null;
  };
  let edited: Edited[];
  if (isListKind(kind)) {
    const role = listRoles[kind];
    edited = indexes.map((n) => {
      const personaId = input[`members.${n}.id`] as number | null;
      return {
        key: String(n),
        prefix: `members.${n}`,
        role,
        values: personValues(input, `members.${n}`, listFields[kind]),
        current: personaId
          ? (before.personas.find((p) => p.id === personaId && p.role === role) ?? null)
          : null,
      };
    });
    // A person the form names who is no longer on the record: someone else
    // changed it, though its version check missed it.
    if (edited.some((e) => input[`members.${e.key}.id`] && !e.current)) {
      throw refuse({ message: m.record_edit_conflict() }, 409);
    }
  } else {
    edited = editedRoles[kind].map((role: EditedRole) => ({
      key: role,
      prefix: role,
      role,
      values: personValues(input, role, personFieldsOf(kind, role)),
      current: before.personas.find((p) => p.role === role) ?? null,
    }));
  }

  // Names typed or changed are split into their parts, unless the admin
  // corrected the parts in the form ("<prefix>.split" is "manual"); a name
  // left as it was keeps the parts posted. The Latin-script name is Swedish
  // in a Swedish register.
  const latin: NameLanguage = chosen.language === 'sv' ? 'sv' : 'fi';
  await splitNames(
    edited.flatMap(({ prefix, role, values, current }) => {
      // Compared, never stored: it needs no schema.
      if (entries[`${prefix}.split`] === 'manual') return [];
      const sex =
        (values.sex as Sex | null | undefined) ??
        current?.sex ??
        sexOfRole[role as EditedRole] ??
        'male';
      return (['Ru', 'Fi'] as const).flatMap((lang) =>
        current && values[`name${lang}`] === current[`name${lang}`]
          ? []
          : [{ values, lang, language: lang === 'Ru' ? ('ru' as const) : latin, sex }],
      );
    }),
  );

  // Who each person is, when the form says: a person (who must exist, and
  // not be named in this record already, by another mention or twice in the
  // form), or a new one made from the mention. Checked before anything is
  // written. A mention already linked keeps its person.
  const by = { userId: user.id, now };
  const isEmpty = (values: Values) =>
    Object.values(values).every((value) => value === null || value === false);
  const asked = edited.flatMap(({ prefix, values, current }) => {
    const target = input[`${prefix}.personId`] as LinkTarget | null;
    return target === null || current?.personId || isEmpty(values) ? [] : [{ prefix, target }];
  });
  for (const { prefix, target } of asked) {
    if (target === 'new') continue;
    const field = { [`${prefix}.personId`]: '' };
    const twice = asked.some((a) => a.prefix !== prefix && a.target === target);
    const found = await db.query.person.findFirst({ where: { id: target }, columns: { id: true } });
    if (!found) throw refuse({ message: m.person_missing(), fields: field }, 404);
    const inRecord =
      existing &&
      (await db.$count(persona, and(eq(persona.recordId, rid), eq(persona.personId, target))));
    if (twice || inRecord) {
      throw refuse({ message: m.person_link_same_record(), fields: field }, 409);
    }
  }

  const statements = added.flatMap((row) => row.statements);
  const kept = [];
  // A mention to link that the form adds is written first, for its id; the
  // links are made after the record's batch (see below).
  const links: { personaId: number; role: PersonaRole; values: Values; target: LinkTarget }[] = [];
  const insertedPersonas: number[] = [];
  for (const { prefix, role, values, current } of edited) {
    // An unticked box says nothing either.
    const empty = isEmpty(values);
    // The given names folded, for finding mentions by them (the person
    // page's suggestions).
    values.givenRuFolded = values.givenRu ? foldForSearch(String(values.givenRu)) : null;
    values.givenFiFolded = values.givenFi ? foldForSearch(String(values.givenFi)) : null;
    // The deceased died on the record's date.
    if (role === 'deceased' && !empty) values.deathDate = input.date;
    if (current && empty) {
      statements.push(db.delete(persona).where(eq(persona.id, current.id)));
      continue;
    }
    const target = asked.find((a) => a.prefix === prefix)?.target;
    let personaId = current?.id;
    if (current) {
      statements.push(
        db
          .update(persona)
          .set({ ...values, ...stamp })
          .where(eq(persona.id, current.id)),
      );
    } else if (!empty) {
      const row = db.insert(persona).values({
        recordId: rid,
        role,
        ...values,
        sex: 'sex' in values ? (values.sex as Sex | null) : (sexOfRole[role as EditedRole] ?? null),
        createdBy: user.id,
        ...stamp,
      });
      if (target) {
        const [inserted] = await row.returning({ id: persona.id });
        personaId = inserted.id;
        insertedPersonas.push(inserted.id);
      } else statements.push(row);
    } else continue;
    kept.push({ ...current, ...values });
    if (target && personaId) links.push({ personaId, role, values, target });
  }

  // The kind's details: one row beside the record, written whole.
  let details: { baptism?: object; death?: object; holding?: object } = {};
  if (kind === 'baptisms') {
    const baptism = {
      birthDate: input.birthDate as string | null,
      officiantText: input.officiantText as string | null,
      officiantId: input.officiantId as number | null,
      location: input.location as BaptismLocation | null,
      emergencyDate: input.emergencyDate as string | null,
      multipleBirth: input.multipleBirth as number | null,
      illegitimate: input.illegitimate as boolean,
      stillborn: input.stillborn as boolean,
    };
    statements.push(
      db
        .insert(recordBaptism)
        .values({ recordId: rid, ...baptism })
        .onConflictDoUpdate({ target: recordBaptism.recordId, set: baptism }),
    );
    details = { baptism: { ...before.baptism, ...baptism } };
  } else if (kind === 'deaths') {
    const death = {
      burialDate: input.burialDate as string | null,
      burialPlaceText: input.burialPlaceText as string | null,
      causeText: input.causeText as string | null,
      stillborn: input.stillborn as boolean,
    };
    statements.push(
      db
        .insert(recordDeath)
        .values({ recordId: rid, ...death })
        .onConflictDoUpdate({ target: recordDeath.recordId, set: death }),
    );
    details = { death: { ...before.death, ...death } };
  } else if (isListKind(kind)) {
    // A household has only its number; a farm also its estate and tenant.
    const holding = {
      holdingNo: input.holdingNo as string | null,
      ...(kind === 'taxpayers' && {
        estateText: input.estateText as string | null,
        estatePlaceId: input.estatePlaceId as number | null,
        tenantText: input.tenantText as string | null,
      }),
    };
    statements.push(
      db
        .insert(recordHolding)
        .values({ recordId: rid, ...holding })
        .onConflictDoUpdate({ target: recordHolding.recordId, set: holding }),
    );
    details = { holding: { ...before.holding, ...holding } };
  }

  const placed = 'placeId' in input;
  const placeId = placed ? (input.placeId as number | null) : before.placeId;
  const placeText = placed ? (input.placeText as string | null) : before.placeText;

  // search_text: every name in the record (people the form doesn't edit,
  // like a lay baptizer, too), its place and where its people lived, as
  // written and the places' names.
  const others = before.personas.filter((p) => !edited.some((e) => e.current?.id === p.id));
  const everyone = [...others, ...kept] as {
    nameRu: string | null;
    nameFi: string | null;
    residenceText?: string | null;
    residenceId?: number | null;
  }[];
  const placeIds = [placeId, ...everyone.map((p) => p.residenceId)].filter(
    (n): n is number => typeof n === 'number',
  );
  const placeNames = new Map(
    placeIds.length
      ? (
          await db.query.place.findMany({
            where: { id: { in: [...new Set(placeIds)] } },
            columns: { id: true, nameRu: true },
          })
        ).map((p) => [p.id, p.nameRu])
      : [],
  );
  const fields = {
    sourceId: chosen.id,
    page: input.page as string | null,
    entryNo: input.entryNo as string | null,
    ...(input.photoTop !== undefined && {
      photoTop: input.photoTop as number | null,
      photoBottom: input.photoBottom as number | null,
    }),
    status: input.status,
    date: input.date,
    placeId,
    placeText,
    note: input.note,
    searchText: searchTextOf({
      placeText,
      placeName: placeId ? placeNames.get(placeId) : null,
      people: everyone.map((p) => ({
        nameRu: p.nameRu,
        nameFi: p.nameFi,
        residenceText: p.residenceText,
        residenceName: p.residenceId ? placeNames.get(p.residenceId) : null,
      })),
    }),
  };
  statements.unshift(
    db
      .update(record)
      // A new record stays at its first version.
      .set({ ...fields, version: created ? before.version : before.version + 1, ...stamp })
      .where(and(eq(record.id, rid), eq(record.version, before.version))),
  );

  const { source: _, ...beforeLog } = before;
  statements.push(
    logChange(by, 'record', rid, created ? 'create' : 'update', created ? null : beforeLog, {
      ...beforeLog,
      ...fields,
      version: created ? before.version : before.version + 1,
      ...details,
      people: edited.map(({ key, current, values }) => ({
        key,
        id: current?.id ?? null,
        ...values,
      })),
    }),
  );

  await writing(
    'Saving a record',
    () => db.batch(statements as unknown as Parameters<typeof db.batch>[0]),
    {
      // A new record whose details or people couldn't be written goes again,
      // with what it added.
      undo: async () => {
        if (created) await db.delete(record).where(eq(record.id, rid));
        else if (insertedPersonas.length) {
          await db.delete(persona).where(inArray(persona.id, insertedPersonas));
        }
        await deleteCreated(added);
      },
    },
  );

  // The links the form asked for, now that every mention has its id. A
  // person made from a mention takes its names, sex and dates
  // (src/server/link-person.ts). The record is saved by now: a link that
  // fails leaves it saved, unlinked, and says so.
  await writing('Linking a mention', async () => {
    for (const { personaId, role, values, target } of links) {
      const personId =
        target === 'new'
          ? await createPersonFrom(
              {
                id: personaId,
                role,
                sex: (values.sex as Sex | null | undefined) ?? null,
                nameRu: values.nameRu as string | null,
                nameFi: values.nameFi as string | null,
                birthDate: (values.birthDate as string | null | undefined) ?? null,
                deathDate: (values.deathDate as string | null | undefined) ?? null,
                recordDate: input.date,
                recordBirthDate: (input.birthDate as string | null | undefined) ?? null,
              },
              by,
            )
          : target;
      await db.batch(linkStatements(personaId, personId, by));
    }
  });
  // A new record returns to its page's photo, which lists the page's
  // records; with Save and add next, the next one's form opens beside it.
  if (photo) {
    const page = paths.sources(chosen.id).pages(String(photo));
    throw redirect(input.next ? page({ record: 'new', after: String(rid) }) : page());
  }
  throw redirect(backToList(input));
}, 'save-record');

// Whether a record's marks on its page's photo go together: none, or a
// start with an end below it.
const marksRead = (top: number | null | undefined, bottom: number | null | undefined) =>
  top == null ? bottom == null : bottom != null && bottom > top;

// The records list as a form came from it (kind, search, page, source,
// locality), or the source's page photo (source, photo). The redirect is
// built from these, never taken whole from the request.
const backToList = (input: {
  returnKind?: RecordKind;
  returnQ?: string;
  returnPage?: string;
  returnSource: number | null;
  returnPlace: number | null;
  returnPhoto?: string;
}) =>
  input.returnSource && input.returnPhoto
    ? paths.sources(input.returnSource).pages(input.returnPhoto)()
    : paths.records({
        kind: input.returnKind === 'baptisms' ? undefined : input.returnKind, // the default
        q: input.returnQ || undefined,
        page: input.returnPage,
        source: input.returnSource ? String(input.returnSource) : undefined,
        place: input.returnPlace ? String(input.returnPlace) : undefined,
      });

const deletion = deletionForm({
  returnKind: common.returnKind,
  returnQ: common.returnQ,
  returnPage: common.returnPage,
  returnSource: common.returnSource,
  returnPlace: common.returnPlace,
  returnPhoto: common.returnPhoto,
});

/**
 * Deletes the edit page's record, with its details and the people it names
 * (on delete cascade), once confirmed in its dialog, then redirects to the
 * records list (or the page photo) it came from. change_log keeps the record as it was. Refused,
 * like a save, when it changed since the page loaded it.
 */
export const deleteRecord = formAction(async (formData: FormData) => {
  'use server';
  const user = adminOnly();
  const input = parseDeletion(deletion, formData, m.record_delete_unconfirmed);
  const before = await rowForEdit(loadRecord, input.id, input.version, recordRefusals);
  const { source: _, ...beforeLog } = before;
  await deleteRow({
    table: record,
    entity: 'record',
    row: before,
    by: { userId: user.id },
    logged: beforeLog,
    failed: m.record_delete_failed,
  });
  throw redirect(backToList(input));
}, 'delete-record');
