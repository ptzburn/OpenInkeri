import { flush } from 'solid-js';
import { captureArtifact } from '~/testing/capture';
import '@solidjs/diagnostics/vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@solidjs/testing-library';
import { findAlert, findToasts } from '~/testing/queries';
import { afterEach, describe, expect, test, vi } from 'vite-plus/test';

import type { FormError } from '~/lib/form-error';
import { renderAt as renderPage } from '~/testing/render';

// The sources pages through the real router, with their server functions
// answering from two made-up sources: a baptism register with records and
// an empty taxpayer list.
const { me, sources } = vi.hoisted(() => {
  const me: { current: { isAdmin: boolean } | null } = { current: null };
  const sources = {
    saved: [] as FormData[],
    deleted: [] as FormData[],
    removed: [] as FormData[],
    numbered: [] as FormData[],
    failWith: null as null | FormError,
    list: () => [
      {
        id: 1,
        version: 2,
        title: 'Губаницы: список рожденных и крещенных',
        kind: 'baptisms' as const,
        parishId: 5,
        parish: { ru: 'Губаницы', fi: 'Hevaa' },
        yearFrom: 1892,
        yearTo: 1919,
        language: 'ru',
        archiveReference: 'ЦГИА СПб, ф. 19, оп. 1',
        note: null,
        records: 6630,
        // A cover and two numbered pages, the first of them transcribed.
        pages: 3,
        numbered: 2,
        transcribed: 1,
        cover: '0'.padStart(32, 'a'),
      },
      {
        id: 5,
        version: 1,
        title: 'Туутари и Хиетамяки: налогоплательщики 1696',
        kind: 'taxpayers' as const,
        parishId: null,
        parish: null,
        yearFrom: 1696,
        yearTo: 1696,
        language: 'sv',
        archiveReference: null,
        note: null,
        records: 0,
        pages: 0,
        numbered: 0,
        transcribed: 0,
        cover: null,
      },
    ],
  };
  return { me, sources };
});

vi.mock('~/data/session', () => ({
  getCurrentUser: vi.fn(async () => me.current),
  requireAdmin: vi.fn(async () => !!me.current?.isAdmin),
}));
// A router query, as the real one is, so a preload's answer is cached.
vi.mock('~/data/parishes', async () => {
  const { query } = await import('@solidjs/router');
  return {
    getParishOptions: query(
      async () => [
        {
          id: 5,
          name: { ru: 'Губаницы', fi: 'Hevaa' },
          spellings: ['Губаницы', 'Hevaa'],
          church: null,
        },
      ],
      'parish-options',
    ),
  };
});
// A PDF's pages, without pdf.js: jsdom has no canvas to draw them on. A
// test gives openPdf the pages a PDF has, or makes it refuse one.
const { pdfs } = vi.hoisted(() => ({
  pdfs: {
    open: (_file: File): Promise<unknown> => Promise.reject(new Error('no PDFs in this test')),
  },
}));
vi.mock('~/components/pdf-pages', async (original) => ({
  ...(await original<typeof import('~/components/pdf-pages')>()),
  openPdf: (file: File) => pdfs.open(file),
}));
// The copies a browser makes of a page (./page-copies.ts): jsdom can't
// decode or draw images, so a test says whether this "browser" makes them
// (`made`), or sends the original as one that can't would.
const { browser } = vi.hoisted(() => ({ browser: { made: false } }));
vi.mock('~/components/page-copies', () => {
  const copies = (name: string) => ({
    page: new Blob([`${name}: page`], { type: 'image/webp' }),
    thumb: new Blob([`${name}: thumb`], { type: 'image/webp' }),
  });
  return {
    photoBody: async (file: File) =>
      browser.made ? { copies: copies(file.name) } : { original: file },
    canvasBody: async () => ({ copies: copies('drawn page') }),
  };
});
// A source with its pages, as a router query, so an upload can revalidate it.
const { sourcePages } = vi.hoisted(() => ({
  sourcePages: { reads: 0 },
}));
vi.mock('~/data/sources', async () => {
  const { formAction, query } = await import('@solidjs/router');
  const { redirect } = await import('@solidjs/web');
  return {
    getSources: vi.fn(async () => sources.list()),
    getSourcePages: query(async (id: number) => {
      sourcePages.reads++;
      const row = sources.list().find((s) => s.id === id);
      return row
        ? {
            id: row.id,
            version: row.version,
            title: row.title,
            kind: row.kind,
            parishId: row.parishId,
            parish: row.parish,
            yearFrom: row.yearFrom,
            yearTo: row.yearTo,
            language: row.language,
            archiveReference: row.archiveReference,
            note: row.note,
            records: row.records,
            unmarked: row.records ? 1 : 0,
            // The register's cover (unnumbered), then two numbered pages,
            // the first with two records (see getPageRecords below).
            pages: Array.from({ length: row.pages }, (_, i) => ({
              id: 100 + i,
              position: i + 1,
              label: i === 0 ? null : `${i}об`,
              key: `${i}`.padStart(32, 'a'),
              width: 2500,
              height: 1900,
              records: i === 1 ? 2 : 0,
            })),
          }
        : null;
    }, 'source-pages'),
    // Like the server: a new source opens on its page (here the empty
    // list's, 5), an edit stays where it was made.
    saveSource: formAction(async (form: FormData) => {
      if (sources.failWith) throw sources.failWith;
      sources.saved.push(form);
      if (!form.get('id')) throw redirect('/sources/5');
    }, 'save-source'),
    deleteSource: formAction(async (form: FormData) => {
      sources.deleted.push(form);
      throw redirect('/sources');
    }, 'delete-source'),
    // Like the server: back to the source's pages.
    deleteSourcePage: formAction(async (form: FormData) => {
      sources.removed.push(form);
      throw redirect('/sources/1');
    }, 'delete-source-page'),
    // Like the server: back to the photo, now numbered.
    numberSourcePage: formAction(async (form: FormData) => {
      sources.numbered.push(form);
      throw redirect('/sources/1/pages/1');
    }, 'number-source-page'),
  };
});

// The records transcribed from a page: two on the register's page "1об".
// (getRecords answers the records list's preload, as a link to it is
// focused: nothing to show here.)
vi.mock('~/data/records', () => ({
  getRecords: vi.fn(async () => ({
    kind: 'baptisms' as const,
    source: null,
    place: null,
    counts: { baptisms: 0, marriages: 0, deaths: 0, households: 0, taxpayers: 0 },
    total: 0,
    page: 1,
    pages: 1,
    records: [],
  })),
  getPageRecords: vi.fn(async (sourceId: number, label: string) => {
    const row = (id: number, child: string) => ({
      id,
      lost: false,
      date: '1903-01-12',
      birthDate: null,
      stillborn: false,
      multipleBirth: null,
      illegitimate: false,
      burialDate: null,
      cause: null,
      village: null,
      villageAsWritten: null,
      child: { ru: child, fi: null, age: null, residence: null, residenceAsWritten: null },
      father: null,
      mother: null,
      groom: null,
      bride: null,
      deceased: null,
      holding: null,
      members: [],
      note: null,
      // Виктор is marked on the photo, Пётр Адам not yet.
      entryNo: String(id),
      photoTop: id === 41 ? 0.25 : null,
      photoBottom: id === 41 ? 0.35 : null,
    });
    return {
      kind: 'baptisms' as const,
      records: sourceId === 1 && label === '1об' ? [row(41, 'Виктор'), row(42, 'Пётр Адам')] : [],
    };
  }),
}));

const renderAt = (url: string) => renderPage(url, { toasts: true });

const field = (name: string) =>
  document.querySelector(`[name="${name}"]`) as HTMLInputElement | HTMLSelectElement | null;

afterEach(() => {
  cleanup();
  me.current = null;
  browser.made = false;
  sources.saved = [];
  sources.deleted = [];
  sources.removed = [];
  sources.numbered = [];
  sources.failWith = null;
  vi.restoreAllMocks();
});

// A row of the list's table, by its source's title.
const rowOf = async (title: string) =>
  (await within(await screen.findByRole('table')).findByText(title)).closest('tr')!;

// Opens a menu by its button, and picks an item from it.
const pick = async (button: HTMLElement, item: string | RegExp) => {
  fireEvent.click(button);
  fireEvent.click(await screen.findByRole('menuitem', { name: item }));
};

describe('/sources', () => {
  test('lists the sources with their type, parish, years, records and how far each is transcribed', async () => {
    renderAt('/sources');
    const row = await rowOf('Губаницы: список рожденных и крещенных');
    expect(row).toHaveTextContent('ЦГИА СПб, ф. 19, оп. 1');
    expect(row.cells[1]).toHaveTextContent('Baptisms');
    expect(row).toHaveTextContent('Hevaa');
    expect(row).toHaveTextContent('1892–1919');
    // Its numbered pages with records: one of two.
    expect(
      within(row).getByRole('progressbar', { name: '1 of 2 pages transcribed' }),
    ).toBeInTheDocument();
    expect(row).toHaveTextContent('50%');
    // The count opens the source's records; the title, the source.
    expect(screen.getByRole('link', { name: '6630' })).toHaveAttribute('href', '/records?source=1');
    expect(
      screen.getByRole('link', { name: 'Губаницы: список рожденных и крещенных' }),
    ).toHaveAttribute('href', '/sources/1');
    const other = await rowOf('Туутари и Хиетамяки: налогоплательщики 1696');
    expect(other.cells[1]).toHaveTextContent('Taxpayers');
    expect(other).toHaveTextContent('No photos');
    // How many there are, beside the heading.
    expect(screen.getByRole('heading', { level: 1 }).nextElementSibling).toHaveTextContent('2');
    // On a phone, a list of the same, each with its first photo.
    const phone = screen.getAllByRole('link').filter((a) => a.dataset.slot === 'item');
    expect(phone.map((a) => a.getAttribute('href'))).toEqual(['/sources/1', '/sources/5']);
    expect(phone[0].querySelector('img')).toHaveAttribute(
      'src',
      `/api/photos/thumbs/${'0'.padStart(32, 'a')}.webp`,
    );
    expect(phone[0]).toHaveTextContent('6630 records · 3 pages');
    // Only admins add or edit.
    expect(screen.queryByRole('button', { name: 'Add source' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Actions' })).toBeNull();
  });

  test('the type tabs narrow the list, each counting its sources', async () => {
    renderAt('/sources');
    const tabs = await screen.findByRole('navigation', { name: 'Source types' });
    await waitFor(() =>
      expect(within(tabs).getByRole('link', { name: /^All/ })).toHaveTextContent('All2'),
    );
    expect(within(tabs).getByRole('link', { name: /^All/ })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(tabs).getByRole('link', { name: /^Taxpayers/ })).toHaveTextContent('Taxpayers1');
    expect(within(tabs).getByRole('link', { name: /^Deaths/ })).toHaveTextContent('Deaths0');

    fireEvent.click(within(tabs).getByRole('link', { name: /^Taxpayers/ }));
    await waitFor(() => expect(window.location.search).toBe('?kind=taxpayers'));
    const table = screen.getByRole('table');
    await waitFor(() =>
      expect(within(table).queryByText('Губаницы: список рожденных и крещенных')).toBeNull(),
    );
    expect(
      within(table).getByText('Туутари и Хиетамяки: налогоплательщики 1696'),
    ).toBeInTheDocument();
    expect(within(tabs).getByRole('link', { name: /^Taxpayers/ })).toHaveAttribute(
      'aria-current',
      'page',
    );

    fireEvent.click(within(tabs).getByRole('link', { name: /^Deaths/ }));
    expect(await screen.findByText('There are no sources of this type yet.')).toBeInTheDocument();
  });

  test('the search and the filters narrow the list, kept in the URL; the counts follow them', async () => {
    renderAt('/sources');
    await rowOf('Губаницы: список рожденных и крещенных');
    const tabs = screen.getByRole('navigation', { name: 'Source types' });
    const titles = () =>
      [...screen.getByRole('table').querySelectorAll('tbody tr')].map(
        (row) => (row as HTMLTableRowElement).cells[0].querySelector('a')!.textContent,
      );

    // How far each is transcribed: the register is under way.
    const { artifact } = await captureArtifact(
      async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Progress' }));
        fireEvent.click(await screen.findByRole('menuitemcheckbox', { name: /^In progress/ }));
        await waitFor(() => expect(window.location.search).toBe('?progress=started'));
        await waitFor(() => expect(titles()).toEqual(['Губаницы: список рожденных и крещенных']));
        flush();
      },
      { scenario: 'sources-filter-progress' },
    );
    expect(artifact).toHaveNoDiagnostics();
    expect(screen.getByRole('menuitemcheckbox', { name: /^In progress/ })).toBeChecked();
    // The tabs count what the filters leave, and keep them.
    expect(within(tabs).getByRole('link', { name: /^All/ })).toHaveTextContent('All1');
    expect(within(tabs).getByRole('link', { name: /^Taxpayers/ })).toHaveTextContent('Taxpayers0');
    expect(within(tabs).getByRole('link', { name: /^Baptisms/ })).toHaveAttribute(
      'href',
      '/sources?kind=baptisms&progress=started',
    );
    // A facet counts as though its own filter were off, the others on.
    fireEvent.click(screen.getByRole('button', { name: /^Years/ }));
    const decades = await screen.findAllByRole('menuitemcheckbox', { name: /0s/ });
    expect(decades.map((item) => item.textContent)).toEqual([
      '1690s0',
      '1890s1',
      '1900s1',
      '1910s1',
    ]);

    // Reset clears the filters; the search narrows by title or archive reference.
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    await waitFor(() => expect(window.location.search).toBe(''));
    await waitFor(() => expect(titles()).toHaveLength(2));
    const search = screen.getByRole('searchbox', { name: 'Search sources' });
    fireEvent.input(search, { target: { value: 'ф. 19' } });
    fireEvent.submit(search.closest('form')!);
    await waitFor(() => expect(titles()).toEqual(['Губаницы: список рожденных и крещенных']));
    expect(new URLSearchParams(window.location.search).get('q')).toBe('ф. 19');

    // A parish, by its name in the reader's language.
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    await waitFor(() => expect(titles()).toHaveLength(2));
    fireEvent.click(screen.getByRole('button', { name: 'Parish' }));
    fireEvent.click(await screen.findByRole('menuitemcheckbox', { name: /^Hevaa/ }));
    await waitFor(() => expect(window.location.search).toBe('?parish=5'));
    await waitFor(() => expect(titles()).toEqual(['Губаницы: список рожденных и крещенных']));
    expect(screen.getByRole('button', { name: /^Parish/ })).toHaveTextContent('Hevaa');
  });

  test('filters nothing matches say so', async () => {
    renderAt('/sources?progress=done');
    expect(await screen.findByText('No sources match these filters.')).toBeInTheDocument();
  });

  test("an admin's row has a menu: its records, Edit, and Delete, which a source with records refuses", async () => {
    me.current = { isAdmin: true };
    renderAt('/sources');
    const row = await rowOf('Губаницы: список рожденных и крещенных');
    fireEvent.click(within(row).getByRole('button', { name: 'Actions' }));
    expect(await screen.findByRole('menuitem', { name: 'Show records' })).toHaveAttribute(
      'href',
      '/records?source=1',
    );
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete source…' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete source' });
    expect(dialog).toHaveTextContent('6630');
    expect(within(dialog).queryByRole('button', { name: 'Delete source' })).toBeNull();
  });

  test('an empty source is deleted from its menu in the list', async () => {
    me.current = { isAdmin: true };
    renderAt('/sources');
    const row = await rowOf('Туутари и Хиетамяки: налогоплательщики 1696');
    await pick(within(row).getByRole('button', { name: 'Actions' }), 'Delete source…');
    const dialog = await screen.findByRole('dialog', { name: 'Delete source' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete source' }));
    await waitFor(() => expect(sources.deleted).toHaveLength(1));
    expect(sources.deleted[0].get('id')).toBe('5');
    expect(sources.deleted[0].get('version')).toBe('1');
    expect(await findToasts()).toHaveTextContent(
      'Source “Туутари и Хиетамяки: налогоплательщики 1696” deleted.',
    );
  });

  test('a source is edited in a dialog from its row, which shows its parish by name, linked', async () => {
    me.current = { isAdmin: true };
    renderAt('/sources');
    const row = await rowOf('Губаницы: список рожденных и крещенных');
    const { artifact } = await captureArtifact(
      async () => {
        await pick(within(row).getByRole('button', { name: 'Actions' }), 'Edit source…');
        await waitFor(() =>
          expect(field('title')).toHaveValue('Губаницы: список рожденных и крещенных'),
        );
        flush();
      },
      { scenario: 'sources-open-edit' },
    );
    expect(artifact).toHaveNoDiagnostics();
    const dialog = screen.getByRole('dialog', { name: 'Edit source' });
    expect(within(dialog).getByRole('textbox', { name: /^Title/ })).toBe(field('title'));
    expect(field('parishText')).toHaveValue('Hevaa'); // English shows the Finnish name
    expect(field('parishId')).toHaveValue('5');

    // Saved, it closes with a toast, and the list stays.
    fireEvent.input(field('title')!, { target: { value: 'Губаницы: крещения' } });
    fireEvent.submit(field('title')!.closest('form')!);
    await waitFor(() => expect(sources.saved).toHaveLength(1));
    expect(sources.saved[0].get('id')).toBe('1');
    expect(await findToasts()).toHaveTextContent('Source “Губаницы: крещения” saved.');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(window.location.pathname).toBe('/sources');
  });

  test('a new source starts empty and is saved with what was typed', async () => {
    me.current = { isAdmin: true };
    renderAt('/sources');
    fireEvent.click(await screen.findByRole('button', { name: 'Add source' }));
    await screen.findByRole('dialog', { name: 'New source' });
    await waitFor(() => expect(field('title')).toBeTruthy());
    expect(field('id')).toHaveValue('');
    fireEvent.input(field('title')!, { target: { value: 'Губаницы: венчания 1920-х' } });
    fireEvent.change(field('kind')!, { target: { value: 'marriages' } });
    fireEvent.input(field('yearFrom')!, { target: { value: '1920' } });
    fireEvent.submit(field('title')!.closest('form')!);

    // On to its page, where its photos are added.
    await waitFor(() => expect(window.location.pathname).toBe('/sources/5'));
    expect(await screen.findByRole('button', { name: 'Add photos' })).toBeInTheDocument();
    const [saved] = sources.saved;
    expect(saved.get('kind')).toBe('marriages');
    expect(saved.get('yearFrom')).toBe('1920');
    expect(await findToasts()).toHaveTextContent('Source “Губаницы: венчания 1920-х” added.');
  });

  test('the parish is typed by name; one not known yet is added with the source', async () => {
    me.current = { isAdmin: true };
    renderAt('/sources');
    fireEvent.click(await screen.findByRole('button', { name: 'Add source' }));
    await waitFor(() => expect(field('parishText')).toBeTruthy());
    expect(field('parishId')).toHaveValue('');
    fireEvent.input(field('title')!, { target: { value: 'Туутари: крещения' } });
    // Either name links the parish.
    fireEvent.input(field('parishText')!, { target: { value: 'Hevaa' } });
    await waitFor(() => expect(field('parishId')).toHaveValue('5'));
    // A parish no name matches: its fields appear, to add it with its church.
    fireEvent.input(field('parishText')!, { target: { value: 'Туутари' } });
    await waitFor(() => expect(field('parishId')).toHaveValue(''));
    expect(screen.getByText('Add as a new parish')).toBeInTheDocument();
    expect(field('parishNew.nameRu')).toHaveValue('Туутари');
    fireEvent.input(field('parishNew.nameFi')!, { target: { value: 'Tuutari' } });
    expect(
      screen.getByRole('checkbox', { name: 'Also add a locality of this name, as its church' }),
    ).toBeChecked();
    fireEvent.submit(field('title')!.closest('form')!);

    await waitFor(() => expect(sources.saved).toHaveLength(1));
    const [saved] = sources.saved;
    expect(saved.get('parishText')).toBe('Туутари');
    expect(saved.get('parishId')).toBe('');
    expect(saved.get('parishCreate')).toBe('on');
    expect(saved.get('parishNew.nameRu')).toBe('Туутари');
    expect(saved.get('parishNew.nameFi')).toBe('Tuutari');
    expect(saved.get('parishNew.church')).toBe('on');
  });

  test('a refused save keeps the dialog open and says why under the fields at fault', async () => {
    me.current = { isAdmin: true };
    sources.failWith = {
      message: 'Check the marked fields.',
      fields: { yearTo: 'The first year is after the last.', archiveReference: '' },
    };
    renderAt('/sources');
    const row = await rowOf('Туутари и Хиетамяки: налогоплательщики 1696');
    await pick(within(row).getByRole('button', { name: 'Actions' }), 'Edit source…');
    await waitFor(() => expect(field('title')).toBeTruthy());
    // Each field's error waits, hidden, for the browser or the server.
    expect(field('yearFrom')!.nextElementSibling).toHaveTextContent('Four digits, e.g. 1895');
    expect(field('yearFrom')!.nextElementSibling).toHaveAttribute('data-slot', 'field-error');
    expect(field('yearFrom')!.nextElementSibling).toHaveClass('hidden');
    fireEvent.submit(field('title')!.closest('form')!);

    expect(await findAlert()).toHaveTextContent('Check the marked fields.');
    expect(screen.getByRole('dialog', { name: 'Edit source' })).toBeInTheDocument();
    expect(field('yearTo')).toHaveAttribute('aria-invalid', 'true');
    expect(field('yearTo')!.nextElementSibling).toHaveTextContent(
      'The first year is after the last.',
    );
    // No reason of the server's own: the field's own error says it.
    expect(field('archiveReference')!.nextElementSibling).toHaveTextContent('Check this value.');
    expect(field('yearFrom')).not.toHaveAttribute('aria-invalid');
  });
});

describe('/sources/:id', () => {
  test("a click on a source's row opens it; the row's own links stay theirs", async () => {
    renderAt('/sources');
    const table = await screen.findByRole('table');
    const row = (await within(table).findByText('Губаницы: список рожденных и крещенных')).closest(
      'tr',
    )!;
    // The photo count, beside the records count.
    expect(row.cells[4]).toHaveTextContent('3');
    fireEvent.click(within(row).getByText('Baptisms'));
    await waitFor(() => expect(window.location.pathname).toBe('/sources/1'));
    cleanup();

    me.current = { isAdmin: true };
    renderAt('/sources');
    const again = (
      await within(await screen.findByRole('table')).findByText(
        'Губаницы: список рожденных и крещенных',
      )
    ).closest('tr')!;
    // Its menu's button is the row's own: the row stays.
    await pick(within(again).getByRole('button', { name: 'Actions' }), 'Edit source…');
    await screen.findByRole('dialog', { name: 'Edit source' });
    expect(window.location.pathname).toBe('/sources');
  });

  test("a source's pages are thumbnails in order", async () => {
    renderAt('/sources/1');
    await screen.findByRole('heading', {
      level: 1,
      name: 'Губаницы: список рожденных и крещенных',
    });
    const links = screen.getAllByRole('link').filter((a) => a.querySelector('img'));
    expect(links.map((a) => a.textContent)).toEqual(['photo 1', 'p. 1об2', 'p. 2об']);
    expect(within(links[1]).getByLabelText('2 records')).toBeInTheDocument();
    expect(links.map((a) => a.getAttribute('href'))).toEqual([
      '/sources/1/pages/1',
      '/sources/1/pages/2',
      '/sources/1/pages/3',
    ]);
    expect(links[1].querySelector('img')).toHaveAttribute(
      'src',
      `/api/photos/thumbs/${'1'.padStart(32, 'a')}.webp`,
    );
  });

  test('opening a page from the thumbnails and zooming it causes no diagnostics', async () => {
    // A first visit loads the page's code; the capture is the second.
    renderAt('/sources/1/pages/1');
    await screen.findByText('1 of 3');
    cleanup();

    renderAt('/sources/1');
    const thumbnail = await screen.findByText('p. 1об');
    const { artifact } = await captureArtifact(
      async () => {
        fireEvent.click(thumbnail.closest('a')!);
        await screen.findByText('2 of 3');
        fireEvent.click(screen.getByRole('button', { name: 'Full size' }));
        await screen.findByRole('button', { name: 'Fit to window' });
        fireEvent.click(screen.getByRole('img', { name: /p\. 1об$/ }));
        await screen.findByRole('button', { name: 'Full size' });
        flush();
      },
      { scenario: 'source-pages-open-zoom' },
    );
    expect(artifact).toHaveNoDiagnostics();
  });

  test('a source without photos says so; for admins, its buttons choose photos', async () => {
    renderAt('/sources/5');
    expect(await screen.findByText('No page photos yet')).toBeInTheDocument();
    expect(screen.getByText('No one has added photos of its pages yet.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add photos' })).toBeNull();
    cleanup();

    me.current = { isAdmin: true };
    renderAt('/sources/5');
    const pick = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {});
    fireEvent.click(await screen.findByRole('button', { name: 'Add photos' }));
    expect(pick.mock.contexts[0]).toBe(screen.getByLabelText('Add photos', { selector: 'input' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add a folder' }));
    expect(pick.mock.contexts[1]).toBe(
      screen.getByLabelText('Add a folder', { selector: 'input' }),
    );
  });

  test("a source's figures, its pages filtered by what is done, and About", async () => {
    renderAt('/sources/1');
    await screen.findByRole('heading', { level: 1 });
    // A figure's card, by what it is (its description).
    const figure = (label: string) =>
      [...document.querySelectorAll('[data-slot=card-description]')]
        .find((d) => d.textContent === label)!
        .closest('[data-slot=card]')!;
    expect(figure('Pages')).toHaveTextContent('3');
    expect(figure('Records')).toHaveTextContent('6630');
    expect(figure('Pages transcribed')).toHaveTextContent('1 / 2');
    expect(figure('Pages transcribed')).toHaveTextContent('50% of its numbered pages');
    expect(figure('Not marked')).toHaveTextContent('1');
    expect(screen.getByRole('link', { name: 'Show records' })).toHaveAttribute(
      'href',
      '/records?source=1',
    );
    const captions = () =>
      screen
        .getAllByRole('link')
        .filter((a) => a.querySelector('img'))
        .map((a) => a.textContent);
    fireEvent.click(screen.getByRole('button', { name: /^To do/ }));
    await waitFor(() => expect(captions()).toEqual(['p. 2об']));
    fireEvent.click(screen.getByRole('button', { name: /^Done/ }));
    await waitFor(() => expect(captions()).toEqual(['p. 1об2']));

    // About, beside the figures: the rest of what the source is.
    const about = screen
      .getByRole('heading', { name: 'About' })
      .closest<HTMLElement>('[data-slot=card]')!;
    expect(about).toHaveTextContent('LanguageRussian');
    expect(about).toHaveTextContent('Archive referenceЦГИА СПб, ф. 19, оп. 1');
    expect(about).toHaveTextContent('Notes—');
    // Readers can't add, transcribe or edit.
    expect(screen.queryByRole('button', { name: /Add pages/ })).toBeNull();
    expect(screen.queryByRole('link', { name: /^Transcribe/ })).toBeNull();
    expect(within(about).queryByRole('button', { name: 'Edit' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Source actions' })).toBeNull();
  });

  test('admins go on transcribing at the page after the last one with records', async () => {
    me.current = { isAdmin: true };
    renderAt('/sources/1');
    expect(await screen.findByRole('link', { name: 'Transcribe p. 2об' })).toHaveAttribute(
      'href',
      '/sources/1/pages/3?record=new',
    );
  });

  test('a source is edited from its About card and stays on its page', async () => {
    me.current = { isAdmin: true };
    renderAt('/sources/1');
    const about = (await screen.findByRole('heading', { name: 'About' })).closest<HTMLElement>(
      '[data-slot=card]',
    )!;
    fireEvent.click(within(about).getByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit source' });
    expect(dialog).toHaveTextContent('Губаницы: список рожденных и крещенных');
    await waitFor(() =>
      expect(field('title')).toHaveValue('Губаницы: список рожденных и крещенных'),
    );
    fireEvent.input(field('archiveReference')!, { target: { value: 'ЦГИА СПб, ф. 19, оп. 2' } });
    fireEvent.submit(field('title')!.closest('form')!);
    await waitFor(() => expect(sources.saved).toHaveLength(1));
    expect(sources.saved[0].get('archiveReference')).toBe('ЦГИА СПб, ф. 19, оп. 2');
    expect(await findToasts()).toHaveTextContent(
      'Source “Губаницы: список рожденных и крещенных” saved.',
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(window.location.pathname).toBe('/sources/1');
  });

  test('a source with records keeps its type and cannot be deleted', async () => {
    me.current = { isAdmin: true };
    renderAt('/sources/1');
    await pick(await screen.findByRole('button', { name: 'Source actions' }), 'Edit source…');
    await waitFor(() =>
      expect(field('title')).toHaveValue('Губаницы: список рожденных и крещенных'),
    );
    // The type is shown but fixed; it posts from a hidden field.
    const select = document.querySelector('select:disabled');
    expect(select).toHaveValue('baptisms');
    expect(document.querySelector('input[type=hidden][name=kind]')).toHaveValue('baptisms');
    expect(screen.getByText("The type can't change while the source has records.")).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await pick(screen.getByRole('button', { name: 'Source actions' }), 'Delete source…');
    const dialog = await screen.findByRole('dialog', { name: 'Delete source' });
    expect(dialog).toHaveTextContent(
      'This source still has 6630 records. Delete them or move them to another source first.',
    );
    expect(within(dialog).queryByRole('button', { name: 'Delete source' })).toBeNull();
  });

  test('an empty source is deleted from its page', async () => {
    me.current = { isAdmin: true };
    renderAt('/sources/5');
    await pick(await screen.findByRole('button', { name: 'Source actions' }), 'Delete source…');
    const dialog = await screen.findByRole('dialog', { name: 'Delete source' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete source' }));
    await waitFor(() => expect(window.location.pathname).toBe('/sources'));
    expect(sources.deleted[0].get('id')).toBe('5');
    expect(sources.deleted[0].get('version')).toBe('1');
    expect(await findToasts()).toHaveTextContent(
      'Source “Туутари и Хиетамяки: налогоплательщики 1696” deleted.',
    );
  });

  test('a page turns by its links and the arrow keys, and zooms to full size', async () => {
    renderAt('/sources/1/pages/2');
    const photo = await screen.findByRole('img', {
      name: 'Губаницы: список рожденных и крещенных, p. 1об',
    });
    expect(photo).toHaveAttribute('src', `/api/photos/pages/${'1'.padStart(32, 'a')}.webp`);
    expect(screen.getByText('2 of 3')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Previous page' })).toHaveAttribute(
      'href',
      '/sources/1/pages/1',
    );

    const { artifact } = await captureArtifact(
      async () => {
        fireEvent.keyDown(document.body, { key: 'ArrowRight' });
        await waitFor(() => expect(window.location.pathname).toBe('/sources/1/pages/3'));
        await screen.findByText('3 of 3');
        flush();
      },
      { scenario: 'source-page-next' },
    );
    expect(artifact).toHaveNoDiagnostics();
    // The last page has no next.
    const next = screen.getByRole('link', { name: 'Next page' });
    expect(next).not.toHaveAttribute('href');
    expect(next).toHaveAttribute('aria-disabled', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'Full size' }));
    expect(await screen.findByRole('button', { name: 'Fit to window' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    fireEvent.keyDown(document.body, { key: 'ArrowLeft' });
    await waitFor(() => expect(window.location.pathname).toBe('/sources/1/pages/2'));
  });

  test('a page the source has not says so', async () => {
    renderAt('/sources/1/pages/9');
    expect(await screen.findByText('This source has no such page.')).toBeInTheDocument();
  });

  test('a numbered page lists its records beside it; admins open their forms there', async () => {
    me.current = { isAdmin: true };
    renderAt('/sources/1/pages/2');
    const column = await screen.findByRole('complementary', { name: "This page's records" });
    await within(column).findByText('Виктор');
    expect(within(column).getByText('Пётр Адам')).toBeInTheDocument();
    // The forms open in the column, beside the photo.
    expect(within(column).getByRole('link', { name: 'Add record' })).toHaveAttribute(
      'href',
      '/sources/1/pages/2?record=new',
    );
    expect(within(column).getAllByRole('link', { name: 'Edit record' })[0]).toHaveAttribute(
      'href',
      '/sources/1/pages/2?record=41',
    );
  });

  test('a page with nothing transcribed says so, and only admins may add', async () => {
    renderAt('/sources/1/pages/3');
    expect(
      await screen.findByText('Nothing has been transcribed from this page yet.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Add record' })).toBeNull();
  });

  test('an unnumbered photo (a cover) has no records section', async () => {
    renderAt('/sources/1/pages/1');
    await screen.findByText('1 of 3');
    expect(screen.queryByRole('complementary', { name: "This page's records" })).toBeNull();
    expect(screen.queryByRole('textbox', { name: /Page/ })).toBeNull();
  });

  test('an admin gives an unnumbered photo its page number', async () => {
    me.current = { isAdmin: true };
    renderAt('/sources/1/pages/1');
    const column = await screen.findByRole('complementary', { name: "This page's records" });
    expect(column).toHaveTextContent('This photo has no page number');
    const page = within(column).getByRole('textbox', { name: /Page/ });
    expect(page).toBeRequired();
    fireEvent.input(page, { target: { value: '1об' } });
    fireEvent.submit(page.closest('form')!);

    await waitFor(() => expect(sources.numbered).toHaveLength(1));
    const [numbered] = sources.numbered;
    expect(numbered.get('id')).toBe('100');
    expect(numbered.get('key')).toBe('0'.padStart(32, 'a'));
    expect(numbered.get('label')).toBe('1об');
    expect(await screen.findByText('Page number saved.')).toBeInTheDocument();
  });

  test('marked records show as bands named by who they are about; the list follows the page', async () => {
    renderAt('/sources/1/pages/2');
    const column = await screen.findByRole('complementary', { name: "This page's records" });
    const victor = (await within(column).findByText('Виктор')).closest('li')!;
    // Only the marked one has a band, named, where it starts.
    const bands = document.querySelectorAll<HTMLElement>('main section a.absolute');
    expect(bands).toHaveLength(1);
    // Its number as the register gives it, and who it is about.
    expect(bands[0]).toHaveTextContent('41 · Виктор');
    expect(victor).toHaveTextContent('No. 41');
    expect(bands[0].style.top).toBe('25%');
    expect(parseFloat(bands[0].style.height)).toBeCloseTo(10);
    expect(within(victor).getByRole('img', { name: 'Marked on the photo' })).toBeInTheDocument();
    const peter = within(column).getByText('Пётр Адам').closest('li')!;
    expect(
      within(peter).getByRole('img', { name: 'Not marked on the photo yet' }),
    ).toBeInTheDocument();
    // Pointing at the row lights its band, and the band its row.
    fireEvent.mouseEnter(victor);
    await waitFor(() => expect(bands[0]).toHaveClass('bg-primary/25'));
    fireEvent.mouseLeave(victor);
    await waitFor(() => expect(bands[0]).toHaveClass('bg-primary/10'));
    fireEvent.mouseEnter(bands[0]);
    await waitFor(() => expect(victor).toHaveClass('bg-muted'));
  });

  test('admins add photos: listed in file-name order, with the page each name gives', async () => {
    renderAt('/sources/1');
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('button', { name: /Add pages/ })).toBeNull();
    cleanup();

    me.current = { isAdmin: true };
    renderAt('/sources/1');
    fireEvent.click(await screen.findByRole('button', { name: /Add pages/ }));
    expect(await screen.findByRole('menuitem', { name: 'Add photos' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Add a folder' })).toBeInTheDocument();
    const photo = (name: string, type = 'image/jpeg') => new File([name], name, { type });
    // A folder's other files stay out; numbers sort by value.
    fireEvent.change(screen.getByLabelText('Add photos', { selector: 'input' }), {
      target: {
        files: [
          photo('1903 s. 10.jpg'),
          photo('Thumbs.db', ''),
          photo('1903 s. 2.jpg'),
          photo('0 vv kansi.jpg'),
        ],
      },
    });
    const list = await screen.findByRole('region', { name: 'Add photos' });
    const rows = () => [...list.querySelectorAll('tbody tr')] as HTMLTableRowElement[];
    expect(rows().map((r) => r.cells[0].textContent)).toEqual([
      '0 vv kansi.jpg',
      '1903 s. 2.jpg',
      '1903 s. 10.jpg',
    ]);
    // The page a name gives, to correct; a cover has none.
    expect(
      rows().map((r) => (r.cells[1].querySelector('input') as HTMLInputElement).value),
    ).toEqual(['', '2', '10']);
    expect(within(list).getByRole('button', { name: 'Upload photos (3)' })).toBeInTheDocument();
    // Cancel empties the list.
    fireEvent.click(within(list).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Add photos' })).toBeNull());
  });

  test('uploading sends each photo with its page and hash, and says how each went', async () => {
    me.current = { isAdmin: true };
    renderAt('/sources/1');
    await screen.findByRole('button', { name: /Add pages/ });
    // The server: the first is added, the second is there already, the third isn't a photo.
    const answers = [
      { status: 'added', position: 4 },
      { status: 'skipped', position: 2 },
      { status: 'refused', message: 'This file can’t be read as a photo.' },
    ];
    const fetch = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => Response.json(answers.shift()));
    const photo = (name: string) => new File([name], name, { type: 'image/jpeg' });
    fireEvent.change(screen.getByLabelText('Add photos', { selector: 'input' }), {
      target: { files: [photo('1903 s. 3.jpg'), photo('1903 s. 1об.jpg'), photo('1903 s. 5.jpg')] },
    });
    const list = await screen.findByRole('region', { name: 'Add photos' });
    // A page corrected before uploading.
    fireEvent.input(within(list).getByRole('textbox', { name: 'Page: 1903 s. 5.jpg' }), {
      target: { value: '5об' },
    });
    const reads = sourcePages.reads;

    const { artifact } = await captureArtifact(
      async () => {
        fireEvent.click(within(list).getByRole('button', { name: 'Upload photos (3)' }));
        await within(list).findByRole('status');
      },
      { scenario: 'page-photos-upload' },
    );
    expect(artifact).toHaveNoDiagnostics();
    expect(within(list).getByRole('status')).toHaveTextContent(
      'Added: 1. Already there: 1. Not added: 1.',
    );
    const rows = [...list.querySelectorAll('tbody tr')] as HTMLTableRowElement[];
    expect(rows.map((r) => r.cells[2].textContent)).toEqual([
      'Added',
      'Already in this source',
      'This file can’t be read as a photo.',
    ]);
    // One at a time, in page order, the photo as the body.
    const calls = fetch.mock.calls as [string, RequestInit][];
    const sent = calls.map(([url, init]) => {
      const query = new URL(url, 'http://localhost').searchParams;
      return { name: query.get('name'), label: query.get('label'), body: (init.body as File).name };
    });
    expect(sent).toEqual([
      { name: '1903 s. 1об.jpg', label: '1об', body: '1903 s. 1об.jpg' },
      { name: '1903 s. 3.jpg', label: '3', body: '1903 s. 3.jpg' },
      { name: '1903 s. 5.jpg', label: '5об', body: '1903 s. 5.jpg' },
    ]);
    const [url, init] = calls[0];
    expect(url).toMatch(/^\/api\/sources\/1\/pages\?.*&hash=[0-9a-f]{64}$/);
    expect(init.method).toBe('POST');
    // The added photo's thumbnail is fetched with the source's pages.
    await waitFor(() => expect(sourcePages.reads).toBeGreaterThan(reads));
  });

  test('a browser that makes the copies sends them, not the photo, under the photo’s hash', async () => {
    me.current = { isAdmin: true };
    browser.made = true;
    renderAt('/sources/1');
    await screen.findByRole('button', { name: /Add pages/ });
    const fetch = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => Response.json({ status: 'added', position: 1 }));
    const photo = new File(['1903 s. 7.jpg'], '1903 s. 7.jpg', { type: 'image/jpeg' });
    fireEvent.change(screen.getByLabelText('Add photos', { selector: 'input' }), {
      target: { files: [photo] },
    });
    const list = await screen.findByRole('region', { name: 'Add photos' });
    fireEvent.click(within(list).getByRole('button', { name: 'Upload photos (1)' }));
    await within(list).findByRole('status');
    const [[url, init]] = fetch.mock.calls as [string, RequestInit][];
    const query = new URL(url, 'http://localhost').searchParams;
    expect(query.get('name')).toBe('1903 s. 7.jpg');
    expect(query.get('label')).toBe('7');
    // The original's hash, so the photo added again is skipped whichever way it went up.
    const digest = await crypto.subtle.digest('SHA-256', await photo.arrayBuffer());
    expect(query.get('hash')).toBe(
      [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join(''),
    );
    const form = init.body as FormData;
    expect(form).toBeInstanceOf(FormData);
    expect((form.get('page') as File).type).toBe('image/webp');
    expect((form.get('thumb') as File).type).toBe('image/webp');
  });

  test('a PDF is its pages, in its order and unnumbered; each is drawn and sent as a photo', async () => {
    me.current = { isAdmin: true };
    renderAt('/sources/1');
    await screen.findByRole('button', { name: /Add pages/ });
    // A two-page PDF, and one pdf.js can't read.
    const close = vi.fn();
    const hash = (page: number) => String(page).repeat(64);
    pdfs.open = async (file) => {
      if (file.name === 'broken.pdf') throw new Error('Invalid PDF structure.');
      return {
        count: 2,
        hash: async (page: number) => hash(page),
        draw: async () => document.createElement('canvas'),
        close,
      };
    };
    const fetch = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => Response.json({ status: 'added', position: 1 }));
    const file = (name: string, type: string) => new File([name], name, { type });
    fireEvent.change(screen.getByLabelText('Add photos', { selector: 'input' }), {
      target: {
        files: [
          file('register.pdf', 'application/pdf'),
          file('1903 s. 1.jpg', 'image/jpeg'),
          file('broken.pdf', 'application/pdf'),
        ],
      },
    });
    const list = await screen.findByRole('region', { name: 'Add photos' });
    const rows = () => [...list.querySelectorAll('tbody tr')] as HTMLTableRowElement[];
    expect(rows().map((r) => r.cells[0].textContent)).toEqual([
      '1903 s. 1.jpg',
      'broken.pdf',
      'register.pdf, page 1',
      'register.pdf, page 2',
    ]);
    // A PDF's pages come without numbers, to give them; the unreadable one says so.
    expect(
      rows().map((r) => (r.cells[1].querySelector('input') as HTMLInputElement).value),
    ).toEqual(['1', '', '', '']);
    expect(rows()[1].cells[2]).toHaveTextContent('This PDF can’t be read');
    fireEvent.input(within(list).getByRole('textbox', { name: 'Page: register.pdf, page 2' }), {
      target: { value: '2об' },
    });

    const { artifact } = await captureArtifact(
      async () => {
        fireEvent.click(within(list).getByRole('button', { name: 'Upload photos (3)' }));
        await within(list).findByRole('status');
      },
      { scenario: 'page-photos-upload-pdf' },
    );
    expect(artifact).toHaveNoDiagnostics();
    // Each page drawn and sent as its copies, under the PDF's name and the
    // page, with the hash that makes a second upload skip it.
    const sent = (fetch.mock.calls as [string, RequestInit][]).map(([url, init]) => {
      const query = new URL(url, 'http://localhost').searchParams;
      const form = init.body as FormData;
      return {
        name: query.get('name'),
        label: query.get('label'),
        hash: query.get('hash'),
        copies: form instanceof FormData ? [...form.keys()] : null,
      };
    });
    expect(sent.slice(1)).toEqual([
      { name: 'register.pdf, page 1', label: '', hash: hash(1), copies: ['page', 'thumb'] },
      { name: 'register.pdf, page 2', label: '2об', hash: hash(2), copies: ['page', 'thumb'] },
    ]);
    expect(sent[0].name).toBe('1903 s. 1.jpg');
    // Closing the list lets go of the PDF.
    fireEvent.click(within(list).getByRole('button', { name: 'Close' }));
    expect(close).toHaveBeenCalled();
  });

  test('admins remove a photo, told what happens to the records on its page', async () => {
    renderAt('/sources/1/pages/2');
    await screen.findByRole('complementary', { name: "This page's records" });
    expect(screen.queryByRole('button', { name: 'Photo actions' })).toBeNull();
    cleanup();

    me.current = { isAdmin: true };
    renderAt('/sources/1/pages/2');
    const column = await screen.findByRole('complementary', { name: "This page's records" });
    await within(column).findByText('Виктор');
    await pick(screen.getByRole('button', { name: 'Photo actions' }), 'Remove photo…');
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent(
      'Removes this photo and its thumbnail from the source. The pages after it move up by one. ' +
        '2 records were transcribed from this page. They stay, and are edited on their own pages from then on.',
    );
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove photo' }));

    await waitFor(() => expect(window.location.pathname).toBe('/sources/1'));
    const [removed] = sources.removed;
    expect(removed.get('id')).toBe('101');
    expect(removed.get('key')).toBe('1'.padStart(32, 'a'));
    expect(removed.get('confirm')).toBe('on');
    // A page has no version: the photo's key stands for it.
    expect(removed.has('version')).toBe(false);
    expect(await findToasts()).toHaveTextContent('Photo removed.');
  });
});
