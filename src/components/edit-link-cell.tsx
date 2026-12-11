import { Show } from 'solid-js';
import EditIcon from '~icons/ri/pencil-line';

import { Button } from '~/components/ui/button';
import { TableCell } from '~/components/ui/table';

/**
 * A table row's edit link, in a narrow last column of its own; nothing
 * without `href` (for those who may not edit). The header's matching cell is
 * a TableHead holding only a screen-reader label (ActionsHeader).
 */
export default function EditLinkCell(props: { href?: string; label: string }) {
  return (
    <Show when={props.href}>
      {(href) => (
        <TableCell class="w-0 text-right">
          <Button
            render={(part) => <a {...part} href={href()} />}
            variant="ghost"
            size="icon-sm"
            aria-label={props.label}
            title={props.label}
          >
            <EditIcon aria-hidden="true" />
          </Button>
        </TableCell>
      )}
    </Show>
  );
}
