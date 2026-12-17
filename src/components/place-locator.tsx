import { For, Loading, Show, createMemo, createSignal, createUniqueId, untrack } from 'solid-js';
import RemoveIcon from '~icons/ri/delete-bin-line';
import PinIcon from '~icons/ri/map-pin-line';

import type { QueryData } from '~/lib/query-data';
import type { Fault } from '~/components/form-fields';
import { coordinateStatusLabels } from '~/components/labels';
import LocationPicker, { churchPoint } from '~/components/location-picker';
import PlaceSearch from '~/components/place-search';
import { Button, buttonVariants } from '~/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '~/components/ui/dialog';
import { Field, FieldTitle } from '~/components/ui/field';
import { Spinner } from '~/components/ui/spinner';
import { ToggleGroup, ToggleGroupItem } from '~/components/ui/toggle-group';
import { Tooltip, TooltipContent, TooltipTrigger } from '~/components/ui/tooltip';
import { getPlaceMarkers } from '~/data/places';
import { formatCoordinates, parseCoordinates } from '~/lib/coordinates';
import type { GazetteerHit } from '~/lib/gazetteer';
import { type CoordinateStatus, type LocatedStatus, locatedStatuses } from '~/lib/place-kinds';
import { m } from '~/paraglide/messages.js';

/**
 * Where a locality stands, as a map or a search set it: the coordinates,
 * how sure they are (approximate: a map's centre or a hand's placing;
 * verified: checked against sources; a pair of toggles), and a button that
 * removes the marker; "not located yet" without them. `fault` is the
 * server's refusal of the coordinates, if any.
 */
export function LocationLine(props: {
  /** Its legend, when not "Location". */
  label?: string;
  coordinates: string;
  status: CoordinateStatus;
  onStatus: (status: LocatedStatus) => void;
  onRemove: () => void;
  fault: Fault;
}) {
  const titleId = createUniqueId();
  return (
    <Field aria-labelledby={titleId} class="gap-2">
      <FieldTitle id={titleId}>{props.label ?? m.place_edit_location()}</FieldTitle>
      <Show
        when={parseCoordinates(props.coordinates)}
        fallback={<p class="text-sm text-muted-foreground">{m.place_edit_coordinates_none()}</p>}
      >
        <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
          <span class="grow text-sm tabular-nums">{props.coordinates}</span>
          {/* The status and the button wrap together, to the right. */}
          <div class="ml-auto flex items-center gap-1">
            <ToggleGroup
              variant="outline"
              size="sm"
              spacing={0}
              value={props.status === 'unknown' ? [] : [props.status]}
              // A click on the pressed one leaves it pressed.
              deselectable={false}
              onValueChange={([status]) => {
                if (status) props.onStatus(status as LocatedStatus);
              }}
              aria-label={m.place_edit_coordinate_status()}
            >
              <For each={locatedStatuses}>
                {(status) => (
                  <ToggleGroupItem value={status}>
                    {coordinateStatusLabels[status]()}
                  </ToggleGroupItem>
                )}
              </For>
            </ToggleGroup>
            <Tooltip>
              {/* A plain button, not the form's submit. */}
              <TooltipTrigger
                type="button"
                class={buttonVariants({ variant: 'ghost', size: 'icon-sm' })}
                aria-label={m.place_edit_remove_marker()}
                onClick={() => props.onRemove()}
              >
                <RemoveIcon aria-hidden="true" />
              </TooltipTrigger>
              <TooltipContent>{m.place_edit_remove_marker()}</TooltipContent>
            </Tooltip>
          </div>
        </div>
      </Show>
      <Show when={props.fault !== undefined}>
        <p class="text-sm text-destructive">{props.fault || m.form_field_invalid()}</p>
      </Show>
    </Field>
  );
}

/** Where a locality stands, as a map or a search sets it. */
export interface Location {
  coordinates: () => string;
  /** How sure the coordinates are; unknown without them. */
  status: () => CoordinateStatus;
  /** Placed by hand or from a search: approximate until checked (again). */
  set: (lat: number, lng: number) => void;
  setStatus: (status: LocatedStatus) => void;
  clear: () => void;
}

/**
 * A locality's location: where it stands as loaded (`start`), or not set
 * yet. Call it in a component body: the signals need an owner.
 */
export function createLocation(start?: {
  latitude: number | null;
  longitude: number | null;
  coordinateStatus: CoordinateStatus;
}): Location {
  const [coordinates, setCoordinates] = createSignal(
    start ? formatCoordinates(start.latitude, start.longitude) : '',
    { name: 'location-coordinates' },
  );
  const [status, setStatus] = createSignal<LocatedStatus>(
    start?.coordinateStatus === 'verified' ? 'verified' : 'approximate',
    { name: 'location-status' },
  );
  return {
    coordinates,
    status: () => (parseCoordinates(coordinates()) ? status() : 'unknown'),
    set: (lat, lng) => {
      setCoordinates(formatCoordinates(lat, lng));
      setStatus('approximate');
    },
    setStatus,
    clear: () => setCoordinates(''),
  };
}

/**
 * Where a locality added in a lookup field stands (NewPlaceFields): its
 * location line, and a button that opens a dialog (a sheet on a phone)
 * with the gazetteer's search over a map, as on the locality page. A click
 * on the map or a settlement found sets the coordinates; a settlement found
 * is also handed to `onFound`, for the fields around to take its names and
 * kind. Posted hidden as "<prefix>.coordinates" and
 * "<prefix>.coordinateStatus", with the form the box is in: the dialog
 * saves nothing itself. Without JavaScript the box shows "not located yet"
 * and nothing opens. On a page that is a map (the parish's), that map sets
 * the `location` instead, and there is no dialog.
 */
export default function PlaceLocator(props: {
  prefix: string;
  /** The locality as written, for the dialog's title. */
  name: string;
  /** The location line's legend, when not "Location". */
  label?: string;
  /** The parish chosen, whose church the map starts at. */
  parishId?: number | null;
  /** Set by the page's own map; the locator keeps its own otherwise. */
  location?: Location;
  invalid: (field: string) => Fault;
  onFound?: (hit: GazetteerHit) => void;
}) {
  // Whose the location is, for the box's life.
  const outside = untrack(() => props.location);
  const location = outside ?? createLocation();
  // The dialog's content (the map with it) is there only while it is open:
  // MapLibre measures its box as it starts. The localities it shows are read
  // here, outside it: on a phone the sheet can build its content afresh as
  // it opens, and a read started by the first build then never landed.
  const [open, setOpen] = createSignal(false, { name: 'locator-open' });
  const markers = createMemo((): Promise<QueryData<typeof getPlaceMarkers>> => getPlaceMarkers(), {
    name: 'locator-markers',
  });
  const located = () => location.status() !== 'unknown';
  const found = (hit: GazetteerHit) => {
    location.set(hit.latitude, hit.longitude);
    props.onFound?.(hit);
  };

  return (
    <div class="flex flex-col gap-2 sm:col-span-2">
      <input type="hidden" name={`${props.prefix}.coordinates`} value={location.coordinates()} />
      <input type="hidden" name={`${props.prefix}.coordinateStatus`} value={location.status()} />
      <LocationLine
        label={props.label}
        coordinates={location.coordinates()}
        status={location.status()}
        onStatus={location.setStatus}
        onRemove={location.clear}
        fault={props.invalid(`${props.prefix}.coordinates`)}
      />
      <Show
        when={!outside}
        fallback={<p class="text-sm text-muted-foreground">{m.lookup_locate_here()}</p>}
      >
        <Button variant="outline" size="sm" class="self-start" onClick={() => setOpen(true)}>
          <PinIcon aria-hidden="true" />
          {located() ? m.lookup_locate_change() : m.lookup_locate()}
        </Button>
        {/* A large box over the form, or a sheet on a phone. In a portal,
            out of the form: its controls are buttons, which post nothing. */}
        <Dialog open={open()} onOpenChange={setOpen}>
          <DialogContent
            showCloseButton={false}
            class="flex h-[85dvh] max-h-none w-11/12 max-w-5xl flex-col gap-4 sm:max-w-5xl"
          >
            <DialogHeader>
              <DialogTitle>{m.lookup_locate_title({ name: props.name })}</DialogTitle>
            </DialogHeader>
            <div class="flex min-h-0 flex-1 flex-col gap-3">
              <PlaceSearch onPick={found} />
              {/* The map waits for the localities around it, then fills
                  the box's height left over; a drag on it moves the map,
                  not a sheet it is in. */}
              <Loading
                fallback={
                  <div class="grid min-h-0 flex-1 place-items-center rounded-lg bg-muted">
                    <Spinner class="size-6" aria-hidden="true" />
                  </div>
                }
              >
                <LocatorMap
                  markers={markers()}
                  coordinates={location.coordinates()}
                  parishId={props.parishId ?? null}
                  onPick={location.set}
                />
              </Loading>
              <p class="text-xs text-muted-foreground">
                {m.place_edit_map_hint()} {m.place_edit_map_legend()}
              </p>
              <LocationLine
                coordinates={location.coordinates()}
                status={location.status()}
                onStatus={location.setStatus}
                onRemove={location.clear}
                fault={undefined}
              />
            </div>
            <DialogFooter>
              <Button onClick={() => setOpen(false)}>{m.lookup_locate_done()}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </Show>
    </div>
  );
}

// The dialog's map, once it opens: the localities already located around,
// the map starting at the chosen parish's church.
function LocatorMap(props: {
  markers: QueryData<typeof getPlaceMarkers>;
  coordinates: string;
  parishId: number | null;
  onPick: (lat: number, lng: number) => void;
}) {
  return (
    <LocationPicker
      class="min-h-0 flex-1 rounded-lg"
      value={props.coordinates}
      onPick={(lat, lng) => props.onPick(lat, lng)}
      markers={props.markers}
      focus={churchPoint(props.markers, props.parishId)}
    />
  );
}
