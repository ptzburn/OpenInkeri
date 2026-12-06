import type { ComponentProps } from '@solidjs/web';
import { cn } from '~/lib/utils';
import type { Component } from 'solid-js';

import { omit } from 'solid-js';

const Input: Component<ComponentProps<'input'>> = (props) => {
  const others = omit(props, 'class', 'type');

  return (
    <input
      type={props.type}
      data-slot="input"
      class={cn(
        'dark:bg-input/30 border-input focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive dark:aria-invalid:border-destructive/50 h-9 rounded-md border bg-transparent px-2.5 py-1 text-base shadow-xs transition-[color,box-shadow] file:h-7 file:text-sm file:font-medium focus-visible:ring-3 aria-invalid:ring-3 md:text-sm w-full min-w-0 outline-none file:inline-flex file:border-0 file:bg-transparent file:text-foreground placeholder:text-muted-foreground disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50',
        props.class,
      )}
      {...others}
    />
  );
};

export { Input };
