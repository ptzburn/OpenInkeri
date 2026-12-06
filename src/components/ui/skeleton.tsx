import type { ComponentProps } from '@solidjs/web';
import { cn } from '~/lib/utils';
import type { Component } from 'solid-js';

import { omit } from 'solid-js';

const Skeleton: Component<ComponentProps<'div'>> = (props) => {
  const others = omit(props, 'class');
  return (
    <div
      data-slot="skeleton"
      class={cn('bg-muted rounded-md animate-pulse', props.class)}
      {...others}
    />
  );
};

export { Skeleton };
