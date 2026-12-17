import { For, createMemo, createUniqueId, Show, untrack } from 'solid-js';

import { FIELD_MAX } from '~/lib/field-limits';
import {
  BusySpinner,
  FieldError,
  FormAlert,
  Select,
  TextArea,
  TextInput,
  ariaInvalid,
  useEditForm,
  useFormDone,
} from '~/components/form-fields';
import { recordKindLabels, sourceLanguageLabels } from '~/components/labels';
import { type Lookup, LookupField, namedRow } from '~/components/lookup-field';
import { parishLookup } from '~/components/new-row-fields';
import { Button } from '~/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '~/components/ui/dialog';
import { Field, FieldDescription, FieldLabel } from '~/components/ui/field';
import { NativeSelect, NativeSelectOption } from '~/components/ui/native-select';
import type { ParishOption } from '~/data/parishes';
import { type SourceEditData, saveSource } from '~/data/sources';
import { recordKinds, sourceLanguages } from '~/lib/record-kinds';
import { m } from '~/paraglide/messages.js';

// What a new source's form starts from: a baptism register in Russian.
const blank: SourceEditData = {
  id: 0,
  version: 0,
  title: '',
  kind: 'baptisms',
  parishId: null,
  archiveReference: null,
  yearFrom: null,
  yearTo: null,
  language: 'ru',
  note: null,
  records: 0,
};

/**
 * The admin's dialog (a sheet on a phone) for one source, or for a new one
 * when `source` is null: its title, type, parish, years, language, archive
 * reference and note, opened from the list's row menu, Add source, or the
 * source's own page. It starts from the source as the page that opens it
 * has it, and offers the `parishes` that page loaded, so it opens on its
 * fields with nothing left to wait for. It posts to saveSource. An edit
 * closes with a toast and the page shows the new values; a new source opens
 * on its page. A save the server refuses keeps the dialog open as typed,
 * says why and marks the fields at fault (one changed meanwhile among them,
 * by its version). While records belong to the source its type is fixed.
 */
export default function SourceDialog(props: {
  source: SourceEditData | null;
  parishes: ParishOption[] | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={props.open} onOpenChange={(open) => props.onOpenChange(open)}>
      <DialogContent
        showCloseButton={false}
        class="sm:not-sheet:max-w-2xl not-sheet:max-h-[calc(100dvh-2rem)] not-sheet:overflow-y-auto"
      >
        <DialogHeader>
          <DialogTitle>{props.source ? m.source_edit_title() : m.source_new_title()}</DialogTitle>
          <DialogDescription>{props.source?.title ?? m.source_about_text()}</DialogDescription>
        </DialogHeader>
        {/* The content mounts as the dialog opens, so the form starts from
            the source it opened for. */}
        <SourceForm
          source={props.source}
          parishes={props.parishes}
          onClose={() => props.onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

function SourceForm(props: {
  source: SourceEditData | null;
  parishes: ParishOption[] | undefined;
  onClose: () => void;
}) {
  // The source as the dialog opened on it: a page that reloads it meanwhile
  // (a photo uploaded) leaves what is being typed alone.
  const s = untrack(() => props.source) ?? blank;
  // This form's refused saves (the latest shown, its fields marked), and a
  // toast naming the source once saved (a new title shows), as the dialog
  // closes.
  const { isThisForm, error, invalid } = useEditForm(
    saveSource,
    () => s.id || undefined,
    (form) => {
      const posted = form.get('title');
      const title = typeof posted === 'string' ? posted.trim() : '';
      return s.id ? m.source_saved({ title }) : m.source_created({ title });
    },
  );
  useFormDone(saveSource, isThisForm, () => props.onClose());
  // The parishes to link to, by either name; a new one can be added here.
  const parishChoices = createMemo((): Lookup => parishLookup(props.parishes, invalid), {
    name: 'source-parish-lookup',
  });
  const kindId = createUniqueId();

  return (
    // While a save is in flight the router marks the form aria-busy. Its
    // parts lay out as the dialog's own.
    <form method="post" action={saveSource} class="group contents">
      <input type="hidden" name="id" value={s.id || ''} />
      <input type="hidden" name="version" value={s.version} />
      <div class="grid gap-x-4 gap-y-6 sm:grid-cols-2">
        <div class="sm:col-span-2">
          <TextInput
            name="title"
            label={m.sources_col_title()}
            value={s.title}
            required
            maxlength={FIELD_MAX.line}
            invalid={invalid('title')}
          />
        </div>
        {/* A disabled select posts nothing: its value rides along hidden. */}
        <Show when={s.records > 0}>
          <input type="hidden" name="kind" value={s.kind} />
        </Show>
        <Field>
          <FieldLabel for={kindId}>{m.sources_col_kind()}</FieldLabel>
          <NativeSelect
            id={kindId}
            name={s.records > 0 ? undefined : 'kind'}
            disabled={s.records > 0}
            class="peer w-full"
            aria-invalid={ariaInvalid(invalid('kind'))}
          >
            <For each={recordKinds}>
              {(k) => (
                <NativeSelectOption value={k} selected={k === s.kind}>
                  {recordKindLabels[k]()}
                </NativeSelectOption>
              )}
            </For>
          </NativeSelect>
          <FieldError fault={invalid('kind')} />
          <Show when={s.records > 0}>
            <FieldDescription>{m.source_kind_locked()}</FieldDescription>
          </Show>
        </Field>
        <LookupField
          textName="parishText"
          linksOnly
          maxlength={FIELD_MAX.line}
          idName="parishId"
          label={m.sources_col_parish()}
          text={namedRow(props.parishes, s.parishId)}
          id={s.parishId}
          lookup={parishChoices()}
          invalid={invalid}
        />
        <TextInput
          name="yearFrom"
          label={m.source_year_from()}
          value={s.yearFrom === null ? null : String(s.yearFrom)}
          pattern="\d{4}"
          maxlength={4}
          inputmode="numeric"
          error={m.source_year_hint()}
          invalid={invalid('yearFrom')}
        />
        <TextInput
          name="yearTo"
          label={m.source_year_to()}
          value={s.yearTo === null ? null : String(s.yearTo)}
          pattern="\d{4}"
          maxlength={4}
          inputmode="numeric"
          error={m.source_year_hint()}
          invalid={invalid('yearTo')}
        />
        <Select
          name="language"
          label={m.source_language()}
          value={s.language}
          none={m.form_none()}
          options={sourceLanguages.map((l) => ({
            value: l,
            label: sourceLanguageLabels[l](),
          }))}
          invalid={invalid('language')}
        />
        <TextInput
          name="archiveReference"
          label={m.source_archive()}
          value={s.archiveReference}
          hint={m.source_archive_hint()}
          maxlength={FIELD_MAX.line}
          invalid={invalid('archiveReference')}
        />
        <TextArea
          name="note"
          label={m.form_note()}
          value={s.note}
          rows={3}
          maxlength={FIELD_MAX.text}
          invalid={invalid('note')}
          class="sm:col-span-2"
        />
      </div>
      <Show when={error()}>{(error) => <FormAlert>{error().message}</FormAlert>}</Show>
      <DialogFooter>
        <Button variant="outline" onClick={() => props.onClose()}>
          {m.form_cancel()}
        </Button>
        <Button type="submit">
          <BusySpinner />
          {m.form_save()}
        </Button>
      </DialogFooter>
    </form>
  );
}
