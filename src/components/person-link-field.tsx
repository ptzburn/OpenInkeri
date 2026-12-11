import { For, Loading, Show, createMemo, createSignal } from 'solid-js';
import ChevronIcon from '~icons/ri/arrow-down-s-line';

import { createDebounced } from '~/components/debounce';
import { Button } from '~/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '~/components/ui/collapsible';
import { Input } from '~/components/ui/input';
import { Label } from '~/components/ui/label';
import { RadioGroup, RadioGroupItem } from '~/components/ui/radio-group';
import { Spinner } from '~/components/ui/spinner';
import { getPeople } from '~/data/people';
import type { QueryData } from '~/lib/query-data';
import { FIELD_MAX } from '~/lib/field-limits';
import { lifespan, localName } from '~/lib/format';
import { m } from '~/paraglide/messages.js';

/**
 * Who a mention in a record is, decided as the record is saved: nobody yet
 * (the default), a new person made from the mention, or someone already
 * here, found by name. Posts "<prefix>.personId" as '', 'new' or the id
 * (the radio group's native inputs); the save links the mention
 * (src/data/records.ts). The search is a plain input (the record form is a
 * form already), searching as you type; before JavaScript loads the first
 * two choices still post. Folded away until opened, its fields staying in
 * the form meanwhile.
 */
export default function PersonLinkField(props: { prefix: string }) {
  const name = () => `${props.prefix}.personId`;
  const [search, setSearch] = createSignal('', { name: 'person-link-search' });
  // Once typing pauses.
  const typing = createDebounced(setSearch);
  const found = createMemo(
    (): Promise<QueryData<typeof getPeople>> | null => {
      const q = search().trim();
      return q ? getPeople(q, 1) : null;
    },
    { name: 'person-link-found' },
  );

  return (
    <Collapsible class="text-sm @sm:col-span-2 @3xl:col-span-4">
      <CollapsibleTrigger
        render={(part) => (
          <Button {...part} variant="ghost" size="sm" class="group/trigger -ml-2.5" />
        )}
      >
        {m.record_edit_link_person()}
        <ChevronIcon
          class="text-muted-foreground transition-transform group-data-open/trigger:rotate-180"
          aria-hidden="true"
        />
      </CollapsibleTrigger>
      <CollapsibleContent keepMounted class="flex flex-col gap-3 pt-2">
        <RadioGroup
          name={name()}
          defaultValue=""
          aria-label={m.record_edit_link_person()}
          class="gap-2.5"
        >
          <Label class="font-normal">
            <RadioGroupItem value="" />
            {m.record_edit_person_none()}
          </Label>
          <Label class="font-normal">
            <RadioGroupItem value="new" />
            {m.link_new()}
          </Label>
          <Input
            type="search"
            aria-label={m.people_search_label()}
            placeholder={m.people_search_placeholder()}
            maxlength={FIELD_MAX.search}
            class="max-w-md"
            onInput={(e) => typing.call(e.currentTarget.value)}
          />
          <Show when={search().trim()}>
            <Loading fallback={<Spinner class="text-muted-foreground" />}>
              <Show
                when={found()?.people.length}
                fallback={
                  <p class="text-muted-foreground">
                    {m.people_no_match({ search: search().trim() })}
                  </p>
                }
              >
                <For each={found()?.people ?? []}>
                  {(row) => (
                    <Label class="items-start font-normal">
                      <RadioGroupItem value={String(row.id)} />
                      <span class="flex flex-wrap items-baseline gap-x-2 gap-y-1 leading-snug">
                        <span class="font-medium">{localName(row.name)}</span>
                        <span class="text-muted-foreground tabular-nums">
                          {lifespan(row.birthDate, row.deathDate)}
                        </span>
                        <span class="text-muted-foreground">
                          {m.people_col_mentions()}: {row.mentions}
                        </span>
                      </span>
                    </Label>
                  )}
                </For>
              </Show>
            </Loading>
          </Show>
        </RadioGroup>
      </CollapsibleContent>
    </Collapsible>
  );
}
