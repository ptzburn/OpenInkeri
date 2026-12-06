import { flush } from 'solid-js';
import { expectNoSilentHolds } from '@solidjs/diagnostics';
import { captureArtifact } from '~/testing/capture';
import '@solidjs/diagnostics/vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@solidjs/testing-library';
import { afterEach, describe, expect, test, vi } from 'vite-plus/test';

import type { FormError } from '~/lib/form-error';
import { CYRILLIC_NAME_PATTERN, LATIN_NAME_PATTERN } from '~/lib/name-scripts';
import { renderAt as renderPage } from '~/testing/render';

// The places pages (villages and parishes) through the real router, with
// their server functions answering from made-up places and parishes.
const { me, places } = vi.hoisted(() => {
  const me: { current: { isAdmin: boolean } | null } = { current: null };
  const places = {
    saved: [] as FormData[],
    failWith: null as null | FormError,
    deleted: [] as FormData[],
    // What links to Горки on its edit page.
    uses: { records: 0, birthplaces: 0, churches: 0 },
    list: () => ({
      places: [
        {
          id: 1,
          version: 3,
          kind: 'village' as const,
          nameRu: 'Горки',
          nameFi: 'Gorkka',
          parishId: 5,
          parish: { ru: 'Губаницы', fi: 'Hevaa' },
          latitude: 59.613487,
          longitude: 30.22519,
          coordinateStatus: 'approximate' as const,
          spellings: ['Бедная Горка', 'Горки'],
          records: 331,
        },
        {
          id: 2,
          version: 1,
          kind: 'manor' as const,
          nameRu: 'Мыза Кикерино',
          nameFi: null,
          parishId: null,
          parish: null,
          latitude: null,
          longitude: null,
          coordinateStatus: 'unknown' as const,
          spellings: [],
          records: 4,
        },
        {
          id: 3,
          version: 1,
          kind: 'village' as const,
          nameRu: 'Ёлкино',
          nameFi: null,
          parishId: null,
          parish: null,
          latitude: null,
          longitude: null,
          coordinateStatus: 'unknown' as const,
          spellings: ['Елкина'],
          records: 0,
        },
      ],
      unlinked: [{ text: 'Серебетта', records: 2 }],
    }),
  };
  return { me, places };
});

vi.mock('~/data/session', () => ({
  getCurrentUser: vi.fn(async () => me.current),
  requireAdmin: vi.fn(async () => !!me.current?.isAdmin),
}));
// The locality search: one settlement, found by either name, nearest to
// parish 5's church; recorded already when a test says so.
const { gazetteer } = vi.hoisted(() => ({
  gazetteer: { existing: null as null | { id: number; name: { ru: string; fi: string | null } } },
}));
vi.mock('~/data/gazetteer', () => ({
  getGazetteerHits: vi.fn(async (q: string) =>
    /^(губ|kup)/i.test(q)
      ? [
          {
            source: 'osm',
            sourceId: 'way/251708753',
            kind: 'village',
            name: 'Губаницы',
            nameRu: 'Губаницы',
            nameFi: 'Kupanitsa',
            names: ['Губаницы', 'Kupanitsa', 'Gubanitsi'],
            latitude: 59.4880048,
            longitude: 29.5348549,
            detail: null,
            parish: { id: 5, name: { ru: 'Губаницы', fi: 'Hevaa' }, km: 0.4 },
            existing: gazetteer.existing,
            near: null,
          },
        ]
      : [],
  ),
  getMapHits: vi.fn(async () => []),
}));
const { parishes } = vi.hoisted(() => ({
  parishes: {
    saved: [] as FormData[],
    deleted: [] as FormData[],
    deleteFailsWith: null as null | { message: string },
    // What belongs to parish 5 on its edit page.
    uses: { villages: 0, sources: 0 },
  },
}));
vi.mock('~/data/parishes', async () => {
  const { formAction } = await import('@solidjs/router');
  const { redirect } = await import('@solidjs/web');
  return {
    getParishes: vi.fn(async () => [
      {
        id: 5,
        version: 2,
        nameRu: 'Губаницы',
        nameFi: 'Hevaa',
        note: null,
        villages: 1,
        sources: 1,
      },
      {
        id: 6,
        version: 4,
        nameRu: 'Курляндия',
        nameFi: null,
        note: 'Не приход',
        villages: 0,
        sources: 0,
      },
    ]),
    getParishOptions: vi.fn(async () => [
      {
        id: 5,
        name: { ru: 'Губаницы', fi: 'Hevaa' },
        spellings: ['Губаницы', 'Hevaa'],
        church: { id: 1, name: { ru: 'Горки', fi: 'Gorkka' } },
      },
    ]),
    getParishEdit: vi.fn(async (id: number) =>
      id === 5
        ? {
            id: 5,
            version: 2,
            nameRu: 'Губаницы',
            nameFi: 'Hevaa',
            churchPlaceId: 1,
            note: null,
            ...parishes.uses,
          }
        : null,
    ),
    saveParish: formAction(async (form: FormData) => {
      parishes.saved.push(form);
      throw redirect('/places/parishes');
    }, 'save-parish'),
    // Like the server: a refusal throws its error; a delete redirects to the list.
    deleteParish: formAction(async (form: FormData) => {
      parishes.deleted.push(form);
      if (parishes.deleteFailsWith) throw parishes.deleteFailsWith;
      throw redirect('/places/parishes');
    }, 'delete-parish'),
  };
});
vi.mock('~/data/places', async () => {
  const { formAction } = await import('@solidjs/router');
  const { redirect } = await import('@solidjs/web');
  return {
    getPlaces: vi.fn(async () => places.list()),
    getPlaceMarkers: vi.fn(async () => []),
    getPlaceTotals: vi.fn(async () => ({ localities: 3, parishes: 2 })),
    // The church's choices: Горки in parish 5, Кикерино in another parish.
    getPlaceOptions: vi.fn(async () => [
      {
        id: 2,
        name: { ru: 'Кикерино', fi: null },
        parishId: 7,
        parish: { ru: 'Волосово', fi: null },
        spellings: ['Кикерино'],
      },
      {
        id: 1,
        name: { ru: 'Горки', fi: 'Gorkka' },
        parishId: 5,
        parish: { ru: 'Губаницы', fi: 'Hevaa' },
        spellings: ['Горки', 'Горка'],
      },
    ]),
    getPlaceEdit: vi.fn(async (id: number) =>
      id === 1
        ? {
            id: 1,
            version: 3,
            kind: 'village',
            nameRu: 'Горки',
            nameFi: 'Gorkka',
            parishId: 5,
            latitude: 59.613487,
            longitude: 30.22519,
            coordinateStatus: 'approximate',
            note: null,
            spellings: ['Бедная Горка', 'Горки'],
            ...places.uses,
          }
        : null,
    ),
    // Like the server: a refusal throws its error; a save redirects to the
    // list with the search the form carried.
    savePlace: formAction(async (form: FormData) => {
      places.saved.push(form);
      if (places.failWith) throw places.failWith;
      const q = form.get('returnQ');
      throw redirect(
        typeof q === 'string' && q
          ? `/places/villages?q=${encodeURIComponent(q)}`
          : '/places/villages',
      );
    }, 'save-place'),
    deletePlace: formAction(async (form: FormData) => {
      places.deleted.push(form);
      const q = form.get('returnQ');
      throw redirect(
        typeof q === 'string' && q
          ? `/places/villages?q=${encodeURIComponent(q)}`
          : '/places/villages',
      );
    }, 'delete-place'),
  };
});

const renderAt = (url: string) => renderPage(url, { toasts: true });

const rows = (container: HTMLElement) => [...container.querySelectorAll('[data-row]')];
// Each row's name: the first bold text on the button that picks it.
const names = (container: HTMLElement) =>
  rows(container).map((row) => row.querySelector('[aria-pressed] .font-medium')?.textContent);
const field = (name: string) =>
  document.querySelector(`[name="${name}"]`) as HTMLInputElement | HTMLSelectElement;

afterEach(() => {
  cleanup();
  me.current = null;
  places.saved = [];
  places.failWith = null;
  places.deleted = [];
  places.uses = { records: 0, birthplaces: 0, churches: 0 };
  parishes.saved = [];
  parishes.deleted = [];
  parishes.deleteFailsWith = null;
  parishes.uses = { villages: 0, sources: 0 };
  gazetteer.existing = null;
});

describe('/places/villages', () => {
  test('lists the places by the names shown, with the type, parish and location that tell them apart; a row is picked', async () => {
    const { container } = renderAt('/places/villages');
    // English leads with the Finnish name, where there is one, and sorts by it.
    await waitFor(() => expect(names(container)).toEqual(['Gorkka', 'Ёлкино', 'Мыза Кикерино']));
    const [gorki, , kikerino] = rows(container);
    // The other name, and the parish by its Finnish name. A village says
    // nothing of its type, and neither records nor spellings are shown.
    expect(gorki.textContent).toMatch(/^Gorkka\s*Горки\s*Hevaa$/);
    // A manor says so; one the map can't show is marked.
    expect(kikerino.textContent).toMatch(/^Мыза Кикерино\s*Manor\s*Not located$/);

    const pick = within(gorki as HTMLElement).getAllByRole('button')[0];
    const { artifact } = await captureArtifact(
      async () => {
        fireEvent.click(pick);
        await waitFor(() => expect(pick).toHaveAttribute('aria-pressed', 'true'));
        flush();
      },
      { scenario: 'villages-pick' },
    );
    expect(artifact).toHaveNoDiagnostics();
  });

  test('in Russian, only the Russian name is shown', async () => {
    document.cookie = 'PARAGLIDE_LOCALE=ru; path=/';
    try {
      const { container } = renderAt('/places/villages');
      await waitFor(() => expect(names(container)).toHaveLength(3));
      await waitFor(() => expect(names(container)).toEqual(['Горки', 'Ёлкино', 'Мыза Кикерино']));
      expect(rows(container)[0].textContent).toMatch(/^Горки\s*Губаницы$/);
      expect(container).not.toHaveTextContent('Gorkka');
    } finally {
      document.cookie = 'PARAGLIDE_LOCALE=; path=/; max-age=0';
    }
  });

  test('searches names and spellings, ё as е, without diagnostics', async () => {
    const { container } = renderAt('/places/villages');
    await waitFor(() => expect(names(container)).toHaveLength(3));
    // The whole list: nothing to say.
    expect(screen.queryByText(/ of 3$/)).toBeNull();
    const input = screen.getByRole('searchbox', { name: 'Search localities' });

    const { artifact } = await captureArtifact(
      async () => {
        fireEvent.input(input, { target: { value: 'елк' } });
        await waitFor(() => expect(names(container)).toEqual(['Ёлкино']));
        flush();
      },
      { scenario: 'villages-search' },
    );
    expect(artifact).toHaveNoDiagnostics();
    expect(window.location.search).toBe(`?q=${encodeURIComponent('елк')}`);
    // Narrowed: how many of all, said to screen readers.
    expect(screen.getByText('1 of 3')).toHaveClass('sr-only');

    // Found by a spelling, not by a name: the spelling says why.
    expect(rows(container)[0]).not.toHaveTextContent('Also written');
    fireEvent.input(input, { target: { value: 'бедная' } });
    await waitFor(() => expect(names(container)).toEqual(['Gorkka']));
    expect(rows(container)[0]).toHaveTextContent('Also written “Бедная Горка”');
  });

  test('says when nothing matches', async () => {
    renderAt('/places/villages?q=zzz');
    expect(await screen.findByText('No localities match “zzz”.')).toBeInTheDocument();
  });

  test('only admins can add or edit, and see the unlinked spellings', async () => {
    const { container } = renderAt('/places/villages');
    await waitFor(() => expect(names(container)).toHaveLength(3));
    expect(screen.queryByRole('link', { name: 'Add locality' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Actions' })).toBeNull();
    expect(screen.queryByText('Not linked to a locality')).toBeNull();
    cleanup();

    me.current = { isAdmin: true };
    renderAt(`/places/villages?q=${encodeURIComponent('горк')}`);
    expect(await screen.findByRole('link', { name: 'Add locality' })).toHaveAttribute(
      'href',
      `/places/villages/new?q=${encodeURIComponent('горк')}`,
    );
    expect(screen.getByText('Not linked to a locality')).toBeInTheDocument();
    expect(screen.getByText('Серебетта')).toBeInTheDocument();
    expect(await editItem('Edit locality')).toHaveAttribute(
      'href',
      `/places/villages/1/edit?q=${encodeURIComponent('горк')}`,
    );
  });
});

// Opens a row's menu (a dropdown, in a portal) and hands it over. A mouse
// opens it on pointerdown, which jsdom (with no PointerEvent) sends as a
// mouse event.
async function openRowMenu(row: HTMLElement) {
  const trigger = within(row).getByRole('button', { name: 'Actions' });
  fireEvent(trigger, new MouseEvent('pointerdown', { bubbles: true, cancelable: true, button: 0 }));
  // This row's: another's may still be closing.
  return waitFor(() => {
    const menu = document.querySelector(`[role=menu][aria-labelledby="${trigger.id}"]`);
    expect(menu).not.toBeNull();
    return menu as HTMLElement;
  });
}
// The Edit item (a link) of the first row's menu, once the list has rows.
async function editItem(name: string) {
  const [trigger] = await screen.findAllByRole('button', { name: 'Actions' });
  const menu = await openRowMenu(trigger.closest('[data-row]') as HTMLElement);
  return within(menu).getByRole('menuitem', { name });
}
// Follows a menu's link as a mouse does: the item is picked as the button
// lets go (the menu closes), then the click follows it.
const follow = (item: HTMLElement) => {
  fireEvent(item, new MouseEvent('pointerup', { bubbles: true, cancelable: true, button: 0 }));
  fireEvent.click(item);
};
// Picks a menu's item, as the mouse's button let go over it does.
const pickMenuItem = (menu: HTMLElement, name: string) =>
  fireEvent(
    within(menu).getByRole('menuitem', { name }),
    new MouseEvent('pointerup', { bubbles: true, cancelable: true, button: 0 }),
  );

describe("a list row's menu", () => {
  test('admins edit or delete a locality from its row; the delete returns to the list as it was', async () => {
    me.current = { isAdmin: true };
    const { container } = renderAt(`/places/villages?q=${encodeURIComponent('горк')}`);
    await waitFor(() => expect(names(container)).toEqual(['Gorkka']));
    const row = rows(container)[0] as HTMLElement;
    const menu = await openRowMenu(row);
    expect(within(menu).getByRole('menuitem', { name: 'Edit locality' })).toHaveAttribute(
      'href',
      `/places/villages/1/edit?q=${encodeURIComponent('горк')}`,
    );

    pickMenuItem(menu, 'Delete locality');
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete locality' }));
    await waitFor(() => expect(places.deleted).toHaveLength(1));
    const [deleted] = places.deleted;
    expect(deleted.get('id')).toBe('1');
    // The version the list loaded it at, so a changed one is refused.
    expect(deleted.get('version')).toBe('3');
    expect(deleted.get('confirm')).toBe('on');
    expect(deleted.get('returnQ')).toBe('горк');
    // The status region is there from the start: wait for the toast in it.
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('Locality Gorkka deleted.'),
    );
  });

  test('a parish still in use says so in its confirmation, which then only cancels', async () => {
    me.current = { isAdmin: true };
    const { container } = renderAt('/places/parishes');
    await waitFor(() => expect(names(container)).toEqual(['Hevaa', 'Курляндия']));
    const [gubanitsy, kurlandia] = rows(container) as HTMLElement[];

    pickMenuItem(await openRowMenu(gubanitsy), 'Delete parish');
    const dialog = await screen.findByRole('dialog');
    await waitFor(() =>
      expect(within(dialog).getByRole('alert')).toHaveTextContent('1 locality and 1 source'),
    );
    expect(within(dialog).queryByRole('button', { name: 'Delete parish' })).toBeNull();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    // The list's one dialog, for another row: this one can go.
    pickMenuItem(await openRowMenu(kurlandia), 'Delete parish');
    const again = await screen.findByRole('dialog');
    expect(within(again).queryByRole('alert')).toBeNull();
    fireEvent.click(within(again).getByRole('button', { name: 'Delete parish' }));
    await waitFor(() => expect(parishes.deleted).toHaveLength(1));
    expect(parishes.deleted[0].get('id')).toBe('6');
    expect(parishes.deleted[0].get('version')).toBe('4');
  });

  test('readers get no menu', async () => {
    const { container } = renderAt('/places/villages');
    await waitFor(() => expect(names(container)).toHaveLength(3));
    expect(screen.queryByRole('button', { name: 'Actions' })).toBeNull();
  });
});

describe('editing a village', () => {
  async function openGorki() {
    me.current = { isAdmin: true };
    renderAt(`/places/villages?q=${encodeURIComponent('горк')}`);
    follow(await editItem('Edit locality'));
    await screen.findByRole('combobox', { name: 'Find the locality' });
    await waitFor(() => expect(field('nameRu')).toHaveValue('Горки'));
    return document.querySelector('main form') as HTMLFormElement;
  }

  test('opens with the place as stored', async () => {
    await openGorki();
    expect(field('nameFi')).toHaveValue('Gorkka');
    // Its parish shows by name, linked.
    expect(field('parishText')).toHaveValue('Hevaa'); // English shows the Finnish name
    expect(field('parishId')).toHaveValue('5');
    expect(field('coordinates')).toHaveValue('59.613487, 30.22519');
    expect(field('coordinateStatus')).toHaveValue('approximate');
    expect(field('spellings')).toHaveValue('Бедная Горка\nГорки');
    // The parish church stands here, the parish says.
    expect(screen.getByRole('checkbox', { name: 'The parish church stands here' })).toBeChecked();
  });

  test('the spellings are chips: added tidied and once, removed one by one, a typed one kept', async () => {
    const form = await openGorki();
    const spelling = screen.getByRole('textbox', { name: 'New spelling' });
    const add = screen.getByRole('button', { name: 'Add' });
    const chips = () =>
      [...form.querySelectorAll('ul [data-slot=badge]')].map((chip) => chip.textContent?.trim());
    expect(chips()).toEqual(['Бедная Горка', 'Горки']);

    const { artifact } = await captureArtifact(
      async () => {
        // Its spaces collapsed, by Enter, which doesn't submit.
        fireEvent.input(spelling, { target: { value: '  Горка   Бедная ' } });
        fireEvent.keyDown(spelling, { key: 'Enter' });
        await waitFor(() => expect(chips()).toEqual(['Бедная Горка', 'Горки', 'Горка Бедная']));
        expect(spelling).toHaveValue('');
        flush();
      },
      { scenario: 'spellings-add' },
    );
    expect(artifact).toHaveNoDiagnostics();
    expect(places.saved).toHaveLength(0);

    // One already there (case and ё folded) isn't added again: the field says so.
    fireEvent.input(spelling, { target: { value: 'ГОРКИ' } });
    fireEvent.click(add);
    expect(await screen.findByText('“Горки” is already there.')).toBeInTheDocument();
    expect(chips()).toHaveLength(3);
    // Nothing to add from blanks.
    fireEvent.input(spelling, { target: { value: '   ' } });
    fireEvent.click(add);
    expect(chips()).toHaveLength(3);

    fireEvent.click(screen.getByRole('button', { name: 'Remove “Горки”' }));
    await waitFor(() => expect(chips()).toEqual(['Бедная Горка', 'Горка Бедная']));

    // Typed but not added: the save takes it along.
    fireEvent.input(spelling, { target: { value: 'Горкино' } });
    flush();
    fireEvent.submit(form);
    await waitFor(() => expect(places.saved).toHaveLength(1));
    expect(places.saved[0].get('spellings')).toBe('Бедная Горка\nГорка Бедная\nГоркино');
  });

  test('unticking the church box posts no church, so the save unsets it', async () => {
    const form = await openGorki();
    const church = screen.getByRole('checkbox', { name: 'The parish church stands here' });
    fireEvent.click(church);
    await waitFor(() => expect(church).not.toBeChecked());
    fireEvent.submit(form);
    await waitFor(() => expect(places.saved).toHaveLength(1));
    expect(places.saved[0].get('church')).toBeNull();
  });

  test('saves with the version it was loaded at, then returns to the list', async () => {
    const form = await openGorki();
    const spelling = screen.getByRole('textbox', { name: 'New spelling' });
    fireEvent.input(spelling, { target: { value: 'Горкка' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    flush();
    fireEvent.submit(form);

    await waitFor(() => expect(window.location.pathname).toBe('/places/villages'));
    expect(window.location.search).toBe(`?q=${encodeURIComponent('горк')}`);
    const [saved] = places.saved;
    expect(saved.get('id')).toBe('1');
    expect(saved.get('version')).toBe('3');
    expect(saved.get('spellings')).toBe('Бедная Горка\nГорки\nГоркка');
    // The list it lands on says so (English shows the Finnish name).
    expect(await screen.findByRole('status')).toHaveTextContent('Locality Gorkka saved.');
  });

  test('a refused save stays, says why and marks the fields', async () => {
    places.failWith = {
      message: 'Check the marked fields.',
      fields: { nameFi: '', coordinates: 'Not on Earth.' },
    };
    const form = await openGorki();
    fireEvent.submit(form);

    expect(await screen.findByRole('alert')).toHaveTextContent('Check the marked fields.');
    expect(window.location.pathname).toBe('/places/villages/1/edit');
    // No toast.
    expect(screen.queryByRole('status')).toBeNull();
    expect(field('nameFi')).toHaveAttribute('aria-invalid', 'true');
    expect(field('nameRu')).not.toHaveAttribute('aria-invalid');
    // The coordinates have no field to mark: their reason shows under the map.
    expect(screen.getByText('Not on Earth.')).toBeInTheDocument();
  });

  test('a locality that records and birthplaces link to says so and cannot be deleted', async () => {
    places.uses = { records: 331, birthplaces: 2, churches: 1 };
    await openGorki();
    expect(
      screen.getByText(
        'Still linked to this locality: 331 records, 2 birthplaces, and the church of 1 parish. Link them to another locality before deleting it.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete locality' })).toBeDisabled();
  });

  test('deleting a locality returns to the list as it was, with a toast', async () => {
    await openGorki();
    fireEvent.click(screen.getByRole('button', { name: 'Delete locality' }));
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete locality' }),
    );

    await waitFor(() => expect(window.location.pathname).toBe('/places/villages'));
    expect(window.location.search).toBe(`?q=${encodeURIComponent('горк')}`);
    const [deleted] = places.deleted;
    expect(deleted.get('id')).toBe('1');
    expect(deleted.get('version')).toBe('3');
    expect(deleted.get('confirm')).toBe('on');
    expect(deleted.get('returnQ')).toBe('горк');
    // English shows the Finnish name.
    expect(await screen.findByRole('status')).toHaveTextContent('Locality Gorkka deleted.');
  });

  test('a new locality has nothing to delete', async () => {
    me.current = { isAdmin: true };
    renderAt('/places/villages/new');
    await screen.findByRole('combobox', { name: 'Find the locality' });
    await waitFor(() => expect(field('nameRu')).toBeInTheDocument());
    expect(screen.queryByRole('button', { name: 'Delete locality' })).toBeNull();
  });

  test('a new village starts empty and sends no id', async () => {
    me.current = { isAdmin: true };
    renderAt('/places/villages');
    fireEvent.click(await screen.findByRole('link', { name: 'Add locality' }));
    await screen.findByRole('combobox', { name: 'Find the locality' });
    await waitFor(() => expect(field('nameRu')).toHaveValue(''));
    expect(field('kind')).toHaveValue('village');
    // Spellings come with records: nothing to edit on a new locality.
    expect(field('spellings')).toBeNull();
    fireEvent.input(field('nameRu'), { target: { value: 'Серебетта' } });
    fireEvent.submit(document.querySelector('main form') as HTMLFormElement);

    await waitFor(() => expect(window.location.pathname).toBe('/places/villages'));
    expect(places.saved[0].get('id')).toBe('');
    expect(places.saved[0].get('nameRu')).toBe('Серебетта');
    // No Finnish name, so English shows the Russian one.
    expect(await screen.findByRole('status')).toHaveTextContent('Locality Серебетта added.');
  });

  test('a required field is marked with an asterisk, hidden from screen readers', async () => {
    me.current = { isAdmin: true };
    renderAt('/places/villages/new');
    await waitFor(() => expect(field('nameRu')).toBeInTheDocument());
    const mark = (name: string) =>
      field(name)
        .closest('[data-slot=field]')!
        .querySelector('[data-slot=field-label] [aria-hidden="true"]');
    expect(mark('nameRu')).toHaveTextContent('*');
    expect(mark('nameFi')).toBeNull();
    // Its name stays the label's words, without the asterisk.
    expect(field('nameRu')).toHaveAccessibleName('Name in Russian');
  });

  test('a settlement picked in the search fills the names, type, coordinates and parish', async () => {
    me.current = { isAdmin: true };
    renderAt('/places/villages/new');
    await waitFor(() => expect(field('nameRu')).toHaveValue(''));
    const search = screen.getByRole('combobox', { name: 'Find the locality' });
    fireEvent.input(search, { target: { value: 'kupa' } });
    const option = await screen.findByRole('option', { name: /Губаницы/ });
    expect(option).toHaveTextContent('Kupanitsa');
    expect(option).toHaveTextContent('Village · Hevaa (0.4 km)');
    fireEvent.click(within(option).getByText('Губаницы'));

    await waitFor(() => expect(field('nameRu')).toHaveValue('Губаницы'));
    expect(field('nameFi')).toHaveValue('Kupanitsa');
    expect(field('kind')).toHaveValue('village');
    expect(field('coordinates')).toHaveValue('59.4880048, 29.5348549');
    expect(field('coordinateStatus')).toHaveValue('approximate');
    expect(field('parishId')).toHaveValue('5');
    expect(field('parishText')).toHaveValue('Hevaa');
    expect(screen.queryByRole('listbox')).toBeNull();
    // The pick is posted like anything typed.
    fireEvent.submit(document.querySelector('main form') as HTMLFormElement);
    await waitFor(() => expect(places.saved).toHaveLength(1));
    expect(places.saved[0].get('nameFi')).toBe('Kupanitsa');
    expect(places.saved[0].get('coordinates')).toBe('59.4880048, 29.5348549');
    expect(places.saved[0].get('parishId')).toBe('5');
  });

  test('a settlement picked fills the fields the admin had changed by hand too', async () => {
    // The hit's kind is the loaded one (village): the signal's value hasn't
    // moved, only the select had, and the pick must still land on it.
    await openGorki();
    expect(field('kind')).toHaveValue('village');
    fireEvent.change(field('kind'), { target: { value: 'manor' } });
    fireEvent.input(field('nameRu'), { target: { value: 'Горкиии' } });
    const search = screen.getByRole('combobox', { name: 'Find the locality' });
    fireEvent.input(search, { target: { value: 'kupa' } });
    const option = await screen.findByRole('option', { name: /Губаницы/ });
    fireEvent.click(within(option).getByText('Губаницы'));
    await waitFor(() => expect(field('nameFi')).toHaveValue('Kupanitsa'));
    expect(field('nameRu')).toHaveValue('Губаницы');
    expect(field('kind')).toHaveValue('village');
  });

  test('removing the marker unsets the coordinates', async () => {
    await openGorki();
    expect(field('coordinates')).toHaveValue('59.613487, 30.22519');
    expect(screen.getByText('59.613487, 30.22519')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remove marker' }));
    await waitFor(() => expect(field('coordinates')).toHaveValue(''));
    expect(screen.getByText('Not located yet.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remove marker' })).not.toBeInTheDocument();
    fireEvent.submit(document.querySelector('main form') as HTMLFormElement);
    await waitFor(() => expect(places.saved).toHaveLength(1));
    expect(places.saved[0].get('coordinates')).toBe('');
    expect(places.saved[0].get('coordinateStatus')).toBe('unknown');
  });

  test('the position is approximate or verified, by its buttons', async () => {
    await openGorki();
    const approximate = screen.getByRole('button', { name: 'Approximate', pressed: true });
    const verified = screen.getByRole('button', { name: 'Verified', pressed: false });
    fireEvent.click(verified);
    await waitFor(() => expect(field('coordinateStatus')).toHaveValue('verified'));
    expect(verified).toHaveAttribute('aria-pressed', 'true');
    expect(approximate).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(approximate);
    await waitFor(() => expect(field('coordinateStatus')).toHaveValue('approximate'));
    fireEvent.click(verified);
    await waitFor(() => expect(field('coordinateStatus')).toHaveValue('verified'));
    fireEvent.submit(document.querySelector('main form') as HTMLFormElement);
    await waitFor(() => expect(places.saved).toHaveLength(1));
    expect(places.saved[0].get('coordinates')).toBe('59.613487, 30.22519');
    expect(places.saved[0].get('coordinateStatus')).toBe('verified');
  });
});

describe('/places/parishes', () => {
  test('in Russian, only the Russian name is shown', async () => {
    document.cookie = 'PARAGLIDE_LOCALE=ru; path=/';
    try {
      const { container } = renderAt('/places/parishes');
      await waitFor(() => expect(names(container)).toEqual(['Губаницы', 'Курляндия']));
      expect(container).not.toHaveTextContent('Hevaa');
      fireEvent.click(within(rows(container)[0] as HTMLElement).getAllByRole('button')[0]);
      expect(
        await screen.findByRole('link', { name: 'Показать 1 населённый пункт' }),
      ).toBeInTheDocument();
    } finally {
      document.cookie = 'PARAGLIDE_LOCALE=; path=/; max-age=0';
    }
  });

  test('lists the parishes; a row is picked, and its link opens their villages', async () => {
    const { container } = renderAt('/places/parishes');
    const tabs = await screen.findByRole('navigation', { name: 'Place type' });
    // Each tab says how many there are in all.
    await waitFor(() =>
      expect(screen.getByRole('link', { name: 'Parishes 2' })).toHaveAttribute(
        'aria-current',
        'page',
      ),
    );
    expect(within(tabs).getByRole('link', { name: 'Localities 3' })).not.toHaveAttribute(
      'aria-current',
    );
    expect(within(tabs).getAllByRole('link')).toHaveLength(2);
    await waitFor(() => expect(names(container)).toEqual(['Hevaa', 'Курляндия']));
    const [gubanitsy, kurlandia] = rows(container);
    expect(gubanitsy.textContent).toMatch(/^Hevaa\s*Губаницы/);
    // How many localities, and not its sources.
    expect(gubanitsy).toHaveTextContent('1 locality');
    expect(gubanitsy).not.toHaveTextContent('source');
    expect(kurlandia).toHaveTextContent('Не приход');
    // Nothing picked: no link to any parish's localities.
    expect(screen.queryByRole('link', { name: /^Show its/ })).toBeNull();

    // A parish without localities picked: still none.
    const pickKurlandia = within(kurlandia as HTMLElement).getAllByRole('button')[0];
    fireEvent.click(pickKurlandia);
    await waitFor(() => expect(pickKurlandia).toHaveAttribute('aria-pressed', 'true'));
    expect(screen.queryByRole('link', { name: /^Show its/ })).toBeNull();

    // One with them: the picked row alone links to them.
    const pick = within(gubanitsy as HTMLElement).getAllByRole('button')[0];
    fireEvent.click(pick);
    await waitFor(() => expect(pick).toHaveAttribute('aria-pressed', 'true'));
    expect(screen.getAllByRole('link', { name: /^Show its/ })).toHaveLength(1);

    fireEvent.click(
      within(gubanitsy as HTMLElement).getByRole('link', { name: 'Show its locality' }),
    );
    await waitFor(() => expect(window.location.search).toBe('?parish=5'));
    await waitFor(() => expect(names(container)).toEqual(['Gorkka']));
    // Narrowed to the parish: the rows don't repeat it.
    expect(rows(container)[0].textContent).toMatch(/^Gorkka\s*Горки$/);
    expect(screen.getByText('Parish: Hevaa')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Show all parishes' })).toHaveAttribute(
      'href',
      '/places/villages',
    );
    // The search form keeps the filter.
    expect(container.querySelector('input[type=hidden][name=parish]')).toHaveValue('5');
  });

  test('searches the parishes by either name, without diagnostics', async () => {
    const { container } = renderAt('/places/parishes');
    await waitFor(() => expect(names(container)).toEqual(['Hevaa', 'Курляндия']));
    const input = screen.getByRole('searchbox', { name: 'Search parishes' });

    const { artifact } = await captureArtifact(
      async () => {
        // By the Russian name, in any case.
        fireEvent.input(input, { target: { value: 'ГУБ' } });
        await waitFor(() => expect(names(container)).toEqual(['Hevaa']));
        flush();
      },
      { scenario: 'parishes-search' },
    );
    expect(artifact).toHaveNoDiagnostics();
    expect(window.location.search).toBe('?q=%D0%93%D0%A3%D0%91');
    expect(screen.getByText('1 of 2')).toHaveClass('sr-only');

    // By the Finnish name.
    fireEvent.input(input, { target: { value: 'hev' } });
    await waitFor(() => expect(names(container)).toEqual(['Hevaa']));
    fireEvent.input(input, { target: { value: 'zzz' } });
    expect(await screen.findByText('No parishes match “zzz”.')).toBeInTheDocument();
  });

  test('a parish the map has no cross for says so', async () => {
    // Губаницы has a locality located; Курляндия none.
    const { getPlaceMarkers } = await import('~/data/places');
    // Every call: the route's preload asks too.
    vi.mocked(getPlaceMarkers).mockResolvedValue([
      {
        id: 1,
        name: { ru: 'Горки', fi: 'Gorkka' },
        latitude: 59.6,
        longitude: 30.2,
        parishId: 5,
        parish: { ru: 'Губаницы', fi: 'Hevaa' },
        church: null,
      },
    ]);
    const { container } = renderAt('/places/parishes');
    await waitFor(() => expect(names(container)).toEqual(['Hevaa', 'Курляндия']));
    const [gubanitsy, kurlandia] = rows(container);
    try {
      await waitFor(() => expect(kurlandia).toHaveTextContent('Not on the map'));
      expect(gubanitsy).not.toHaveTextContent('Not on the map');
    } finally {
      vi.mocked(getPlaceMarkers).mockResolvedValue([]);
    }
  });

  test('only admins can add or edit', async () => {
    const { container } = renderAt('/places/parishes');
    await waitFor(() => expect(names(container)).toHaveLength(2));
    expect(screen.queryByRole('link', { name: 'Add parish' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Actions' })).toBeNull();
  });

  test('editing a parish saves with the version it was loaded at', async () => {
    me.current = { isAdmin: true };
    renderAt('/places/parishes');
    follow(await editItem('Edit parish'));
    await screen.findByRole('region', { name: 'Edit parish' });
    await waitFor(() => expect(field('nameFi')).toHaveValue('Hevaa'));
    // The church: its locality by name, linked to the one it names; the
    // localities to choose from show their parish.
    await waitFor(() => expect(field('churchPlaceId')).toHaveValue('1'));
    expect(field('churchText')).toHaveValue('Gorkka'); // English shows the Finnish name
    // Its church is its own locality: nothing to say.
    expect(screen.queryByRole('note')).toBeNull();
    fireEvent.input(field('note'), { target: { value: 'Губаницкий приход' } });
    fireEvent.input(field('churchText'), { target: { value: 'Кикерино' } });
    await waitFor(() => expect(field('churchPlaceId')).toHaveValue('2'));
    // A locality of another parish: the form says so, and offers to move it.
    expect(await screen.findByRole('note')).toHaveTextContent(
      'Кикерино belongs to the parish Волосово.',
    );
    expect(screen.getByRole('checkbox', { name: 'Move Кикерино into this parish' })).toBeChecked();
    fireEvent.submit(document.querySelector('main form') as HTMLFormElement);

    await waitFor(() => expect(window.location.pathname).toBe('/places/parishes'));
    const [saved] = parishes.saved;
    expect(saved.get('id')).toBe('5');
    expect(saved.get('version')).toBe('2');
    expect(saved.get('note')).toBe('Губаницкий приход');
    expect(saved.get('churchPlaceId')).toBe('2');
    expect(saved.get('churchMove')).toBe('on');
    // The list it lands on says so (English shows the Finnish name).
    expect(await screen.findByRole('status')).toHaveTextContent('Parish Hevaa saved.');
  });

  test('a new parish is confirmed with a toast, named as typed', async () => {
    me.current = { isAdmin: true };
    renderAt('/places/parishes/new');
    await screen.findByRole('region', { name: 'New parish' });
    await waitFor(() => expect(field('nameRu')).toBeInTheDocument());
    fireEvent.input(field('nameRu'), { target: { value: 'Тест' } });
    fireEvent.input(field('nameFi'), { target: { value: '  Testi ' } });
    fireEvent.submit(document.querySelector('main form') as HTMLFormElement);

    await waitFor(() => expect(window.location.pathname).toBe('/places/parishes'));
    expect(parishes.saved[0].get('id')).toBe('');
    // English shows the Finnish name.
    expect(await screen.findByRole('status')).toHaveTextContent('Parish Testi added.');
  });

  test('a church locality not known yet is added with the parish', async () => {
    me.current = { isAdmin: true };
    renderAt('/places/parishes/new');
    await waitFor(() => expect(field('churchText')).toBeInTheDocument());
    fireEvent.input(field('nameRu'), { target: { value: 'Тест' } });
    // A locality no spelling names: its fields appear, to add it by its names.
    fireEvent.input(field('churchText'), { target: { value: 'Тест' } });
    await waitFor(() => expect(field('churchNew.nameRu')).toHaveValue('Тест'));
    expect(field('churchPlaceId')).toHaveValue('');
    // As a locality's form adds a parish: no word of adding, the fields
    // named for the church.
    expect(screen.queryByText('Add as a new locality')).toBeNull();
    expect(screen.getByLabelText(/^Church locality name in Finnish/)).toBe(
      field('churchNew.nameFi'),
    );
    expect(screen.getByLabelText(/^Church locality type/)).toBe(field('churchNew.kind'));
    expect(screen.getByRole('combobox', { name: 'Church locality' })).toBe(field('churchText'));
    expect(field('churchCreate')).toHaveValue('on');
    expect(field('churchNew.nameFi')).toHaveValue('');
    expect(field('churchNew.kind')).toHaveValue('village');
    // No parish to choose: the locality goes in this parish.
    expect(field('churchNew.parishId')).toBeNull();
    fireEvent.submit(document.querySelector('main form') as HTMLFormElement);

    await waitFor(() => expect(window.location.pathname).toBe('/places/parishes'));
    const [saved] = parishes.saved;
    expect(saved.get('churchText')).toBe('Тест');
    expect(saved.get('churchPlaceId')).toBe('');
    expect(saved.get('churchCreate')).toBe('on');
    expect(saved.get('churchNew.nameRu')).toBe('Тест');
  });

  test('a settlement found in the search becomes a new church, placed where it stands', async () => {
    me.current = { isAdmin: true };
    renderAt('/places/parishes/new');
    await waitFor(() => expect(field('churchText')).toBeInTheDocument());
    const search = screen.getByRole('combobox', { name: 'Find the church locality' });
    fireEvent.input(search, { target: { value: 'kupa' } });
    const option = await screen.findByRole('option', { name: /Губаницы/ });
    fireEvent.click(within(option).getByText('Губаницы'));

    // No locality has its name: it is added as the church, with its names
    // and position; the parish, still unnamed, takes both names.
    await waitFor(() => expect(field('churchText')).toHaveValue('Губаницы'));
    expect(field('churchCreate')).toHaveValue('on');
    expect(field('churchNew.nameRu')).toHaveValue('Губаницы');
    expect(field('churchNew.nameFi')).toHaveValue('Kupanitsa');
    expect(field('churchNew.coordinates')).toHaveValue('59.4880048, 29.5348549');
    expect(field('churchNew.coordinateStatus')).toHaveValue('approximate');
    expect(field('nameRu')).toHaveValue('Губаницы');
    expect(field('nameFi')).toHaveValue('Kupanitsa');
    // The page's map places it: no dialog of its own.
    expect(screen.queryByRole('button', { name: 'Locate on map' })).toBeNull();
    expect(screen.getByText(/Click the map to place it/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Verified' }));
    await waitFor(() => expect(field('churchNew.coordinateStatus')).toHaveValue('verified'));

    fireEvent.submit(document.querySelector('main form') as HTMLFormElement);
    await waitFor(() => expect(window.location.pathname).toBe('/places/parishes'));
    const [saved] = parishes.saved;
    expect(saved.get('nameRu')).toBe('Губаницы');
    expect(saved.get('churchPlaceId')).toBe('');
    expect(saved.get('churchNew.nameFi')).toBe('Kupanitsa');
    expect(saved.get('churchNew.coordinates')).toBe('59.4880048, 29.5348549');
    expect(saved.get('churchNew.coordinateStatus')).toBe('verified');
  });

  test('a settlement found that is recorded already becomes the church as it is', async () => {
    me.current = { isAdmin: true };
    gazetteer.existing = { id: 1, name: { ru: 'Горки', fi: 'Gorkka' } };
    renderAt('/places/parishes/new');
    await waitFor(() => expect(field('churchText')).toBeInTheDocument());
    fireEvent.input(field('nameRu'), { target: { value: 'Тест' } });
    fireEvent.input(screen.getByRole('combobox', { name: 'Find the church locality' }), {
      target: { value: 'kupa' },
    });
    const option = await screen.findByRole('option', { name: /Губаницы/ });
    fireEvent.click(within(option).getByText('Губаницы'));

    // Linked, nothing added; the parish keeps the name typed.
    await waitFor(() => expect(field('churchPlaceId')).toHaveValue('1'));
    expect(field('churchText')).toHaveValue('Gorkka');
    expect(field('churchCreate')).toBeNull();
    expect(field('nameRu')).toHaveValue('Тест');
  });

  test('an existing parish lists what belongs to it, its localities linked', async () => {
    me.current = { isAdmin: true };
    parishes.uses = { villages: 160, sources: 4 };
    renderAt('/places/parishes/5/edit');
    const link = await screen.findByRole('link', { name: /160 localities/ });
    expect(link).toHaveAttribute('href', '/places/villages?parish=5');
    expect(screen.getByText('4 sources')).toBeInTheDocument();
  });

  test("a new church's name fields take only their own alphabet", async () => {
    me.current = { isAdmin: true };
    renderAt('/places/parishes/new');
    await waitFor(() => expect(field('churchText')).toBeInTheDocument());
    // Typed in Latin letters, the Finnish name: the Russian one is asked for, in Cyrillic.
    fireEvent.input(field('churchText'), { target: { value: 'Uusikylä' } });
    await waitFor(() => expect(field('churchNew.nameRu')).toBeInTheDocument());
    expect(field('churchNew.nameRu')).toHaveAttribute('pattern', CYRILLIC_NAME_PATTERN);
    expect(field('churchNew.nameFi')).toHaveAttribute('type', 'hidden');
    expect(
      field('churchNew.nameRu')
        .closest('[data-slot=field]')!
        .querySelector('[data-slot=field-error]'),
    ).toHaveTextContent('Russian names are written in Cyrillic letters.');
    // Typed in Cyrillic, the Russian one: the Finnish one is asked for, in Latin letters.
    fireEvent.input(field('churchText'), { target: { value: 'Новая' } });
    await waitFor(() => expect(field('churchNew.nameFi')).not.toHaveAttribute('type', 'hidden'));
    expect(field('churchNew.nameFi')).toHaveAttribute('pattern', LATIN_NAME_PATTERN);
    // The church as written is one line, as the server keeps it.
    expect(field('churchText')).toHaveAttribute('maxlength', '200');
  });

  test('a church locality not on the map says so', async () => {
    me.current = { isAdmin: true };
    // None of the localities here has coordinates (getPlaceMarkers lists none).
    renderAt('/places/parishes/5/edit');
    await waitFor(() => expect(field('churchText')).toHaveValue('Gorkka'));
    expect(await screen.findByText('Gorkka has no position on the map yet.')).toBeInTheDocument();
    // Typed away from it, nothing is linked: nothing to say.
    fireEvent.input(field('churchText'), { target: { value: 'Ки' } });
    await waitFor(() => expect(screen.queryByText(/has no position/)).toBeNull());
  });

  test('leaving with unsaved changes asks first; untouched, it leaves', async () => {
    me.current = { isAdmin: true };
    renderAt('/places/parishes/5/edit');
    await waitFor(() => expect(field('nameRu')).toHaveValue('Губаницы'));
    const crumb = () => screen.getByRole('link', { name: 'Parishes' });

    // A change: the dialog stops the way out; Stay keeps the page as typed.
    fireEvent.input(field('note'), { target: { value: 'Не сохранено' } });
    fireEvent.click(crumb());
    const dialog = await screen.findByRole('dialog', { name: 'Unsaved changes' });
    expect(window.location.pathname).toBe('/places/parishes/5/edit');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Stay' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(field('note')).toHaveValue('Не сохранено');

    // Undone, it is no change: the link leaves.
    fireEvent.input(field('note'), { target: { value: '' } });
    fireEvent.click(crumb());
    await waitFor(() => expect(window.location.pathname).toBe('/places/parishes'));
  });

  test('leaving without saving goes on, once chosen', async () => {
    me.current = { isAdmin: true };
    renderAt('/places/parishes/5/edit');
    await waitFor(() => expect(field('nameRu')).toHaveValue('Губаницы'));
    fireEvent.input(field('nameFi'), { target: { value: 'Kupanitsa' } });
    fireEvent.click(screen.getByRole('link', { name: 'Parishes' }));
    const dialog = await screen.findByRole('dialog', { name: 'Unsaved changes' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Leave without saving' }));
    await waitFor(() => expect(window.location.pathname).toBe('/places/parishes'));
  });

  test('a save leaves without asking', async () => {
    me.current = { isAdmin: true };
    renderAt('/places/parishes/5/edit');
    await waitFor(() => expect(field('nameRu')).toHaveValue('Губаницы'));
    fireEvent.input(field('note'), { target: { value: 'Сохранено' } });
    fireEvent.submit(document.querySelector('main form') as HTMLFormElement);
    await waitFor(() => expect(window.location.pathname).toBe('/places/parishes'));
    expect(parishes.saved).toHaveLength(1);
  });

  test('deleting a parish posts its id and version once confirmed', async () => {
    me.current = { isAdmin: true };
    renderAt('/places/parishes/5/edit');
    fireEvent.click(await screen.findByRole('button', { name: 'Delete parish' }));
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete parish' }),
    );

    await waitFor(() => expect(window.location.pathname).toBe('/places/parishes'));
    const [deleted] = parishes.deleted;
    expect(deleted.get('id')).toBe('5');
    expect(deleted.get('version')).toBe('2');
    expect(deleted.get('confirm')).toBe('on');
    // The list it lands on says so (English shows the Finnish name).
    expect(await screen.findByRole('status')).toHaveTextContent('Parish Hevaa deleted.');
  });

  test('a refused delete says why and stays on the page', async () => {
    me.current = { isAdmin: true };
    parishes.deleteFailsWith = { message: 'The parish still has villages (1) or sources (1).' };
    renderAt('/places/parishes/5/edit');
    fireEvent.click(await screen.findByRole('button', { name: 'Delete parish' }));
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete parish' }),
    );

    expect(await screen.findByRole('alert')).toHaveTextContent('villages (1) or sources (1)');
    expect(window.location.pathname).toBe('/places/parishes/5/edit');
    // No toast.
    expect(screen.queryByRole('status')).toBeNull();
  });

  test('a parish that villages and sources belong to says so and cannot be deleted', async () => {
    me.current = { isAdmin: true };
    parishes.uses = { villages: 3, sources: 1 };
    renderAt('/places/parishes/5/edit');
    const button = await screen.findByRole('button', { name: 'Delete parish' });

    expect(
      screen.getByText(
        'Still in this parish: 3 localities and 1 source. Move them to another parish before deleting it.',
      ),
    ).toBeInTheDocument();
    expect(button).toBeDisabled();
  });

  test('the warning names only what belongs to the parish', async () => {
    me.current = { isAdmin: true };
    parishes.uses = { villages: 1, sources: 0 };
    renderAt('/places/parishes/5/edit');
    await screen.findByRole('button', { name: 'Delete parish' });

    expect(screen.getByText(/^Still in this parish: 1 locality\./)).toBeInTheDocument();
  });

  test('a new parish has nothing to delete', async () => {
    me.current = { isAdmin: true };
    renderAt('/places/parishes/new');
    await screen.findByRole('region', { name: 'New parish' });
    await waitFor(() => expect(field('nameRu')).toBeInTheDocument());
    expect(screen.queryByRole('button', { name: 'Delete parish' })).toBeNull();
  });

  test('a new village from a filtered list starts in that parish', async () => {
    me.current = { isAdmin: true };
    renderAt('/places/villages?parish=5');
    fireEvent.click(await screen.findByRole('link', { name: 'Add locality' }));
    await screen.findByRole('combobox', { name: 'Find the locality' });
    await waitFor(() => expect(field('parishId')).toHaveValue('5'));
    expect(field('parishText')).toHaveValue('Hevaa'); // English shows the Finnish name
    expect(field('returnParish')).toHaveValue('5');
  });

  test('the parish is typed by name; one not known yet is added with the locality', async () => {
    me.current = { isAdmin: true };
    renderAt('/places/villages/new');
    await waitFor(() => expect(field('parishText')).toBeTruthy());
    expect(field('parishId')).toHaveValue('');
    fireEvent.input(field('nameRu'), { target: { value: 'Серебетта' } });
    // Either name links the parish.
    fireEvent.input(field('parishText'), { target: { value: 'Hevaa' } });
    await waitFor(() => expect(field('parishId')).toHaveValue('5'));
    // Its church stands elsewhere (English shows the Finnish name).
    const church = screen.getByRole('checkbox', { name: 'The parish church stands here' });
    expect(church).not.toBeChecked();
    expect(screen.getByText('The parish church stands in Gorkka')).toBeInTheDocument();
    // A parish no name matches: its fields appear, to add it without a
    // church (the locality being added may well be it).
    fireEvent.input(field('parishText'), { target: { value: 'Туутари' } });
    await waitFor(() => expect(field('parishId')).toHaveValue(''));
    // Nothing says a parish is being added: its other name is just asked for.
    expect(screen.queryByText('Add as a new parish')).toBeNull();
    expect(field('parishNew.nameRu')).toHaveValue('Туутари');
    fireEvent.input(field('parishNew.nameFi'), { target: { value: 'Tuutari' } });
    expect(
      screen.queryByRole('checkbox', { name: 'Also add a locality of this name, as its church' }),
    ).toBeNull();
    fireEvent.submit(document.querySelector('main form') as HTMLFormElement);

    await waitFor(() => expect(window.location.pathname).toBe('/places/villages'));
    const [saved] = places.saved;
    expect(saved.get('nameRu')).toBe('Серебетта');
    expect(saved.get('parishText')).toBe('Туутари');
    expect(saved.get('parishId')).toBe('');
    expect(saved.get('parishCreate')).toBe('on');
    expect(saved.get('parishNew.nameRu')).toBe('Туутари');
    expect(saved.get('parishNew.nameFi')).toBe('Tuutari');
    expect(saved.get('parishNew.church')).toBeNull();
    // Not named after the locality: the church is not here unless said so.
    expect(saved.get('church')).toBeNull();
  });

  test('a new parish named after the locality starts with its church here', async () => {
    me.current = { isAdmin: true };
    renderAt('/places/villages/new');
    await waitFor(() => expect(field('parishText')).toBeTruthy());
    fireEvent.input(field('nameRu'), { target: { value: 'Туутари' } });
    fireEvent.input(field('parishText'), { target: { value: 'Туутари' } });
    const church = await screen.findByRole('checkbox', { name: 'The parish church stands here' });
    await waitFor(() => expect(church).toBeChecked());
    fireEvent.submit(document.querySelector('main form') as HTMLFormElement);
    await waitFor(() => expect(places.saved).toHaveLength(1));
    expect(places.saved[0].get('parishCreate')).toBe('on');
    expect(places.saved[0].get('church')).toBe('on');
  });

  test('a parish typed in Latin letters is the Finnish name; the Russian one is asked for', async () => {
    me.current = { isAdmin: true };
    renderAt('/places/villages/new');
    await waitFor(() => expect(field('parishText')).toBeTruthy());
    fireEvent.input(field('parishText'), { target: { value: 'Tuutari' } });
    await waitFor(() => expect(field('parishNew.nameFi')).toHaveValue('Tuutari'));
    expect(field('parishNew.nameFi')).toHaveAttribute('type', 'hidden');
    expect(field('parishNew.nameRu')).not.toHaveAttribute('type', 'hidden');
    expect(field('parishNew.nameRu')).toHaveValue('');
    expect(field('parishNew.nameRu')).toBeRequired();
  });
});

describe('reactivity', () => {
  // Each scenario is one click. Besides Solid's diagnostics, it checks that
  // the click shows at once: the list dims while the next page loads,
  // instead of the old page sitting there unchanged (a "silent hold").
  async function capture(scenario: string, click: () => Promise<void>) {
    const { artifact } = await captureArtifact(
      async () => {
        await click();
        flush();
      },
      { scenario },
    );
    expect(artifact).toHaveNoDiagnostics();
    expectNoSilentHolds(artifact);
  }

  test("following a picked parish's link to its localities", async () => {
    const { container } = renderAt('/places/parishes');
    await waitFor(() => expect(names(container)).toHaveLength(2));
    fireEvent.click(within(rows(container)[0] as HTMLElement).getAllByRole('button')[0]);
    const link = await screen.findByRole('link', { name: 'Show its locality' });
    await capture('parish-to-villages', async () => {
      fireEvent.click(link);
      await waitFor(() => expect(names(container)).toEqual(['Gorkka']));
    });
  });

  test('switching tabs', async () => {
    const { container } = renderAt('/places/villages');
    await waitFor(() => expect(names(container)).toHaveLength(3));
    await capture('places-tabs', async () => {
      fireEvent.click(screen.getByRole('link', { name: 'Parishes 2' }));
      await waitFor(() => expect(names(container)).toEqual(['Hevaa', 'Курляндия']));
    });
  });

  test('opening the edit pages', async () => {
    me.current = { isAdmin: true };
    // A first visit loads each page's code behind the spinner (in the app
    // the server renders a direct visit); the captures are the clicks.
    renderAt('/places/villages/1/edit');
    await waitFor(() => expect(field('nameRu')).toHaveValue('Горки'));
    cleanup();
    renderAt('/places/parishes/5/edit');
    await waitFor(() => expect(field('nameFi')).toHaveValue('Hevaa'));
    cleanup();

    const { container } = renderAt('/places/villages');
    await waitFor(() => expect(names(container)).toHaveLength(3));
    const editVillage = await editItem('Edit locality');
    await capture('village-edit-open', async () => {
      follow(editVillage);
      await waitFor(() => expect(field('spellings')).toHaveValue('Бедная Горка\nГорки'));
    });
    cleanup();

    renderAt('/places/parishes');
    const editParish = await editItem('Edit parish');
    await capture('parish-edit-open', async () => {
      follow(editParish);
      await waitFor(() => expect(field('nameFi')).toHaveValue('Hevaa'));
    });
  });

  test('a refused save', async () => {
    me.current = { isAdmin: true };
    places.failWith = { message: 'Check the marked fields.', fields: { coordinates: '' } };
    renderAt('/places/villages/1/edit');
    await waitFor(() => expect(field('nameRu')).toHaveValue('Горки'));
    await capture('village-save-refused', async () => {
      fireEvent.submit(document.querySelector('main form') as HTMLFormElement);
      await screen.findByRole('alert');
    });
  });

  test('a refused delete', async () => {
    me.current = { isAdmin: true };
    parishes.deleteFailsWith = { message: 'The parish still has villages (1) or sources (1).' };
    renderAt('/places/parishes/5/edit');
    fireEvent.click(await screen.findByRole('button', { name: 'Delete parish' }));
    const confirm = within(await screen.findByRole('dialog')).getByRole('button', {
      name: 'Delete parish',
    });
    await capture('parish-delete-refused', async () => {
      fireEvent.click(confirm);
      await screen.findByRole('alert');
    });
  });

  test('a delete', async () => {
    me.current = { isAdmin: true };
    renderAt('/places/parishes/5/edit');
    fireEvent.click(await screen.findByRole('button', { name: 'Delete parish' }));
    const confirm = within(await screen.findByRole('dialog')).getByRole('button', {
      name: 'Delete parish',
    });
    await capture('parish-delete', async () => {
      fireEvent.click(confirm);
      await waitFor(() => expect(window.location.pathname).toBe('/places/parishes'));
      await screen.findAllByRole('button', { name: 'Actions' });
    });
  });
});
