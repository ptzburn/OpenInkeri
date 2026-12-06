import { Show, createMemo } from 'solid-js';

import { NavTab, NavTabs } from '~/components/nav-tabs';
import { Badge } from '~/components/ui/badge';
import type { QueryData } from '~/lib/query-data';
import { getPlaceTotals } from '~/data/places';
import { m } from '~/paraglide/messages.js';
import { paths } from '~/router';

/**
 * The Places section's tabs, above the villages and the parishes lists,
 * each with how many there are in all (not how many a search shows: the
 * list's results line says that). Each tab is a link to its list's page.
 */
export default function PlacesTabs(props: { current: 'villages' | 'parishes' }) {
  const totals = createMemo((): Promise<QueryData<typeof getPlaceTotals>> => getPlaceTotals(), {
    name: 'place-totals',
  });
  return (
    <NavTabs label={m.places_tabs_label()} class="w-full">
      <NavTab href={paths.places.villages()} current={props.current === 'villages'}>
        {m.villages_title()}
        <Show when={totals()}>{(n) => <Badge variant="secondary">{n().localities}</Badge>}</Show>
      </NavTab>
      <NavTab href={paths.places.parishes()} current={props.current === 'parishes'}>
        {m.parishes_title()}
        <Show when={totals()}>{(n) => <Badge variant="secondary">{n().parishes}</Badge>}</Show>
      </NavTab>
    </NavTabs>
  );
}
