// (App) Remix icons (~icons/ri), the app's own, in place of the registry's inline Lucide ones;
// a bottom sheet on a small touch screen (presentation="auto").
import { type ComponentProps } from '@solidjs/web';
import * as DialogPrimitive from '@ui-sdk/solid/dialog';
import { omit, Show, type Component } from 'solid-js';
import CloseIcon from '~icons/ri/close-line';

import { cn } from '~/lib/utils';
import { Button } from '~/components/ui/button';
type DialogProps = ComponentProps<typeof DialogPrimitive.Dialog>;
// (App) A bottom sheet on a small touch screen, a centred dialog elsewhere:
// UI SDK decides as it opens (the content's sheet: and not-sheet: classes).
const Dialog: Component<DialogProps> = (props) => (
  <DialogPrimitive.Dialog presentation="auto" {...props} />
);
type DialogTriggerProps = Omit<ComponentProps<typeof DialogPrimitive.DialogTrigger>, 'class'> & {
  class?: string;
};
const DialogTrigger = (props: DialogTriggerProps) => <DialogPrimitive.DialogTrigger {...props} />;
type DialogCloseProps = Omit<ComponentProps<typeof DialogPrimitive.DialogClose>, 'class'> & {
  class?: string;
};
const DialogClose = (props: DialogCloseProps) => <DialogPrimitive.DialogClose {...props} />;
type DialogOverlayProps = Omit<ComponentProps<typeof DialogPrimitive.DialogBackdrop>, 'class'> & {
  class?: string;
};
const DialogOverlay = (props: DialogOverlayProps) => (
  <DialogPrimitive.DialogBackdrop
    {...props}
    class={cn(
      'bg-black/10 duration-100 data-ending-style:animate-out data-ending-style:fade-out-0 data-ending-style:fill-mode-forwards supports-backdrop-filter:backdrop-blur-xs data-open:animate-in data-open:fade-in-0 fixed inset-0 isolate z-50',
      props.class,
    )}
  />
);
type DialogContentProps = (Omit<ComponentProps<typeof DialogPrimitive.DialogContent>, 'class'> & {
  class?: string;
}) & {
  showCloseButton?: boolean;
};
const DialogContent = (props: DialogContentProps) => {
  const others = omit(props, 'children', 'showCloseButton');
  return (
    <>
      <DialogOverlay />
      <DialogPrimitive.DialogContent
        {...others}
        class={cn(
          // (App) The registry's centring, size and zoom only for the centred
          // dialog: a sheet is placed and moved by UI SDK, at the screen's
          // bottom edge and as wide as it.
          'group/dialog-content grid gap-6 bg-popover p-6 text-sm text-popover-foreground ring-1 ring-foreground/10 z-50 outline-none',
          'not-sheet:fixed not-sheet:top-1/2 not-sheet:left-1/2 not-sheet:w-full not-sheet:max-w-[calc(100%-2rem)] not-sheet:-translate-x-1/2 not-sheet:-translate-y-1/2 not-sheet:rounded-xl sm:not-sheet:max-w-md not-sheet:duration-100 not-sheet:data-ending-style:animate-out not-sheet:data-ending-style:fade-out-0 not-sheet:data-ending-style:fill-mode-forwards not-sheet:data-ending-style:zoom-out-95 not-sheet:data-open:animate-in not-sheet:data-open:fade-in-0 not-sheet:data-open:zoom-in-95',
          'sheet:relative sheet:w-auto sheet:max-w-none sheet:max-h-[90svh] sheet:overflow-y-auto sheet:rounded-t-xl sheet:pt-4 sheet:pb-[max(1.5rem,env(safe-area-inset-bottom))]',
          props.class,
        )}
      >
        {/* (App) shadcn's bar atop a bottom sheet, saying it can be swiped
            away; only in a sheet. */}
        <div
          aria-hidden="true"
          class="mx-auto -mb-2 hidden h-2 w-[100px] shrink-0 rounded-full bg-muted in-sheet:block"
        />
        {props.children}
        <Show when={props.showCloseButton !== false}>
          <DialogPrimitive.DialogClose
            render={(partProps) => <Button {...partProps} variant="ghost" size="icon-sm" />}

            class="absolute top-4 right-4"
          >
            <CloseIcon aria-hidden="true" />
            <span class="sr-only">Close</span>
          </DialogPrimitive.DialogClose>
        </Show>
      </DialogPrimitive.DialogContent>
    </>
  );
};
type DialogHeaderProps = ComponentProps<'div'>;
const DialogHeader = (props: DialogHeaderProps) => (
  <div data-slot="dialog-header" {...props} class={cn('gap-2 flex flex-col', props.class)} />
);
type DialogFooterProps = (Omit<ComponentProps<'div'>, 'class'> & {
  class?: string;
}) & {
  showCloseButton?: boolean;
};
const DialogFooter = (props: DialogFooterProps) => {
  const others = omit(props, 'children', 'showCloseButton');
  return (
    <div
      data-slot="dialog-footer"
      {...others}
      class={cn('gap-2 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end', props.class)}
    >
      {props.children}
      <Show when={props.showCloseButton}>
        <DialogPrimitive.DialogClose
          render={(partProps) => <Button {...partProps} variant="outline" />}
        >
          Close
        </DialogPrimitive.DialogClose>
      </Show>
    </div>
  );
};
type DialogTitleProps = Omit<ComponentProps<typeof DialogPrimitive.DialogTitle>, 'class'> & {
  class?: string;
};
const DialogTitle = (props: DialogTitleProps) => (
  <DialogPrimitive.DialogTitle {...props} class={cn('leading-none font-medium', props.class)} />
);
type DialogDescriptionProps = Omit<
  ComponentProps<typeof DialogPrimitive.DialogDescription>,
  'class'
> & {
  class?: string;
};
const DialogDescription = (props: DialogDescriptionProps) => (
  <DialogPrimitive.DialogDescription
    {...props}
    class={cn(
      'text-sm text-muted-foreground *:[a]:underline *:[a]:underline-offset-3 *:[a]:hover:text-foreground',
      props.class,
    )}
  />
);
export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogTitle,
  DialogTrigger,
  type DialogCloseProps,
  type DialogContentProps,
  type DialogDescriptionProps,
  type DialogFooterProps,
  type DialogHeaderProps,
  type DialogOverlayProps,
  type DialogProps,
  type DialogTitleProps,
  type DialogTriggerProps,
};
