import type { FormAction } from '@solidjs/router';
import type { JSX } from '@solidjs/web';
import { For, Loading, Show, createMemo, createUniqueId, untrack } from 'solid-js';
import BanIcon from '~icons/ri/forbid-line';
import DeviceIcon from '~icons/ri/computer-line';

import { BusySpinner, FormAlert, useFormDone, useFormErrors } from '~/components/form-fields';
import { userRoleLabels, userRoleTexts } from '~/components/labels';
import {
  ResponsiveDialog,
  ResponsiveDialogBody,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from '~/components/responsive-dialog';
import { useToast } from '~/components/toaster';
import { Alert, AlertDescription, AlertTitle } from '~/components/ui/alert';
import { Button } from '~/components/ui/button';
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldLabel,
  FieldTitle,
} from '~/components/ui/field';
import { Input } from '~/components/ui/input';
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from '~/components/ui/item';
import { RadioGroup, RadioGroupItem } from '~/components/ui/radio-group';
import { Spinner } from '~/components/ui/spinner';
import { banUser, getUserSessions, setRole, signOutUser, unbanUser } from '~/data/users';
import type { getUsers } from '~/data/users';
import { FIELD_MAX } from '~/lib/field-limits';
import { describeUserAgent, formatDate } from '~/lib/format';
import type { QueryData } from '~/lib/query-data';
import { userRoles } from '~/lib/user-roles';
import { m } from '~/paraglide/messages.js';

// What an admin does to someone else from the users list, each a dialog of
// its own (a drawer on a phone) that the row's menu opens: their role,
// signing them out everywhere, banning them and lifting the ban. Each posts
// the user it acts on as `userId`, toasts once it has gone through and
// closes; a refusal shows in the dialog.

/** A user as the list shows them. */
export type UserRow = NonNullable<QueryData<typeof getUsers>>['users'][number];

/** Which dialog is open: one at a time, for one user. */
export type UserDialogKind = 'role' | 'sign-out' | 'ban' | 'unban';

/** The props each dialog takes: the user it acts on (kept while it closes), and whether it is open. */
interface DialogProps {
  user: UserRow | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** The frame the dialogs share: the header, the form posting `userId`, why it was refused, Cancel and the button that posts. */
function UserDialog<U>(
  props: DialogProps & {
    action: FormAction<[FormData], U>;
    title: string;
    text: string;
    /** The button that posts, and whether it is a destructive one. */
    submit: string;
    destructive?: boolean;
    /** The toast once it has gone through. */
    done: string;
    children?: JSX.Element;
  },
) {
  // A dialog posts to one action for its life: read it once.
  const action = untrack(() => props.action);
  const isThisForm = (form: FormData) => form.get('userId') === props.user?.id;
  const { error } = useFormErrors(action, isThisForm);
  const toast = useToast();
  useFormDone(action, isThisForm, () => {
    toast(props.done);
    props.onOpenChange(false);
  });

  return (
    <ResponsiveDialog open={props.open} onOpenChange={(open) => props.onOpenChange(open)}>
      <ResponsiveDialogContent>
        <ResponsiveDialogHeader>
          <ResponsiveDialogTitle>{props.title}</ResponsiveDialogTitle>
          <ResponsiveDialogDescription>{props.text}</ResponsiveDialogDescription>
        </ResponsiveDialogHeader>
        {/* While it posts the router marks the form aria-busy. Its parts
            lay out as the dialog's own. */}
        <form method="post" action={action} class="group contents">
          <input type="hidden" name="userId" value={props.user?.id ?? ''} />
          <ResponsiveDialogBody class="empty:hidden">
            {props.children}
            <Show when={error()}>{(error) => <FormAlert>{error().message}</FormAlert>}</Show>
          </ResponsiveDialogBody>
          <ResponsiveDialogFooter>
            <Button variant="outline" onClick={() => props.onOpenChange(false)}>
              {m.form_cancel()}
            </Button>
            <Button type="submit" variant={props.destructive ? 'destructive' : 'default'}>
              <BusySpinner />
              {props.submit}
            </Button>
          </ResponsiveDialogFooter>
        </form>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}

/** Their role: a choice card for each, the one they have picked. */
export function RoleDialog(props: DialogProps) {
  const name = () => props.user?.name ?? '';
  return (
    <UserDialog
      {...props}
      action={setRole}
      title={m.user_role_title({ name: name() })}
      text={m.user_admin_delay()}
      submit={m.form_save()}
      done={m.user_role_saved({ name: name() })}
    >
      {/* The dialog's content mounts as it opens, so the choice starts
          from the role of the user it opened for. */}
      <RadioGroup
        name="role"
        defaultValue={props.user?.isAdmin ? 'admin' : 'user'}
        aria-label={m.user_role_title({ name: name() })}
      >
        <For each={userRoles}>
          {(role) => (
            <FieldLabel>
              <Field orientation="horizontal">
                <RadioGroupItem value={role} />
                <FieldContent>
                  <FieldTitle>{userRoleLabels[role]()}</FieldTitle>
                  <FieldDescription>{userRoleTexts[role]()}</FieldDescription>
                </FieldContent>
              </Field>
            </FieldLabel>
          )}
        </For>
      </RadioGroup>
    </UserDialog>
  );
}

/** Signing them out everywhere: the devices it signs them out of. */
export function SignOutDialog(props: DialogProps) {
  const name = () => props.user?.name ?? '';
  return (
    <UserDialog
      {...props}
      action={signOutUser}
      title={m.user_sign_out_title({ name: name() })}
      text={m.user_sign_out_text()}
      submit={m.user_sign_out_everywhere()}
      done={m.user_signed_out_everywhere({ name: name() })}
    >
      <Show when={props.user?.id}>
        {(id) => (
          <Loading
            fallback={
              <div class="flex justify-center py-4">
                <Spinner />
              </div>
            }
          >
            <UserSessions userId={id()} />
          </Loading>
        )}
      </Show>
    </UserDialog>
  );
}

/** A user's sessions, as the account page lists your own. */
function UserSessions(props: { userId: string }) {
  const sessions = createMemo(
    (): Promise<QueryData<typeof getUserSessions>> => getUserSessions(props.userId),
    { name: 'user-sessions' },
  );
  return (
    <Show
      when={sessions()?.length}
      fallback={<p class="text-sm text-muted-foreground">{m.user_sessions_none()}</p>}
    >
      <ItemGroup>
        <For each={sessions() ?? []} keyed={(session) => session.id}>
          {(session) => (
            <Item role="listitem" variant="outline" size="sm" class="flex-nowrap">
              <ItemMedia variant="icon">
                <DeviceIcon aria-hidden="true" />
              </ItemMedia>
              <ItemContent class="min-w-0">
                <ItemTitle class="w-full">
                  <span class="truncate">
                    {describeUserAgent(session().userAgent) ?? m.account_session_unknown()}
                  </span>
                </ItemTitle>
                <ItemDescription class="truncate">
                  {m.account_session_signed_in({ date: formatDate(session().createdAt) })}
                  <Show when={session().ipAddress}>{(ip) => <> · {ip()}</>}</Show>
                </ItemDescription>
              </ItemContent>
            </Item>
          )}
        </For>
      </ItemGroup>
    </Show>
  );
}

/** Banning them, with an optional reason. */
export function BanDialog(props: DialogProps) {
  const name = () => props.user?.name ?? '';
  const reasonId = createUniqueId();
  return (
    <UserDialog
      {...props}
      action={banUser}
      title={m.user_ban_title({ name: name() })}
      text={m.user_ban_hint()}
      submit={m.user_ban()}
      destructive
      done={m.user_banned_toast({ name: name() })}
    >
      <Field>
        <FieldLabel for={reasonId}>{m.user_ban_reason()}</FieldLabel>
        <Input id={reasonId} name="reason" maxlength={FIELD_MAX.line} />
      </Field>
    </UserDialog>
  );
}

/** Lifting the ban, with the reason it was given. */
export function UnbanDialog(props: DialogProps) {
  const name = () => props.user?.name ?? '';
  return (
    <UserDialog
      {...props}
      action={unbanUser}
      title={m.user_unban_title({ name: name() })}
      text={m.user_unban_text()}
      submit={m.user_unban()}
      done={m.user_unbanned({ name: name() })}
    >
      <Show when={props.user?.banReason}>
        {(reason) => (
          // Something to know, not news: no alert to announce.
          <Alert role="note">
            <BanIcon aria-hidden="true" />
            <AlertTitle>{m.user_banned_for()}</AlertTitle>
            <AlertDescription>{reason()}</AlertDescription>
          </Alert>
        )}
      </Show>
    </UserDialog>
  );
}
