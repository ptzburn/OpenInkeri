// Where in the records list a record's pages were opened from (its kind,
// search, page, source and locality, carried in their URLs), so their breadcrumbs,
// Cancel and saves lead back to the same place. Shared by the record's
// read-only page and its edit form (./record-edit-form.tsx), apart from it
// so the read-only page doesn't load the form.
import type { Crumb } from '~/lib/breadcrumbs';
import { m } from '~/paraglide/messages.js';
import { paths } from '~/router';

/**
 * Where the records list was, to return there after saving; or, with
 * `photo` (a photo's position in `source`), the source's page photo the
 * form was opened from.
 */
export interface ListPlace {
  kind?: string;
  q?: string;
  page?: string;
  source?: string;
  place?: string;
  photo?: string;
}

/** Where the records list was, from a page's search params (or a crumb's query). */
export const listPlaceOf = (search: ListPlace): ListPlace => ({
  kind: search.kind,
  q: search.q,
  page: search.page,
  source: search.source,
  place: search.place,
});

/** The records list where it was. */
export function returnHref(place: ListPlace): string {
  const { kind, q, page, source, place: locality } = place;
  return paths.records({ kind, q, page, source, place: locality });
}

/** The breadcrumbs of a record's own pages (`label`, its own step), from the records list. */
export const recordCrumbs = (place: ListPlace, label: string): Crumb[] => [
  { label: m.records_title(), href: returnHref(place) },
  { label },
];
