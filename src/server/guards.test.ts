import { afterEach, describe, expect, test, vi } from 'vite-plus/test';

// The request the guard sees, and better-auth's isAdmin without better-auth.
const current = vi.hoisted(() => ({ request: undefined as Request | undefined }));

vi.mock('@solidjs/web', async (original) => ({
  ...(await original<typeof import('@solidjs/web')>()),
  getRequestEvent: () =>
    current.request ? { request: current.request, locals: { user: undefined } } : undefined,
}));
vi.mock('~/server/auth', () => ({ isAdmin: () => false }));
// paths comes from the router, whose page routes reach the database (D1,
// from the Worker's env), which nothing here touches.
vi.mock('cloudflare:workers', () => ({ env: {} }));

const { signedIn } = await import('./guards');

/** Where a signed-out request is sent: the redirect's Location. */
function redirectedTo(request: Request): string | null {
  current.request = request;
  try {
    signedIn();
  } catch (thrown) {
    if (thrown instanceof Response) return thrown.headers.get('Location');
    throw thrown;
  }
  return null;
}

const site = 'https://openinkeri.example';

afterEach(() => {
  current.request = undefined;
});

describe('signedIn', () => {
  test('sends a page asked for signed out to sign-in, to come back to it', () => {
    expect(redirectedTo(new Request(`${site}/records/2?q=x`))).toBe(
      `/sign-in?redirect=${encodeURIComponent('/records/2?q=x')}`,
    );
  });

  test('comes back to the page that called a server function', () => {
    const call = new Request(`${site}/_server?id=x`, {
      method: 'POST',
      headers: { referer: `${site}/sources/1` },
    });
    expect(redirectedTo(call)).toBe(`/sign-in?redirect=${encodeURIComponent('/sources/1')}`);
  });

  test('names no page for the home page, another site or no referer', () => {
    expect(redirectedTo(new Request(`${site}/`))).toBe('/sign-in');
    const foreign = new Request(`${site}/_server?id=x`, {
      method: 'POST',
      headers: { referer: 'https://evil.example/records/2' },
    });
    expect(redirectedTo(foreign)).toBe('/sign-in');
    expect(redirectedTo(new Request(`${site}/_server?id=x`, { method: 'POST' }))).toBe('/sign-in');
  });
});
