import { flush } from 'solid-js';
import { captureArtifact } from '~/testing/capture';
import '@solidjs/diagnostics/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@solidjs/testing-library';
import { afterEach, describe, expect, test, vi } from 'vite-plus/test';

import { Router } from '~/router';

import { SidebarProvider } from '~/components/ui/sidebar';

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

  test('Places stays active on both tabs and the edit pages', async () => {
    for (const url of ['/places/villages', '/places/parishes', '/places/villages/1/edit']) {
      renderAt(url);
      const places = await link('Places');
      expect(places).toHaveAttribute('href', '/places/villages');
      await waitFor(() => expect(places).toHaveAttribute('aria-current', 'true'));
      cleanup();
    }
    renderAt('/records');
    expect(await link('Places')).not.toHaveAttribute('aria-current');
  });

  test('Users stays active on a user page, and Home does not', async () => {
    renderAt('/users/u1');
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
});
