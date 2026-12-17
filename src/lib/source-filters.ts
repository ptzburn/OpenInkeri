// What the sources list filters by, besides its type tabs: how far each
// source is transcribed and the decades its years span. Shared by the list
// (src/routes/sources/index.tsx) and its labels (~/components/labels).

/** How far a source is transcribed, as its Progress filter offers it. */
export const sourceProgresses = ['not-started', 'started', 'done', 'no-photos'] as const;
export type SourceProgress = (typeof sourceProgresses)[number];

export const isSourceProgress = (value: string): value is SourceProgress =>
  (sourceProgresses as readonly string[]).includes(value);

/**
 * Where a source stands: without photos; not started while none of its
 * numbered pages has records (or it has none numbered); done once all have.
 */
export function progressOf(source: {
  pages: number;
  numbered: number;
  transcribed: number;
}): SourceProgress {
  if (!source.pages) return 'no-photos';
  if (!source.transcribed) return 'not-started';
  return source.transcribed >= source.numbered ? 'done' : 'started';
}

/**
 * The decades a source's years touch (1886–1895: 1880 and 1890), or none
 * without years; one year given stands for both.
 */
export function decadesOf(source: { yearFrom: number | null; yearTo: number | null }): number[] {
  const from = source.yearFrom ?? source.yearTo;
  const to = source.yearTo ?? source.yearFrom;
  if (from === null || to === null) return [];
  const decades: number[] = [];
  for (let decade = Math.floor(from / 10) * 10; decade <= to; decade += 10) decades.push(decade);
  return decades;
}

/** A filter's values from its search param, comma-separated (?decade=1880,1890). */
export const listParam = (param: string | undefined): string[] =>
  param ? param.split(',').filter(Boolean) : [];

/** A filter's values as its search param, or undefined (left out of the URL) when none. */
export const listToParam = (values: readonly (string | number)[]): string | undefined =>
  values.length ? values.join(',') : undefined;
