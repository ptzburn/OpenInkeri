import type { JSX } from '@solidjs/web';
import { Show, createContext, useContext } from 'solid-js';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '~/components/ui/dialog';
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from '~/components/ui/drawer';
import { useMediaQuery } from '~/lib/hooks/use-media-query';
import { cn } from '~/lib/utils';

// shadcn's responsive dialog: a Dialog from md up, a Drawer from the bottom
// on a phone. The parts read which from the root, so a caller writes one
// tree: Content, then Header (Title, Description), Body and Footer.

/** The width from which a dialog is a dialog, not a drawer (shadcn's md). */
export const DESKTOP_QUERY = '(min-width: 768px)';

const DesktopContext = createContext<() => boolean>(() => true);

/** A dialog, open while `open`; closing it (Escape, a click outside, a swipe down) asks `onOpenChange`. */
export function ResponsiveDialog(props: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: JSX.Element;
}) {
  const desktop = useMediaQuery(DESKTOP_QUERY);
  return (
    <DesktopContext value={desktop}>
      <Show
        when={desktop()}
        fallback={
          <Drawer open={props.open} onOpenChange={props.onOpenChange}>
            {props.children}
          </Drawer>
        }
      >
        <Dialog open={props.open} onOpenChange={props.onOpenChange}>
          {props.children}
        </Dialog>
      </Show>
    </DesktopContext>
  );
}

/** The dialog's box (or the drawer's sheet); `class` sizes the dialog. */
export function ResponsiveDialogContent(props: { class?: string; children: JSX.Element }) {
  const desktop = useContext(DesktopContext);
  return (
    <Show when={desktop()} fallback={<DrawerContent>{props.children}</DrawerContent>}>
      <DialogContent class={props.class} showCloseButton={false}>
        {props.children}
      </DialogContent>
    </Show>
  );
}

export function ResponsiveDialogHeader(props: { children: JSX.Element }) {
  const desktop = useContext(DesktopContext);
  return (
    <Show when={desktop()} fallback={<DrawerHeader>{props.children}</DrawerHeader>}>
      <DialogHeader>{props.children}</DialogHeader>
    </Show>
  );
}

export function ResponsiveDialogTitle(props: { children: JSX.Element }) {
  const desktop = useContext(DesktopContext);
  return (
    <Show when={desktop()} fallback={<DrawerTitle>{props.children}</DrawerTitle>}>
      <DialogTitle>{props.children}</DialogTitle>
    </Show>
  );
}

export function ResponsiveDialogDescription(props: { children: JSX.Element }) {
  const desktop = useContext(DesktopContext);
  return (
    <Show when={desktop()} fallback={<DrawerDescription>{props.children}</DrawerDescription>}>
      <DialogDescription>{props.children}</DialogDescription>
    </Show>
  );
}

/** What the dialog holds between its header and its buttons, padded to the drawer's edges on a phone. */
export function ResponsiveDialogBody(props: { class?: string; children: JSX.Element }) {
  const desktop = useContext(DesktopContext);
  return (
    <div class={cn('flex flex-col gap-3', !desktop() && 'px-4', props.class)}>{props.children}</div>
  );
}

/**
 * The dialog's buttons, the main one last: in a row at the dialog's end, or
 * stacked full width at the drawer's bottom with the main one on top.
 */
export function ResponsiveDialogFooter(props: { children: JSX.Element }) {
  const desktop = useContext(DesktopContext);
  return (
    <Show
      when={desktop()}
      fallback={<DrawerFooter class="flex-col-reverse">{props.children}</DrawerFooter>}
    >
      <DialogFooter>{props.children}</DialogFooter>
    </Show>
  );
}
