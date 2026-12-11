import { Title } from '@solidjs/meta';
import type { RouteProps } from '@solidjs/router';
import { defineFileRoute } from '@solidjs/router/fs';
import type { JSX } from '@solidjs/web';
import { For, Show, createMemo, isPending } from 'solid-js';
import { env } from 'virtual:solid-env/client';
import ReasonIcon from '~icons/ri/check-line';
import EditIcon from '~icons/ri/pencil-line';

import type { QueryData } from '~/lib/query-data';
import { personaRoleLabels, recordKindLabels, sexLabels } from '~/components/labels';
import { FormAlert, useFormErrors } from '~/components/form-fields';
import { useCanEdit } from '~/components/list-page';
import { Badge } from '~/components/ui/badge';
import { Button } from '~/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '~/components/ui/card';
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from '~/components/ui/item';
import {
  type PersonMention,
  type PersonSuggestion,
  getPerson,
  getPersonSuggestions,
  linkPersona,
  unlinkPersona,
} from '~/data/people';
import { formatPartialDate, lifespan, localName } from '~/lib/format';
import type { Relative } from '~/lib/person-family';
import type { MatchReason } from '~/lib/person-match';
import { idParam } from '~/lib/route-params';
import { m } from '~/paraglide/messages.js';
import { paths } from '~/router';
import type { Crumbs } from '~/lib/breadcrumbs';

// Signed-in users only: getPerson redirects a signed-out visitor to sign-in.
// Each mention opens its record's page. Admins also get Edit, Unlink, and
// the possible mentions to link; the server functions check the role again, so this only
// decides what is offered.
// The person's name, from the query the page reads.
const crumbs: Crumbs = async ({ params }) => {
  const id = idParam(params.id);
  const person = id ? await getPerson(id) : null;
  return [
    { label: m.people_title(), href: paths.people() },
    ...(person ? [{ label: localName(person.name) }] : []),
  ];
};

export const route = defineFileRoute('/people/:id/', {
  info: { crumbs },
  preload: ({ params }) => {
    const id = idParam(params.id);
    // The suggestions too, so they arrive with the page (empty for all but
    // admins, who alone see them).
    if (id) {
      void getPerson(id);
      void getPersonSuggestions(id);
    }
  },
});

export default function Person(props: RouteProps<'/people/:id/'>) {
  const person = createMemo(
    (): Promise<QueryData<typeof getPerson>> | null => {
      const id = idParam(props.params.id);
      return id ? getPerson(id) : null;
    },
    { name: 'person' },
  );
  const canEdit = useCanEdit('person-me');

  return (
    <main class="flex min-w-0 flex-1 flex-col gap-6 p-4 md:p-6">
      <Show when={person()} fallback={<p>{m.person_missing()}</p>}>
        {(p) => (
          <div
            class="flex max-w-5xl flex-col gap-6 transition-opacity"
            style={{ opacity: isPending(person) ? 0.5 : 1 }}
          >
            <Title>{`${localName(p().name)} - ${env.VITE_APP_NAME}`}</Title>
            <header class="flex flex-wrap items-start gap-4">
              <div class="flex flex-col gap-1">
                <h1 class="text-2xl font-semibold tracking-tight">{localName(p().name)}</h1>
                <OtherName name={p().name} />
                <div class="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                  <Show when={p().sex}>
                    {(sex) => <Badge variant="secondary">{sexLabels[sex()]()}</Badge>}
                  </Show>
                  <span class="tabular-nums">{lifespan(p().birthDate, p().deathDate)}</span>
                </div>
              </div>
              <Show when={canEdit()}>
                <Button
                  render={(part) => <a {...part} href={paths.people(p().id).edit()} />}
                  variant="outline"
                  size="sm"
                  class="ml-auto"
                >
                  <EditIcon aria-hidden="true" />
                  {m.person_edit()}
                </Button>
              </Show>
            </header>
            <Show when={p().note}>
              {(note) => <p class="max-w-3xl whitespace-pre-line">{note()}</p>}
            </Show>

            <section aria-labelledby="person-family">
              <Card>
                <CardHeader>
                  <CardTitle>
                    <h2 id="person-family">{m.person_family()}</h2>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <Show
                    when={
                      p().family.parents.length ||
                      p().family.spouses.length ||
                      p().family.children.length
                    }
                    fallback={<p class="text-sm text-muted-foreground">{m.person_no_family()}</p>}
                  >
                    <div class="grid gap-6 sm:grid-cols-3">
                      <Relatives title={m.person_parents()} relatives={p().family.parents} />
                      <Relatives title={m.person_spouses()} relatives={p().family.spouses} />
                      <Relatives title={m.person_children()} relatives={p().family.children} />
                    </div>
                  </Show>
                </CardContent>
              </Card>
            </section>

            <section aria-labelledby="person-mentions">
              <Card>
                <CardHeader>
                  <CardTitle>
                    <h2 id="person-mentions">{m.person_mentions()}</h2>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <Show
                    when={p().mentions.length}
                    fallback={<p class="text-sm text-muted-foreground">{m.person_no_mentions()}</p>}
                  >
                    <ul class="flex flex-col gap-2">
                      <For each={p().mentions} keyed={(mention) => mention.personaId}>
                        {(mention) => (
                          <MentionRow mention={mention()}>
                            <ItemActions class="ml-auto gap-1">
                              <Button
                                render={(part) => (
                                  <a {...part} href={paths.records(mention().recordId)()} />
                                )}
                                variant="ghost"
                                size="sm"
                              >
                                {m.person_open_record()}
                              </Button>
                              <Show when={canEdit()}>
                                <form method="post" action={unlinkPersona} class="group">
                                  <input type="hidden" name="persona" value={mention().personaId} />
                                  <input type="hidden" name="person" value={p().id} />
                                  <Button type="submit" variant="ghost" size="sm">
                                    {m.person_unlink()}
                                  </Button>
                                </form>
                              </Show>
                            </ItemActions>
                          </MentionRow>
                        )}
                      </For>
                    </ul>
                  </Show>
                </CardContent>
              </Card>
            </section>

            <Show when={canEdit()}>
              <Suggestions personId={p().id} />
            </Show>
          </div>
        )}
      </Show>
    </main>
  );
}

// The name in the other language, under the heading, when there is one.
function OtherName(props: { name: { ru: string | null; fi: string | null } }) {
  const other = () => {
    const shown = localName(props.name);
    return [props.name.ru, props.name.fi].find((n) => n && n !== shown) ?? null;
  };
  return <Show when={other()}>{(name) => <p class="text-muted-foreground">{name()}</p>}</Show>;
}

function Relatives(props: { title: string; relatives: Relative[] }) {
  return (
    <div class="flex flex-col gap-2">
      <h3 class="text-sm font-medium text-muted-foreground">{props.title}</h3>
      <Show when={props.relatives.length} fallback={<p class="text-sm text-muted-foreground">—</p>}>
        <ul class="flex flex-col gap-1">
          <For each={props.relatives}>
            {(relative) => (
              <li class="flex flex-wrap items-baseline gap-x-2">
                <Show
                  when={relative.personId}
                  fallback={
                    <span title={m.person_not_linked()}>
                      {localName(relative.name)}
                      <span class="text-muted-foreground">*</span>
                    </span>
                  }
                >
                  {(id) => (
                    <a
                      href={paths.people(id())()}
                      class="font-medium underline-offset-4 hover:underline"
                    >
                      {localName(relative.name)}
                    </a>
                  )}
                </Show>
                <Show when={relative.year}>
                  {(year) => (
                    <span class="text-sm text-muted-foreground tabular-nums">{year()}</span>
                  )}
                </Show>
              </li>
            )}
          </For>
        </ul>
        <Show when={props.relatives.some((r) => r.personId === null)}>
          <p class="text-xs text-muted-foreground">* {m.person_not_linked()}</p>
        </Show>
      </Show>
    </div>
  );
}

// One mention: when, in what role and record, the name as written there and
// where they lived; `children` go at the end of the row (an admin's buttons).
function MentionRow(props: { mention: PersonMention; children?: JSX.Element }) {
  const when = () => formatPartialDate(props.mention.birthDate ?? props.mention.date);
  return (
    <Item as="li" variant="outline" size="sm">
      <span class="w-20 shrink-0 text-sm tabular-nums">{when()}</span>
      <ItemContent class="min-w-40">
        <ItemTitle>
          {personaRoleLabels[props.mention.role]()} · {recordKindLabels[props.mention.kind]()}
        </ItemTitle>
        <ItemDescription>
          {localName(props.mention.name)}
          <Show when={props.mention.age}>{(age) => <>, {age()}</>}</Show>
          <Show when={props.mention.place ?? props.mention.placeAsWritten}>
            {' · '}
            {localName(props.mention.place) || props.mention.placeAsWritten}
          </Show>
        </ItemDescription>
      </ItemContent>
      {props.children}
    </Item>
  );
}

// An admin's "Possible mentions": unlinked mentions that could be this
// person (~/lib/person-match), each with why and Link. The page's Loading
// waits for them with the rest (the route preloads them): a boundary of
// their own would flash its spinner. Linking reloads the page and the list.
function Suggestions(props: { personId: number }) {
  const suggestions = createMemo(
    (): Promise<QueryData<typeof getPersonSuggestions>> => getPersonSuggestions(props.personId),
    { name: 'person-suggestions' },
  );
  const { error } = useFormErrors(
    linkPersona,
    (form) => form.get('person') === String(props.personId),
  );

  return (
    <section aria-labelledby="person-suggestions">
      <Card>
        <CardHeader>
          <CardTitle>
            <h2 id="person-suggestions">{m.suggest_title()}</h2>
          </CardTitle>
          <CardDescription>{m.suggest_intro()}</CardDescription>
        </CardHeader>
        <CardContent
          class="flex flex-col gap-3 transition-opacity"
          style={{ opacity: isPending(suggestions) ? 0.5 : 1 }}
        >
          <Show when={error()}>{(e) => <FormAlert>{e().message}</FormAlert>}</Show>
          <Show
            when={suggestions()?.length}
            fallback={<p class="text-sm text-muted-foreground">{m.suggest_none()}</p>}
          >
            <ul class="flex flex-col gap-2">
              <For each={suggestions() ?? []} keyed={(s) => s.mention.personaId}>
                {(s) => <SuggestionRow suggestion={s()} personId={props.personId} />}
              </For>
            </ul>
          </Show>
        </CardContent>
      </Card>
    </section>
  );
}

function SuggestionRow(props: { suggestion: PersonSuggestion; personId: number }) {
  return (
    <MentionRow mention={props.suggestion.mention}>
      <ItemActions class="ml-auto flex-wrap justify-end gap-1">
        <For each={props.suggestion.reasons}>
          {(reason) => (
            <Badge variant="outline">
              <ReasonIcon
                data-icon="inline-start"
                class="text-emerald-600 dark:text-emerald-500"
                aria-hidden="true"
              />
              {reasonText(reason)}
            </Badge>
          )}
        </For>
        <Button
          render={(part) => (
            <a {...part} href={paths.records(props.suggestion.mention.recordId)()} />
          )}
          variant="ghost"
          size="sm"
        >
          {m.person_open_record()}
        </Button>
        <form method="post" action={linkPersona} class="group">
          <input type="hidden" name="persona" value={props.suggestion.mention.personaId} />
          <input type="hidden" name="person" value={props.personId} />
          <Button type="submit" variant="outline" size="sm">
            {m.link_to_this()}
          </Button>
        </form>
      </ItemActions>
    </MentionRow>
  );
}

// Why a mention was suggested, in the reader's language.
function reasonText(reason: MatchReason): string {
  switch (reason.kind) {
    case 'patronymic':
      return m.suggest_reason_patronymic();
    case 'surname':
      return m.suggest_reason_surname();
    case 'born':
      return m.suggest_reason_born({ year: reason.year });
    case 'village':
      return localName(reason.name);
    case 'near':
      return m.suggest_reason_near({ km: reason.km, name: localName(reason.name) });
  }
}
