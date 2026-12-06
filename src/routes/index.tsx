import { Title } from '@solidjs/meta';
import MapIcon from '~icons/ri/map-2-line';
import { env } from 'virtual:solid-env/client';

import { Empty, EmptyDescription, EmptyHeader, EmptyMedia } from '~/components/ui/empty';
import { m } from '~/paraglide/messages.js';

// Home: the whole content area is reserved for the map.
export default function Home() {
  return (
    <main class="flex flex-1 p-4 md:p-6">
      <Title>{env.VITE_APP_NAME}</Title>
      {/* Placeholder until the map lands. */}
      <Empty class="border border-dashed">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <MapIcon aria-hidden="true" />
          </EmptyMedia>
          <EmptyDescription>{m.home_map_soon()}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    </main>
  );
}
