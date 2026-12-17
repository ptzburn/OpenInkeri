import { flush } from 'solid-js';
import { captureArtifact } from '~/testing/capture';
import '@solidjs/diagnostics/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@solidjs/testing-library';
import { afterEach, describe, expect, test, vi } from 'vite-plus/test';

import { getLocale } from '~/paraglide/runtime.js';
import { Router } from '~/router';

import { SidebarProvider } from '~/components/ui/sidebar';

import LanguageSwitcher from './language-switcher';
import AppSidebar, { SidebarToggle } from './sidebar';

vi.mock('~/data/session', () => ({
  getCurrentUser: vi.fn(async () => ({
    id: 'u1',
    name: 'Milan',
    email: 'milan@example.com',
    image: null,
    isAdmin: true,
  })),
  signOut: vi.fn(),
}));

function renderAt(url: string) {
  window.history.replaceState(null, '', url);
  render(() => (
    <Router>
      {() => (
        <SidebarProvider>
          <AppSidebar />
        </SidebarProvider>
      )}
    </Router>
  ));
}

const link = (name: string) => screen.findByRole('link', { name });

afterEach(cleanup);

describe('<Sidebar />', () => {
  // The capture is a click once the sidebar has rendered: in the app the
  // server renders it with the user already read, so a first mount in
  // jsdom (its spinner flashing while the mocked read resolves) isn't what
  // anyone sees.
  test('following a link causes no diagnostics', async () => {
    renderAt('/');
    const records = await link('Records');
    await waitFor(() => expect(records).not.toHaveAttribute('data-active'));
    const { artifact } = await captureArtifact(
      async () => {
        fireEvent.click(records);
        await waitFor(() => expect(records).toHaveAttribute('data-active'));
        flush();
      },
      { scenario: 'sidebar-navigate' },
    );
    expect(artifact).toHaveNoDiagnostics();
  });

  test('Home, the map, stays active on its places pages', async () => {
    for (const url of ['/places/parishes', '/places/villages/1/edit']) {
      renderAt(url);
      await waitFor(async () => expect(await link('Home')).toHaveAttribute('aria-current', 'true'));
      cleanup();
    }
    renderAt('/records');
    expect(await link('Home')).not.toHaveAttribute('aria-current');
    expect(screen.queryByRole('link', { name: 'Places' })).toBeNull();
  });

  test('Users stays active on a tab of its list, and Home does not', async () => {
    renderAt('/users?show=banned');
    await waitFor(async () => expect(await link('Users')).toHaveAttribute('data-active'));
    expect(await link('Home')).not.toHaveAttribute('data-active');
  });

  test('Home is active on the home page only', async () => {
    renderAt('/');
    await waitFor(async () => expect(await link('Home')).toHaveAttribute('data-active'));
    expect(await link('Users')).not.toHaveAttribute('data-active');
  });

  test('the fold button says what it does and folds the sidebar', async () => {
    render(() => (
      <SidebarProvider>
        <SidebarToggle shortcut={{ label: 'Ctrl+B', aria: 'Control+B' }} />
      </SidebarProvider>
    ));
    const fold = screen.getByRole('button', { name: 'Collapse menu' });
    expect(fold).toHaveAttribute('aria-controls', 'app-nav');
    expect(fold).toHaveAttribute('aria-keyshortcuts', 'Control+B');
    expect(fold).toHaveAttribute('title', 'Collapse menu (Ctrl+B)');
    fireEvent.click(fold);
    flush();
    expect(screen.getByRole('button', { name: 'Expand menu' })).toBeInTheDocument();
    cleanup();

    // Folded, each link's name is in a tooltip (shadcn's SidebarMenuButton
    // `tooltip`), opened from the link itself.
    renderAt('/');
    expect(await link('Records')).toHaveAttribute('data-sidebar', 'menu-button');
  });

  test("the user's menu leads to the account page and signs out", async () => {
    renderAt('/');
    fireEvent.click(await screen.findByRole('button', { name: /Milan/ }));
    expect(await screen.findByRole('menuitem', { name: 'Account' })).toHaveAttribute(
      'href',
      '/account',
    );
    expect(screen.getByRole('menuitem', { name: 'Sign out' })).toBeInTheDocument();
  });
});

describe('<LanguageSwitcher />', () => {
  test('lists each language by its own name, the page’s checked', async () => {
    render(() => <LanguageSwitcher />);
    fireEvent.click(screen.getByRole('button', { name: 'Language' }));
    const languages = await screen.findAllByRole('menuitemradio');
    expect(languages.map((item) => item.textContent)).toEqual(['Русский', 'English', 'Suomi']);
    const checked = languages.filter((item) => item.getAttribute('aria-checked') === 'true');
    expect(checked.map((item) => item.getAttribute('lang'))).toEqual([getLocale()]);
  });
});
