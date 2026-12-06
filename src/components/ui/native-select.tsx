import type { ComponentProps } from '@solidjs/web';
import { cn } from '~/lib/utils';
import IconArrowDownSLine from '~icons/ri/arrow-down-s-line';
import type { Component } from 'solid-js';

import { omit } from 'solid-js';

type NativeSelectProps = Omit<ComponentProps<'select'>, 'size'> & { size?: 'sm' | 'default' };

const NativeSelect: Component<NativeSelectProps> = (props) => {
  const others = omit(props, 'class', 'size');
  return (
    <div
      class={cn('group/native-select relative w-fit has-[select:disabled]:opacity-50', props.class)}
      data-slot="native-select-wrapper"
      data-size={props.size ?? 'default'}
    >
      <select
        data-slot="native-select"
        data-size={props.size ?? 'default'}
        class="border-input placeholder:text-muted-foreground selection:bg-primary selection:text-primary-foreground dark:bg-input/30 dark:hover:bg-input/50 focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive dark:aria-invalid:border-destructive/50 h-9 w-full min-w-0 appearance-none rounded-md border bg-transparent py-1 pr-8 pl-2.5 text-sm shadow-xs transition-[color,box-shadow] select-none focus-visible:ring-3 aria-invalid:ring-3 data-[size=sm]:h-8 outline-none disabled:pointer-events-none disabled:cursor-not-allowed"
        {...others}
      />
      <IconArrowDownSLine
        class="text-muted-foreground top-1/2 right-2.5 size-4 -translate-y-1/2 pointer-events-none absolute select-none"
        aria-hidden="true"
        data-slot="native-select-icon"
      />
    </div>
  );
};

const NativeSelectOption: Component<ComponentProps<'option'>> = (props) => {
  const others = omit(props, 'class');
  return (
    <option
      data-slot="native-select-option"
      class={cn('bg-[Canvas] text-[CanvasText]', props.class)}
      {...others}
    />
  );
};

const NativeSelectOptGroup: Component<ComponentProps<'optgroup'>> = (props) => {
  const others = omit(props, 'class');
  return (
    <optgroup
      data-slot="native-select-optgroup"
      class={cn('bg-[Canvas] text-[CanvasText]', props.class)}
      {...others}
    />
  );
};

export type { NativeSelectProps };
export { NativeSelect, NativeSelectOptGroup, NativeSelectOption };
