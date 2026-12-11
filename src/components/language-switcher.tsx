import { For } from 'solid-js';
import TranslateIcon from '~icons/ri/translate-2';

import { ResponsiveMenu, ResponsiveMenuItem } from '~/components/responsive-menu';
import { m } from '~/paraglide/messages.js';
import { type Locale, getLocale, locales, setLocale } from '~/paraglide/runtime.js';

// Each language under its own name (Русский, English, Suomi), so visitors
// find theirs whatever language the page is in.
function autonym(locale: Locale) {
  const name = new Intl.DisplayNames([locale], { type: 'language' }).of(locale) ?? locale;
  return name.charAt(0).toLocaleUpperCase(locale) + name.slice(1);
}

// The header's language menu (a dropdown, or a drawer on a phone). setLocale
// writes the PARAGLIDE_LOCALE cookie and reloads, so the server renders the
// page in the new language; nothing on the page has to react to the change.
export default function LanguageSwitcher(props: { size?: 'icon' | 'icon-sm' }) {
  return (
    <ResponsiveMenu
      label={m.sidebar_language()}
      icon={<TranslateIcon aria-hidden="true" />}
      size={props.size}
      contentClass="w-40"
    >
      <For each={locales}>
        {(locale) => (
          <ResponsiveMenuItem
            lang={locale}
            current={locale === getLocale()}
            onSelect={() => void setLocale(locale)}
          >
            {autonym(locale)}
          </ResponsiveMenuItem>
        )}
      </For>
    </ResponsiveMenu>
  );
}
