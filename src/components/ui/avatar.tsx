import type { ComponentProps } from '@solidjs/web';
import { cn } from '~/lib/utils';
import type { Component } from 'solid-js';

import { createSignal, omit, Show } from 'solid-js';

// (App) Plain elements in place of the registry's Kobalte Image, whose
// loading-status effect relays into another signal (Solid's
// EFFECT_RELAY_TEAR). The picture lies over the fallback, which shows while
// it loads and where it fails; the server renders both, so the browser
// loads the picture from the first byte. Same classes and parts as the
// registry's.

type AvatarRootProps = ComponentProps<'span'> & { size?: 'default' | 'sm' | 'lg' };

const Avatar: Component<AvatarRootProps> = (props) => {
  const others = omit(props, 'class', 'size');
  return (
    <span
      data-slot="avatar"
      data-size={props.size ?? 'default'}
      class={cn(
        'size-8 rounded-full after:rounded-full data-[size=lg]:size-10 data-[size=sm]:size-6 group/avatar relative flex shrink-0 select-none after:absolute after:inset-0 after:border after:border-border after:mix-blend-darken dark:after:mix-blend-lighten',
        props.class,
      )}
      {...others}
    />
  );
};

const AvatarImage: Component<ComponentProps<'img'>> = (props) => {
  const others = omit(props, 'class');
  const [failed, setFailed] = createSignal(false, { name: 'avatar-image-failed' });
  return (
    <Show when={props.src && !failed()}>
      <img
        data-slot="avatar-image"
        class={cn(
          'absolute inset-0 z-[1] rounded-full aspect-square size-full object-cover',
          props.class,
        )}
        onError={() => setFailed(true)}
        {...others}
      />
    </Show>
  );
};

const AvatarFallback: Component<ComponentProps<'span'>> = (props) => {
  const others = omit(props, 'class');
  return (
    <span
      data-slot="avatar-fallback"
      class={cn(
        'bg-muted text-muted-foreground rounded-full flex size-full items-center justify-center text-sm group-data-[size=sm]/avatar:text-xs',
        props.class,
      )}
      {...others}
    />
  );
};

const AvatarBadge: Component<ComponentProps<'span'>> = (props) => {
  const others = omit(props, 'class');
  return (
    <span
      data-slot="avatar-badge"
      class={cn(
        'bg-primary text-primary-foreground ring-background absolute right-0 bottom-0 z-10 inline-flex select-none items-center justify-center rounded-full bg-blend-color ring-2',
        'group-data-[size=sm]/avatar:size-2 group-data-[size=sm]/avatar:[&>svg]:hidden',
        'group-data-[size=default]/avatar:size-2.5 group-data-[size=default]/avatar:[&>svg]:size-2',
        'group-data-[size=lg]/avatar:size-3 group-data-[size=lg]/avatar:[&>svg]:size-2',
        props.class,
      )}
      {...others}
    />
  );
};

const AvatarGroup: Component<ComponentProps<'div'>> = (props) => {
  const others = omit(props, 'class');
  return (
    <div
      data-slot="avatar-group"
      class={cn(
        'group/avatar-group flex -space-x-2 *:data-[slot=avatar]:ring-2 *:data-[slot=avatar]:ring-background',
        props.class,
      )}
      {...others}
    />
  );
};

const AvatarGroupCount: Component<ComponentProps<'div'>> = (props) => {
  const others = omit(props, 'class');
  return (
    <div
      data-slot="avatar-group-count"
      class={cn(
        'bg-muted text-muted-foreground size-8 rounded-full text-sm group-has-data-[size=lg]/avatar-group:size-10 group-has-data-[size=sm]/avatar-group:size-6 [&>svg]:size-4 group-has-data-[size=lg]/avatar-group:[&>svg]:size-5 group-has-data-[size=sm]/avatar-group:[&>svg]:size-3 relative flex shrink-0 items-center justify-center ring-2 ring-background',
        props.class,
      )}
      {...others}
    />
  );
};

export { Avatar, AvatarBadge, AvatarFallback, AvatarGroup, AvatarGroupCount, AvatarImage };
