import { For, Show } from 'solid-js';
import AddIcon from '~icons/ri/add-circle-line';

import { Badge } from '~/components/ui/badge';
import { Button } from '~/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '~/components/ui/dropdown-menu';
import { Separator } from '~/components/ui/separator';
import { m } from '~/paraglide/messages.js';

/** One value a facet offers: what it is, and how many rows have it. */
export interface FacetOption {
  value: string;
  label: string;
  count: number;
}

/**
 * One of a list's faceted filters, as shadcn's data table has them: a
 * dashed button naming it, showing what is picked (from lg up the values,
 * else how many), that opens its values to tick, each with how many rows it
 * would show, and Clear filter. A DropdownMenu of checkbox items rather than
 * a popover with a search: a list of a few dozen needs no search in a
 * facet, and the menu becomes a bottom sheet on a phone. `onChange` gets
 * the values picked, in the options' order.
 */
export default function FacetFilter(props: {
  label: string;
  options: FacetOption[];
  selected: string[];
  onChange: (values: string[]) => void;
}) {
  const picked = (value: string) => props.selected.includes(value);
  const pickedLabels = () =>
    props.options.filter((option) => picked(option.value)).map((option) => option.label);
  const toggle = (value: string, on: boolean) =>
    props.onChange(
      props.options
        .map((option) => option.value)
        .filter((other) => (other === value ? on : picked(other))),
    );

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={(part) => <Button {...part} variant="outline" size="sm" class="border-dashed" />}
      >
        <AddIcon aria-hidden="true" />
        {props.label}
        <Show when={props.selected.length}>
          <Separator orientation="vertical" class="mx-0.5 h-4 self-center!" />
          <Badge variant="secondary" class="rounded-sm px-1 font-normal lg:hidden">
            {props.selected.length}
          </Badge>
          <span class="flex gap-1 max-lg:hidden">
            <Show
              when={props.selected.length <= 2}
              fallback={
                <Badge variant="secondary" class="rounded-sm px-1 font-normal">
                  {m.list_filter_picked({ count: props.selected.length })}
                </Badge>
              }
            >
              <For each={pickedLabels()}>
                {(label) => (
                  <Badge variant="secondary" class="rounded-sm px-1 font-normal">
                    {label}
                  </Badge>
                )}
              </For>
            </Show>
          </span>
        </Show>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" class="w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{props.label}</DropdownMenuLabel>
          <For each={props.options} keyed={(option) => option.value}>
            {(option) => (
              <DropdownMenuCheckboxItem
                checked={picked(option().value)}
                onCheckedChange={(on) => toggle(option().value, on)}
              >
                {option().label}
                <span class="ml-auto text-xs text-muted-foreground tabular-nums">
                  {option().count}
                </span>
              </DropdownMenuCheckboxItem>
            )}
          </For>
        </DropdownMenuGroup>
        <Show when={props.selected.length}>
          <DropdownMenuSeparator />
          <DropdownMenuItem class="justify-center" onSelect={() => props.onChange([])}>
            {m.list_filter_clear()}
          </DropdownMenuItem>
        </Show>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
