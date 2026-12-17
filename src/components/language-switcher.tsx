import { For } from 'solid-js';
import TranslateIcon from '~icons/ri/translate-2';

import { Button } from '~/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '~/components/ui/dropdown-menu';
import { m } from '~/paraglide/messages.js';
import { type Locale, getLocale, locales, setLocale } from '~/paraglide/runtime.js';

// Each language under its own name (Русский, English, Suomi), so visitors
// find theirs whatever language the page is in.
function autonym(locale: Locale) {
  const name = new Intl.DisplayNames([locale], { type: 'language' }).of(locale) ?? locale;
  return name.charAt(0).toLocaleUpperCase(locale) + name.slice(1);
}

// The header's language menu (a dropdown, or a sheet on a phone), the page's
// language checked. setLocale
// writes the PARAGLIDE_LOCALE cookie and reloads, so the server renders the
// page in the new language; nothing on the page has to react to the change.
export default function LanguageSwitcher(props: { size?: 'icon' | 'icon-sm' }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={(part) => (
          <Button
            {...part}
            variant="ghost"
            size={props.size ?? 'icon'}
            aria-label={m.sidebar_language()}
            title={m.sidebar_language()}
          />
        )}
      >
        <TranslateIcon aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" class="w-40">
        <DropdownMenuRadioGroup
          value={getLocale()}
          onValueChange={(locale) => void setLocale(locale as Locale)}
        >
          <For each={locales}>
            {(locale) => (
              <DropdownMenuRadioItem value={locale} lang={locale}>
                {autonym(locale)}
              </DropdownMenuRadioItem>
            )}
          </For>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
