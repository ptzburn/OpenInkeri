import { useSearchParams } from '@solidjs/router';
import { defineFileRoute } from '@solidjs/router/fs';
import { For, Show, createMemo, createProjection, createSignal } from 'solid-js';
import ChevronIcon from '~icons/ri/arrow-down-s-line';
import CloseIcon from '~icons/ri/close-line';

import type { QueryData } from '~/lib/query-data';
import { MapPage } from '~/components/edit-page';
import { ListBody, useCanEdit, useListBusy } from '~/components/list-page';
import MapPanel from '~/components/map-panel';
import SearchBox from '~/components/search-box';
import { coordinateStatusLabels, placeKindLabels } from '~/components/labels';
import {
  MapCard,
  MapCardFacts,
  MapListFoot,
  MapListHead,
  MapListRow,
  type RowActions,
  RowLink,
  RowNames,
  scrollToRow,
  usePlacesMap,
} from '~/components/places-map';
import { byLocalName, localName, namesOf } from '~/lib/format';
import {
  type PlaceRow,
  deletePlace,
  getPlaceMarkers,
  getPlaceTotals,
  getPlaces,
} from '~/data/places';
import { DeleteDialog } from '~/components/form-fields';
import { Badge } from '~/components/ui/badge';
import { Button } from '~/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '~/components/ui/collapsible';
import { stringParams } from '~/lib/route-params';
import { foldForSearch } from '~/lib/search-text';
import { m } from '~/paraglide/messages.js';
import { paths } from '~/router';

// The home page: the localities over the map, for anyone (src/data/places.ts
// reads them for all; editing is for admins). ?q= is the search and
// ?parish= narrows the list to one parish (the parishes list links there),
// so both survive reloads, can be shared, and come back after editing a
// village. /places/villages, where the list was, sends here.
export const route = defineFileRoute('/', {
  search: stringParams('q', 'parish'),
  preload: () => {
    void getPlaces();
    void getPlaceMarkers();
    void getPlaceTotals();
  },
});

// A few hundred places: the whole list comes at once and the search
// narrows it here, by either name or any spelling (case-insensitive, ё = е).
const matches = (place: PlaceRow, folded: string) =>
  [place.nameRu, place.nameFi, ...place.spellings].some(
    (name) => !!name && foldForSearch(name).includes(folded),
  );

// The records list narrowed to a locality.
const recordsOf = (place: PlaceRow) => paths.records({ place: String(place.id) });

// A locality's parish, as its row and its card say it.
const parishLine = (place: PlaceRow) => {
  const parish = localName(place.parish);
  return parish ? m.places_row_parish({ parish }) : null;
};

/**
 * The localities: the map is the page, the list its panel (MapPanel). A row
 * picked flies the map to its locality and shows what it is in a card over
 * its dot (MapCard: on a phone the row itself has its link to the records);
 * a dot clicked picks its row, and a row pointed at names its dot. The
 * search narrows the dots too and frames them; the parish filter draws its
 * parish plain and the others faint.
 */
export default function Villages() {
  const [search, setSearch] = useSearchParams(paths);
  const list = createMemo((): Promise<QueryData<typeof getPlaces>> => getPlaces(), {
    name: 'villages-list',
  });
  const parishId = () => Number(search.parish) || null;
  // Every place, by the name the list shows.
  const sorted = createMemo(() => [...(list()?.places ?? [])].sort(byLocalName), {
    name: 'villages-sorted',
  });
  const folded = () => foldForSearch(search.q ?? '');
  // The places the search matches, in any parish: the map's dots.
  const matching = createMemo(
    () => {
      const key = folded();
      return key ? sorted().filter((p) => matches(p, key)) : sorted();
    },
    { name: 'villages-matching' },
  );
  // And of those, the ones in the parish chosen: the list's rows.
  const shown = createMemo(
    () => {
      const parish = parishId();
      return parish ? matching().filter((p) => p.parishId === parish) : matching();
    },
    { name: 'villages-shown' },
  );
  // The search's matches, for the map to keep their dots alone.
  const only = createMemo(() => (search.q ? new Set(matching().map((p) => p.id)) : null), {
    name: 'villages-map-only',
  });
  // The filtered parish's name, from any of its places.
  const parishName = () => {
    const parish = parishId();
    const place = parish ? list()?.places.find((p) => p.parishId === parish) : undefined;
    return localName(place?.parish ?? null) || (search.parish ?? '');
  };
  // The list shows less than all of it: a search or a parish narrows it.
  const narrowed = () => !!search.q || !!search.parish;
  // Where the edit pages return to: this list as it is now.
  const listPlace = () => ({ q: search.q, parish: search.parish });
  const busy = useListBusy(list);
  const canEdit = useCanEdit('villages-me');
  const [selected, setSelected] = createSignal<number | null>(null, { name: 'villages-selected' });
  const [pointed, setPointed] = createSignal<number | null>(null, { name: 'villages-pointed' });
  // Which row is picked, by id: each row reads its own key, so a pick
  // re-runs the two rows it changes rather than every row.
  const isSelected = createProjection<Record<number, true>>(
    (draft) => {
      const id = selected();
      for (const key of Object.keys(draft)) if (Number(key) !== id) delete draft[Number(key)];
      if (id !== null) draft[id] = true;
    },
    {},
    { name: 'villages-is-selected' },
  );
  // The locality picked, for its card.
  const picked = createMemo(
    () => {
      const id = selected();
      return id === null ? undefined : list()?.places.find((p) => p.id === id);
    },
    { name: 'villages-picked' },
  );
  let rows: HTMLUListElement | undefined;
  // The locality an admin asked to delete, which the one dialog confirms.
  const [deleting, setDeleting] = createSignal<PlaceRow | null>(null, {
    name: 'villages-deleting',
  });
  const [deleteOpen, setDeleteOpen] = createSignal(false, { name: 'villages-delete-open' });
  const askDelete = (place: PlaceRow) => {
    setDeleting(place);
    setDeleteOpen(true);
  };

  // Only localities here: parish churches are drawn as the localities they are.
  usePlacesMap({
    plain: true,
    get only() {
      return only();
    },
    get highlight() {
      return parishId();
    },
    get target() {
      return selected();
    },
    get pointed() {
      return pointed();
    },
    detail: () => (
      <Show when={picked()}>
        {(place) => (
          <MapCard
            names={namesOf(place())}
            description={[placeKindLabels[place().kind](), parishLine(place())]
              .filter(Boolean)
              .join(' · ')}
            action={
              place().records
                ? { href: recordsOf(place()), label: m.places_show_records() }
                : undefined
            }
            onClose={() => setSelected(null)}
          >
            <MapCardFacts
              facts={[
                { label: m.places_card_records(), value: String(place().records) },
                {
                  label: m.places_card_location(),
                  value: coordinateStatusLabels[place().coordinateStatus](),
                },
              ]}
            />
          </MapCard>
        )}
      </Show>
    ),
    onSelect: (marker) => {
      setSelected(marker.id);
      scrollToRow(rows, marker.id);
    },
  });

  // A search goes in the URL in place of the current entry.
  const searchFor = (value: string) => setSearch({ q: value || undefined }, { replace: true });

  return (
    <MapPage title={m.villages_title()}>
      <MapPanel
        title={m.villages_title()}
        sheet={m.villages_sheet()}
        head={
          <MapListHead current="villages">
            {/* The search form carries the parish filter along. */}
            <SearchBox
              value={search.q}
              onSearch={searchFor}
              name="villages-search-input"
              label={m.villages_search_label()}
              placeholder={m.villages_search_placeholder()}
            >
              <Show when={search.parish}>
                {(parish) => <input type="hidden" name="parish" value={parish()} />}
              </Show>
            </SearchBox>
            {/* The parish the list is narrowed to, which can be let go of. */}
            <Show when={search.parish}>
              <Badge variant="secondary" class="h-6 gap-0.5 self-start pr-0.5">
                {m.villages_parish_filter({ parish: parishName() })}
                <Button
                  render={(part) => <a {...part} href={paths({ q: search.q })} />}
                  variant="ghost"
                  size="icon-xs"
                  class="size-5 rounded-full"
                  aria-label={m.villages_clear_filter()}
                  title={m.villages_clear_filter()}
                >
                  <CloseIcon class="size-3" aria-hidden="true" />
                </Button>
              </Badge>
            </Show>
            {/* How many of all a search or a parish leaves, said to screen
                readers as it changes; empty while the list is whole. */}
            <p class="sr-only" aria-live="polite">
              {narrowed()
                ? m.places_shown_of({ shown: shown().length, total: list()?.places.length ?? 0 })
                : ''}
            </p>
          </MapListHead>
        }
        foot={
          canEdit() ? (
            <MapListFoot href={paths.places.villages.new(listPlace())} label={m.villages_add()} />
          ) : undefined
        }
        bodyClass="gap-4 p-2"
      >
        <ListBody
          busy={busy()}
          count={shown().length}
          empty={search.q ? m.villages_no_match({ search: search.q }) : m.villages_empty()}
        >
          <ul ref={(el) => (rows = el)} class="flex flex-col gap-0.5">
            <For each={shown()} keyed={(place) => place.id}>
              {(place) => (
                <PlaceListRow
                  place={place()}
                  search={folded()}
                  showParish={!parishId()}
                  selected={!!isSelected[place().id]}
                  onSelect={() => setSelected(place().id)}
                  onPoint={(on) => setPointed(on ? place().id : null)}
                  actions={
                    canEdit()
                      ? {
                          editHref: paths.places.villages(place().id).edit(listPlace()),
                          edit: m.place_edit_open(),
                          delete: m.place_delete(),
                          onDelete: () => askDelete(place()),
                        }
                      : undefined
                  }
                />
              )}
            </For>
          </ul>
        </ListBody>

        {/* For admins: the spellings to add to a village, so their records link. */}
        <Show when={canEdit() && list()?.unlinked.length}>
          {/* Folded until opened; keepMounted keeps the spellings in the page. */}
          <Collapsible class="group/unlinked shrink-0 rounded-lg border bg-background">
            <CollapsibleTrigger class="flex w-full items-center gap-2 rounded-lg px-4 py-3 text-left text-sm font-medium outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
              {m.villages_unlinked_title()}
              <Badge variant="secondary">
                {list()?.unlinked.reduce((sum, u) => sum + u.records, 0)}
              </Badge>
              <ChevronIcon
                class="ml-auto size-4 text-muted-foreground transition-transform group-data-open/unlinked:rotate-180"
                aria-hidden="true"
              />
            </CollapsibleTrigger>
            <CollapsibleContent keepMounted class="flex flex-col gap-3 px-4 pb-4 text-sm">
              <p class="text-muted-foreground">{m.villages_unlinked_hint()}</p>
              <ul class="flex flex-wrap gap-2">
                {/* Keyed by text: a reload after a save returns new objects. */}
                <For each={list()?.unlinked ?? []} keyed={(u) => u.text}>
                  {(u) => (
                    <li>
                      <Badge variant="outline">
                        {u().text}
                        <span class="text-muted-foreground">{u().records}</span>
                      </Badge>
                    </li>
                  )}
                </For>
              </ul>
            </CollapsibleContent>
          </Collapsible>
        </Show>
        {/* One confirmation for the list, for the row whose menu asked. The
            delete returns to the list as it is, like a save. */}
        <Show when={canEdit()}>
          <DeleteDialog
            action={deletePlace}
            id={deleting()?.id ?? 0}
            version={deleting()?.version ?? 0}
            title={m.place_delete()}
            text={m.place_delete_text()}
            deleted={m.place_deleted({ name: localName(namesOf(deleting()) ?? null) })}
            open={deleteOpen()}
            onOpenChange={setDeleteOpen}
          >
            <input type="hidden" name="returnQ" value={search.q ?? ''} />
            <input type="hidden" name="returnParish" value={search.parish ?? ''} />
          </DeleteDialog>
        </Show>
      </MapPanel>
    </MapPage>
  );
}

/**
 * A locality in the list: its names, then its parish (unless the list is
 * narrowed to one) and how many records it has; at its end its type when it
 * isn't a village and a mark when the map can't show it. A search that found
 * it only by a spelling of it (`search`, folded) shows that spelling too.
 * Picked, with records, it links to them: on a phone, or from lg up when the
 * map has no card for it (not located).
 */
function PlaceListRow(props: {
  place: PlaceRow;
  search: string;
  showParish: boolean;
  selected: boolean;
  onSelect: () => void;
  onPoint: (on: boolean) => void;
  actions?: RowActions;
}) {
  const located = () => props.place.latitude !== null && props.place.longitude !== null;
  const matched = () => {
    const key = props.search;
    const { nameRu, nameFi } = props.place;
    if (!key || [nameRu, nameFi].some((name) => name && foldForSearch(name).includes(key))) {
      return undefined;
    }
    return props.place.spellings.find((s) => foldForSearch(s).includes(key));
  };
  return (
    <MapListRow
      id={props.place.id}
      selected={props.selected}
      onSelect={props.onSelect}
      onPoint={props.onPoint}
      actions={props.actions}
      description={
        <>
          {[
            props.showParish ? parishLine(props.place) : null,
            m.places_records({ count: props.place.records }),
          ]
            .filter(Boolean)
            .join(' · ')}
          <Show when={matched()}>
            {(spelling) => (
              <span class="block">{m.villages_also_written({ spelling: spelling() })}</span>
            )}
          </Show>
        </>
      }
      badges={
        <>
          <Show when={props.place.kind !== 'village'}>
            <Badge variant="secondary">{placeKindLabels[props.place.kind]()}</Badge>
          </Show>
          {/* Not on the map: picking it moves nothing there. */}
          <Show when={!located()}>
            <Badge variant="outline">{coordinateStatusLabels.unknown()}</Badge>
          </Show>
        </>
      }
      more={
        props.selected && props.place.records ? (
          <RowLink href={recordsOf(props.place)}>{m.places_show_records()}</RowLink>
        ) : undefined
      }
      moreBelowLg={located()}
    >
      <RowNames names={namesOf(props.place)} />
    </MapListRow>
  );
}
