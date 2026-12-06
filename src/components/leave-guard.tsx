import { type BeforeLeaveEventArgs, useBeforeLeave } from '@solidjs/router';
import { createSignal, onSettled } from 'solid-js';

import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from '~/components/responsive-dialog';
import { Button } from '~/components/ui/button';
import { m } from '~/paraglide/messages.js';

// What a form would post, to compare: its text values in order (an edit form
// posts no files).
const snapshot = (form: HTMLFormElement) =>
  JSON.stringify([...new FormData(form)].filter(([, value]) => typeof value === 'string'));

/**
 * Warns before leaving an edit form with changes it hasn't saved: placed
 * inside the form, it compares what the form would post with what it posted
 * as it settled (loaded), so a change typed and undone is no change, and
 * what the map or a lookup set counts like anything typed. Leaving within
 * the app (a link, Cancel, the browser's Back) asks in a dialog (a drawer
 * on a phone), as the Delete section does: Stay (also Escape), or Leave
 * without saving.
 * Closing or reloading the tab gets the browser's own warning, the only one
 * a page may give there.
 *
 * A form submitted on the page (the save, or the Delete section's) leaves
 * freely, by the redirect that follows. A refusal keeps the page: the next
 * click or key press there guards it again.
 */
export default function LeaveGuard() {
  let anchor: HTMLSpanElement | undefined;
  let form: HTMLFormElement | null = null;
  let loaded: string | null = null;
  let posting = false;
  // The navigation stopped, to go on with if the admin chooses to leave.
  let stopped: BeforeLeaveEventArgs | null = null;
  const [open, setOpen] = createSignal(false, { name: 'leave-guard-open' });
  const stay = () => {
    stopped = null;
    setOpen(false);
  };
  const dirty = () => !posting && !!form && loaded !== null && snapshot(form) !== loaded;

  onSettled(() => {
    form = anchor?.closest('form') ?? null;
    if (!form) return;
    loaded = snapshot(form);
    const submitted = () => (posting = true);
    // Pressed before a submit (a click on Save, Enter in a field), so a
    // submit still counts after it.
    const stayed = () => (posting = false);
    const unload = (event: BeforeUnloadEvent) => {
      if (dirty()) event.preventDefault();
    };
    document.addEventListener('submit', submitted, true);
    document.addEventListener('pointerdown', stayed, true);
    document.addEventListener('keydown', stayed, true);
    window.addEventListener('beforeunload', unload);
    return () => {
      document.removeEventListener('submit', submitted, true);
      document.removeEventListener('pointerdown', stayed, true);
      document.removeEventListener('keydown', stayed, true);
      window.removeEventListener('beforeunload', unload);
    };
  });

  useBeforeLeave((event) => {
    if (event.defaultPrevented || !dirty()) return;
    event.preventDefault();
    stopped = event;
    setOpen(true);
  });

  return (
    // No box of its own (the form may be a grid). The dialog is in a portal;
    // its buttons are plain buttons, so the form posts nothing.
    <span ref={(el) => (anchor = el)} class="contents">
      <ResponsiveDialog open={open()} onOpenChange={(next) => !next && stay()}>
        <ResponsiveDialogContent>
          <ResponsiveDialogHeader>
            <ResponsiveDialogTitle>{m.form_leave_title()}</ResponsiveDialogTitle>
            <ResponsiveDialogDescription>{m.form_leave_text()}</ResponsiveDialogDescription>
          </ResponsiveDialogHeader>
          <ResponsiveDialogFooter>
            <Button variant="outline" onClick={stay}>
              {m.form_leave_stay()}
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                const leaving = stopped;
                stay();
                leaving?.retry(true);
              }}
            >
              {m.form_leave_go()}
            </Button>
          </ResponsiveDialogFooter>
        </ResponsiveDialogContent>
      </ResponsiveDialog>
    </span>
  );
}
