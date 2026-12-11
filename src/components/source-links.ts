// Where a source's pages lead: shared by the sources list and a source's
// own page (src/routes/sources/).
import type { RecordKind } from '~/lib/record-kinds';
import { paths } from '~/router';

/** The records list narrowed to `source` (baptisms, the default kind, stay out of the URL). */
export const sourceRecordsHref = (source: { id: number; kind: RecordKind }) =>
  paths.records({
    kind: source.kind === 'baptisms' ? undefined : source.kind,
    source: String(source.id),
  });

/** How much of a source is transcribed: its numbered pages with records, as a whole percent. */
export const transcribedPercent = (source: { numbered: number; transcribed: number }) =>
  source.numbered ? Math.round((100 * source.transcribed) / source.numbered) : 0;
