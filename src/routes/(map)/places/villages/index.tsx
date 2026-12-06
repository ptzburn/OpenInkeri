import { query, useSearchParams } from '@solidjs/router';
import { defineFileRoute } from '@solidjs/router/fs';
import { redirect } from '@solidjs/web';
import { createMemo } from 'solid-js';

import { stringParams } from '~/lib/route-params';
import { paths } from '~/router';

// Where the localities list was before the map became the home page: old
// links and bookmarks land there, with their search and parish. A redirect
// from a read: a 302 from the server, a replacing navigation in the browser.
const moved = query(async (q?: string, parish?: string): Promise<never> => {
  throw redirect(paths({ q, parish }));
}, 'villages-moved');

// In the preload too, so the server answers with the redirect before the
// page's head goes out.
const target = (query: URLSearchParams | { q?: string; parish?: string }) =>
  query instanceof URLSearchParams
    ? moved(query.get('q') ?? undefined, query.get('parish') ?? undefined)
    : moved(query.q, query.parish);

export const route = defineFileRoute('/places/villages/', {
  search: stringParams('q', 'parish'),
  preload: ({ location }) => void target(new URLSearchParams(location.search)),
});

export default function VillagesMoved() {
  const [search] = useSearchParams(paths.places.villages);
  const gone = createMemo(() => target(search), { name: 'villages-moved' });
  return <>{gone()}</>;
}
