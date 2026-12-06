import { Title } from '@solidjs/meta';
import type { JSX } from '@solidjs/web';
import { env } from 'virtual:solid-env/client';

/**
 * An admin's edit (or new) page: the tab title, the heading, the form.
 * Nothing here is conditional: a `<Show>` that rendered nothing ahead of the
 * heading put hydration off for everything after it, and a page loaded
 * directly kept its server-rendered form without its behaviour (the map
 * never appeared). A page without a Cancel in its form leads back through
 * the header's breadcrumbs.
 */
export default function EditPage(props: { title: string; children: JSX.Element }) {
  return (
    <main class="flex min-w-0 flex-1 flex-col gap-6 p-4 md:p-6">
      <Title>{`${props.title} - ${env.VITE_APP_NAME}`}</Title>
      <h1 class="text-2xl font-semibold tracking-tight">{props.title}</h1>
      {props.children}
    </main>
  );
}

/**
 * A page of the places layout (src/routes/places.tsx), a panel over its map:
 * the tab title and the panel. There is no heading: the map says what the
 * page is.
 */
export function MapPage(props: { title: string; children: JSX.Element }) {
  return (
    <>
      <Title>{`${props.title} - ${env.VITE_APP_NAME}`}</Title>
      {props.children}
    </>
  );
}
