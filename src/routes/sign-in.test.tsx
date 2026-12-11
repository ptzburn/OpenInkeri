import { flush } from 'solid-js';
import { captureArtifact } from '~/testing/capture';
import { query } from '@solidjs/router';
import '@solidjs/diagnostics/vitest';
import { cleanup, fireEvent, screen, waitFor } from '@solidjs/testing-library';
import { findAlert, getAlert } from '~/testing/queries';
import { afterEach, describe, expect, test, vi } from 'vite-plus/test';

import type { AuthProvider } from '~/lib/auth-providers';
import { renderAt } from '~/testing/render';

// The sign-in page through the real router, with the server functions
// replaced by a router query over the offered providers.
const store = vi.hoisted(() => ({
  providers: [] as AuthProvider[],
  unreachable: false,
  posted: [] as FormData[],
}));

vi.mock('~/data/session', async () => {
  const { formAction, query } = await import('@solidjs/router');
  return {
    getCurrentUser: query(async () => null, 'current-user'),
    getSignInProviders: query(async () => store.providers, 'sign-in-providers'),
    signIn: formAction(async (_provider: AuthProvider, form: FormData) => {
      store.posted.push(form);
      if (store.unreachable) throw new Error('Could not reach the sign-in service. Try again.');
    }, 'sign-in'),
  };
});

// globals: false, so testing-library can't unmount between tests itself.
afterEach(() => {
  store.unreachable = false;
  store.posted = [];
  cleanup();
  query.clear();
});

const renderSignIn = (search = '') => renderAt(`/sign-in${search}`);

describe('/sign-in', () => {
  test('offers a button for each configured provider, in order', async () => {
    store.providers = ['google', 'vk', 'github'];
    renderSignIn();
    await screen.findByRole('button', { name: 'Continue with Google' });
    expect(
      screen.getAllByRole('button', { name: /^Continue with/ }).map((button) => button.textContent),
    ).toEqual(['Continue with Google', 'Continue with VK', 'Continue with GitHub']);
    // The card names them as the page's language lists choices.
    expect(screen.getByText('Use your Google, VK, or GitHub account.')).toBeInTheDocument();
  });

  test('posts the page to come back to with the provider', async () => {
    store.providers = ['github'];
    renderSignIn(`?redirect=${encodeURIComponent('/records/2')}`);
    fireEvent.click(await screen.findByRole('button', { name: 'Continue with GitHub' }));
    await waitFor(() => expect(store.posted).toHaveLength(1));
    expect(store.posted[0].get('redirect')).toBe('/records/2');
  });

  test('posts no page to come back to when none was asked for', async () => {
    store.providers = ['github'];
    renderSignIn();
    fireEvent.click(await screen.findByRole('button', { name: 'Continue with GitHub' }));
    await waitFor(() => expect(store.posted).toHaveLength(1));
    expect(store.posted[0].has('redirect')).toBe(false);
  });

  test('says when a sign-in could not start', async () => {
    store.providers = ['vk', 'github'];
    // Mounted outside the capture: the first render is the server's in the
    // app, while here the route module loads behind the spinner first.
    renderSignIn();
    const vk = await screen.findByRole('button', { name: 'Continue with VK' });
    store.unreachable = true;
    const { artifact } = await captureArtifact(
      async () => {
        fireEvent.click(vk);
        await findAlert();
        flush();
      },
      { scenario: 'sign-in-unreachable' },
    );
    expect(artifact).toHaveNoDiagnostics();
    expect(getAlert()).toHaveTextContent('Could not reach the sign-in service.');
  });

  test('leaves out providers without credentials', async () => {
    store.providers = ['github'];
    renderSignIn();
    expect(await screen.findByRole('button', { name: 'Continue with GitHub' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Continue with Google' })).not.toBeInTheDocument();
    expect(screen.getByText('Use your GitHub account.')).toBeInTheDocument();
  });

  test('explains an email taken by another sign-in method', async () => {
    store.providers = ['vk', 'github'];
    renderSignIn('?error=account_not_linked');
    expect(await findAlert()).toHaveTextContent(
      'An account with this email address already exists',
    );
  });

  test('says when the provider shared no email address', async () => {
    store.providers = ['vk', 'github'];
    renderSignIn('?error=unable_to_get_user_info');
    expect(await findAlert()).toHaveTextContent('The service did not share your email address');
  });

  test('tells a banned user so', async () => {
    store.providers = ['github'];
    renderSignIn('?error=BANNED_USER');
    expect(await findAlert()).toHaveTextContent('This account is banned.');
  });

  test('falls back to a general message for other codes', async () => {
    store.providers = ['github'];
    renderSignIn('?error=invalid_code');
    expect(await findAlert()).toHaveTextContent('Signing in did not complete.');
  });
});
