import type { ComponentProps } from '@solidjs/web';
import { cn } from '~/lib/utils';
import type { Component } from 'solid-js';

import { omit } from 'solid-js';

const Textarea: Component<ComponentProps<'textarea'>> = (props) => {
  const others = omit(props, 'class');

  return (
    <textarea
      data-slot="textarea"
      class={cn(
        'border-input dark:bg-input/30 focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive dark:aria-invalid:border-destructive/50 rounded-md border bg-transparent px-2.5 py-2 text-base shadow-xs transition-[color,box-shadow] focus-visible:ring-3 aria-invalid:ring-3 md:text-sm field-sizing-content flex min-h-16 w-full outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50',
        props.class,
      )}
      {...others}
    />
  );
};

export { Textarea };
