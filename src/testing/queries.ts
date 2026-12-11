// What the pages say back, as the tests look for it. UI SDK announces toasts
// through two live regions of its own at the end of <body>, a status and an
// alert (data-ui-sdk-announcer), empty between announcements: a page's own
// alert is the one outside them. The toasts themselves are a region named
// Notifications, there only while it holds one.
import { screen, waitFor } from '@solidjs/testing-library';

function alerts(): HTMLElement[] {
  return screen
    .queryAllByRole('alert')
    .filter((element) => !element.hasAttribute('data-ui-sdk-announcer'));
}

/** The page's alert, or null; throws if there are several. */
export function queryAlert(): HTMLElement | null {
  const found = alerts();
  if (found.length > 1) throw new Error(`Found ${found.length} alerts`);
  return found[0] ?? null;
}

/** The page's alert; throws if there is none, or several. */
export function getAlert(): HTMLElement {
  const alert = queryAlert();
  if (!alert) throw new Error('Found no alert');
  return alert;
}

/** The page's alert, once there is one. */
export function findAlert(): Promise<HTMLElement> {
  return waitFor(getAlert);
}

/** The toasts' region, once it holds one. */
export function findToasts(): Promise<HTMLElement> {
  return screen.findByRole('region', { name: 'Notifications' });
}

/** The toasts' region, or null while it holds none. */
export function queryToasts(): HTMLElement | null {
  return screen.queryByRole('region', { name: 'Notifications' });
}
