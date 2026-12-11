import Moon from '~icons/ri/moon-line';
import Sun from '~icons/ri/sun-line';

import { Button } from '~/components/ui/button';
import { applyTheme } from '~/data/theme';
import { m } from '~/paraglide/messages.js';

// The header's light/dark toggle, shadcn's mode toggle without its menu (the
// app has no "system" theme: the server must know the theme to render it).
// The page's theme is the `dark` class the server put on <html> from the
// cookie, so the icon follows it in CSS (the sun in light, the moon in dark)
// and a click reads it from the document: nothing here waits for the server.
export default function ThemeSwitcher(props: { size?: 'icon' | 'icon-sm' }) {
  return (
    <Button
      variant="ghost"
      size={props.size ?? 'icon'}
      title={m.theme_toggle()}
      aria-label={m.theme_dark()}
      onClick={() =>
        applyTheme(document.documentElement.classList.contains('dark') ? 'light' : 'dark')
      }
    >
      <Sun
        class="h-[1.2rem] w-[1.2rem] scale-100 rotate-0 transition-all dark:scale-0 dark:-rotate-90"
        aria-hidden="true"
      />
      <Moon
        class="absolute h-[1.2rem] w-[1.2rem] scale-0 rotate-90 transition-all dark:scale-100 dark:rotate-0"
        aria-hidden="true"
      />
    </Button>
  );
}
