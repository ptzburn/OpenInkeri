import { type RouteProps, useSearchParams } from '@solidjs/router';
import { defineFileRoute } from '@solidjs/router/fs';
import { Show, createMemo, isPending } from 'solid-js';
import AddIcon from '~icons/ri/user-add-line';
import LinkIcon from '~icons/ri/link';

import type { QueryData } from '~/lib/query-data';
import EditPage from '~/components/edit-page';
import { FormAlert, useFormErrors } from '~/components/form-fields';
import { personaRoleLabels, recordKindLabels } from '~/components/labels';
import PeopleTable from '~/components/people-table';
import SearchBox from '~/components/search-box';
import { Button } from '~/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '~/components/ui/card';
import { getLinkCandidates, linkPersona } from '~/data/people';
import { formatPartialDate, localName } from '~/lib/format';
import { idParam, stringParams } from '~/lib/route-params';
import { m } from '~/paraglide/messages.js';
import { paths } from '~/router';
import type { Crumbs } from '~/lib/breadcrumbs';

// Admins only: getLinkCandidates redirects anyone else. The record form
// links here from each saved mention. ?q= searches the people to link to;
// without it the mention's given name does.
// Through the record the mention is in, from the query the page reads;
// without the mention, through the people.
const crumbs: Crumbs = async ({ params, query }) => {
  const id = idParam(params.persona);
  const data = id ? await getLinkCandidates(id, query.q ?? '') : null;
  return [
    ...(data
      ? [
          { label: m.records_title(), href: paths.records() },
          { label: m.record_edit_title(), href: paths.records(data.mention.recordId).edit() },
        ]
      : [{ label: m.people_title(), href: paths.people() }]),
    { label: m.link_title() },
  ];
};

export const route = defineFileRoute('/people/link/:persona', {
  info: { crumbs },
  search: stringParams('q'),
  preload: ({ params, location }) => {
    const id = idParam(params.persona);
    const q = location.query.q;
    if (id) void getLinkCandidates(id, typeof q === 'string' ? q : '');
  },
});

export default function LinkMention(props: RouteProps<'/people/link/:persona'>) {
  const [search, setSearch] = useSearchParams<{ q: string }>();
  const id = () => idParam(props.params.persona);
  const data = createMemo(
    (): Promise<QueryData<typeof getLinkCandidates>> | null => {
      const persona = id();
      return persona ? getLinkCandidates(persona, search.q ?? '') : null;
    },
    { name: 'link-candidates' },
  );
  const { error } = useFormErrors(linkPersona, (form) => form.get('persona') === String(id()));
  const searchFor = (value: string) => setSearch({ q: value || undefined }, { replace: true });

  return (
    <EditPage title={m.link_title()}>
      <Show when={data()} fallback={<p>{m.person_link_missing()}</p>}>
        {(d) => (
          <div class="flex max-w-5xl flex-col gap-6">
            <Show when={error()}>{(e) => <FormAlert>{e().message}</FormAlert>}</Show>

            {/* The mention to link, and, while it is no one's, making a
                person of it (the card's footer). */}
            <Card>
              <CardHeader>
                <CardDescription>
                  {personaRoleLabels[d().mention.role]()} · {recordKindLabels[d().mention.kind]()}{' '}
                  {formatPartialDate(d().mention.birthDate ?? d().mention.date)}
                </CardDescription>
                <CardTitle class="text-lg">{localName(d().mention.name)}</CardTitle>
                <Show when={localName(d().mention.place) || d().mention.placeAsWritten}>
                  {(place) => <CardDescription>{place()}</CardDescription>}
                </Show>
              </CardHeader>
              <Show when={!d().mention.personId}>
                <CardFooter class="border-t">
                  <form
                    method="post"
                    action={linkPersona}
                    class="group flex w-full flex-wrap items-center justify-between gap-3"
                  >
                    <input type="hidden" name="persona" value={d().mention.personaId} />
                    <input type="hidden" name="person" value="new" />
                    <p class="text-sm text-muted-foreground">{m.link_new_text()}</p>
                    <Button type="submit">
                      <AddIcon aria-hidden="true" />
                      {m.link_new()}
                    </Button>
                  </form>
                </CardFooter>
              </Show>
            </Card>

            <Show
              when={d().mention.personId}
              fallback={
                <section aria-labelledby="link-existing">
                  <Card>
                    <CardHeader>
                      <CardTitle>
                        <h2 id="link-existing">{m.link_existing()}</h2>
                      </CardTitle>
                    </CardHeader>
                    <CardContent class="flex flex-col gap-4">
                      <SearchBox
                        value={search.q ?? d().search}
                        onSearch={searchFor}
                        name="link-search-input"
                        label={m.people_search_label()}
                        placeholder={m.people_search_placeholder()}
                        class="max-w-md"
                      />
                      <div
                        class="transition-opacity"
                        style={{ opacity: isPending(data) ? 0.5 : 1 }}
                      >
                        <Show
                          when={d().candidates.length}
                          fallback={
                            <p class="py-4 text-sm text-muted-foreground">
                              {m.people_no_match({ search: d().search })}
                            </p>
                          }
                        >
                          <PeopleTable
                            people={d().candidates}
                            action={(row) => (
                              <form method="post" action={linkPersona} class="group">
                                <input type="hidden" name="persona" value={d().mention.personaId} />
                                <input type="hidden" name="person" value={row.id} />
                                <Button type="submit" variant="outline" size="sm">
                                  <LinkIcon aria-hidden="true" />
                                  {m.link_to_this()}
                                </Button>
                              </form>
                            )}
                          />
                        </Show>
                      </div>
                    </CardContent>
                  </Card>
                </section>
              }
            >
              {(personId) => (
                <p>
                  {m.link_already_text()}{' '}
                  <a
                    href={paths.people(personId())()}
                    class="underline underline-offset-4 hover:text-muted-foreground"
                  >
                    {m.link_open_person()}
                  </a>
                </p>
              )}
            </Show>
          </div>
        )}
      </Show>
    </EditPage>
  );
}
