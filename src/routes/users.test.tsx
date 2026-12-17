import { flush } from 'solid-js';
import { captureArtifact } from '~/testing/capture';
import { query } from '@solidjs/router';
import '@solidjs/diagnostics/vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@solidjs/testing-library';
import { findAlert, findToasts } from '~/testing/queries';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vite-plus/test';

import { renderAt } from '~/testing/render';

// The users page through the real router, with the server functions
// replaced by router queries and actions over these in-memory users, so an
// action revalidates the list the way it does in the app. getUsers answers
// filtered the way the server's @ rule does, with fresh objects each time
// like the real server; a test can hold its answers back by setting
// `store.wait`.
interface StoredUser {
  id: string;
  name: string;
  email: string;
  image: null;
  banned: boolean;
  banReason: string | null;
  createdAt: Date;
  isAdmin: boolean;
  isMe: boolean;
}
const { store, fetchUsers } = vi.hoisted(() => {
  const store = {
    users: [] as StoredUser[],
    wait: undefined as Promise<void> | undefined,
    failNext: false,
    signedOut: [] as string[],
  };
  const fetchUsers = async (search: string) => {
    await store.wait;
    const field = search.includes('@') ? 'email' : 'name';
    const users = store.users
      .filter((user) => user[field].toLowerCase().includes(search.toLowerCase()))
      .map((user) => ({ ...user }));
    return { users, total: users.length };
  };
  return { store, fetchUsers: vi.fn(fetchUsers) };
});

vi.mock('~/data/session', () => ({ getCurrentUser: vi.fn(async () => null) }));
vi.mock('~/data/users', async () => {
  const { formAction, query } = await import('@solidjs/router');
  // Each action edits the user it posted, or fails once when asked to.
  const change = (name: string, edit: (user: StoredUser, form: FormData) => void) =>
    formAction(async (form: FormData) => {
      if (store.failNext) {
        store.failNext = false;
        throw new Error('That did not work. Try again.');
      }
      edit(
        store.users.find((user) => user.id === form.get('userId'))!,
        form,
      );
    }, name);
  return {
    getUsers: query(fetchUsers, 'users'),
    getUserSessions: query(
      async (id: string) =>
        id === 'u2'
          ? [
              {
                id: 's1',
                createdAt: new Date('2026-11-14T12:00:00Z'),
                ipAddress: '85.76.12.4',
                userAgent: null,
              },
            ]
          : [],
      'user-sessions',
    ),
    setRole: change('set-role', (user, form) => (user.isAdmin = form.get('role') === 'admin')),
    banUser: change('ban-user', (user, form) => {
      user.banned = true;
      user.banReason = (form.get('reason') as string | null) || null;
    }),
    unbanUser: change('unban-user', (user) => {
      user.banned = false;
      user.banReason = null;
    }),
    signOutUser: change('sign-out-user', (user) => store.signedOut.push(user.id)),
  };
});

beforeEach(() => {
  const user = (id: string, name: string, more: Partial<StoredUser> = {}): StoredUser => ({
    id,
    name,
    email: `${name.toLowerCase()}@example.com`,
    image: null,
    banned: false,
    banReason: null,
    createdAt: new Date('2026-10-01T12:00:00Z'),
    isAdmin: false,
    isMe: false,
    ...more,
  });
  store.users = [
    user('u1', 'Milan', { isAdmin: true, isMe: true }),
    user('u2', 'Maija'),
    user('u3', 'Pekka', { banned: true, banReason: 'Spam' }),
  ];
  store.failNext = false;
  store.signedOut = [];
});

// globals: false, so testing-library can't unmount between tests itself.
afterEach(() => {
  cleanup();
  query.clear();
  fetchUsers.mockClear();
  store.wait = undefined;
});

const rows = (container: HTMLElement) => [...container.querySelectorAll('tbody tr')];
const rowNames = (container: HTMLElement) =>
  rows(container).map((row) => row.querySelector('.font-medium > :first-child')?.textContent);
const rowOf = async (name: string) =>
  (await within(await screen.findByRole('table')).findByText(name)).closest('tr')!;

/** Opens a row's menu and picks one of its items; returns the dialog it opens. */
async function pick(name: string, item: string) {
  fireEvent.click(within(await rowOf(name)).getByRole('button', { name: 'Actions' }));
  fireEvent.click(await screen.findByRole('menuitem', { name: item }));
  return screen.findByRole('dialog');
}

describe('/users', () => {
  test('lists every user, then filters them by name as you type', async () => {
    // Mounted outside the capture: the first render is the server's in the
    // app, while here the route module loads behind the spinner first.
    const { container } = renderAt('/users');
    await waitFor(() => expect(rowNames(container)).toEqual(['Milan', 'Maija', 'Pekka']));
    const milanRow = rows(container)[0];
    const input = screen.getByRole('searchbox', { name: 'Search users' });

    const { artifact } = await captureArtifact(
      async () => {
        fireEvent.input(input, { target: { value: 'mil' } });
        await waitFor(() => expect(rowNames(container)).toEqual(['Milan']));
        flush();
      },
      { scenario: 'users-search' },
    );
    expect(artifact).toHaveNoDiagnostics();

    // Searched once, after the pause, with the URL and the box in step.
    expect(fetchUsers).toHaveBeenLastCalledWith('mil');
    expect(fetchUsers.mock.calls.filter(([search]) => search === 'mil')).toHaveLength(1);
    expect(window.location.search).toBe('?q=mil');
    expect(input).toHaveValue('mil');
    // Keyed by id: Milan's row survived the new search's new objects.
    expect(rows(container)[0]).toBe(milanRow);
  });

  test('typing on while a search loads keeps every character', async () => {
    const { container } = renderAt('/users');
    await waitFor(() => expect(rowNames(container)).toHaveLength(3));
    const input = screen.getByRole('searchbox');
    input.focus();

    // "mi" goes out and its answer is held back...
    let answer!: () => void;
    store.wait = new Promise((resolve) => (answer = resolve));
    fireEvent.input(input, { target: { value: 'mi' } });
    await waitFor(() => expect(fetchUsers).toHaveBeenLastCalledWith('mi'));
    // ...while the user types on; then it arrives.
    fireEvent.input(input, { target: { value: 'mil' } });
    answer();
    await waitFor(() => expect(window.location.search).toBe('?q=mi'));
    flush();
    expect(input).toHaveValue('mil');
    await waitFor(() => expect(window.location.search).toBe('?q=mil'));
  });

  test('a search with an @ looks at emails', async () => {
    const { container } = renderAt('/users');
    await waitFor(() => expect(rowNames(container)).toHaveLength(3));
    fireEvent.input(screen.getByRole('searchbox'), { target: { value: 'maija@' } });
    await waitFor(() => expect(rowNames(container)).toEqual(['Maija']));
  });

  test('starts from ?q and says when nothing matches', async () => {
    renderAt('/users?q=zzz');
    expect(await screen.findByText('No users match “zzz”.')).toBeInTheDocument();
    expect(screen.getByRole('searchbox')).toHaveValue('zzz');
  });

  test('the tabs narrow the list to the admins or the banned, each counting them', async () => {
    const { container } = renderAt('/users');
    const tabs = await screen.findByRole('navigation', { name: 'Which users' });
    await waitFor(() =>
      expect(within(tabs).getByRole('link', { name: /^All/ })).toHaveTextContent('All3'),
    );
    expect(within(tabs).getByRole('link', { name: /^Admins/ })).toHaveTextContent('Admins1');
    expect(within(tabs).getByRole('link', { name: /^Banned/ })).toHaveTextContent('Banned1');

    fireEvent.click(within(tabs).getByRole('link', { name: /^Banned/ }));
    await waitFor(() => expect(window.location.search).toBe('?show=banned'));
    await waitFor(() => expect(rowNames(container)).toEqual(['Pekka']));
    fireEvent.click(within(tabs).getByRole('link', { name: /^Admins/ }));
    await waitFor(() => expect(rowNames(container)).toEqual(['Milan']));
  });

  test('says so when nobody is banned', async () => {
    store.users = store.users.filter((user) => !user.banned);
    renderAt('/users?show=banned');
    expect(await screen.findByText('Nobody is banned.')).toBeInTheDocument();
  });

  test('your own row has no menu, and your name leads to your account', async () => {
    renderAt('/users');
    const mine = await rowOf('Milan');
    expect(within(mine).getByText('You')).toBeInTheDocument();
    expect(within(mine).getByRole('link', { name: 'Milan' })).toHaveAttribute('href', '/account');
    expect(within(mine).queryByRole('button', { name: 'Actions' })).toBeNull();
    expect(within(await rowOf('Maija')).getByRole('button', { name: 'Actions' })).toBeVisible();
  });

  test('renders without a list when the read redirects (the server side of a signed-out visit)', async () => {
    // On the server, getUsers' redirect resolves the read to undefined.
    fetchUsers.mockImplementationOnce(async () => undefined as never);
    const { container } = renderAt('/users');
    expect(await screen.findByRole('heading', { name: 'Users' })).toBeInTheDocument();
    expect(rowNames(container)).toEqual([]);
  });

  test('leaving before the pause ends cancels the search', async () => {
    const { container, unmount } = renderAt('/users');
    await waitFor(() => expect(rowNames(container)).toHaveLength(3));
    fireEvent.input(screen.getByRole('searchbox'), { target: { value: 'mil' } });
    unmount();
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(window.location.search).toBe('');
  });
});

describe('/users dialogs', () => {
  test('changes a role from the row menu', async () => {
    renderAt('/users', { toasts: true });
    const dialog = await pick('Maija', 'Change role…');
    expect(dialog).toHaveAccessibleName('Maija’s role');
    expect(within(dialog).getByRole('radio', { name: /^Member/ })).toBeChecked();

    const { artifact } = await captureArtifact(
      async () => {
        fireEvent.click(within(dialog).getByRole('radio', { name: /^Admin/ }));
        flush();
        fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
        expect(await findToasts()).toHaveTextContent('Maija’s role saved.');
        flush();
      },
      { scenario: 'users-set-role' },
    );
    expect(artifact).toHaveNoDiagnostics();
    expect(store.users[1].isAdmin).toBe(true);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(async () => expect(await rowOf('Maija')).toHaveTextContent('Admin'));
  });

  test('signs a user out everywhere, listing their devices first', async () => {
    renderAt('/users', { toasts: true });
    const dialog = await pick('Maija', 'Sign out on all devices…');
    expect(await within(dialog).findByText(/85\.76\.12\.4/)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Sign out on all devices' }));
    expect(await findToasts()).toHaveTextContent('Maija is signed out on all devices.');
    expect(store.signedOut).toEqual(['u2']);
  });

  test('says when a user is signed in nowhere', async () => {
    renderAt('/users');
    const dialog = await pick('Pekka', 'Sign out on all devices…');
    expect(
      await within(dialog).findByText('They aren’t signed in on any device.'),
    ).toBeInTheDocument();
  });

  test('bans with a reason, then the unban shows it', async () => {
    renderAt('/users', { toasts: true });
    const ban = await pick('Maija', 'Ban…');
    expect(ban).toHaveAccessibleName('Ban Maija?');
    fireEvent.input(within(ban).getByRole('textbox', { name: 'Reason (optional)' }), {
      target: { value: 'Too many edits' },
    });
    fireEvent.click(within(ban).getByRole('button', { name: 'Ban' }));
    expect(await findToasts()).toHaveTextContent('Maija is banned.');
    await waitFor(async () => expect(await rowOf('Maija')).toHaveTextContent('Banned'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    const unban = await pick('Maija', 'Unban…');
    expect(unban).toHaveAccessibleName('Lift Maija’s ban?');
    expect(unban).toHaveTextContent('Too many edits');
    fireEvent.click(within(unban).getByRole('button', { name: 'Unban' }));
    await waitFor(async () => expect(await rowOf('Maija')).toHaveTextContent('Active'));
    expect(store.users[1].banned).toBe(false);
  });

  test('a refused action says why and keeps its dialog open', async () => {
    store.failNext = true;
    renderAt('/users', { toasts: true });
    const dialog = await pick('Pekka', 'Unban…');
    expect(dialog).toHaveTextContent('Spam');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Unban' }));
    expect(await findAlert()).toHaveTextContent('That did not work. Try again.');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(store.users[2].banned).toBe(true);
  });
});
