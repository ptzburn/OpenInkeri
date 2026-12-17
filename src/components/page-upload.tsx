import { revalidate } from '@solidjs/router';
import {
  For,
  Show,
  createEffect,
  createMemo,
  createSignal,
  createStore,
  onCleanup,
  untrack,
} from 'solid-js';
import FolderIcon from '~icons/ri/folder-add-line';
import AddIcon from '~icons/ri/image-add-line';

import { TableBox } from '~/components/list-page';
import { type PageBody, canvasBody, photoBody } from '~/components/page-copies';
import { type PdfPages, isPdf, openPdf, sha256 } from '~/components/pdf-pages';
import { Button } from '~/components/ui/button';
import { Badge } from '~/components/ui/badge';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '~/components/ui/card';
import { Input } from '~/components/ui/input';
import { Progress } from '~/components/ui/progress';
import { Spinner } from '~/components/ui/spinner';
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '~/components/ui/table';
import { getSourcePages } from '~/data/sources';
import { FIELD_MAX } from '~/lib/field-limits';
import {
  PAGE_PHOTO_MAX_BYTES,
  type PageUploadResult,
  byFileName,
  pageLabelOf,
  pageUploadUrl,
} from '~/lib/photos';
import { cn } from '~/lib/utils';
import { m } from '~/paraglide/messages.js';

type Status = 'waiting' | 'uploading' | 'added' | 'skipped' | 'failed';

interface Row {
  id: number;
  /** What the list shows and the upload names it: the photo's file name, or the PDF's with its page. */
  name: string;
  /** A photo; or else a page (from 1) of a PDF, opened in `pdfs` under `pdf`. */
  file?: File;
  pdf?: { key: number; page: number };
  /** Its page as the register numbers it, as typed. */
  label: string;
  status: Status;
  /** Why it failed. */
  message?: string;
}

/** A PDF page pdf.js couldn't draw. */
class PdfPageError extends Error {}

/**
 * How many pages are made ready (hashed, drawn, their copies encoded) ahead
 * of the one being sent, so the browser's work overlaps the network's. The
 * sending itself stays one at a time: a page takes its place as it lands.
 */
const AHEAD = 2;

// The upload's form of the copies the browser made.
function copiesForm(copies: { page: Blob; thumb: Blob }) {
  const form = new FormData();
  form.append('page', copies.page, 'page.webp');
  form.append('thumb', copies.thumb, 'thumb.webp');
  return form;
}

const statusLabels: Record<Exclude<Status, 'failed'>, () => string> = {
  waiting: m.source_photos_waiting,
  uploading: m.source_photos_uploading,
  added: m.source_photos_added,
  skipped: m.source_photos_skipped,
};

// What a folder holds besides its photos and PDFs (.DS_Store, Thumbs.db)
// stays out.
const isPhoto = (file: File) =>
  file.type.startsWith('image/') || /\.(heic|heif|avif)$/i.test(file.name);

/** How a page's own buttons start choosing photos, in place of the upload's. */
export interface UploadControls {
  /** Opens the file picker: photos and PDFs. */
  photos: () => void;
  /** Opens the folder picker. */
  folder: () => void;
}

/**
 * An admin's adding of page photos to source `sourceId`, on its page: Add
 * photos and Add a folder pick them, listed in file-name order with the
 * page each name gives (~/lib/photos), which can be corrected. A PDF among
 * them is its pages, in its own order and unnumbered (./pdf-pages.ts).
 * Upload sends them one at a time (src/routes/api/sources/[id]/pages.ts),
 * as the copies the browser makes of each (./page-copies.ts; the next few
 * are made while one is sent), each added after the source's last page as
 * it lands, so its thumbnail shows. A photo (or a
 * PDF's page) already in the source is skipped, so a folder or a PDF added
 * again after an upload stopped (Stop, or leaving the page) picks up where
 * it was. Closing the tab while uploading asks first. With `controls` the
 * page's own buttons choose (a menu in its header): the upload hands them
 * its pickers and shows only its list.
 */
export default function PageUpload(props: {
  sourceId: number;
  controls?: (controls: UploadControls) => void;
}) {
  const [rows, setRows] = createStore<Row[]>([]);
  const [running, setRunning] = createSignal(false, { name: 'page-upload-running' });
  // Opening the PDFs just picked, to list their pages.
  const [reading, setReading] = createSignal(false, { name: 'page-upload-reading' });
  // The PDFs the list's pages are in, by key; closed when the list goes.
  const pdfs = new Map<number, PdfPages>();
  const closePdfs = () => {
    for (const pdf of pdfs.values()) pdf.close();
    pdfs.clear();
  };
  // Asked to stop after the photo being sent: by Stop, or by leaving.
  let stopping = false;
  let nextId = 1;
  let photosInput: HTMLInputElement | undefined;
  let folderInput: HTMLInputElement | undefined;

  const waiting = createMemo(() => rows.filter((r) => r.status === 'waiting').length, {
    name: 'page-upload-waiting',
  });
  const finished = createMemo(
    () => !running() && rows.length > 0 && !rows.some((r) => r.status === 'waiting'),
    { name: 'page-upload-finished' },
  );
  const count = (status: Status) => rows.filter((r) => r.status === status).length;
  // How many have been dealt with: sent, or told why not.
  const handled = () => rows.length - waiting() - count('uploading');
  // Handed over once: the page's buttons stand in for these.
  const handOver = untrack(() => props.controls);
  // No new choice while photos are read or sent, as the buttons are disabled then.
  const free = () => !running() && !reading();
  handOver?.({
    photos: () => free() && photosInput?.click(),
    folder: () => free() && folderInput?.click(),
  });

  onCleanup(() => {
    stopping = true;
    closePdfs();
  });
  // Closing or reloading the tab mid-upload gets the browser's warning.
  createEffect(
    () => running(),
    (on) => {
      if (!on) return;
      const warn = (event: BeforeUnloadEvent) => event.preventDefault();
      window.addEventListener('beforeunload', warn);
      return () => window.removeEventListener('beforeunload', warn);
    },
  );

  const choose = async (input: HTMLInputElement) => {
    const files = [...(input.files ?? [])]
      .filter((file) => isPhoto(file) || isPdf(file))
      .sort((a, b) => byFileName(a.name, b.name));
    input.value = ''; // the same files can be chosen again
    // Each PDF opened first, for its pages; one pdf.js can't read is a row
    // that says so.
    setReading(true);
    const opened = new Map<File, PdfPages | null>();
    for (const file of files.filter(isPdf)) {
      opened.set(file, await openPdf(file).catch(() => null));
    }
    setReading(false);
    setRows((draft) => {
      // A finished list gives way to the new one.
      if (!draft.some((r) => r.status === 'waiting')) {
        draft.length = 0;
        closePdfs();
      }
      for (const file of files) {
        const pdf = opened.get(file);
        if (pdf === undefined) {
          const tooLarge = file.size > PAGE_PHOTO_MAX_BYTES;
          draft.push({
            id: nextId++,
            name: file.name,
            file,
            label: pageLabelOf(file.name) ?? '',
            status: tooLarge ? 'failed' : 'waiting',
            message: tooLarge ? m.source_photo_too_large() : undefined,
          });
        } else if (pdf === null) {
          draft.push({
            id: nextId++,
            name: file.name,
            label: '',
            status: 'failed',
            message: m.source_pdf_unreadable(),
          });
        } else {
          const key = nextId++;
          pdfs.set(key, pdf);
          for (let page = 1; page <= pdf.count; page++) {
            draft.push({
              id: nextId++,
              name: m.source_pdf_page({ file: file.name, page }),
              pdf: { key, page },
              label: '',
              status: 'waiting',
            });
          }
        }
      }
    });
  };

  const update = (id: number, change: Partial<Row>) =>
    setRows((draft) => {
      const row = draft.find((r) => r.id === id);
      if (row) Object.assign(row, change);
    });

  // What a row uploads (its copies, or the original) and its hash.
  const prepare = async (row: Row): Promise<{ body: PageBody; hash: string }> => {
    if (row.file) {
      const [body, hash] = await Promise.all([
        photoBody(row.file),
        row.file.arrayBuffer().then(sha256),
      ]);
      return { body, hash };
    }
    const pdf = pdfs.get(row.pdf!.key)!;
    const page = row.pdf!.page;
    try {
      const [body, hash] = await Promise.all([pdf.draw(page).then(canvasBody), pdf.hash(page)]);
      return { body, hash };
    } catch {
      throw new PdfPageError();
    }
  };

  const upload = async () => {
    stopping = false;
    setRunning(true);
    const queue = rows.filter((r) => r.status === 'waiting');
    // Each row's preparation, started at most AHEAD rows before its turn.
    const ready = new Map<number, ReturnType<typeof prepare>>();
    const readied = (row: Row) => {
      let prepared = ready.get(row.id);
      if (!prepared) {
        prepared = prepare(row);
        // A failure is told when its row's turn comes.
        prepared.catch(() => {});
        ready.set(row.id, prepared);
      }
      return prepared;
    };
    for (const [at, row] of queue.entries()) {
      if (stopping) break;
      for (const next of queue.slice(at + 1, at + 1 + AHEAD)) void readied(next);
      update(row.id, { status: 'uploading' });
      let result: PageUploadResult;
      try {
        const { body, hash } = await readied(row);
        const response = await fetch(
          pageUploadUrl(props.sourceId, { name: row.name, label: row.label.trim() || null, hash }),
          'copies' in body
            ? { method: 'POST', body: copiesForm(body.copies) }
            : {
                method: 'POST',
                body: body.original,
                headers: { 'content-type': body.original.type || 'application/octet-stream' },
              },
        );
        result = (await response.json()) as PageUploadResult;
      } catch (error) {
        result = {
          status: 'refused',
          message: error instanceof PdfPageError ? m.source_pdf_unreadable() : m.form_failed(),
        };
      }
      ready.delete(row.id);
      if (result.status === 'refused') {
        update(row.id, { status: 'failed', message: result.message });
      } else {
        update(row.id, { status: result.status });
        // Its thumbnail joins the source's pages.
        if (result.status === 'added') revalidate(getSourcePages.keyFor(props.sourceId));
      }
    }
    setRunning(false);
  };

  return (
    <>
      <div class={handOver ? 'contents' : 'flex flex-wrap gap-2'}>
        <Show when={!handOver}>
          <Button
            variant="outline"
            size="sm"
            disabled={running() || reading()}
            onClick={() => photosInput?.click()}
          >
            <Show when={reading()} fallback={<AddIcon aria-hidden="true" />}>
              <Spinner aria-hidden="true" />
            </Show>
            {m.source_photos_add()}
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={running() || reading()}
            onClick={() => folderInput?.click()}
          >
            <FolderIcon aria-hidden="true" />
            {m.source_photos_add_folder()}
          </Button>
        </Show>
        <Show when={reading()}>
          <span role="status" class="self-center text-sm text-muted-foreground">
            {m.source_pdf_reading()}
          </span>
        </Show>
        <input
          ref={(el) => (photosInput = el)}
          type="file"
          accept="image/*,.heic,.heif,application/pdf,.pdf"
          multiple
          class="hidden"
          aria-label={m.source_photos_add()}
          onChange={(event) => void choose(event.currentTarget)}
        />
        <input
          ref={(el) => {
            folderInput = el;
            el.webkitdirectory = true;
          }}
          type="file"
          class="hidden"
          aria-label={m.source_photos_add_folder()}
          onChange={(event) => void choose(event.currentTarget)}
        />
      </div>
      <Show when={rows.length}>
        <section aria-label={m.source_photos_add()}>
          <Card>
            <CardHeader>
              <CardTitle>
                <h2>{m.source_photos_adding({ count: rows.length })}</h2>
              </CardTitle>
              <CardDescription>{m.source_photos_hint()}</CardDescription>
              <Show when={running() || finished()}>
                <CardAction>
                  <Badge variant="outline" class="tabular-nums">
                    {m.source_photos_progress({ done: handled(), count: rows.length })}
                  </Badge>
                </CardAction>
              </Show>
            </CardHeader>
            <CardContent class="flex flex-col gap-4">
              <Show when={running() || finished()}>
                <Progress
                  value={Math.round((100 * handled()) / rows.length)}
                  aria-label={m.source_photos_progress({ done: handled(), count: rows.length })}
                />
              </Show>
              <TableBox>
                <TableHeader>
                  <TableRow>
                    <TableHead>{m.source_photos_col_file()}</TableHead>
                    <TableHead>{m.record_edit_page()}</TableHead>
                    <TableHead>{m.source_photos_col_status()}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <For each={rows} keyed={(row) => row.id}>
                    {(row) => (
                      <TableRow>
                        <TableCell class="max-w-64 truncate" title={row().name}>
                          {row().name}
                        </TableCell>
                        <TableCell>
                          <Input
                            class="h-8 w-28"
                            value={row().label}
                            maxlength={FIELD_MAX.line}
                            disabled={row().status !== 'waiting'}
                            aria-label={`${m.record_edit_page()}: ${row().name}`}
                            onValueChange={(label) => update(row().id, { label })}
                          />
                        </TableCell>
                        <TableCell
                          class={cn({
                            'text-destructive': row().status === 'failed',
                            'text-emerald-700 dark:text-emerald-500': row().status === 'added',
                            'text-muted-foreground': row().status === 'waiting',
                          })}
                        >
                          <span class="inline-flex items-center gap-1.5">
                            <Show when={row().status === 'uploading'}>
                              <Spinner aria-hidden="true" />
                            </Show>
                            {row().status === 'failed'
                              ? row().message
                              : statusLabels[row().status as Exclude<Status, 'failed'>]()}
                          </span>
                        </TableCell>
                      </TableRow>
                    )}
                  </For>
                </TableBody>
              </TableBox>
            </CardContent>
            <CardFooter class="flex-wrap gap-3 border-t">
              <Show when={finished()}>
                <p role="status" class="text-sm">
                  {m.source_photos_done({
                    added: count('added'),
                    skipped: count('skipped'),
                    failed: count('failed'),
                  })}
                </p>
              </Show>
              <div class="ml-auto flex flex-wrap justify-end gap-2">
                <Show
                  when={running()}
                  fallback={
                    <Button
                      variant="outline"
                      onClick={() => {
                        setRows((draft) => void (draft.length = 0));
                        closePdfs();
                      }}
                    >
                      {finished() ? m.source_photos_close() : m.form_cancel()}
                    </Button>
                  }
                >
                  <Button variant="outline" onClick={() => (stopping = true)}>
                    {m.source_photos_stop()}
                  </Button>
                </Show>
                <Show when={waiting() || running()}>
                  <Button disabled={running()} onClick={() => void upload()}>
                    <Show when={running()}>
                      <Spinner aria-hidden="true" />
                    </Show>
                    {m.source_photos_upload({ count: waiting() })}
                  </Button>
                </Show>
              </div>
            </CardFooter>
          </Card>
        </section>
      </Show>
    </>
  );
}
