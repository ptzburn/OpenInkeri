import { flush } from 'solid-js';
import { captureArtifact } from '~/testing/capture';
import '@solidjs/diagnostics/vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@solidjs/testing-library';
import { findAlert, findToasts } from '~/testing/queries';
import { afterEach, describe, expect, test, vi } from 'vite-plus/test';

import type { FormError } from '~/lib/form-error';
import { CYRILLIC_NAME_PATTERN } from '~/lib/name-scripts';
import { renderAt as renderPage } from '~/testing/render';

// The records page through the real router, with getRecords answering from
// a made-up baptism register of 120 entries, 50 a page, searched by child
// name the way the server folds case; one marriage and one death. The other
// kinds have no records.
const { getRecords } = vi.hoisted(() => {
  const size = 50;
  const person = (ru: string | null, fi: string | null = null, more = {}) => ({
    ru,
    fi,
    age: null as string | null,
    residence: null as { ru: string | null; fi: string | null } | null,
    residenceAsWritten: null as string | null,
    ...more,
  });
  const row = {
    lost: false,
    date: '1895-03-12',
    birthDate: null as string | null,
    stillborn: false,
    multipleBirth: null as number | null,
    illegitimate: false,
    burialDate: null as string | null,
    cause: null as string | null,
    village: null as { ru: string | null; fi: string | null } | null,
    villageAsWritten: null as string | null,
    child: null as ReturnType<typeof person> | null,
    father: null as ReturnType<typeof person> | null,
    mother: null as ReturnType<typeof person> | null,
    groom: null as ReturnType<typeof person> | null,
    bride: null as ReturnType<typeof person> | null,
    deceased: null as ReturnType<typeof person> | null,
    holding: null as {
      holdingNo: string | null;
      estateText: string | null;
      tenantText: string | null;
    } | null,
    members: [] as {
      id: number;
      ru: string | null;
      fi: string | null;
      relation: { ru: string; fi: string | null; en: string | null } | null;
      relationAsWritten: string | null;
      hasWife: boolean | null;
      birthDate: string | null;
      deathDate: string | null;
      note: string | null;
    }[],
    note: null as string | null,
  };
  const baptisms = Array.from({ length: 120 }, (_, i) => ({
    ...row,
    id: i + 1,
    birthDate: '1895-03',
    multipleBirth: i === 0 ? 2 : null,
    village: { ru: 'Горки', fi: null },
    villageAsWritten: 'Горкка',
    child: person(i === 1 ? 'Мария' : `Ребёнок ${i + 1}`, i === 1 ? 'Maria' : null),
    father: person('Иоанн Адамов Варис', 'Juhana Aataminp. Waris'),
  }));
  const entries = {
    baptisms,
    marriages: [
      {
        ...row,
        id: 201,
        date: '1918-01-14',
        groom: person('Михаил Павлов Скиппарь', 'Mikkel Skippari', {
          age: '39',
          residence: { ru: 'Череповицы', fi: 'Tserepovitsa' },
          residenceAsWritten: 'Череповицы',
        }),
        bride: person('Мария Адамова Кялли', 'Maria Källi', {
          age: '25',
          residenceAsWritten: 'Теретиля (Жеребятки)',
        }),
      },
    ],
    deaths: [
      {
        ...row,
        id: 301,
        date: '1918-01-07',
        burialDate: '1918-01-14',
        cause: 'воспаление лёгких',
        village: { ru: 'Медниково', fi: null },
        villageAsWritten: 'Медниково',
        deceased: person('Александр Иосифов Таттарь', 'Aleksanteri Juosepinp. Tattari', {
          age: '3 г. 2 мес. 9 дн.',
        }),
        father: person('Иосиф Иоаннов Таттарь'),
      },
      { ...row, id: 302, date: '1917-12-18', stillborn: true, deceased: person(null) },
    ],
    households: [
      {
        ...row,
        id: 401,
        date: '1927',
        villageAsWritten: 'Kirkonkylä',
        holding: { holdingNo: '3', estateText: null, tenantText: null },
        members: [
          {
            id: 40,
            ru: null,
            fi: 'Myyry Nikolai Kaarlonp.',
            relation: { ru: 'Глава', fi: null, en: 'Head' },
            relationAsWritten: 'Глава',
            hasWife: null,
            birthDate: '1858-07-28',
            deathDate: '1936-10-09',
            note: 'vihitty 14.05.1878',
          },
          {
            id: 41,
            ru: null,
            fi: 'Waris Maria Aatamint.',
            relation: { ru: 'Жена', fi: null, en: null },
            relationAsWritten: 'Жена',
            hasWife: null,
            birthDate: '1860-04-03',
            deathDate: null,
            note: null,
          },
        ],
      },
    ],
  } as Record<string, (typeof baptisms)[number][]>;
  const counts = { baptisms: 120, marriages: 1, deaths: 2, households: 1, taxpayers: 0 };
  // Source 1 is the baptism register; the made-up entries are all in it.
  // Locality 7 is Горки, which narrows nothing here.
  const getRecords = vi.fn(
    async (
      kind: string,
      search: string,
      page: number,
      sourceId: number | null,
      placeId: number | null = null,
    ) => {
      const found = (entries[kind] ?? []).filter(
        (e) =>
          kind !== 'baptisms' ||
          (e.child?.ru ?? '').toLowerCase().includes(search.trim().toLowerCase()),
      );
      const pages = Math.max(1, Math.ceil(found.length / size));
      const current = Math.min(Math.max(1, page), pages);
      const records = found.slice((current - 1) * size, current * size).map((e) => ({ ...e }));
      const source =
        sourceId === 1 && kind === 'baptisms' ? { id: 1, title: 'Губаницы: крещения' } : null;
      const place = placeId === 7 ? { id: 7, names: { ru: 'Горки', fi: 'Gorkka' } } : null;
      return { kind, source, place, counts, total: found.length, page: current, pages, records };
    },
  );
  return { getRecords };
});

// Who is signed in: nobody, unless a test makes them an admin.
const { me, editing } = vi.hoisted(() => {
  const me: { current: { isAdmin: boolean } | null } = { current: null };
  // The edit page's server functions: record 2 (Maria's baptism) and 301
  // (a death) as stored, the places and clergy to pick from, and a save that
  // records its form and can be made to fail.
  const editing = {
    saved: [] as FormData[],
    deleted: [] as FormData[],
    failWith: null as null | FormError,
    record: () => ({
      id: 2,
      kind: 'baptisms' as const,
      sourceId: 1,
      page: '12об',
      language: 'ru',
      holding: null,
      members: [],
      version: 4,
      status: 'ok' as const,
      date: '1895-03-12',
      placeText: 'Горкка',
      placeId: 1,
      note: 'двойня',
      baptism: {
        birthDate: '1895-03',
        officiantText: 'В пасторате пастор Берг',
        officiantId: 7,
        location: 'pastorate' as const,
        locationPlaceId: null,
        emergencyDate: null,
        multipleBirth: 2,
        illegitimate: false,
        stillborn: false,
      },
      death: null,
      people: {
        child: person({ id: 10, role: 'child', sex: 'female', nameRu: 'Мария', givenRu: 'Мария' }),
        father: person({
          id: 11,
          role: 'father',
          sex: 'male',
          nameRu: 'Иоанн Адамов Варис',
          person: { id: 7, name: { ru: 'Иван Варис', fi: 'Juho Varis' } },
        }),
        mother: null,
      },
    }),
    death: () => ({
      id: 301,
      kind: 'deaths' as const,
      sourceId: 2,
      page: null,
      language: 'ru',
      holding: null,
      members: [],
      version: 1,
      status: 'ok' as const,
      date: '1918-01-07',
      placeText: 'Медниково',
      placeId: 2,
      note: 'родители: Иосиф Иоаннов Таттарь, Евва ур. Вальконен',
      baptism: null,
      death: {
        burialDate: '1918-01-14',
        burialPlaceText: 'Губаницкое кладбище',
        causeText: 'воспаление лёгких',
        causeTermId: null,
        stillborn: false,
      },
      people: {
        deceased: person({
          id: 20,
          role: 'deceased',
          sex: 'male',
          nameRu: 'Александр Иосифов Таттарь',
          ageText: '3 г. 2 мес. 9 дн.',
          civilStatusText: 'дитя',
          birthplaceText: 'Медниково',
          birthplaceId: 2,
        }),
        father: person({ id: 21, role: 'father', sex: 'male', nameRu: 'Иосиф Иоаннов Таттарь' }),
        mother: null,
      },
    }),
    household: () => ({
      id: 401,
      kind: 'households' as const,
      sourceId: 3,
      page: null,
      language: 'fi',
      version: 1,
      status: 'ok' as const,
      date: '1927',
      placeText: 'Kirkonkylä',
      placeId: null,
      note: null,
      baptism: null,
      death: null,
      holding: { holdingNo: '3', estateText: null, estatePlaceId: null, tenantText: null },
      people: {},
      members: [
        person({
          id: 40,
          role: 'member',
          sex: 'male',
          nameFi: 'Myyry Nikolai Kaarlonp.',
          relationTermId: 1,
          relationText: 'Глава',
          birthDate: '1858-07-28',
        }),
        person({ id: 41, role: 'member', sex: 'female', nameFi: 'Waris Maria Aatamint.' }),
      ],
    }),
  };
  function person(fields: Record<string, unknown>) {
    const names = ['name', 'given', 'patronymic', 'surname', 'maiden'].flatMap((part) => [
      `${part}Ru`,
      `${part}Fi`,
    ]);
    const other = ['sex', 'birthDate', 'deathDate', 'origin', 'ageText', 'rankText'].concat(
      ['religionText', 'civilStatusText', 'residenceText', 'residenceId', 'birthplaceText'],
      ['birthplaceId', 'relationText', 'relationTermId', 'hasWife', 'note', 'noteOriginal'],
      ['person'],
    );
    return {
      ...Object.fromEntries([...names, ...other].map((name) => [name, null])),
      ...fields,
    } as never;
  }
  return { me, editing };
});

vi.mock('~/data/session', () => ({
  getCurrentUser: vi.fn(async () => me.current),
  requireAdmin: vi.fn(async () => !!me.current?.isAdmin),
}));
// A new locality's map: none located yet, and the gazetteer's one
// settlement, nearest to parish 7's church.
vi.mock('~/data/places', async (original) => ({
  ...(await original<typeof import('~/data/places')>()),
  getPlaceMarkers: vi.fn(async () => []),
}));
vi.mock('~/data/gazetteer', () => ({
  getGazetteerHits: vi.fn(async (q: string) =>
    q.startsWith('нов')
      ? [
          {
            source: 'osm',
            sourceId: 'node/1',
            kind: 'hamlet',
            name: 'Новая',
            nameRu: 'Новая',
            nameFi: 'Uusikylä',
            names: ['Новая', 'Uusikylä'],
            latitude: 59.5,
            longitude: 29.9,
            detail: null,
            parish: { id: 7, name: { ru: 'Волосово', fi: null }, km: 2.1 },
            existing: null,
            near: null,
          },
        ]
      : [],
  ),
  getMapHits: vi.fn(async () => []),
}));
// The people a mention can be linked to, searched by name in the form.
vi.mock('~/data/people', () => ({
  getPeople: vi.fn(async (search: string) => {
    const rows = [
      {
        id: 7,
        name: { ru: 'Иван Варис', fi: 'Juho Varis' },
        sex: 'male',
        birthDate: '1860',
        deathDate: null,
        mentions: 3,
      },
      {
        id: 8,
        name: { ru: 'Мария Варис', fi: 'Maria Varis' },
        sex: 'female',
        birthDate: null,
        deathDate: null,
        mentions: 1,
      },
    ].filter((r) => `${r.name.ru} ${r.name.fi}`.toLowerCase().includes(search.toLowerCase()));
    return { total: rows.length, page: 1, pages: 1, people: rows };
  }),
}));
// New records are transcribed beside their page's photo, which reads the
// source's pages (and offers admins its removal): the baptisms' (1) has two photos, the deaths' (2) and the
// households' (3) one each.
const { sourceKinds } = vi.hoisted(() => ({
  sourceKinds: { 1: 'baptisms', 2: 'deaths', 3: 'households' } as Record<number, string>,
}));
vi.mock('~/data/sources', async () => {
  const { formAction } = await import('@solidjs/router');
  const photo = (position: number, label: string | null) => ({
    position,
    label,
    key: String(position).repeat(32),
    width: 10,
    height: 10,
  });
  const sources: Record<number, { title: string; pages: ReturnType<typeof photo>[] }> = {
    1: { title: 'Губаницы: крещения', pages: [photo(1, null), photo(2, '221об')] },
    2: { title: 'Губаницы: умершие', pages: [photo(1, '15')] },
    3: { title: 'Губаницы: общий список', pages: [photo(1, '4')] },
  };
  return {
    deleteSourcePage: formAction(async () => {}, 'delete-source-page'),
    numberSourcePage: formAction(async () => {}, 'number-source-page'),
    getSourcePages: vi.fn(async (id: number) =>
      sources[id]
        ? {
            id,
            ...sources[id],
            kind: sourceKinds[id],
            parish: null,
            yearFrom: null,
            yearTo: null,
            archiveReference: null,
          }
        : null,
    ),
  };
});
vi.mock('~/data/records', async () => {
  const { formAction, query } = await import('@solidjs/router');
  const { redirect } = await import('@solidjs/web');
  // A row's names, in Russian only.
  const ru = (name: string) => ({ ru: name, fi: null });
  return {
    getRecords,
    // Nothing transcribed from the photographed pages yet.
    getPageRecords: vi.fn(async (sourceId: number) => ({
      kind: sourceKinds[sourceId],
      records: [],
    })),
    RECORDS_PAGE_SIZE: 50,
    // Like the server: record 3 is on page 221об, whose photo it is edited
    // beside; the others have no photo.
    requireRecordOffPhoto: query(async (id: number) => {
      if (id === 3) throw redirect('/sources/1/pages/2?record=3');
      return true;
    }, 'record-off-photo'),
    // The record pages: Maria's baptism, on page 221об, the source's second
    // photo; and a household.
    getRecord: query(async (id: number) => {
      const person = (
        id: number,
        role: string,
        name: { ru: string | null; fi: string | null },
        rest: object = {},
      ) => ({
        id,
        role,
        name,
        sex: null,
        birthDate: null,
        deathDate: null,
        origin: null,
        age: null,
        rank: null,
        religion: null,
        civilStatus: null,
        residence: { asWritten: null, place: null },
        birthplace: { asWritten: null, place: null },
        relation: { asWritten: null, term: null },
        hasWife: null,
        note: null,
        noteOriginal: null,
        person: null,
        ...rest,
      });
      const base = {
        status: 'ok',
        source: {
          id: 1,
          title: 'Губаницы: крещения',
          archiveReference: 'ЦГИА СПб ф. 19 оп. 125',
          language: 'ru',
          parish: { ru: 'Губаницы', fi: 'Kupanitsa' },
        },
        death: null,
        holding: null,
      };
      if (id === 2) {
        return {
          ...base,
          id: 2,
          kind: 'baptisms',
          page: '221об',
          photo: 2,
          entryNo: '12а',
          date: '1895-03-12',
          place: { asWritten: 'Горка', place: ru('Горки') },
          note: 'Восприемники: Пётр и Анна',
          baptism: {
            birthDate: '1895-03-10',
            officiant: { asWritten: 'Берг', clergy: ru('Берг') },
            location: 'church',
            locationPlace: null,
            emergencyDate: null,
            multipleBirth: 2,
            illegitimate: true,
            stillborn: false,
          },
          people: [
            person(
              21,
              'child',
              { ru: 'Мария', fi: 'Maria' },
              {
                sex: 'female',
                person: { id: 5, name: { ru: 'Мария', fi: 'Maria' } },
              },
            ),
            person(22, 'mother', ru('Анна Иванова'), { origin: 'из Колпан' }),
          ],
        };
      }
      if (id === 401) {
        return {
          ...base,
          id: 401,
          kind: 'households',
          page: null,
          photo: null,
          entryNo: null,
          date: '1927',
          place: { asWritten: null, place: ru('Горки') },
          note: null,
          baptism: null,
          holding: { holdingNo: '7', estate: { asWritten: null, place: null }, tenant: null },
          people: [
            person(
              41,
              'member',
              { ru: null, fi: 'Juho Varis' },
              {
                relation: { asWritten: 'Глава', term: { ru: 'Глава', fi: 'isäntä', en: 'Head' } },
                birthDate: '1880-05-03',
              },
            ),
          ],
        };
      }
      return null;
    }, 'record'),
    getRecordEdit: vi.fn(async (id: number) =>
      id === 2
        ? editing.record()
        : id === 301
          ? editing.death()
          : id === 401
            ? editing.household()
            : null,
    ),
    getRecordEditOptions: vi.fn(async () => ({
      // Горки is also spelled Горка; Волгово and Вохново are both spelled Волково.
      places: [
        { id: 1, name: ru('Горки'), parish: ru('Губаницы'), spellings: ['Горки', 'Горка'] },
        { id: 2, name: ru('Волгово'), parish: ru('Губаницы'), spellings: ['Волгово', 'Волково'] },
        { id: 3, name: ru('Вохново'), parish: ru('Губаницы'), spellings: ['Вохново', 'Волково'] },
      ],
      clergy: [{ id: 7, name: ru('Берг'), spellings: ['Берг'] }],
      relations: [
        { id: 1, name: { ru: 'Глава', fi: 'isäntä', en: null }, spellings: ['Глава', 'isäntä'] },
        { id: 2, name: { ru: 'Жена', fi: 'vaimo', en: null }, spellings: ['Жена', 'vaimo'] },
      ],
      sources: [
        { id: 1, title: 'Губаницы: крещения', kind: 'baptisms', language: 'ru', parishId: 5 },
        { id: 2, title: 'Губаницы: умершие', kind: 'deaths', language: 'ru', parishId: 5 },
        {
          id: 3,
          title: 'Губаницы: общий список',
          kind: 'households',
          language: 'fi',
          parishId: null,
        },
      ],
      parishes: [
        { id: 5, name: ru('Губаницы') },
        { id: 7, name: ru('Волосово') },
      ],
    })),
    // Like the server: a delete redirects to the list place the form carried.
    deleteRecord: formAction(async (form: FormData) => {
      editing.deleted.push(form);
      throw redirect('/records?kind=deaths');
    }, 'delete-record'),
    // Like the server: a refusal throws its error; a save redirects to the
    // page photo or the list place the form carried, and Save and add next
    // to the photo with a new record's form after it (a new household is
    // 401 here).
    saveRecord: formAction(async (form: FormData) => {
      editing.saved.push(form);
      if (editing.failWith) throw editing.failWith;
      const photo = form.get('returnPhoto');
      if (photo) {
        const page = `/sources/${form.get('returnSource') as string}/pages/${photo as string}`;
        throw redirect(form.get('next') === 'on' ? `${page}?record=new&after=401` : page);
      }
      const back = new URLSearchParams();
      for (const [field, key] of [
        ['returnKind', 'kind'],
        ['returnQ', 'q'],
        ['returnPage', 'page'],
        ['returnSource', 'source'],
        ['returnPlace', 'place'],
      ] as const) {
        const value = form.get(field);
        if (typeof value === 'string' && value) back.set(key, value);
      }
      const query = back.toString();
      throw redirect(query ? `/records?${query}` : '/records');
    }, 'save-record'),
  };
});

const renderAt = (url: string) => renderPage(url, { toasts: true });

// The child column's names, each its record's link (bold, unlike the
// badges and buttons beside them); English shows the Finnish form when there
// is one.
const childNames = (container: HTMLElement) =>
  [...container.querySelectorAll('tbody tr a.font-medium:not([data-slot])')].map(
    (el) => el.textContent,
  );

afterEach(() => {
  cleanup();
  me.current = null;
  editing.saved = [];
  editing.deleted = [];
  editing.failWith = null;
  getRecords.mockClear();
});

describe('/records', () => {
  test('shows the first page, with the dates and names of each entry', async () => {
    const { container } = renderAt('/records');
    await waitFor(() => expect(childNames(container)).toHaveLength(50));
    expect(getRecords).toHaveBeenLastCalledWith('baptisms', '', 1, null, null);
    expect(screen.getByText('Page 1 of 3')).toBeInTheDocument();
    const first = container.querySelector<HTMLElement>('tbody tr')!;
    expect(first).toHaveTextContent('03.1895'); // born, month only
    expect(first).toHaveTextContent('12.03.1895'); // baptised
    expect(within(first).getByRole('img', { name: 'Twins' })).toBeInTheDocument();
    // English shows the Finnish form when the register gives one.
    expect(first).toHaveTextContent('Juhana Aataminp. Waris');
    expect(container.querySelector('tbody tr:nth-child(2)')).toHaveTextContent('Maria');
    expect(within(first).getByTitle('In the source: Горкка')).toBeInTheDocument();
  });

  test('pages through ?page, and the ends have no link onward', async () => {
    const { container } = renderAt('/records?page=3');
    await waitFor(() => expect(childNames(container)[0]).toBe('Ребёнок 101'));
    expect(screen.getByText('Page 3 of 3')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Previous' })).toHaveAttribute(
      'href',
      '/records?page=2',
    );
    expect(screen.queryByRole('link', { name: 'Next' })).toBeNull();
  });

  test('searching goes back to the first page, without diagnostics', async () => {
    const { container } = renderAt('/records?page=2');
    await waitFor(() => expect(childNames(container)[0]).toBe('Ребёнок 51'));
    const input = screen.getByRole('searchbox', { name: 'Search records' });

    const { artifact } = await captureArtifact(
      async () => {
        fireEvent.input(input, { target: { value: 'мария' } });
        await waitFor(() => expect(childNames(container)).toEqual(['Maria']));
        flush();
      },
      { scenario: 'records-search' },
    );
    expect(artifact).toHaveNoDiagnostics();
    expect(getRecords).toHaveBeenLastCalledWith('baptisms', 'мария', 1, null, null);
    expect(window.location.search).toBe(`?q=${encodeURIComponent('мария')}`);
    // One page of results: no pagination.
    expect(screen.queryByRole('navigation', { name: 'Pages' })).toBeNull();
  });

  test('switching the kind keeps the search and starts at the first page', async () => {
    const { container } = renderAt(`/records?q=${encodeURIComponent('ребёнок')}&page=2`);
    // Мария doesn't match, so page 2 starts one entry later.
    await waitFor(() => expect(childNames(container)[0]).toBe('Ребёнок 52'));
    const tabs = screen.getByRole('navigation', { name: 'Record type' });
    const baptisms = screen.getByRole('link', { name: /Baptisms/ });
    expect(baptisms).toHaveAttribute('aria-current', 'page');
    expect(baptisms).toHaveTextContent('120');

    fireEvent.click(screen.getByRole('link', { name: /Taxpayers/ }));
    expect(await screen.findByText('There are no records of this type yet.')).toBeInTheDocument();
    expect(getRecords).toHaveBeenLastCalledWith('taxpayers', 'ребёнок', 1, null, null);
    expect(screen.getByRole('link', { name: /Taxpayers/ })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: /Baptisms/ })).not.toHaveAttribute('aria-current');
    expect(within(tabs).getAllByRole('link')).toHaveLength(5);
    // The search form sends the kind along, for searching before JavaScript.
    expect(container.querySelector('input[type=hidden][name=kind]')).toHaveValue('taxpayers');
  });

  test('marriages show the bride and groom, with their ages and villages', async () => {
    renderAt('/records?kind=marriages');
    const groom = await screen.findByText('Mikkel Skippari');
    const headers = screen.getAllByRole('columnheader').map((th) => th.textContent);
    expect(headers).toEqual(['No.', 'Married', 'Groom', 'Bride', 'Notes']);
    const row = groom.closest('tr')!;
    expect(row).toHaveTextContent('14.01.1918');
    // English shows the Finnish name of the village when it has one.
    expect(row).toHaveTextContent('age 39 · Tserepovitsa');
    // A village not resolved to a place shows as written.
    expect(row).toHaveTextContent('Maria Källi');
    expect(row).toHaveTextContent('age 25 · Теретиля (Жеребятки)');
  });

  test('deaths show the dates, age, place and cause', async () => {
    renderAt('/records?kind=deaths');
    const deceased = await screen.findByText('Aleksanteri Juosepinp. Tattari');
    const headers = screen.getAllByRole('columnheader').map((th) => th.textContent);
    expect(headers).toEqual([
      'No.',
      'Died',
      'Buried',
      'Deceased',
      'Age',
      'Place of death',
      'Cause of death',
      'Notes',
    ]);
    const row = deceased.closest('tr')!;
    expect(row).toHaveTextContent('07.01.1918');
    expect(row).toHaveTextContent('14.01.1918');
    expect(row).toHaveTextContent('3 г. 2 мес. 9 дн.');
    expect(row).toHaveTextContent('Медниково');
    expect(row).toHaveTextContent('воспаление лёгких');
    expect(row.nextElementSibling).toHaveTextContent('Stillborn');
  });

  test('households list their people, with relation, dates and notes', async () => {
    renderAt('/records?kind=households');
    const head = await screen.findByText('Myyry Nikolai Kaarlonp.');
    const headers = screen.getAllByRole('columnheader').map((th) => th.textContent);
    expect(headers).toEqual(['Locality', 'Household', 'People']);
    const row = head.closest('tr')!;
    expect(row).toHaveTextContent('Kirkonkylä');
    // The relation in the reader's language, else in Russian.
    expect(head.closest('li')).toHaveTextContent(
      'Myyry Nikolai Kaarlonp. — Head · 28.07.1858 – 09.10.1936vihitty 14.05.1878',
    );
    expect(row.querySelectorAll('li')[1]).toHaveTextContent('Waris Maria Aatamint. — Жена');
  });

  test('an unknown ?kind= shows baptisms', async () => {
    const { container } = renderAt('/records?kind=nonsense');
    await waitFor(() => expect(childNames(container)).toHaveLength(50));
    expect(getRecords).toHaveBeenLastCalledWith('baptisms', '', 1, null, null);
  });

  test('?source= narrows the list to one source, and All sources widens it again', async () => {
    me.current = { isAdmin: true };
    renderAt('/records?source=1');
    expect(await screen.findByText('Source: Губаницы: крещения')).toBeInTheDocument();
    expect(getRecords).toHaveBeenLastCalledWith('baptisms', '', 1, 1, null);
    expect(screen.getByRole('link', { name: 'All sources' })).toHaveAttribute('href', '/records');
    // Editing keeps the source, to come back to it.
    expect(screen.getAllByRole('link', { name: 'Edit record' })[0]).toHaveAttribute(
      'href',
      expect.stringMatching(/\/edit\?source=1$/),
    );
    // The next page keeps it; another kind's tab doesn't.
    expect(screen.getByRole('link', { name: 'Next' })).toHaveAttribute(
      'href',
      '/records?page=2&source=1',
    );
    expect(screen.getByRole('link', { name: /^Deaths/ })).toHaveAttribute(
      'href',
      '/records?kind=deaths',
    );
  });

  test('?place= narrows the list to one locality (the map links there), and All localities widens it again', async () => {
    me.current = { isAdmin: true };
    renderAt('/records?place=7');
    expect(await screen.findByText('Locality: Gorkka')).toBeInTheDocument();
    expect(getRecords).toHaveBeenLastCalledWith('baptisms', '', 1, null, 7);
    expect(screen.getByRole('link', { name: 'All localities' })).toHaveAttribute(
      'href',
      '/records',
    );
    // Editing keeps the locality, to come back to it; so do the next page
    // and the other kinds' tabs.
    expect(screen.getAllByRole('link', { name: 'Edit record' })[0]).toHaveAttribute(
      'href',
      expect.stringMatching(/\/edit\?place=7$/),
    );
    expect(screen.getByRole('link', { name: 'Next' })).toHaveAttribute(
      'href',
      '/records?page=2&place=7',
    );
    expect(screen.getByRole('link', { name: /^Deaths/ })).toHaveAttribute(
      'href',
      '/records?kind=deaths&place=7',
    );
  });

  test('says when nothing matches', async () => {
    renderAt('/records?q=zzz');
    expect(await screen.findByText('No records match “zzz”.')).toBeInTheDocument();
    expect(screen.getByRole('searchbox')).toHaveValue('zzz');
  });
});

describe('/records/:id', () => {
  test('shows all a record says, with its people, its source and its page photo', async () => {
    renderAt('/records/2');
    await screen.findByRole('heading', { level: 1, name: 'Maria' });
    expect(screen.getByText('Baptisms · Baptised 12.03.1895 · No. 12а')).toBeInTheDocument();
    // What sets it apart, as badges.
    expect(screen.getByText('Twins')).toBeInTheDocument();
    expect(screen.getByText('Out of wedlock')).toBeInTheDocument();
    // The entry's facts, each under its label; a place as written when that differs.
    const details = within(screen.getByRole('region', { name: 'Record' }));
    const fact = (label: string) => details.getByText(label).nextElementSibling;
    expect(fact('Born')).toHaveTextContent('10.03.1895');
    expect(fact('Place of baptism')).toHaveTextContent('In church');
    expect(fact('Baptised by')).toHaveTextContent('Берг');
    expect(fact('Locality')).toHaveTextContent('Горки (In the source: Горка)');
    expect(fact('Notes')).toHaveTextContent('Восприемники: Пётр и Анна');
    // Each person, under their role; a linked one leads to their page.
    const child = within(screen.getByRole('region', { name: 'Child' }));
    expect(child.getByRole('link', { name: 'Maria' })).toHaveAttribute('href', '/people/5');
    expect(child.getByText('Мария')).toBeInTheDocument();
    const mother = within(screen.getByRole('region', { name: 'Mother' }));
    expect(mother.getByText('Origin').nextElementSibling).toHaveTextContent('из Колпан');
    // Its source, and the page's photo.
    const source = within(screen.getByRole('region', { name: 'Source' }));
    expect(source.getByRole('link', { name: 'Губаницы: крещения' })).toHaveAttribute(
      'href',
      '/sources/1',
    );
    expect(source.getByText('ЦГИА СПб ф. 19 оп. 125')).toBeInTheDocument();
    expect(source.getByRole('link', { name: 'Page photo' })).toHaveAttribute(
      'href',
      '/sources/1/pages/2',
    );
    // Nothing to edit, but for admins.
    expect(screen.queryByRole('link', { name: 'Edit record' })).toBeNull();
  });

  test('admins open its form; the breadcrumbs lead back to the list as it was', async () => {
    me.current = { isAdmin: true };
    renderAt(`/records/2?q=${encodeURIComponent('мария')}&page=2`);
    await screen.findByRole('heading', { level: 1, name: 'Maria' });
    expect(screen.getByRole('link', { name: 'Edit record' })).toHaveAttribute(
      'href',
      `/records/2/edit?q=${encodeURIComponent('мария')}&page=2`,
    );
    const crumbs = within(screen.getByRole('navigation', { name: 'Breadcrumbs' }));
    expect(await crumbs.findByRole('link', { name: 'Records' })).toHaveAttribute(
      'href',
      `/records?q=${encodeURIComponent('мария')}&page=2`,
    );
    expect(crumbs.getByText('Maria')).toHaveAttribute('aria-current', 'page');
  });

  test("a household's people are a table, with how each belongs to it", async () => {
    renderAt('/records/401');
    await screen.findByRole('heading', { level: 1, name: 'Горки · 7' });
    const people = within(screen.getByRole('region', { name: 'People' }));
    const row = people.getByRole('row', { name: /Juho Varis/ });
    expect(row).toHaveTextContent('Head');
    expect(row).toHaveTextContent('03.05.1880');
    // No page photo: the page has none.
    expect(screen.queryByRole('link', { name: 'Page photo' })).toBeNull();
  });

  test('a record that is gone says so', async () => {
    renderAt('/records/999');
    expect(await screen.findByText('The record no longer exists.')).toBeInTheDocument();
  });

  test("the list's rows open their record, keeping the list's place, without diagnostics", async () => {
    const { container } = renderAt(`/records?q=${encodeURIComponent('мария')}`);
    await waitFor(() => expect(childNames(container)).toEqual(['Maria']));
    const link = screen.getByRole('link', { name: 'Maria' });
    expect(link).toHaveAttribute('href', `/records/2?q=${encodeURIComponent('мария')}`);
    const { artifact } = await captureArtifact(
      async () => {
        fireEvent.click(link);
        await screen.findByRole('heading', { level: 1, name: 'Maria' });
      },
      { scenario: 'record-view-open' },
    );
    expect(artifact).toHaveNoDiagnostics();
  });
});

describe('editing a baptism', () => {
  // The edit page for record 2 (Maria's), opened from the list's edit link.
  async function openMaria() {
    me.current = { isAdmin: true };
    const { container } = renderAt(`/records?q=${encodeURIComponent('мария')}`);
    await waitFor(() => expect(childNames(container)).toEqual(['Maria']));
    fireEvent.click(await screen.findByRole('link', { name: 'Edit record' }));
    await screen.findByRole('heading', { level: 1, name: 'Edit record' });
    await waitFor(() => expect(field('status')).toBeTruthy());
    return document.querySelector('main form') as HTMLFormElement;
  }
  const field = (name: string) =>
    document.querySelector(`[name="${name}"]`) as HTMLInputElement | HTMLSelectElement;
  // The value a row of buttons (one picked, like radios) posts.
  const picked = (name: string) => field(name).value;

  test('a mention links to its person, or says who it is as the record is saved', async () => {
    await openMaria();
    // The father is linked to a person: shown, not asked again.
    expect(screen.getByRole('link', { name: 'Juho Varis' })).toHaveAttribute('href', '/people/7');
    expect(field('father.personId')).toBeNull();
    // The child isn't yet: nobody, a new person, or someone found by name.
    const choice = field('child.personId') as HTMLInputElement;
    expect(choice).toHaveAttribute('type', 'radio');
    expect(choice.value).toBe('');
    expect(choice).toBeChecked();
    const child = choice.closest<HTMLElement>('[data-slot=field-set]')!;
    // Folded until asked for.
    fireEvent.click(within(child).getByRole('button', { name: 'Link to person' }));
    const search = child.querySelector('input[type=search]') as HTMLInputElement;
    fireEvent.input(search, { target: { value: 'Варис' } });
    const found = await within(child).findByRole('radio', { name: /Maria Varis/ });
    expect(
      within(child)
        .getByRole('radio', { name: /Juho Varis/ })
        .closest('label'),
    ).toHaveTextContent('1860–');
    fireEvent.click(found);
    flush();
    fireEvent.submit(document.querySelector('main form') as HTMLFormElement);

    await waitFor(() => expect(window.location.pathname).toBe('/records'));
    const [saved] = editing.saved;
    expect(saved.get('child.personId')).toBe('8');
    expect(saved.get('father.personId')).toBeNull();
    expect(saved.get('mother.personId')).toBe('');
  });

  test('a new person can be made from a mention as the record is saved', async () => {
    me.current = { isAdmin: true };
    renderAt('/sources/1/pages/2?record=new');
    await waitFor(() => expect(field('child.nameRu')).toBeTruthy());
    fireEvent.input(field('child.nameRu'), { target: { value: 'Мария' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Link to person' })[0]);
    fireEvent.click(screen.getAllByRole('radio', { name: 'New person from this mention' })[0]);
    flush();
    fireEvent.submit(field('child.nameRu').closest('form')!);

    await waitFor(() => expect(editing.saved).toHaveLength(1));
    expect(editing.saved[0].get('child.personId')).toBe('new');
  });

  test('a place is typed once, as written, and says what it is linked to', async () => {
    await openMaria();
    // Stored linked by hand to a place this spelling isn't one of: kept.
    const village = field('placeText');
    expect(village).toHaveValue('Горкка');
    expect(village).toHaveAttribute('role', 'combobox');
    expect(field('placeId')).toHaveValue('1');
    // Focused, no dropdown: the text matches no place. The chevron opens
    // every place once.
    fireEvent.focus(village);
    flush();
    expect(screen.queryByRole('listbox')).toBeNull();
    fireEvent.mouseDown(
      screen.getByRole('button', { name: 'Locality (if the register names one): show choices' }),
    );
    flush();
    const options = () =>
      within(screen.getByRole('listbox'))
        .getAllByRole('option')
        .map((o) => o.textContent);
    expect(options()).toEqual(['Горки (Губаницы)', 'Волгово (Губаницы)', 'Вохново (Губаницы)']);
    // Typed, it lists the places with a spelling containing the text, the
    // spelling shown when the name doesn't.
    fireEvent.input(village, { target: { value: 'волк' } });
    flush();
    expect(options()).toEqual(['Волгово (Губаницы)Волково', 'Вохново (Губаницы)Волково']);
    fireEvent.keyDown(village, { key: 'ArrowDown' });
    flush();
    fireEvent.keyDown(village, { key: 'Enter' });
    flush();
    expect(village).toHaveValue('Волково');
    expect(field('placeId')).toHaveValue('2');
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  test('typing a spelling links it; several open a choice, none the fields to add', async () => {
    await openMaria();
    const village = field('placeText');
    const { artifact } = await captureArtifact(
      async () => {
        // Another place's spelling, in another case: linked to it, silently.
        fireEvent.input(village, { target: { value: 'ВОЛГОВО' } });
        flush();
        expect(field('placeId')).toHaveValue('2');
        expect(field('placeId')).toHaveAttribute('type', 'hidden');

        // Two places' spelling, one of them the linked one: kept.
        fireEvent.input(village, { target: { value: 'Волково' } });
        flush();
        expect(field('placeId')).toHaveValue('2');

        // A spelling no place has: unlinked, and the fields to add the place
        // appear, the value as written as its Russian name, with the flag
        // that asks the save for it.
        fireEvent.input(village, { target: { value: 'Неизвестная' } });
        flush();
        expect(field('placeId')).toHaveValue('');
        expect(screen.getByText('Add as a new locality')).toBeInTheDocument();
        expect(field('placeCreate')).toHaveValue('on');
        expect(field('placeNew.nameRu')).toHaveValue('Неизвестная');
        expect(field('placeNew.nameFi')).toHaveValue('');
        expect(field('placeNew.kind')).toHaveValue('village');
        // In the parish of the record's source (Maria's record is in source 1).
        expect(field('placeNew.parishId')).toHaveValue('5');

        // Two places' spelling with neither linked: a choice among them,
        // and nothing is to be added any more.
        fireEvent.input(village, { target: { value: 'Волково' } });
        flush();
        expect(field('placeId')).toHaveValue('');
        expect(field('placeCreate')).toBeNull();
        expect(screen.queryByText('Add as a new locality')).toBeNull();
        const choice = field('placeId') as HTMLSelectElement;
        expect(choice.tagName).toBe('SELECT');
        expect([...choice.options].map((o) => o.text)).toEqual([
          'Several match this spelling: choose one',
          'Волгово (Губаницы)',
          'Вохново (Губаницы)',
        ]);
        fireEvent.change(choice, { target: { value: '3' } });
        flush();
        expect(field('placeId')).toHaveValue('3');
        expect(field('placeId')).toHaveAttribute('type', 'hidden');
      },
      { scenario: 'record-lookup-typing' },
    );
    expect(artifact).toHaveNoDiagnostics();
  });

  test('a household member’s relation is typed once, in any of its languages', async () => {
    me.current = { isAdmin: true };
    renderAt('/sources/3/pages/1?record=new');
    await waitFor(() => expect(field('members.0.relationText')).toBeTruthy());
    fireEvent.input(field('members.0.relationText'), { target: { value: 'Vaimo' } });
    await waitFor(() => expect(field('members.0.relationTermId')).toHaveValue('2'));
  });

  test('a new relation asks for its Russian wording, in Cyrillic', async () => {
    me.current = { isAdmin: true };
    renderAt('/sources/3/pages/1?record=new');
    await waitFor(() => expect(field('members.0.relationText')).toBeTruthy());
    // Typed in Latin letters: the Finnish wording, and the Russian one to give.
    fireEvent.input(field('members.0.relationText'), { target: { value: 'Renki' } });
    await waitFor(() => expect(field('members.0.relationNew.fi')).toHaveValue('Renki'));
    const ru = field('members.0.relationNew.ru');
    expect(ru).toBeRequired();
    expect(ru).toHaveAttribute('pattern', CYRILLIC_NAME_PATTERN);
  });

  test('a name is split as it is typed, and the parts show on one line', async () => {
    await openMaria();
    // The line of parts (the toggle that opens their fields) of a name's field.
    const parts = (name: string) => field(name).closest('[data-slot=collapsible]')!;
    const line = (name: string) => parts(name).querySelector('[data-slot=collapsible-trigger]')!;
    // As stored: the child's given name; the parts' fields folded away.
    expect(line('child.givenRu').textContent).toContain('Russian: Given name Мария');
    expect(parts('child.givenRu')).toHaveAttribute('data-closed');
    expect(line('child.givenRu')).toHaveAttribute('aria-expanded', 'false');
    expect(field('child.split')).toHaveValue('auto');

    const { artifact } = await captureArtifact(
      async () => {
        // The mother's name, typed: a woman's patronymic in -овна.
        fireEvent.input(field('mother.nameRu'), {
          target: { value: 'Анна Ивановна Варис ур. Лайтинен' },
        });
        flush();
        expect(field('mother.givenRu')).toHaveValue('Анна');
        expect(field('mother.patronymicRu')).toHaveValue('Ивановна');
        expect(field('mother.surnameRu')).toHaveValue('Варис');
        expect(field('mother.maidenRu')).toHaveValue('Лайтинен');
        expect(line('mother.givenRu')).toHaveTextContent(
          'Russian: Given name Анна · Patronymic Ивановна · Surname Варис · Maiden name Лайтинен',
        );
        // Text that isn't a name stays whole.
        fireEvent.input(field('mother.nameFi'), { target: { value: 'tuntematon' } });
        flush();
        expect(line('mother.givenRu')).toHaveTextContent('Finnish: not split into parts');
      },
      { scenario: 'record-name-split' },
    );
    expect(artifact).toHaveNoDiagnostics();
  });

  test('a corrected part is kept, and the name is no longer split', async () => {
    await openMaria();
    fireEvent.input(field('father.surnameRu'), { target: { value: 'Адамов Варис' } });
    fireEvent.input(field('father.patronymicRu'), { target: { value: '' } });
    await waitFor(() => expect(field('father.split')).toHaveValue('manual'));
    expect(screen.getAllByText('Corrected by hand')).toHaveLength(1);
    fireEvent.input(field('father.nameRu'), { target: { value: 'Иоанн Адамов Варис-Котти' } });
    flush();
    expect(field('father.surnameRu')).toHaveValue('Адамов Варис');

    fireEvent.submit(document.querySelector('main form') as HTMLFormElement);
    await waitFor(() => expect(editing.saved).toHaveLength(1));
    const [saved] = editing.saved;
    expect(saved.get('father.split')).toBe('manual');
    expect(saved.get('father.surnameRu')).toBe('Адамов Варис');
    expect(saved.get('child.split')).toBe('auto');
  });

  test('opening the edit page from the list causes no diagnostics', async () => {
    // A first visit loads the edit page's code behind the spinner (in the
    // app the server renders a direct visit); the capture is the click.
    await openMaria();
    cleanup();

    me.current = { isAdmin: true };
    const { container } = renderAt(`/records?q=${encodeURIComponent('мария')}`);
    await waitFor(() => expect(childNames(container)).toEqual(['Maria']));
    const { artifact } = await captureArtifact(
      async () => {
        fireEvent.click(await screen.findByRole('link', { name: 'Edit record' }));
        await waitFor(() => expect(field('father.nameRu')).toHaveValue('Иоанн Адамов Варис'));
        flush();
      },
      { scenario: 'record-edit-open' },
    );
    expect(artifact).toHaveNoDiagnostics();
  });

  test('only admins get the edit link', async () => {
    const { container } = renderAt(`/records?q=${encodeURIComponent('мария')}`);
    await waitFor(() => expect(childNames(container)).toEqual(['Maria']));
    expect(screen.queryByRole('link', { name: 'Edit record' })).toBeNull();
    expect(screen.queryByRole('columnheader', { name: 'Actions' })).toBeNull();
  });

  test('the edit link has a column of its own, at the end of the row', async () => {
    me.current = { isAdmin: true };
    const { container } = renderAt(`/records?q=${encodeURIComponent('мария')}`);
    await waitFor(() => expect(childNames(container)).toEqual(['Maria']));
    const link = await screen.findByRole('link', { name: 'Edit record' });
    expect(screen.getByRole('columnheader', { name: 'Actions' })).toBeInTheDocument();
    const cell = link.closest('td')!;
    expect(cell).toBe(cell.parentElement!.lastElementChild);
    expect(cell).not.toHaveTextContent('Maria');
  });

  test("the edit link carries the list's place", async () => {
    me.current = { isAdmin: true };
    const { container } = renderAt(`/records?q=${encodeURIComponent('мария')}`);
    await waitFor(() => expect(childNames(container)).toEqual(['Maria']));
    expect(await screen.findByRole('link', { name: 'Edit record' })).toHaveAttribute(
      'href',
      `/records/2/edit?q=${encodeURIComponent('мария')}`,
    );
  });

  test('opens with the record as stored, dates as the page shows them', async () => {
    await openMaria();
    expect(window.location.pathname).toBe('/records/2/edit');
    expect(field('date')).toHaveValue('12.03.1895');
    expect(field('birthDate')).toHaveValue('03.1895');
    expect(field('placeId')).toHaveValue('1');
    expect(field('placeText')).toHaveValue('Горкка');
    expect(field('officiantId')).toHaveValue('7');
    // A baptism's choices are rows of buttons: the one pressed.
    expect(picked('location')).toBe('pastorate');
    expect(screen.getByRole('button', { name: 'At the parsonage' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: 'In church' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(field('multipleBirth')).toHaveValue('2');
    expect(picked('child.sex')).toBe('female');
    expect(picked('illegitimate')).toBe('');
    expect(screen.getByRole('button', { name: 'In wedlock' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(picked('status')).toBe('ok');
    expect(field('father.nameRu')).toHaveValue('Иоанн Адамов Варис');
    expect(field('child.givenRu')).toHaveValue('Мария');
    // No mother yet: her fields are there, empty, to add her.
    expect(field('mother.nameRu')).toHaveValue('');
  });

  test('saves with the version it was loaded at, then returns to the list', async () => {
    const form = await openMaria();
    fireEvent.input(field('mother.nameRu'), { target: { value: 'Анна' } });
    fireEvent.change(field('placeId'), { target: { value: '2' } });
    // A row of buttons posts the one clicked; a click on it again keeps it.
    fireEvent.click(screen.getByRole('button', { name: 'In church' }));
    fireEvent.click(screen.getByRole('button', { name: 'In church' }));
    flush();
    expect(screen.getByRole('button', { name: 'In church' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    fireEvent.submit(form);

    await waitFor(() => expect(window.location.pathname).toBe('/records'));
    expect(window.location.search).toBe(`?q=${encodeURIComponent('мария')}`);
    const [saved] = editing.saved;
    expect(saved.get('id')).toBe('2');
    expect(saved.get('version')).toBe('4');
    expect(saved.get('mother.nameRu')).toBe('Анна');
    expect(saved.get('placeId')).toBe('2');
    expect(saved.get('date')).toBe('12.03.1895');
    expect(saved.get('location')).toBe('church');
    expect(saved.get('returnQ')).toBe('мария');
  });

  test("a record opened from a locality's list returns to it after saving", async () => {
    me.current = { isAdmin: true };
    renderAt('/records/2/edit?place=7');
    await waitFor(() => expect(field('returnPlace')).toHaveValue('7'));
    fireEvent.submit(field('returnPlace').closest('form')!);
    await waitFor(() => expect(window.location.pathname).toBe('/records'));
    expect(window.location.search).toBe('?place=7');
  });

  test('a refused save stays, says why and marks the fields', async () => {
    editing.failWith = {
      message: 'Check the marked fields.',
      fields: { date: '', sourceId: 'That source holds another type of record.' },
    };
    const form = await openMaria();
    fireEvent.submit(form);

    expect(await findAlert()).toHaveTextContent('Check the marked fields.');
    expect(window.location.pathname).toBe('/records/2/edit');
    expect(field('date')).toHaveAttribute('aria-invalid', 'true');
    expect(field('birthDate')).not.toHaveAttribute('aria-invalid');
    // Under each field, why: the server's reason, or to check the value.
    expect(field('sourceId').closest('[data-slot=field]')).toHaveTextContent(
      'That source holds another type of record.',
    );
    expect(field('date').nextElementSibling).toHaveTextContent('Check this value.');
  });

  test('Cancel and the breadcrumbs return to the list as it was, unsaved', async () => {
    await openMaria();
    const back = `/records?q=${encodeURIComponent('мария')}`;
    expect(screen.getByRole('link', { name: 'Cancel' })).toHaveAttribute('href', back);
    const crumbs = within(screen.getByRole('navigation', { name: 'Breadcrumbs' }));
    expect(crumbs.getByRole('link', { name: 'Records' })).toHaveAttribute('href', back);
    expect(crumbs.getByText('Edit record')).toHaveAttribute('aria-current', 'page');
    expect(editing.saved).toEqual([]);
  });

  test('says so for an id that cannot be a record, without asking the server', async () => {
    me.current = { isAdmin: true };
    renderAt('/records/abc/edit');
    expect(await screen.findByText('The record no longer exists.')).toBeInTheDocument();
  });
});

describe('editing a death', () => {
  const field = (name: string) =>
    document.querySelector(`[name="${name}"]`) as HTMLInputElement | HTMLSelectElement;

  async function openDeath() {
    me.current = { isAdmin: true };
    renderAt('/records?kind=deaths');
    await screen.findByText('Aleksanteri Juosepinp. Tattari');
    fireEvent.click(screen.getAllByRole('link', { name: 'Edit record' })[0]);
    await waitFor(() => expect(field('deceased.nameRu')).toBeTruthy());
    return document.querySelector('main form') as HTMLFormElement;
  }

  test('opens with its death, burial and people, and no baptism fields', async () => {
    await openDeath();
    expect(window.location.pathname).toBe('/records/301/edit');
    expect(window.location.search).toBe('?kind=deaths');
    expect(field('date')).toHaveValue('07.01.1918');
    expect(screen.getByText('Died')).toBeInTheDocument();
    expect(field('placeId')).toHaveValue('2');
    expect(field('burialDate')).toHaveValue('14.01.1918');
    expect(field('burialPlaceText')).toHaveValue('Губаницкое кладбище');
    expect(field('causeText')).toHaveValue('воспаление лёгких');
    expect(field('deceased.ageText')).toHaveValue('3 г. 2 мес. 9 дн.');
    expect(field('deceased.civilStatusText')).toHaveValue('дитя');
    expect(field('deceased.birthplaceId')).toHaveValue('2');
    expect(field('father.rankText')).toHaveValue('');
    expect(field('mother.nameRu')).toHaveValue('');
    expect(field('birthDate')).toBeNull();
    expect(field('officiantId')).toBeNull();
    expect(field('child.nameRu')).toBeNull();
  });

  test('saves and returns to the deaths list', async () => {
    const form = await openDeath();
    fireEvent.input(field('causeText'), { target: { value: 'дифтерия' } });
    fireEvent.submit(form);

    await waitFor(() => expect(window.location.pathname).toBe('/records'));
    expect(window.location.search).toBe('?kind=deaths');
    const [saved] = editing.saved;
    expect(saved.get('id')).toBe('301');
    expect(saved.get('causeText')).toBe('дифтерия');
    expect(saved.get('returnKind')).toBe('deaths');
  });
});

describe('editing a household', () => {
  const field = (name: string) =>
    document.querySelector(`[name="${name}"]`) as HTMLInputElement | HTMLSelectElement;

  async function openHousehold() {
    me.current = { isAdmin: true };
    renderAt('/records?kind=households');
    await screen.findByText('Myyry Nikolai Kaarlonp.');
    fireEvent.click(screen.getByRole('link', { name: 'Edit record' }));
    await waitFor(() => expect(field('members.0.nameFi')).toBeTruthy());
    return document.querySelector('main form') as HTMLFormElement;
  }

  test('opens with its people numbered, and one blank to add', async () => {
    await openHousehold();
    expect(field('holdingNo')).toHaveValue('3');
    expect(field('placeText')).toHaveValue('Kirkonkylä');
    expect(field('members.0.id')).toHaveValue('40');
    expect(field('members.0.relationTermId')).toHaveValue('1');
    expect(field('members.0.birthDate')).toHaveValue('28.07.1858');
    expect(field('members.1.nameFi')).toHaveValue('Waris Maria Aatamint.');
    // The blank one has no id: saving it with a name adds the person.
    expect(field('members.2.nameFi')).toHaveValue('');
    expect(field('members.2.id')).toBeNull();
    expect(field('members.3.nameFi')).toBeNull();
    // A register's fields and a farm's aren't here.
    expect(field('child.nameRu')).toBeNull();
    expect(field('estateText')).toBeNull();
  });

  test('opening a household and adding people cause no diagnostics', async () => {
    // A first visit loads the edit page's code behind the spinner; the
    // capture is the second opening, from the list, and Add person.
    await openHousehold();
    cleanup();

    me.current = { isAdmin: true };
    renderAt('/records?kind=households');
    await screen.findByText('Myyry Nikolai Kaarlonp.');
    const { artifact } = await captureArtifact(
      async () => {
        fireEvent.click(screen.getByRole('link', { name: 'Edit record' }));
        await waitFor(() => expect(field('members.2.nameFi')).toBeTruthy());
        fireEvent.click(screen.getByRole('button', { name: 'Add person' }));
        await waitFor(() => expect(field('members.3.nameFi')).toBeTruthy());
        flush();
      },
      { scenario: 'household-edit-add-person' },
    );
    expect(artifact).toHaveNoDiagnostics();
  });

  test('Add person brings another blank, and a save posts them all', async () => {
    const form = await openHousehold();
    fireEvent.click(screen.getByRole('button', { name: 'Add person' }));
    await waitFor(() => expect(field('members.3.nameFi')).toBeTruthy());
    fireEvent.input(field('members.2.nameFi'), { target: { value: 'Myyry Juho Nikolainp.' } });
    fireEvent.submit(form);

    await waitFor(() => expect(window.location.pathname).toBe('/records'));
    const [saved] = editing.saved;
    expect(saved.get('members.0.id')).toBe('40');
    expect(saved.get('members.2.nameFi')).toBe('Myyry Juho Nikolainp.');
    expect(saved.get('members.3.nameFi')).toBe('');
    expect(saved.get('returnKind')).toBe('households');
  });
});

describe('adding and deleting records', () => {
  const field = (name: string) =>
    document.querySelector(`[name="${name}"]`) as HTMLInputElement | HTMLSelectElement;

  test("records are added beside their page's photo, not from the list", async () => {
    me.current = { isAdmin: true };
    renderAt('/records?kind=deaths');
    await screen.findByText('Aleksanteri Juosepinp. Tattari');
    expect(screen.queryByRole('link', { name: 'Add record' })).toBeNull();
  });

  test("a new record beside a photo is of its source's type, and empty", async () => {
    me.current = { isAdmin: true };
    renderAt('/sources/2/pages/1');
    fireEvent.click(await screen.findByRole('link', { name: 'Add record' }));
    await waitFor(() => expect(field('deceased.nameRu')).toBeTruthy());
    expect(field('child.nameRu')).toBeNull();
    // Empty, with no id, and nothing to delete yet.
    expect(field('id')).toHaveValue('');
    expect(field('causeText')).toHaveValue('');
    expect(screen.queryByRole('button', { name: 'Delete record' })).toBeNull();
  });

  test('a new record is saved with its source and page, and confirmed with a toast', async () => {
    me.current = { isAdmin: true };
    renderAt('/sources/2/pages/1?record=new');
    await waitFor(() => expect(field('page')).toHaveValue('15'));
    fireEvent.input(field('deceased.nameRu'), { target: { value: 'Иван Петров' } });
    fireEvent.submit(field('page').closest('form')!);

    // Back to the photo, which lists the page's records.
    await waitFor(() => expect(window.location.search).toBe(''));
    expect(window.location.pathname).toBe('/sources/2/pages/1');
    const [saved] = editing.saved;
    expect(saved.get('id')).toBe('');
    expect(saved.get('sourceId')).toBe('2');
    expect(saved.get('page')).toBe('15');
    expect(saved.get('deceased.nameRu')).toBe('Иван Петров');
    expect(await findToasts()).toHaveTextContent('Record added.');
  });

  test('a new record stays in the source of its photo, and Save and add next leads', async () => {
    me.current = { isAdmin: true };
    renderAt('/sources/2/pages/1?record=new');
    await waitFor(() => expect(field('sourceId')).toHaveValue('2'));
    expect(field('returnSource')).toHaveValue('2');
    // The source isn't asked again: it is shown, and posts hidden.
    const form = field('sourceId').closest('form')!;
    expect(field('sourceId').tagName).toBe('INPUT');
    expect(field('sourceId')).toHaveAttribute('type', 'hidden');
    expect(within(form).getByText('Губаницы: умершие')).toBeInTheDocument();
    // Transcribing goes on with the next record: Save and add next leads,
    // though Enter still saves.
    const buttons = [...form.querySelectorAll('button[type="submit"]')];
    expect(buttons[0]).toHaveTextContent('Save');
    expect(buttons[0]).toHaveAttribute('data-variant', 'outline');
    expect(buttons[1]).toHaveTextContent('Save and add next');
    expect(buttons[1]).toHaveAttribute('data-variant', 'default');
  });

  test("a new record's form opens beside the page photo, on its page", async () => {
    me.current = { isAdmin: true };
    renderAt('/sources/1/pages/2?record=new');
    const column = await screen.findByRole('complementary', { name: "This page's records" });
    await waitFor(() => expect(column.querySelector('[name="page"]')).toHaveValue('221об'));
    // The photo stays in view beside it.
    expect(screen.getByRole('img', { name: /p\. 221об$/ })).toBeInTheDocument();
    expect(field('returnPhoto')).toHaveValue('2');
    // No Cancel: the column's first tab leads back to the page's records.
    expect(within(column).queryByRole('link', { name: 'Cancel' })).toBeNull();
    expect(within(column).getByRole('link', { name: /Records on this page/ })).toHaveAttribute(
      'href',
      '/sources/1/pages/2',
    );
  });

  test("two clicks on the photo mark where the new record's entry starts and ends", async () => {
    me.current = { isAdmin: true };
    renderAt('/sources/1/pages/2?record=new');
    await waitFor(() => expect(field('page')).toHaveValue('221об'));
    expect(field('photoTop')).toHaveValue('');
    expect(
      screen.getByText(
        'Not marked on the photo yet: click the photo at the first line of this entry.',
      ),
    ).toBeInTheDocument();
    const photo = screen.getByRole('img', { name: /p\. 221об$/ });
    photo.getBoundingClientRect = () => ({ top: 100, height: 400 }) as DOMRect;
    // The start; its band shows at once, the end still to come.
    fireEvent.click(photo, { clientY: 200 });
    await waitFor(() => expect(field('photoTop')).toHaveValue('0.25'));
    expect(field('photoBottom')).toHaveValue('');
    const band = document.querySelector<HTMLElement>('main section a.absolute')!;
    expect(band.style.top).toBe('25%');
    expect(band).toHaveTextContent('New record');
    expect(
      screen.getByText('Start marked. Now click the photo where this entry ends.'),
    ).toBeInTheDocument();
    // Pointing below the start, the guide line says a click marks the end.
    fireEvent.mouseMove(photo, { clientY: 260 });
    expect(await screen.findByText('Entry ends here')).toBeInTheDocument();
    fireEvent.click(photo, { clientY: 260 });
    await waitFor(() => expect(field('photoBottom')).toHaveValue('0.4'));
    expect(field('photoTop')).toHaveValue('0.25');
    expect(
      screen.getByText('Start and end marked. Click the photo to mark them again.'),
    ).toBeInTheDocument();
    // Once both are marked, a click starts again from the start.
    fireEvent.mouseMove(photo, { clientY: 300 });
    expect(await screen.findByText('Entry starts here')).toBeInTheDocument();
    // Taken off: nothing is posted, and the band goes.
    fireEvent.click(screen.getByRole('button', { name: 'Remove mark' }));
    await waitFor(() => expect(field('photoTop')).toHaveValue(''));
    expect(field('photoBottom')).toHaveValue('');
    expect(document.querySelector('main section a.absolute')).toBeNull();
  });

  test('a record opened from its page photo causes no diagnostics', async () => {
    me.current = { isAdmin: true };
    renderAt('/sources/1/pages/2?record=new');
    await waitFor(() => expect(field('page')).toHaveValue('221об'));
    cleanup();

    me.current = { isAdmin: true };
    renderAt('/sources/1/pages/2');
    const add = await screen.findByRole('link', { name: 'Add record' });
    const { artifact } = await captureArtifact(
      async () => {
        fireEvent.click(add);
        await waitFor(() => expect(field('page')).toHaveValue('221об'));
        flush();
      },
      { scenario: 'page-photo-new-record' },
    );
    expect(artifact).toHaveNoDiagnostics();
  });

  test("a stillborn child's death date is said, not asked", async () => {
    me.current = { isAdmin: true };
    renderAt('/sources/1/pages/2?record=new');
    await waitFor(() => expect(field('child.deathDate')).toBeTruthy());
    expect(field('child.deathDate')).not.toHaveAttribute('type', 'hidden');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Stillborn' }));
    // The field gives way to a note; the date stored (none here) still posts.
    expect(await screen.findByText('Not needed: the child was stillborn.')).toBeInTheDocument();
    expect(field('child.deathDate')).toHaveAttribute('type', 'hidden');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Stillborn' }));
    await waitFor(() =>
      expect(screen.queryByText('Not needed: the child was stillborn.')).toBeNull(),
    );
    expect(field('child.deathDate')).not.toHaveAttribute('type', 'hidden');
  });

  test('a locality named in a new record is added with it', async () => {
    me.current = { isAdmin: true };
    renderAt('/sources/2/pages/1?record=new');
    await waitFor(() => expect(field('deceased.nameRu')).toBeTruthy());
    fireEvent.input(field('deceased.nameRu'), { target: { value: 'Иван Петров' } });
    fireEvent.input(field('placeText'), { target: { value: 'Новая' } });
    // Each locality field (the place, the deceased's birthplace) has its own
    // fields to add one: a spelling no locality has shows them.
    await waitFor(() => expect(field('placeNew.nameRu')).toHaveValue('Новая'));
    fireEvent.change(field('placeNew.parishId'), { target: { value: '7' } });
    fireEvent.submit(field('placeText').closest('form')!);

    await waitFor(() => expect(editing.saved).toHaveLength(1));
    const [saved] = editing.saved;
    expect(saved.get('placeText')).toBe('Новая');
    expect(saved.get('placeId')).toBe('');
    expect(saved.get('placeCreate')).toBe('on');
    expect(saved.get('placeNew.nameRu')).toBe('Новая');
    expect(saved.get('placeNew.kind')).toBe('village');
    expect(saved.get('placeNew.parishId')).toBe('7');
  });

  test('a new locality is located in a dialog, its settlement filling its fields', async () => {
    me.current = { isAdmin: true };
    renderAt('/sources/2/pages/1?record=new');
    await waitFor(() => expect(field('deceased.nameRu')).toBeTruthy());
    fireEvent.input(field('placeText'), { target: { value: 'Новая' } });
    await waitFor(() => expect(field('placeNew.nameRu')).toHaveValue('Новая'));
    expect(field('placeNew.coordinates')).toHaveValue('');
    // The place's field, with the fields that add its locality.
    const box = field('placeText').closest<HTMLElement>('[data-slot=field]')!;
    fireEvent.click(within(box).getByRole('button', { name: 'Locate on map' }));

    const dialog = await screen.findByRole('dialog', { name: 'Where Новая stands' });
    fireEvent.input(within(dialog).getByRole('combobox', { name: 'Find the locality' }), {
      target: { value: 'нов' },
    });
    const option = await within(dialog).findByRole('option', { name: /Новая/ });
    fireEvent.click(within(option).getByText('Новая'));

    // Its Finnish name, its parish (whose church is nearest) and position.
    await waitFor(() => expect(field('placeNew.coordinates')).toHaveValue('59.5, 29.9'));
    expect(field('placeNew.coordinateStatus')).toHaveValue('approximate');
    expect(field('placeNew.nameFi')).toHaveValue('Uusikylä');
    expect(field('placeNew.parishId')).toHaveValue('7');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(within(box).getByRole('button', { name: 'Change' })).toBeInTheDocument();
  });

  test('Save and add next opens the next record on the same page, village and date', async () => {
    me.current = { isAdmin: true };
    renderAt('/sources/3/pages/1?record=new');
    await waitFor(() => expect(field('members.0.nameFi')).toBeTruthy());
    // Enter in a field submits with the form's first button: a plain Save.
    const form = field('members.0.nameFi').closest('form')!;
    expect(form.querySelector('button[type="submit"]')).toHaveTextContent('Save');
    expect(form.querySelector('button[type="submit"]')).not.toHaveAttribute('name');

    fireEvent.input(field('members.0.nameFi'), { target: { value: 'Matti' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save and add next' }));
    // The next record's form opens beside the same photo.
    await waitFor(() => expect(window.location.search).toBe('?record=new&after=401'));
    expect(window.location.pathname).toBe('/sources/3/pages/1');
    expect(editing.saved[0].get('next')).toBe('on');
    expect(await findToasts()).toHaveTextContent('Record added.');

    // A new record (no id) in household 401's source, date and village,
    // with its own number and nobody in it yet.
    await waitFor(() => expect(field('placeText')).toHaveValue('Kirkonkylä'));
    expect(field('id')).toHaveValue('');
    expect(field('sourceId')).toHaveValue('3');
    expect(field('date')).toHaveValue('1927');
    expect(field('holdingNo')).toHaveValue('');
    expect(field('members.0.nameFi')).toHaveValue('');
    expect(field('members.0.id')).toBeNull();
  });

  test('an existing record has no Save and add next', async () => {
    me.current = { isAdmin: true };
    renderAt('/records/2/edit');
    await waitFor(() => expect(field('sourceId')).toHaveValue('1'));
    expect(screen.queryByRole('button', { name: 'Save and add next' })).toBeNull();
  });

  test('a record on a photographed page is edited beside its photo', async () => {
    me.current = { isAdmin: true };
    renderAt('/records/3/edit');
    await waitFor(() => expect(window.location.pathname).toBe('/sources/1/pages/2'));
    expect(window.location.search).toBe('?record=3');
  });

  test('an existing record shows its source and page, and can be deleted', async () => {
    me.current = { isAdmin: true };
    renderAt('/records/2/edit');
    await waitFor(() => expect(field('sourceId')).toHaveValue('1'));
    expect(field('page')).toHaveValue('12об');

    fireEvent.click(screen.getByRole('button', { name: 'Delete record' }));
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete record' }),
    );
    await waitFor(() => expect(window.location.pathname).toBe('/records'));
    const [deleted] = editing.deleted;
    expect(deleted.get('id')).toBe('2');
    expect(deleted.get('version')).toBe('4');
    expect(await findToasts()).toHaveTextContent('Record deleted.');
  });
});
