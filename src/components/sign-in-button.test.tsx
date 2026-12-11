import '@solidjs/diagnostics/vitest';
import { cleanup, render, screen, waitFor } from '@solidjs/testing-library';
import { afterEach, describe, expect, test, vi } from 'vite-plus/test';

import { Router } from '~/router';

import SignInButton from './sign-in-button';

const me = vi.hoisted(() => ({ signedIn: false }));

vi.mock('~/data/session', () => ({
  getCurrentUser: vi.fn(async () =>
    me.signedIn
      ? { id: 'u1', name: 'Milan', email: 'milan@example.com', image: null, isAdmin: false }
      : null,
  ),
}));

function renderAt(url: string) {
  window.history.replaceState(null, '', url);
  render(() => <Router>{() => <SignInButton />}</Router>);
}

afterEach(() => {
  me.signedIn = false;
  cleanup();
});

describe('<SignInButton />', () => {
  test('takes a visitor to sign-in, to come back to the page they are on', async () => {
    renderAt('/places/parishes?q=kupa');
    expect(await screen.findByRole('link', { name: 'Sign in' })).toHaveAttribute(
      'href',
      `/sign-in?redirect=${encodeURIComponent('/places/parishes?q=kupa')}`,
    );
  });

  test('names no page on the home page, where signing in returns anyway', async () => {
    renderAt('/');
    expect(await screen.findByRole('link', { name: 'Sign in' })).toHaveAttribute(
      'href',
      '/sign-in',
    );
  });

  test('is not there once signed in', async () => {
    me.signedIn = true;
    renderAt('/records');
    await waitFor(() => expect(screen.queryByRole('link', { name: 'Sign in' })).toBeNull());
  });
});
