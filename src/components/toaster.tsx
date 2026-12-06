import type { ParentProps } from 'solid-js';
import { createContext, onSettled, useContext } from 'solid-js';

import { Toaster, toast } from '~/components/ui/toast';
import { m } from '~/paraglide/messages.js';

// Short confirmations after an action, e.g. "Parish X deleted." on the list
// a delete redirects to: shadcn's toasts, which close themselves after five
// seconds unless pointed at. Their queue is the module's (Kobalte's
// toaster), so they are shown only from the browser (an action's callback):
// the server renders the empty region and never a toast. Without JavaScript
// a form post reloads the page and shows none.

/** How long a toast stays up, unless closed first. */
const TOAST_MS = 5000;

function show(message: string) {
  toast.add({ title: message, type: 'success', duration: TOAST_MS, closeLabel: m.toast_close() });
}

const ToastContext = createContext<(message: string) => void>(show);

/** Shows a short confirmation. Call during component setup; call what it returns from a handler. */
export function useToast(): (message: string) => void {
  return useContext(ToastContext);
}

/** Provides useToast() to the app below it and shows its toasts over the page. */
export function ToastProvider(props: ParentProps) {
  // The queue outlives the provider (it is the module's): a provider going
  // away (a test's page) takes its toasts with it.
  onSettled(() => () => toast.clear());
  return (
    <ToastContext value={show}>
      {props.children}
      <Toaster />
    </ToastContext>
  );
}
