import { Title } from '@solidjs/meta';
import type { RouteProps } from '@solidjs/router';
import { defineFileRoute } from '@solidjs/router/fs';
import type { JSX } from '@solidjs/web';
import { For, Show, createMemo, createSignal, isPending } from 'solid-js';
import { env } from 'virtual:solid-env/client';
import AddIcon from '~icons/ri/add-line';
import ChevronIcon from '~icons/ri/arrow-down-s-line';
import NextIcon from '~icons/ri/arrow-right-line';
import RecordsIcon from '~icons/ri/book-open-line';
import CheckIcon from '~icons/ri/check-line';
import FolderIcon from '~icons/ri/folder-add-line';
import ImageAddIcon from '~icons/ri/image-add-line';
import EditIcon from '~icons/ri/pencil-line';
import DeleteIcon from '~icons/ri/delete-bin-line';
import MoreIcon from '~icons/ri/more-fill';

import type { QueryData } from '~/lib/query-data';
import { recordKindLabels, sourceLanguageLabels } from '~/components/labels';
import { DeleteDialog } from '~/components/form-fields';
import { useCanEdit } from '~/components/list-page';
import PageUpload, { type UploadControls } from '~/components/page-upload';
import SourceDialog from '~/components/source-dialog';
import { sourceRecordsHref, transcribedPercent } from '~/components/source-links';
import { Badge } from '~/components/ui/badge';
import { Button } from '~/components/ui/button';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '~/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '~/components/ui/dropdown-menu';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '~/components/ui/empty';
import { Progress } from '~/components/ui/progress';
import { ToggleGroup, ToggleGroupItem } from '~/components/ui/toggle-group';
import { type ParishOption, getParishOptions } from '~/data/parishes';
import {
  type SourcePageRow,
  type SourcePagesData,
  deleteSource,
  getSourcePages,
} from '~/data/sources';
import { localName, pageName, yearSpan } from '~/lib/format';
import { photoUrl } from '~/lib/photos';
import { type SourceLanguage, sourceLanguages } from '~/lib/record-kinds';
import { idParam } from '~/lib/route-params';
import { m } from '~/paraglide/messages.js';
import { paths } from '~/router';
import type { Crumbs } from '~/lib/breadcrumbs';

// A source: what it is, how far it is transcribed, and its page photographs
// as thumbnails in the source's order; each opens its page (./pages/[n].tsx).
// Signed-in users only: getSourcePages redirects a signed-out visitor to
// sign-in, and the photos' route (src/routes/api/photos) refuses one.
// Admins add photos here (PageUpload) and go on transcribing from it.
const crumbs: Crumbs = async ({ params }) => {
  const id = idParam(params.id);
  const source = id ? await getSourcePages(id) : null;
  return [
    { label: m.sources_title(), href: paths.sources() },
    ...(source ? [{ label: source.title }] : []),
  ];
};

export const route = defineFileRoute('/sources/:id/', {
  info: { crumbs },
  preload: ({ params }) => {
    const id = idParam(params.id);
    if (id) void getSourcePages(id);
  },
});

export default function SourcePages(props: RouteProps<'/sources/:id/'>) {
  const source = createMemo(
    (): Promise<QueryData<typeof getSourcePages>> | null => {
      const id = idParam(props.params.id);
      return id ? getSourcePages(id) : null;
    },
    { name: 'source-pages' },
  );
  const canEdit = useCanEdit('source-pages-me');
  // The edit dialog's parish choices, loaded with the page for admins, so
  // the dialog opens on its fields.
  const parishes = createMemo(
    (): Promise<QueryData<typeof getParishOptions>> | undefined =>
      canEdit() ? getParishOptions() : undefined,
    { name: 'source-pages-parishes' },
  );

  return (
    <main class="flex min-w-0 flex-1 flex-col gap-6 p-4 md:p-6">
      <Show when={source()} fallback={<p>{m.source_missing()}</p>}>
        {(s) => (
          <div
            class="flex flex-col gap-6 transition-opacity"
            style={{ opacity: isPending(source) ? 0.5 : 1 }}
          >
            <Title>{`${s().title} - ${env.VITE_APP_NAME}`}</Title>
            <SourceView source={s()} canEdit={canEdit()} parishes={parishes()} />
          </div>
        )}
      </Show>
    </main>
  );
}

/**
 * Where transcribing goes on: the first numbered page after the last one
 * with records, or the first numbered page while none has any; none once
 * the last numbered page has records.
 */
function nextToTranscribe(pages: SourcePageRow[]): SourcePageRow | undefined {
  const last = pages.findLastIndex((page) => page.records > 0);
  return pages.slice(last + 1).find((page) => page.label !== null);
}

// A language's name, or its code when the app has no name for it.
const languageName = (code: string | null) =>
  sourceLanguages.find((l) => l === code) ? sourceLanguageLabels[code as SourceLanguage]() : code;

type Filter = 'all' | 'todo' | 'done';

/**
 * A source's page: its title and what it is, with its records (Show
 * records) and, for admins, Add pages, the next page to transcribe and a
 * menu with Edit source and Delete source (each a dialog); its figures as
 * cards (pages, records, pages transcribed, records not marked on their
 * photo) beside About, the rest of what it is; then its pages, filtered to
 * those to do or done, each saying how many records it has.
 */
function SourceView(props: {
  source: SourcePagesData;
  canEdit: boolean;
  /** The edit dialog's parish choices, for an admin. */
  parishes: ParishOption[] | undefined;
}) {
  // The upload's pickers, which the header's menu and the empty state open.
  let upload: UploadControls | undefined;
  const [filter, setFilter] = createSignal<Filter>('all', { name: 'source-filter' });
  const [dialog, setDialog] = createSignal<'edit' | 'delete' | null>(null, {
    name: 'source-dialog',
  });
  const closeOn = (open: boolean) => {
    if (!open) setDialog(null);
  };
  // The photos records are transcribed from: those with a page number.
  const numbered = createMemo(() => props.source.pages.filter((page) => page.label !== null), {
    name: 'source-numbered',
  });
  const done = createMemo(() => numbered().filter((page) => page.records > 0).length, {
    name: 'source-done',
  });
  const percent = () => transcribedPercent({ numbered: numbered().length, transcribed: done() });
  const next = createMemo(() => nextToTranscribe(props.source.pages), { name: 'source-next' });
  const shown = () => {
    const show = filter();
    if (show === 'all') return props.source.pages;
    return numbered().filter((page) => (show === 'done') === page.records > 0);
  };
  const pageHref = (page: SourcePageRow) =>
    paths.sources(props.source.id).pages(String(page.position))();

  return (
    <>
      {/* The actions at the right from md up, the title wrapping beside them. */}
      <div class="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <header class="flex min-w-0 flex-col gap-1.5">
          <h1 class="text-2xl font-semibold tracking-tight">{props.source.title}</h1>
          <p class="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
            <Badge variant="secondary">{recordKindLabels[props.source.kind]()}</Badge>
            <Show when={localName(props.source.parish)}>{(name) => <span>{name()}</span>}</Show>
            <span class="tabular-nums">{yearSpan(props.source.yearFrom, props.source.yearTo)}</span>
            <Show when={languageName(props.source.language)}>
              {(language) => <span>{language()}</span>}
            </Show>
          </p>
        </header>
        <div class="flex flex-wrap gap-2 md:shrink-0 md:justify-end">
          <Show when={props.source.records}>
            <Button
              render={(part) => <a {...part} href={sourceRecordsHref(props.source)} />}
              variant="outline"
              size="sm"
            >
              <RecordsIcon aria-hidden="true" />
              {m.sources_show_records()}
            </Button>
          </Show>
          <Show when={props.canEdit}>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={(part) => (
                  <Button {...part} variant={next() ? 'outline' : 'default'} size="sm" />
                )}
              >
                <AddIcon aria-hidden="true" />
                {m.source_add_pages()}
                <ChevronIcon aria-hidden="true" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" class="w-56">
                <DropdownMenuItem onSelect={() => upload?.photos()}>
                  <ImageAddIcon aria-hidden="true" />
                  {m.source_photos_add()}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => upload?.folder()}>
                  <FolderIcon aria-hidden="true" />
                  {m.source_photos_add_folder()}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <Show when={next()}>
              {(page) => (
                <Button
                  render={(part) => (
                    <a
                      {...part}
                      href={paths.sources(props.source.id).pages(String(page().position))({
                        record: 'new',
                      })}
                    />
                  )}
                  size="sm"
                >
                  {m.source_transcribe_next({ page: pageName(page().position, page().label) })}
                  <NextIcon aria-hidden="true" />
                </Button>
              )}
            </Show>
            <DropdownMenu>
              <DropdownMenuTrigger
                render={(part) => (
                  <Button
                    {...part}
                    variant="outline"
                    size="icon-sm"
                    aria-label={m.source_more()}
                    title={m.source_more()}
                  />
                )}
              >
                <MoreIcon aria-hidden="true" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" class="w-48">
                {/* Picked once the menu has closed: the dialog opens. */}
                <DropdownMenuItem onSelect={() => setDialog('edit')}>
                  <EditIcon aria-hidden="true" />
                  {m.source_edit_menu()}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onSelect={() => setDialog('delete')}>
                  <DeleteIcon aria-hidden="true" />
                  {m.source_delete_menu()}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </Show>
        </div>
      </div>

      {/* The figures two by two beside About; About under them on a narrow screen. */}
      <div class="flex flex-wrap gap-4">
        <div class="grid min-w-0 flex-[999_1_28rem] grid-cols-2 gap-4">
          <StatCard
            label={m.source_stat_pages()}
            value={props.source.pages.length}
            note={
              props.source.pages.length ? m.source_stat_pages_note() : m.source_stat_pages_none()
            }
          />
          <StatCard
            label={m.source_stat_records()}
            value={props.source.records}
            note={m.source_stat_records_note()}
          />
          <Show when={props.source.pages.length}>
            <StatCard
              label={m.source_stat_transcribed()}
              value={
                <>
                  {done()}
                  <span class="text-base font-medium text-muted-foreground">
                    {' / '}
                    {numbered().length}
                  </span>
                </>
              }
              note={m.source_stat_transcribed_note({ percent: percent() })}
            >
              <Progress
                value={percent()}
                aria-label={m.sources_transcribed_of({ done: done(), count: numbered().length })}
              />
            </StatCard>
            <StatCard
              label={m.source_stat_unmarked()}
              value={props.source.unmarked}
              note={m.source_stat_unmarked_note()}
            />
          </Show>
        </div>
        <About source={props.source} onEdit={props.canEdit ? () => setDialog('edit') : undefined} />
      </div>

      <Show when={props.canEdit}>
        <PageUpload sourceId={props.source.id} controls={(controls) => (upload = controls)} />
      </Show>

      <section aria-labelledby="source-pages" class="flex flex-col gap-3">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h2 id="source-pages" class="flex items-center gap-2 text-base font-semibold">
            {m.source_pages_title()}
            <Badge variant="secondary">{props.source.pages.length}</Badge>
          </h2>
          <Show when={numbered().length}>
            <ToggleGroup
              variant="outline"
              size="sm"
              spacing={0}
              value={[filter()]}
              // A click on the pressed one leaves it pressed.
              deselectable={false}
              onValueChange={([value]) => {
                if (value) setFilter(value as Filter);
              }}
              aria-label={m.source_filter_label()}
            >
              <ToggleGroupItem value="all">{m.source_filter_all()}</ToggleGroupItem>
              <ToggleGroupItem value="todo">
                {m.source_filter_todo()}
                <span class="text-muted-foreground tabular-nums">{numbered().length - done()}</span>
              </ToggleGroupItem>
              <ToggleGroupItem value="done">
                {m.source_filter_done()}
                <span class="text-muted-foreground tabular-nums">{done()}</span>
              </ToggleGroupItem>
            </ToggleGroup>
          </Show>
        </div>
        <Show
          when={props.source.pages.length}
          fallback={
            <NoPhotos
              canEdit={props.canEdit}
              onPhotos={() => upload?.photos()}
              onFolder={() => upload?.folder()}
            />
          }
        >
          <Show
            when={shown().length}
            fallback={
              <p class="py-6 text-center text-muted-foreground">
                {filter() === 'todo' ? m.source_filter_none_todo() : m.source_filter_none_done()}
              </p>
            }
          >
            <ul class="grid grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] gap-3">
              <For each={shown()} keyed={(page) => page.position}>
                {(page) => (
                  <li>
                    <a
                      href={pageHref(page())}
                      class="flex flex-col gap-1.5 rounded-lg p-1 transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                    >
                      <img
                        src={photoUrl('thumbs', page().key)}
                        alt=""
                        width={page().width}
                        height={page().height}
                        loading="lazy"
                        class="aspect-5/4 w-full rounded-sm border bg-muted object-cover"
                      />
                      <span class="flex min-h-5 items-center justify-between gap-1 text-xs">
                        <span class="text-muted-foreground tabular-nums">
                          {pageName(page().position, page().label)}
                        </span>
                        <Show when={page().records}>
                          {(records) => (
                            <Badge
                              variant="secondary"
                              aria-label={m.sources_records({ count: records() })}
                              title={m.sources_records({ count: records() })}
                            >
                              <CheckIcon aria-hidden="true" />
                              {records()}
                            </Badge>
                          )}
                        </Show>
                      </span>
                    </a>
                  </li>
                )}
              </For>
            </ul>
          </Show>
        </Show>
      </section>

      <Show when={props.canEdit}>
        <SourceDialog
          source={props.source}
          parishes={props.parishes}
          open={dialog() === 'edit'}
          onOpenChange={closeOn}
        />
        <DeleteDialog
          action={deleteSource}
          id={props.source.id}
          version={props.source.version}
          title={m.source_delete()}
          text={m.source_delete_text()}
          inUse={
            props.source.records
              ? m.source_delete_in_use({ count: props.source.records })
              : undefined
          }
          deleted={m.source_deleted({ title: props.source.title })}
          open={dialog() === 'delete'}
          onOpenChange={closeOn}
        />
      </Show>
    </>
  );
}

/** One of the source's figures, as shadcn's dashboard shows them: what it is, the number, a note (and `children`, a bar). */
function StatCard(props: {
  label: string;
  value: JSX.Element;
  note: string;
  children?: JSX.Element;
}) {
  return (
    <Card>
      <CardHeader>
        <CardDescription>{props.label}</CardDescription>
        <CardTitle class="text-2xl font-semibold tabular-nums">{props.value}</CardTitle>
      </CardHeader>
      <CardFooter class="flex-col items-start gap-2 text-sm">
        {props.children}
        <span class="text-muted-foreground">{props.note}</span>
      </CardFooter>
    </Card>
  );
}

/** A source without page photos: that it has none, and for admins the two ways to add them. */
function NoPhotos(props: { canEdit: boolean; onPhotos: () => void; onFolder: () => void }) {
  return (
    <Empty class="border border-dashed">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <ImageAddIcon aria-hidden="true" />
        </EmptyMedia>
        <EmptyTitle>{m.source_empty_title()}</EmptyTitle>
        <EmptyDescription>
          {props.canEdit ? m.source_empty_text() : m.source_empty_text_reader()}
        </EmptyDescription>
      </EmptyHeader>
      <Show when={props.canEdit}>
        <EmptyContent>
          <div class="flex flex-wrap justify-center gap-2">
            <Button onClick={() => props.onPhotos()}>
              <ImageAddIcon aria-hidden="true" />
              {m.source_photos_add()}
            </Button>
            <Button variant="outline" onClick={() => props.onFolder()}>
              <FolderIcon aria-hidden="true" />
              {m.source_photos_add_folder()}
            </Button>
          </div>
        </EmptyContent>
      </Show>
    </Empty>
  );
}

/**
 * The rest of what a source is, always in view: its type, parish, years,
 * language, archive reference and note, with Edit for admins (`onEdit`).
 */
function About(props: { source: SourcePagesData; onEdit?: () => void }) {
  const rows = (): { label: string; value: string | null }[] => [
    { label: m.sources_col_kind(), value: recordKindLabels[props.source.kind]() },
    { label: m.sources_col_parish(), value: localName(props.source.parish) || null },
    {
      label: m.sources_col_years(),
      value: yearSpan(props.source.yearFrom, props.source.yearTo) || null,
    },
    { label: m.source_about_language(), value: languageName(props.source.language) },
    { label: m.source_archive(), value: props.source.archiveReference },
    { label: m.form_note(), value: props.source.note },
  ];
  return (
    <Card class="min-w-0 flex-[1_1_20rem]">
      <CardHeader>
        <CardTitle>
          <h2>{m.source_about_title()}</h2>
        </CardTitle>
        <CardDescription>{m.source_about_text()}</CardDescription>
        <Show when={props.onEdit}>
          {(edit) => (
            <CardAction>
              <Button variant="outline" size="sm" onClick={() => edit()()}>
                <EditIcon aria-hidden="true" />
                {m.source_about_edit()}
              </Button>
            </CardAction>
          )}
        </Show>
      </CardHeader>
      <CardContent>
        <dl class="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-4 gap-y-3 text-sm">
          {/* Keyed by label: each read of the source makes the rows anew. */}
          <For each={rows()} keyed={(row) => row.label}>
            {(row) => (
              <>
                <dt class="text-muted-foreground">{row().label}</dt>
                <dd class="break-words whitespace-pre-line">
                  {row().value ?? <span class="text-muted-foreground">—</span>}
                </dd>
              </>
            )}
          </For>
        </dl>
      </CardContent>
    </Card>
  );
}
