import type { ComponentProps } from '@solidjs/web';
import { cn } from '~/lib/utils';
import type { Component } from 'solid-js';

import { omit } from 'solid-js';

const Card: Component<ComponentProps<'div'> & { size?: 'default' | 'sm' }> = (props) => {
  const others = omit(props, 'class', 'size');
  return (
    <div
      data-slot="card"
      data-size={props.size ?? 'default'}
      class={cn(
        'ring-foreground/10 bg-card text-card-foreground gap-(--card-spacing) overflow-hidden rounded-xl py-(--card-spacing) text-sm shadow-xs ring-1 [--card-spacing:--spacing(6)] has-[>img:first-child]:pt-0 data-[size=sm]:[--card-spacing:--spacing(4)] *:[img:first-child]:rounded-t-xl *:[img:last-child]:rounded-b-xl group/card flex flex-col',
        props.class,
      )}
      {...others}
    />
  );
};

const CardHeader: Component<ComponentProps<'div'>> = (props) => {
  const others = omit(props, 'class');
  return (
    <div
      data-slot="card-header"
      class={cn(
        '@container/card-header gap-1 rounded-t-xl px-(--card-spacing) [.border-b]:pb-(--card-spacing) group/card-header grid auto-rows-min items-start has-data-[slot=card-action]:grid-cols-[1fr_auto] has-data-[slot=card-description]:grid-rows-[auto_auto]',
        props.class,
      )}
      {...others}
    />
  );
};

const CardTitle: Component<ComponentProps<'div'>> = (props) => {
  const others = omit(props, 'class');
  return (
    <div
      data-slot="card-title"
      class={cn(
        'text-base leading-normal font-medium group-data-[size=sm]/card:text-sm font-heading',
        props.class,
      )}
      {...others}
    />
  );
};

const CardDescription: Component<ComponentProps<'div'>> = (props) => {
  const others = omit(props, 'class');
  return (
    <div
      data-slot="card-description"
      class={cn('text-muted-foreground text-sm', props.class)}
      {...others}
    />
  );
};

const CardAction: Component<ComponentProps<'div'>> = (props) => {
  const others = omit(props, 'class');
  return (
    <div
      data-slot="card-action"
      class={cn('col-start-2 row-span-2 row-start-1 self-start justify-self-end', props.class)}
      {...others}
    />
  );
};

const CardContent: Component<ComponentProps<'div'>> = (props) => {
  const others = omit(props, 'class');
  return (
    <div data-slot="card-content" class={cn('px-(--card-spacing)', props.class)} {...others} />
  );
};

const CardFooter: Component<ComponentProps<'div'>> = (props) => {
  const others = omit(props, 'class');
  return (
    <div
      data-slot="card-footer"
      class={cn(
        'rounded-b-xl px-(--card-spacing) [.border-t]:pt-(--card-spacing) flex items-center',
        props.class,
      )}
      {...others}
    />
  );
};

export { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle };
