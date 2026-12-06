import type { ComponentProps } from '@solidjs/web';
import { cn } from '~/lib/utils';

import IconLoaderLine from '~icons/ri/loader-line';
import type { Component } from 'solid-js';
import { omit } from 'solid-js';

const Spinner: Component<ComponentProps<'svg'>> = (props) => {
  const others = omit(props, 'class');

  return (
    <IconLoaderLine
      data-slot="spinner"
      role="status"
      aria-label="Loading"
      class={cn('size-4 animate-spin', props.class)}
      {...others}
    />
  );
};

export { Spinner };
