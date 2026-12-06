import * as AlertPrimitive from '@kobalte/core/alert';
import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { ComponentProps, ValidComponent } from '@solidjs/web';
import { cn } from '~/lib/utils';
import type { VariantProps } from 'class-variance-authority';
import { cva } from 'class-variance-authority';
import type { Component } from 'solid-js';

import { omit } from 'solid-js';

const alertVariants = cva(
  "grid gap-0.5 rounded-lg border px-4 py-3 text-left text-sm has-data-[slot=alert-action]:relative has-data-[slot=alert-action]:pr-18 has-[>svg]:grid-cols-[auto_1fr] has-[>svg]:gap-x-2.5 *:[svg]:row-span-2 *:[svg]:translate-y-0.5 *:[svg]:text-current *:[svg:not([class*='size-'])]:size-4 group/alert relative w-full",
  {
    variants: {
      variant: {
        default: 'bg-card text-card-foreground',
        destructive:
          'text-destructive bg-card *:data-[slot=alert-description]:text-destructive/90 *:[svg]:text-current',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

type AlertRootProps<T extends ValidComponent = 'div'> = AlertPrimitive.AlertRootProps<T> &
  VariantProps<typeof alertVariants> & { class?: string | undefined };

const Alert = <T extends ValidComponent = 'div'>(props: PolymorphicProps<T, AlertRootProps<T>>) => {
  const local = props as AlertRootProps;
  const others = omit(local, 'class', 'variant');
  return (
    <AlertPrimitive.Root
      data-slot="alert"
      class={cn(alertVariants({ variant: local.variant }), local.class)}
      {...others}
    />
  );
};

const AlertTitle: Component<ComponentProps<'div'>> = (props) => {
  const others = omit(props, 'class');
  return (
    <div
      data-slot="alert-title"
      class={cn(
        'font-medium group-has-[>svg]/alert:col-start-2 [&_a]:underline [&_a]:underline-offset-3 [&_a]:hover:text-foreground',
        props.class,
      )}
      {...others}
    />
  );
};

const AlertDescription: Component<ComponentProps<'div'>> = (props) => {
  const others = omit(props, 'class');
  return (
    <div
      data-slot="alert-description"
      class={cn(
        'text-muted-foreground text-sm text-balance md:text-pretty [&_p:not(:last-child)]:mb-4 [&_a]:underline [&_a]:underline-offset-3 [&_a]:hover:text-foreground',
        props.class,
      )}
      {...others}
    />
  );
};

const AlertAction: Component<ComponentProps<'div'>> = (props) => {
  const others = omit(props, 'class');
  return (
    <div data-slot="alert-action" class={cn('absolute top-2.5 right-3', props.class)} {...others} />
  );
};

export { Alert, AlertAction, AlertDescription, AlertTitle };
