// (App) Remix icons (~icons/ri), the app's own, in place of the registry's inline Lucide ones;
// a bottom sheet on a small touch screen (presentation="auto").
import { type ComponentProps } from '@solidjs/web';
import * as MenuPrimitive from '@ui-sdk/solid/menu';
import { createUniqueId, merge, omit } from 'solid-js';
import ChevronRightIcon from '~icons/ri/arrow-right-s-line';
import CheckIcon from '~icons/ri/check-line';

import { cn } from '~/lib/utils';
type DropdownMenuProps = ComponentProps<typeof MenuPrimitive.Menu>;
// (App) A bottom sheet of finger-sized items on a small touch screen, a
// popover elsewhere: UI SDK decides as it opens (the content's sheet: and
// not-sheet: classes, the items' in-sheet: ones).
const DropdownMenu = (props: DropdownMenuProps) => (
  <MenuPrimitive.Menu presentation="auto" {...props} />
);
type DropdownMenuTriggerProps = Omit<ComponentProps<typeof MenuPrimitive.MenuTrigger>, 'class'> & {
  class?: string;
};
const DropdownMenuTrigger = (props: DropdownMenuTriggerProps) => (
  <MenuPrimitive.MenuTrigger {...props} class={props.class} />
);
type DropdownMenuContentProps = Omit<ComponentProps<typeof MenuPrimitive.MenuContent>, 'class'> & {
  class?: string;
};
const DropdownMenuContent = (props: DropdownMenuContentProps) => (
  <>
    <MenuPrimitive.MenuContent
      {...props}
      class={cn(
        // (App) The registry's corners and motion only for the popover: a
        // sheet is placed and moved by UI SDK, at the screen's bottom edge
        // and as wide as it (whatever width the caller gives the popover).
        // Left-aligned: UI SDK renders it in place, where it would take the
        // alignment of what holds it (a table's right-aligned cell).
        'text-left min-w-32 bg-popover p-1 text-popover-foreground shadow-md ring-1 ring-foreground/10 z-50 max-h-(--available-height) min-w-32 overflow-x-hidden overflow-y-auto outline-none data-closed:overflow-hidden',
        'not-sheet:rounded-md not-sheet:origin-(--transform-origin) not-sheet:duration-100 not-sheet:data-ending-style:animate-out not-sheet:data-ending-style:fade-out-0 not-sheet:data-ending-style:zoom-out-95 not-sheet:data-[side=bottom]:slide-in-from-top-2 not-sheet:data-[side=left]:slide-in-from-right-2 not-sheet:data-[side=right]:slide-in-from-left-2 not-sheet:data-[side=top]:slide-in-from-bottom-2 not-sheet:data-open:animate-in not-sheet:data-open:fade-in-0 not-sheet:data-open:zoom-in-95',
        props.class,
        'sheet:w-auto sheet:max-h-[90svh] sheet:rounded-t-xl sheet:rounded-b-none sheet:px-4 sheet:pt-4 sheet:pb-[max(1.5rem,env(safe-area-inset-bottom))]',
      )}
    >
      {/* (App) shadcn's bar atop a bottom sheet, saying it can be swiped
          away; only in a sheet. */}
      <div
        aria-hidden="true"
        class="mx-auto mb-3 hidden h-2 w-[100px] shrink-0 rounded-full bg-muted in-sheet:block"
      />
      {props.children}
    </MenuPrimitive.MenuContent>
  </>
);
type DropdownMenuGroupProps = Omit<ComponentProps<typeof MenuPrimitive.MenuGroup>, 'class'> & {
  class?: string;
};
const DropdownMenuGroup = (props: DropdownMenuGroupProps) => (
  <MenuPrimitive.MenuGroup {...props} class={props.class} />
);
type DropdownMenuLabelProps = (Omit<
  ComponentProps<typeof MenuPrimitive.MenuGroupLabel>,
  'class'
> & {
  class?: string;
}) & {
  inset?: boolean;
};
const DropdownMenuLabel = (props: DropdownMenuLabelProps) => {
  const others = omit(props, 'class', 'inset');
  return (
    <MenuPrimitive.MenuGroupLabel
      data-inset={props.inset}
      class={cn(
        'px-2 py-1.5 text-xs font-medium text-muted-foreground data-inset:pl-8 data-inset:pl-8',
        props.class,
      )}
      {...others}
    />
  );
};
type DropdownMenuItemProps = (Omit<ComponentProps<typeof MenuPrimitive.MenuItem>, 'class'> & {
  class?: string;
}) & {
  inset?: boolean;
  variant?: 'default' | 'destructive';
};
const DropdownMenuItem = (rawProps: DropdownMenuItemProps) => {
  const local = merge(
    { variant: 'default' } as DropdownMenuItemProps,
    rawProps,
  ) as DropdownMenuItemProps;
  const others = omit(rawProps, 'class', 'inset', 'variant');
  return (
    <MenuPrimitive.MenuItem
      data-inset={local.inset}
      data-variant={local.variant}
      class={cn(
        "in-sheet:min-h-11 in-sheet:text-base gap-2 rounded-sm px-2 py-1.5 text-sm focus:bg-accent focus:text-accent-foreground not-data-[variant=destructive]:focus:**:text-accent-foreground data-inset:pl-8 data-[variant=destructive]:text-destructive data-[variant=destructive]:focus:bg-destructive/10 data-[variant=destructive]:focus:text-destructive dark:data-[variant=destructive]:focus:bg-destructive/20 [&_svg:not([class*='size-'])]:size-4 data-[variant=destructive]:*:[svg]:text-destructive group/dropdown-menu-item relative flex cursor-default items-center outline-hidden select-none data-inset:pl-8 data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0",
        local.class,
      )}
      {...others}
    />
  );
};
type DropdownMenuSubProps = ComponentProps<typeof MenuPrimitive.MenuSub>;
const DropdownMenuSub = (props: DropdownMenuSubProps) => <MenuPrimitive.MenuSub {...props} />;
type DropdownMenuSubTriggerProps = (Omit<
  ComponentProps<typeof MenuPrimitive.MenuSubTrigger>,
  'class'
> & {
  class?: string;
}) & {
  inset?: boolean;
};
const DropdownMenuSubTrigger = (props: DropdownMenuSubTriggerProps) => {
  const others = omit(props, 'class', 'inset', 'children');
  return (
    <MenuPrimitive.MenuSubTrigger
      data-inset={props.inset}
      class={cn(
        "in-sheet:min-h-11 in-sheet:text-base gap-2 rounded-sm px-2 py-1.5 text-sm focus:bg-accent focus:text-accent-foreground not-data-[variant=destructive]:focus:**:text-accent-foreground data-inset:pl-8 data-open:bg-accent data-open:text-accent-foreground [&_svg:not([class*='size-'])]:size-4 flex cursor-default items-center outline-hidden select-none data-inset:pl-8 [&_svg]:pointer-events-none [&_svg]:shrink-0",
        props.class,
      )}
      {...others}
    >
      {props.children}
      <ChevronRightIcon aria-hidden="true" class="ml-auto" />
    </MenuPrimitive.MenuSubTrigger>
  );
};
type DropdownMenuSubContentProps = Omit<
  ComponentProps<typeof MenuPrimitive.MenuSubContent>,
  'class'
> & {
  class?: string;
};
const DropdownMenuSubContent = (props: DropdownMenuSubContentProps) => (
  <>
    <MenuPrimitive.MenuSubContent
      {...props}
      class={cn(
        'min-w-[96px] rounded-md bg-popover p-1 text-popover-foreground shadow-lg ring-1 ring-foreground/10 duration-100 data-ending-style:animate-out data-ending-style:fade-out-0 data-ending-style:zoom-out-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 z-50 max-h-(--available-height) min-w-32 origin-(--transform-origin) overflow-x-hidden overflow-y-auto outline-none data-closed:overflow-hidden',
        props.class,
      )}
    />
  </>
);
type DropdownMenuCheckboxItemProps = Omit<
  Omit<ComponentProps<typeof MenuPrimitive.MenuCheckboxItem>, 'value'> & {
    value?: string;
  },
  'class'
> & {
  class?: string;
};
const DropdownMenuCheckboxItem = (props: DropdownMenuCheckboxItemProps) => {
  const others = omit(props, 'class', 'children', 'value');
  const value = createUniqueId();
  return (
    <MenuPrimitive.MenuCheckboxItem
      value={props.value ?? value}
      class={cn(
        "in-sheet:min-h-11 in-sheet:text-base gap-2 rounded-sm py-1.5 pr-8 pl-2 text-sm focus:bg-accent focus:text-accent-foreground focus:**:text-accent-foreground data-inset:pl-8 [&_svg:not([class*='size-'])]:size-4 relative flex cursor-default items-center outline-hidden select-none data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0",
        props.class,
      )}
      {...others}
    >
      <span class="absolute right-2 flex items-center justify-center pointer-events-none">
        <MenuPrimitive.MenuItemIndicator>
          <CheckIcon aria-hidden="true" />
        </MenuPrimitive.MenuItemIndicator>
      </span>
      {props.children}
    </MenuPrimitive.MenuCheckboxItem>
  );
};
type DropdownMenuRadioGroupProps = Omit<
  ComponentProps<typeof MenuPrimitive.MenuRadioGroup>,
  'class'
> & {
  class?: string;
};
const DropdownMenuRadioGroup = (props: DropdownMenuRadioGroupProps) => (
  <MenuPrimitive.MenuRadioGroup {...props} class={props.class} />
);
type DropdownMenuRadioItemProps = Omit<
  ComponentProps<typeof MenuPrimitive.MenuRadioItem>,
  'class'
> & {
  class?: string;
};
const DropdownMenuRadioItem = (props: DropdownMenuRadioItemProps) => {
  const others = omit(props, 'class', 'children');
  return (
    <MenuPrimitive.MenuRadioItem
      class={cn(
        "in-sheet:min-h-11 in-sheet:text-base gap-2 rounded-sm py-1.5 pr-8 pl-2 text-sm focus:bg-accent focus:text-accent-foreground focus:**:text-accent-foreground data-inset:pl-8 [&_svg:not([class*='size-'])]:size-4 relative flex cursor-default items-center outline-hidden select-none data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0",
        props.class,
      )}
      {...others}
    >
      <span class="absolute right-2 flex items-center justify-center pointer-events-none">
        <MenuPrimitive.MenuItemIndicator>
          <CheckIcon aria-hidden="true" />
        </MenuPrimitive.MenuItemIndicator>
      </span>
      {props.children}
    </MenuPrimitive.MenuRadioItem>
  );
};
type DropdownMenuSeparatorProps = Omit<
  ComponentProps<typeof MenuPrimitive.MenuSeparator>,
  'class'
> & {
  class?: string;
};
const DropdownMenuSeparator = (props: DropdownMenuSeparatorProps) => (
  <MenuPrimitive.MenuSeparator {...props} class={cn('-mx-1 my-1 h-px bg-border', props.class)} />
);
type DropdownMenuShortcutProps = ComponentProps<'span'>;
const DropdownMenuShortcut = (props: DropdownMenuShortcutProps) => (
  <span
    {...props}
    class={cn(
      'ml-auto text-xs tracking-widest text-muted-foreground group-focus/dropdown-menu-item:text-accent-foreground',
      props.class,
    )}
  />
);
export {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
};
