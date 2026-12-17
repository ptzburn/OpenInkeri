// (App) Remix icons (~icons/ri), the app's own, in place of the registry's inline Lucide ones.
import type { ComponentProps } from '@solidjs/web';
import * as CheckboxPrimitive from '@ui-sdk/solid/checkbox';
import { omit } from 'solid-js';
import CheckIcon from '~icons/ri/check-line';
import MinusIcon from '~icons/ri/subtract-line';

import { cn } from '~/lib/utils';
type CheckboxProps = Omit<ComponentProps<typeof CheckboxPrimitive.Checkbox>, 'class'> & {
  class?: string;
};
const Checkbox = (props: CheckboxProps) => {
  const rest = omit(props, 'class', 'children');
  return (
    <CheckboxPrimitive.Checkbox
      {...rest}
      class={cn(
        'flex size-4 items-center justify-center rounded-[4px] border border-input shadow-xs transition-shadow group-has-disabled/field:opacity-50 group-has-[:focus-visible]/field-label:ring-0 group-has-[:focus-visible]/field-label:not-data-checked:border-input focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 aria-invalid:aria-checked:border-primary dark:bg-input/30 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 data-checked:border-primary data-checked:bg-primary data-checked:text-primary-foreground group-has-[:focus-visible]/field-label:data-checked:border-primary dark:data-checked:bg-primary group/checkbox peer relative shrink-0 outline-none data-disabled:cursor-not-allowed data-disabled:opacity-50',
        props.class,
      )}
    >
      <CheckboxPrimitive.CheckboxIndicator class="[&>svg]:size-3.5">
        <CheckIcon aria-hidden="true" class="group-data-indeterminate/checkbox:hidden" />
        <MinusIcon aria-hidden="true" class="hidden group-data-indeterminate/checkbox:block" />
      </CheckboxPrimitive.CheckboxIndicator>
    </CheckboxPrimitive.Checkbox>
  );
};
export { Checkbox, type CheckboxProps };
