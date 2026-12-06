import type { JSX } from '@solidjs/web';
import { For, Show } from 'solid-js';

import { sexLabels } from '~/components/labels';
import { ActionsHeader, TableBox } from '~/components/list-page';
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '~/components/ui/table';
import type { PersonRow } from '~/data/people';
import { lifespan, localName } from '~/lib/format';
import { m } from '~/paraglide/messages.js';
import { paths } from '~/router';

/** People in a table: name (a link to their page), sex, life years and mentions. */
export default function PeopleTable(props: {
  people: PersonRow[];
  /** A last column's content for each row (the link page's Link button). */
  action?: (row: PersonRow) => JSX.Element;
}) {
  return (
    <TableBox>
      <TableHeader>
        <TableRow>
          <TableHead>{m.people_col_name()}</TableHead>
          <TableHead>{m.record_edit_sex()}</TableHead>
          <TableHead>{m.people_col_lifespan()}</TableHead>
          <TableHead class="text-right">{m.people_col_mentions()}</TableHead>
          <ActionsHeader when={!!props.action} />
        </TableRow>
      </TableHeader>
      <TableBody>
        <For each={props.people} keyed={(row) => row.id}>
          {(row) => (
            <TableRow>
              <TableCell>
                <a
                  href={paths.people(row().id)()}
                  class="font-medium underline-offset-4 hover:underline"
                >
                  {localName(row().name)}
                </a>
              </TableCell>
              <TableCell>{row().sex ? sexLabels[row().sex!]() : ''}</TableCell>
              <TableCell class="tabular-nums">
                {lifespan(row().birthDate, row().deathDate)}
              </TableCell>
              <TableCell class="text-right tabular-nums">{row().mentions}</TableCell>
              <Show when={props.action}>
                {(action) => <TableCell class="w-0 text-right">{action()(row())}</TableCell>}
              </Show>
            </TableRow>
          )}
        </For>
      </TableBody>
    </TableBox>
  );
}
