import { type FormAction, useSubmissions } from '@solidjs/router';
import { For, Show, createMemo, createSignal, createUniqueId, untrack } from 'solid-js';
import type { JSX } from '@solidjs/web';
import CloseIcon from '~icons/ri/close-line';

import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from '~/components/responsive-dialog';
import { Alert, AlertDescription } from '~/components/ui/alert';
import { Badge } from '~/components/ui/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '~/components/ui/card';
import { Button } from '~/components/ui/button';
import { ButtonGroup } from '~/components/ui/button-group';
import { Checkbox } from '~/components/ui/checkbox';
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError as UiFieldError,
  FieldLabel,
} from '~/components/ui/field';
import { Input } from '~/components/ui/input';
import { NativeSelect, NativeSelectOption } from '~/components/ui/native-select';
import { Spinner } from '~/components/ui/spinner';
import { Textarea } from '~/components/ui/textarea';
import { FIELD_MAX } from '~/lib/field-limits';
import { cn } from '~/lib/utils';
import { localName } from '~/lib/format';
import type { FormError } from '~/lib/form-error';
import { CYRILLIC_NAME_PATTERN, LATIN_NAME_PATTERN } from '~/lib/name-scripts';
import { foldForSearch } from '~/lib/search-text';
import { useToast } from '~/components/toaster';
import { m } from '~/paraglide/messages.js';

// What the admins' edit forms share: their refused saves, their fields (a
// label above the control, and under it why its value is wrong) and the
// Save and Cancel bar.

/**
 * Why a field is at fault: undefined while it's fine; after a refused save,
 * the server's reason for it, or '' when the server gave none of its own.
 */
export type Fault = string | undefined;

/**
 * The latest refused save of one form, for an action whose forms post a
 * FormError when refused. `isThisForm` picks this form's submissions out of
 * the action's (by the row id it posted, say). A save that succeeds
 * redirects, so it never lands here; each new save clears the old refusals
 * as it starts.
 */
export function useFormErrors<U>(
  action: FormAction<[FormData], U>,
  isThisForm: (form: FormData) => boolean,
) {
  const submissions = useSubmissions(action, ([form]) => isThisForm(form));
  action.onSubmit(() => {
    for (const submission of submissions) submission.clear();
  });
  const error = () => submissions.at(-1)?.error as FormError | undefined;
  /** Why the latest refusal named this field, if it did. */
  const invalid = (field: string): Fault => error()?.fields?.[field];
  return { error, invalid };
}

/**
 * Calls `done` with the posted form when one of this form's submissions of
 * `action` goes through (settles without an error), e.g. to show a toast. It runs after the
 * action's redirect, when the page that posted may already be disposed:
 * reading its props still works, but anything that needs an owner (useToast()
 * and other useContext calls, new signals or memos) must happen in the
 * component body, with `done` only calling what that returned.
 */
export function useFormDone<U>(
  action: FormAction<[FormData], U>,
  isThisForm: (form: FormData) => boolean,
  done: (form: FormData) => void,
) {
  action.onSettled((submission) => {
    const [form] = submission.input;
    if (!submission.error && isThisForm(form)) done(form);
  });
}

/**
 * What an edit form shares: which of `action`'s submissions are its own (by
 * the row id it posted; '' for a new row), its refused saves (`error`, and
 * `invalid` by field) and a toast saying `saved` once a save goes through.
 * Call it in the component body: the hooks need an owner.
 */
export function useEditForm<U>(
  action: FormAction<[FormData], U>,
  id: () => number | undefined,
  saved: (form: FormData) => string,
) {
  const isThisForm = (form: FormData) => form.get('id') === (id() ? String(id()) : '');
  const { error, invalid } = useFormErrors(action, isThisForm);
  const toast = useToast();
  useFormDone(action, isThisForm, (form) => toast(saved(form)));
  return { isThisForm, error, invalid };
}

/**
 * The name a parish or locality form posted (its nameRu and nameFi fields),
 * in the reader's language, for a toast after the save: what the admin
 * typed, so a rename shows the new name.
 */
export function postedName(form: FormData): string {
  const posted = (field: string) => {
    const value = form.get(field);
    return (typeof value === 'string' && value.trim()) || null;
  };
  return localName({ ru: posted('nameRu'), fi: posted('nameFi') });
}

/**
 * The bottom of an edit form: why the last save was refused, Cancel (a link
 * back) and Save; with `saveAndNext`, also Save and add next, which posts
 * `next=on`. While a save is in flight the router marks the form
 * aria-busy, which shows the spinner and stops further clicks: the form has
 * the `group` class, with the bar inside it; or, for a bar outside its form
 * (a panel's footer, given the form's id as `form`, which its buttons
 * submit), a `group` ancestor holds both. A form that pins the bar to the
 * window's bottom passes `saveBarClass(...)`.
 */
export function FormActions(props: {
  error?: FormError;
  cancelHref: string;
  saveAndNext?: boolean;
  /** Which button is the primary one; Save unless said otherwise. */
  primary?: 'save' | 'next';
  class?: string;
  /** The id of the form to submit, where the bar is outside it. */
  form?: string;
  /** Without Cancel: where the page has its own way back (a tab). */
  noCancel?: boolean;
}) {
  // Dimmed and deaf while its form posts (a bar outside its form can't use
  // app.css's form[aria-busy] rule).
  const busy =
    'group-has-[form[aria-busy]]:pointer-events-none group-has-[form[aria-busy]]:opacity-60';
  return (
    <div class={['flex flex-col gap-3', props.class]}>
      <Show when={props.error}>{(error) => <FormAlert>{error().message}</FormAlert>}</Show>
      {/* Save comes first, drawn last: Enter in a field submits with the
          form's first button, which should be a plain Save (even where Save
          and next is the primary one). */}
      <div class="flex flex-row-reverse flex-wrap justify-start gap-2">
        <Button
          type="submit"
          form={props.form}
          variant={props.primary === 'next' ? 'outline' : 'default'}
          class={busy}
        >
          <BusySpinner />
          {m.form_save()}
        </Button>
        <Show when={props.saveAndNext}>
          <Button
            type="submit"
            form={props.form}
            name="next"
            value="on"
            variant={props.primary === 'next' ? 'default' : 'outline'}
            // The primary button is drawn at the end (the row is reversed).
            class={cn(busy, props.primary === 'next' && 'order-first')}
          >
            {m.form_save_and_next()}
          </Button>
        </Show>
        <Show when={!props.noCancel}>
          <Button render={(part) => <a {...part} href={props.cancelHref} />} variant="outline">
            {m.form_cancel()}
          </Button>
        </Show>
      </div>
    </div>
  );
}

/**
 * The spinner in a submit button, shown while its form posts (the router
 * marks the form aria-busy): the button's form is a `group`, or a `group`
 * holds both the form and the bar outside it.
 */
export function BusySpinner() {
  return (
    <Spinner
      class="hidden group-aria-busy:inline-block group-has-[form[aria-busy]]:inline-block"
      aria-hidden="true"
    />
  );
}

/** Why a save or a delete was refused, or what stands in its way (`warning`). */
export function FormAlert(props: { warning?: boolean; children: JSX.Element }) {
  return (
    <Alert role="alert" variant={props.warning ? 'default' : 'destructive'}>
      <AlertDescription>{props.children}</AlertDescription>
    </Alert>
  );
}

/**
 * FormActions pinned to the window's bottom while the form scrolls, over the
 * page's padding, as tall as the header (h-12). Where nothing follows the form (`last`: a new
 * row, with no Delete section) it reaches the page's bottom edge too.
 */
export const saveBarClass = (last: boolean) =>
  [
    'sticky bottom-0 z-10 -mx-4 min-h-12 justify-center border-t bg-background px-4 md:-mx-6 md:px-6',
    last ? '-mb-4 md:-mb-6' : '',
  ].join(' ');

/**
 * An edit form's card, as shadcn's forms sit: its fields (`children`) in the
 * card, and its FormActions (`actions`) in the footer under a line.
 */
export function FormCard(props: { children: JSX.Element; actions: JSX.Element; class?: string }) {
  return (
    <Card class={props.class}>
      <CardContent>{props.children}</CardContent>
      <CardFooter class="border-t">{props.actions}</CardFooter>
    </Card>
  );
}

/**
 * Why a field's value is wrong, right after its control (or the box around
 * it), which is the `peer` it follows. It shows while the control is
 * invalid: to the browser (`required`, `pattern`), once the admin has left
 * it or tried to save, or to the server (`aria-invalid`, from `fault`). It
 * says the server's reason, else `error`, else to check the value. Not an
 * alert: the form's own alert says a save was refused.
 */
export function FieldError(props: { fault: Fault; error?: string }) {
  return (
    <UiFieldError
      role={undefined}
      class="hidden peer-user-invalid:block peer-aria-invalid:block peer-has-[:user-invalid]:block peer-has-[[aria-invalid=true]]:block"
    >
      {props.fault || props.error || m.form_field_invalid()}
    </UiFieldError>
  );
}

/** The aria-invalid of a control the server refused. */
export const ariaInvalid = (fault: Fault) => (fault === undefined ? undefined : 'true');

/**
 * The asterisk after a required field's label. Hidden from screen readers:
 * they say "required" from the input's own attribute.
 */
export function RequiredMark() {
  return (
    <span class="-ms-1.5 text-destructive" aria-hidden="true">
      *
    </span>
  );
}

export function TextInput(props: {
  name: string;
  label: string;
  value: string | null | undefined;
  invalid: Fault;
  required?: boolean;
  maxlength?: number;
  pattern?: string;
  inputmode?: 'numeric';
  hint?: string;
  /** What a value the browser rejects should be, e.g. "Four digits". */
  error?: string;
  /** Told what is typed, for a form that follows the value (the coordinates' map). */
  onInput?: (value: string) => void;
}) {
  // The value given, then as typed until the value given changes. Held here
  // because the input's bindings re-run together: when a refused save marks
  // it aria-invalid, the value it writes back is the one typed.
  const [value, setValue] = createSignal(() => props.value ?? '', { name: 'text-input' });
  const id = createUniqueId();
  return (
    <Field>
      <FieldLabel for={id}>
        {props.label}
        <Show when={props.required}>
          <RequiredMark />
        </Show>
      </FieldLabel>
      <Input
        id={id}
        name={props.name}
        value={value()}
        required={props.required}
        maxlength={props.maxlength ?? FIELD_MAX.text}
        pattern={props.pattern}
        inputmode={props.inputmode}
        class="peer"
        aria-invalid={ariaInvalid(props.invalid)}
        // UI SDK's Input is controlled through onValueChange: a value set
        // from onInput is undone as it is typed.
        onValueChange={(typed) => {
          setValue(typed);
          props.onInput?.(typed);
        }}
      />
      <FieldError fault={props.invalid} error={props.error} />
      <Show when={props.hint}>{(hint) => <FieldDescription>{hint()}</FieldDescription>}</Show>
    </Field>
  );
}

/**
 * A parish's or locality's names: the Russian one, required and in Cyrillic,
 * and the Finnish one, in Latin letters (~/lib/name-scripts). `onInput` is
 * told what is typed in either, for a form that follows the values.
 */
export function NamePair(props: {
  nameRu: string | null;
  nameFi: string | null;
  invalid: (field: string) => Fault;
  onInput?: (field: 'nameRu' | 'nameFi', value: string) => void;
}) {
  return (
    <>
      <TextInput
        name="nameRu"
        label={m.form_name_ru()}
        value={props.nameRu}
        pattern={CYRILLIC_NAME_PATTERN}
        error={m.form_name_ru_script()}
        required
        maxlength={FIELD_MAX.line}
        invalid={props.invalid('nameRu')}
        onInput={(value) => props.onInput?.('nameRu', value)}
      />
      <TextInput
        name="nameFi"
        label={m.form_name_fi()}
        value={props.nameFi}
        pattern={LATIN_NAME_PATTERN}
        error={m.form_name_fi_script()}
        maxlength={FIELD_MAX.line}
        invalid={props.invalid('nameFi')}
        onInput={(value) => props.onInput?.('nameFi', value)}
      />
    </>
  );
}

export function TextArea(props: {
  name: string;
  label: string;
  value: string | null | undefined;
  invalid: Fault;
  rows: number;
  maxlength?: number;
  hint?: string;
  /** The wrapper's classes, e.g. a grid column span. */
  class?: string;
}) {
  const id = createUniqueId();
  return (
    <Field class={props.class}>
      <FieldLabel for={id}>{props.label}</FieldLabel>
      <Textarea
        id={id}
        name={props.name}
        rows={props.rows}
        maxlength={props.maxlength}
        class="peer"
        aria-invalid={ariaInvalid(props.invalid)}
      >
        {props.value ?? ''}
      </Textarea>
      <FieldError fault={props.invalid} />
      <Show when={props.hint}>{(hint) => <FieldDescription>{hint()}</FieldDescription>}</Show>
    </Field>
  );
}

/**
 * A list of short texts, each a chip with a button that takes it off, and a
 * field (with Add, or Enter) that puts another on: trimmed, its spaces
 * collapsed, never empty, and not one already there (by search's folding:
 * case, ё = е), which the field says instead, marking the one there. Posted
 * as `name`, one a line, which is what the server reads; a text typed and
 * not yet added goes with it, so a save doesn't lose it. Before JavaScript
 * loads the list posts as it was loaded. `invalid` is the server's refusal
 * of the whole.
 */
export function TextListField(props: {
  name: string;
  label: string;
  values: string[];
  /** The field's accessible name: "New spelling". */
  inputLabel: string;
  maxlength: number;
  invalid: Fault;
  hint?: string;
  /** The wrapper's classes, e.g. a grid column span. */
  class?: string;
}) {
  // The form is keyed by its record, so this starts from it once.
  const [values, setValues] = createSignal(() => [...props.values], { name: 'text-list' });
  const [draft, setDraft] = createSignal('', { name: 'text-list-draft' });
  // The value already there that the field's text repeats.
  const [repeated, setRepeated] = createSignal<string | null>(null, {
    name: 'text-list-repeated',
  });
  const tidy = (text: string) => text.replace(/\s+/g, ' ').trim();
  const there = (text: string) => {
    const key = foldForSearch(text);
    return values().find((value) => foldForSearch(value) === key);
  };
  let input: HTMLInputElement | undefined;
  // From the field as it is (not its signal, which a keystroke updates on
  // the next microtask).
  const add = () => {
    const text = tidy(input?.value ?? draft());
    if (!text) return;
    const existing = there(text);
    if (existing !== undefined) {
      setRepeated(existing);
      return;
    }
    setValues((list) => [...list, text]);
    // Emptied here as well as through the signal: a keystroke not yet
    // committed to it would otherwise be what the binding writes over.
    if (input) input.value = '';
    setDraft('');
  };
  // What the form posts: the list, and a text typed but not yet added.
  const posted = () => {
    const text = tidy(draft());
    return (text && there(text) === undefined ? [...values(), text] : values()).join('\n');
  };
  const inputId = createUniqueId();

  return (
    <Field class={props.class}>
      <FieldLabel for={inputId}>{props.label}</FieldLabel>
      <input type="hidden" name={props.name} value={posted()} />
      <Show when={values().length}>
        <ul class="flex flex-wrap gap-1.5">
          <For each={values()}>
            {(value) => (
              <li>
                <Badge
                  variant={repeated() === value ? 'destructive' : 'secondary'}
                  class="h-6 gap-0.5 pr-0.5"
                >
                  {value}
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    class="size-5 rounded-full"
                    aria-label={m.form_list_remove({ value })}
                    title={m.form_list_remove({ value })}
                    onClick={() => {
                      setValues((list) => list.filter((other) => other !== value));
                      if (repeated() === value) setRepeated(null);
                    }}
                  >
                    <CloseIcon class="size-3" aria-hidden="true" />
                  </Button>
                </Badge>
              </li>
            )}
          </For>
        </ul>
      </Show>
      <ButtonGroup class="peer w-full">
        <Input
          ref={(el) => (input = el)}
          id={inputId}
          type="text"
          value={draft()}
          maxlength={props.maxlength}
          aria-label={props.inputLabel}
          aria-invalid={ariaInvalid(props.invalid)}
          onValueChange={(typed) => {
            setDraft(typed);
            setRepeated(null);
          }}
          onKeyDown={(event) => {
            // Enter adds the text instead of submitting the form.
            if (event.key !== 'Enter') return;
            event.preventDefault();
            add();
          }}
        />
        <Button variant="outline" onClick={add}>
          {m.form_list_add()}
        </Button>
      </ButtonGroup>
      <Show when={repeated()}>
        {(value) => (
          <p role="alert" class="text-sm text-destructive">
            {m.form_list_repeated({ value: value() })}
          </p>
        )}
      </Show>
      <FieldError fault={props.invalid} />
      <Show when={props.hint}>{(hint) => <FieldDescription>{hint()}</FieldDescription>}</Show>
    </Field>
  );
}

type Option = { value: string | number; label: string };

// A <select> with the current value's option marked selected; `none` adds
// an empty first option (sent as '', read as "none").
export function Select(props: {
  name: string;
  label: string;
  value: string | number | null | undefined;
  options: Option[];
  none?: string;
  invalid: Fault;
  /** Told the value chosen, for a form that follows it (the coordinates' status). */
  onChange?: (value: string) => void;
  /** The wrapper's classes, e.g. a grid column span. */
  class?: string;
}) {
  const current = () => String(props.value ?? '');
  const id = createUniqueId();
  return (
    <Field class={props.class}>
      <FieldLabel for={id}>{props.label}</FieldLabel>
      <NativeSelect
        id={id}
        name={props.name}
        class="peer w-full"
        aria-invalid={ariaInvalid(props.invalid)}
        onChange={(event) => props.onChange?.(event.currentTarget.value)}
      >
        <Show when={props.none}>
          {(label) => (
            <NativeSelectOption value="" selected={current() === ''}>
              {label()}
            </NativeSelectOption>
          )}
        </Show>
        <For each={props.options}>
          {(option) => (
            <NativeSelectOption value={option.value} selected={current() === String(option.value)}>
              {option.label}
            </NativeSelectOption>
          )}
        </For>
      </NativeSelect>
      <FieldError fault={props.invalid} />
    </Field>
  );
}

/**
 * A box to tick, its label beside it and a `hint` under that. It posts
 * `name` as "on" while ticked: UI SDK's checkbox is a button with a hidden
 * native one beside it, which the form posts; the label names the button.
 * `checked` and `onChange` follow it, for a form that does;
 * `defaultChecked` only starts it.
 */
export function CheckboxField(props: {
  name: string;
  label: string;
  checked?: boolean;
  defaultChecked?: boolean;
  onChange?: (checked: boolean) => void;
  hint?: string;
  /** The wrapper's classes, e.g. a grid column span. */
  class?: string;
}) {
  const id = createUniqueId();
  return (
    <Field orientation="horizontal" class={props.class}>
      <Checkbox
        id={id}
        name={props.name}
        checked={props.checked}
        defaultChecked={props.defaultChecked}
        onCheckedChange={(checked) => props.onChange?.(checked === true)}
      />
      <FieldContent>
        <FieldLabel for={id} class="font-normal">
          {props.label}
        </FieldLabel>
        <Show when={props.hint}>{(hint) => <FieldDescription>{hint()}</FieldDescription>}</Show>
      </FieldContent>
    </Field>
  );
}

/**
 * The confirmation of a delete (a dialog, or a drawer on a phone), for an
 * action whose form posts `id`, `version` (for a row that has one) and
 * `confirm=on`: its title and text, what still depends on the row (`inUse`,
 * which leaves only Cancel), Cancel (also Escape, a click outside, a swipe
 * down) and the delete; the server checks the confirmation again, and what
 * depends on the row, in case something was linked since. A refused delete
 * says why in the dialog, which stays open. A delete that went through
 * shows `deleted` as a toast on the page its action redirects to. It is
 * open while `open`; closing asks `onOpenChange`. One dialog can serve a
 * list, its props following the row to delete.
 */
export function DeleteDialog<U>(props: {
  action: FormAction<[FormData], U>;
  id: number;
  version?: number;
  title: string;
  text: string;
  inUse?: string;
  deleted: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Further hidden fields the action reads. */
  children?: JSX.Element;
}) {
  // A dialog posts to one action for its life: read it once.
  const action = untrack(() => props.action);
  const isThisForm = (form: FormData) => form.get('id') === String(props.id);
  const { error } = useFormErrors(action, isThisForm);
  const toast = useToast();
  useFormDone(action, isThisForm, () => toast(props.deleted));

  return (
    <ResponsiveDialog open={props.open} onOpenChange={(open) => props.onOpenChange(open)}>
      <ResponsiveDialogContent>
        <ResponsiveDialogHeader>
          <ResponsiveDialogTitle>{props.title}</ResponsiveDialogTitle>
          <ResponsiveDialogDescription>{props.text}</ResponsiveDialogDescription>
        </ResponsiveDialogHeader>
        {/* While the delete is in flight the router marks the form
            aria-busy. Its parts lay out as the dialog's own. */}
        <form method="post" action={action} class="group contents">
          <input type="hidden" name="id" value={props.id} />
          <Show when={props.version !== undefined}>
            <input type="hidden" name="version" value={props.version} />
          </Show>
          <input type="hidden" name="confirm" value="on" />
          {props.children}
          <Show when={props.inUse || error()}>
            <ResponsiveDialogBody>
              <Show when={props.inUse}>
                {(message) => <FormAlert warning>{message()}</FormAlert>}
              </Show>
              <Show when={error()}>{(error) => <FormAlert>{error().message}</FormAlert>}</Show>
            </ResponsiveDialogBody>
          </Show>
          <ResponsiveDialogFooter>
            <Button variant="outline" onClick={() => props.onOpenChange(false)}>
              {m.form_cancel()}
            </Button>
            <Show when={!props.inUse}>
              <Button type="submit" variant="destructive">
                <BusySpinner />
                {props.title}
              </Button>
            </Show>
          </ResponsiveDialogFooter>
        </form>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}

/**
 * An edit page's Delete section, a card as shadcn's settings pages end: its
 * title and text, what still depends on the row (`inUse`, which disables
 * the button), and in its footer the button that opens the confirmation
 * (DeleteDialog).
 */
export function DeleteSection<U>(props: {
  action: FormAction<[FormData], U>;
  id: number;
  version: number;
  title: string;
  text: string;
  inUse: string | undefined;
  deleted: string;
  /** Further hidden fields the action reads. */
  children?: JSX.Element;
}) {
  // Read by the warning and the button.
  const inUse = createMemo(() => props.inUse, { name: 'delete-in-use' });
  const [open, setOpen] = createSignal(false, { name: 'delete-dialog-open' });

  return (
    <section aria-labelledby="delete-section" class="max-w-3xl">
      <Card>
        <CardHeader>
          <CardTitle>
            <h2 id="delete-section">{props.title}</h2>
          </CardTitle>
          <CardDescription>{props.text}</CardDescription>
        </CardHeader>
        <Show when={inUse()}>
          {(message) => (
            <CardContent>
              <FormAlert warning>{message()}</FormAlert>
            </CardContent>
          )}
        </Show>
        <CardFooter class="justify-end border-t">
          <Button variant="destructive" disabled={!!inUse()} onClick={() => setOpen(true)}>
            {props.title}
          </Button>
        </CardFooter>
        <DeleteDialog
          action={props.action}
          id={props.id}
          version={props.version}
          title={props.title}
          text={props.text}
          deleted={props.deleted}
          open={open()}
          onOpenChange={setOpen}
        >
          {props.children}
        </DeleteDialog>
      </Card>
    </section>
  );
}
