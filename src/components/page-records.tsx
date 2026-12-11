// The records transcribed from one page, compact enough for the column
// beside its photo (src/routes/sources/[id]/pages/[n].tsx): a line naming
// each record by who it is about, and one with its date and the people
// around them. The records list's wide table is ./record-table.tsx.
import { For, Show } from 'solid-js';
import EditIcon from '~icons/ri/pencil-line';

import { Badge } from '~/components/ui/badge';
import { Button } from '~/components/ui/button';
import type { RecordRow } from '~/data/records';
import { formatPartialDate, localName } from '~/lib/format';
import type { RecordKind } from '~/lib/record-kinds';
import { m } from '~/paraglide/messages.js';

/**
 * The list of `rows`, all of `kind`, in the order given (the page's: see
 * inPhotoOrder). Each starts with a swatch like its band on the photo, an
 * empty one while it isn't marked there. With `editHref` (admins), each
 * opens its form. `hovered` is the record pointed at, here or on the photo;
 * `onHover` says which one the pointer is on here.
 */
export default function PageRecords(props: {
  kind: RecordKind;
  rows: RecordRow[];
  hovered?: number | null;
  onHover?: (id: number | null) => void;
  editHref?: (row: RecordRow) => string;
}) {
  return (
    <ol class="flex flex-col">
      <For each={props.rows} keyed={(row) => row.id}>
        {(row) => (
          <li
            class={[
              'flex items-start gap-2 border-b px-1 py-2 last:border-b-0',
              { 'bg-muted': row().id === props.hovered, 'text-muted-foreground': row().lost },
            ]}
            onMouseEnter={() => props.onHover?.(row().id)}
            onMouseLeave={() => props.onHover?.(null)}
          >
            <span
              role="img"
              class={[
                'mt-1.5 h-3 w-4 shrink-0 rounded-xs',
                row().photoTop === null
                  ? 'border border-dashed border-muted-foreground/60'
                  : 'border-t-2 border-primary bg-primary/25',
              ]}
              aria-label={
                row().photoTop === null ? m.source_page_unmarked() : m.source_page_marked()
              }
              title={row().photoTop === null ? m.source_page_unmarked() : m.source_page_marked()}
            />
            <div class="flex min-w-0 flex-1 flex-col gap-0.5">
              <span class="flex flex-wrap items-center gap-1 font-medium">
                <Show when={row().lost}>
                  <Badge variant="secondary">{m.records_lost()}</Badge>
                </Show>
                <Show when={row().entryNo}>
                  {(no) => (
                    <span class="font-normal text-muted-foreground tabular-nums">
                      {entryLabel(no())}
                    </span>
                  )}
                </Show>
                {recordTitle(props.kind, row())}
              </span>
              <Show when={details(props.kind, row())}>
                {(text) => <span class="text-sm text-muted-foreground">{text()}</span>}
              </Show>
            </div>
            <Show when={props.editHref}>
              {(href) => (
                <Button
                  render={(part) => <a {...part} href={href()(row())} />}
                  variant="ghost"
                  size="icon-sm"
                  aria-label={m.record_edit_open()}
                  title={m.record_edit_open()}
                >
                  <EditIcon aria-hidden="true" />
                </Button>
              )}
            </Show>
          </li>
        )}
      </For>
    </ol>
  );
}

const names = (...people: ({ ru: string | null; fi: string | null } | null)[]) =>
  people
    .map((p) => localName(p))
    .filter(Boolean)
    .join(', ');

/** An entry's number as shown: "№ 41". */
export const entryLabel = (entryNo: string) => `${m.records_col_entry_no()} ${entryNo}`;

/** Who a record is about: the child, the couple, the deceased, the household or farm. */
export function recordTitle(kind: RecordKind, row: RecordRow): string {
  switch (kind) {
    case 'baptisms':
      return localName(row.child) || '—';
    case 'marriages':
      return [localName(row.groom), localName(row.bride)].filter(Boolean).join(' — ') || '—';
    case 'deaths':
      return localName(row.deceased) || '—';
    default:
      return (
        [row.holding?.holdingNo, localName(row.village) || row.villageAsWritten]
          .filter(Boolean)
          .join(' · ') || '—'
      );
  }
}

// The date and the people around them: parents, age, the household's people.
function details(kind: RecordKind, row: RecordRow): string {
  const date = formatPartialDate(row.date);
  switch (kind) {
    case 'baptisms':
      return [date, names(row.father, row.mother)].filter(Boolean).join(' · ');
    case 'deaths':
      return [date, row.deceased?.age].filter(Boolean).join(' · ');
    case 'marriages':
      return date;
    default:
      return names(...row.members);
  }
}
