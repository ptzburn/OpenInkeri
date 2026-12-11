import { Title } from '@solidjs/meta';
import { useRouteMatches } from '@solidjs/router';
import type { JSX } from '@solidjs/web';
import { Loading, Show, createMemo, createSignal, onSettled } from 'solid-js';
// Typed client env, validated and baked in at build time (see env.ts).
import { env } from 'virtual:solid-env/client';

import Breadcrumbs from './components/breadcrumbs';
import LanguageSwitcher from './components/language-switcher';
import AppSidebar, { type Shortcut, SidebarToggle } from './components/sidebar';
import ThemeSwitcher from './components/theme-switcher';
import { ToastProvider } from './components/toaster';
import { SidebarInset, SidebarProvider } from './components/ui/sidebar';
import { Spinner } from './components/ui/spinner';
import { m } from './paraglide/messages.js';
import { Router } from './router';
import './app.css';

declare module '@solidjs/router' {
  interface RouteInfo {
    /** The page stands on its own, without the sidebar and the header (sign-in). */
    standalone?: boolean;
  }
}

/** A page while its route loads: a spinner where it will be. */
function PageLoading(props: { class: string; children: JSX.Element }) {
  return (
    <Loading
      fallback={
        <main class={props.class}>
          <Spinner class="size-8 text-muted-foreground" aria-label={m.app_loading()} />
        </main>
      }
    >
      {props.children}
    </Loading>
  );
}

export default function App() {
  return (
    <Router>
      {(props) => {
        // ⌘B on a Mac, Ctrl+B elsewhere, toggles the sidebar (shadcn's
        // SidebarProvider listens); known once in the browser: the server
        // can't tell a Mac, and the toggle's title says it then.
        const [shortcut, setShortcut] = createSignal<Shortcut | null>(null, {
          name: 'sidebar-shortcut',
        });
        onSettled(() => {
          const mac = /Mac|iPhone|iPad/.test(navigator.platform);
          setShortcut(
            mac ? { label: '⌘B', aria: 'Meta+B' } : { label: 'Ctrl+B', aria: 'Control+B' },
          );
        });
        const matches = useRouteMatches();
        const standalone = createMemo(
          () => matches().some((match) => match.route.info?.standalone),
          { name: 'standalone-page' },
        );
        return (
          <ToastProvider>
            <Title>{env.VITE_APP_NAME}</Title>
            <Show
              when={!standalone()}
              fallback={
                <PageLoading class="grid min-h-svh place-items-center">
                  {props.children}
                </PageLoading>
              }
            >
              {/* The sidebar's fold starts from its cookie (sidebar_state),
                  which the provider reads on the server too. */}
              <SidebarProvider>
                <AppSidebar />
                <SidebarInset class="min-w-0">
                  {/* shadcn's site header: the sidebar's toggle, the page's
                      breadcrumbs, and the language and theme at the end.
                      Sticky to the top as the page scrolls, under the
                      sidebar's sheet. */}
                  <header class="sticky top-0 z-10 flex h-16 shrink-0 items-center gap-2 border-b bg-background px-4">
                    <SidebarToggle shortcut={shortcut()} />
                    <Breadcrumbs />
                    <div class="ml-auto flex items-center gap-1">
                      <LanguageSwitcher />
                      <ThemeSwitcher />
                    </div>
                  </header>
                  <PageLoading class="grid flex-1 place-items-center">{props.children}</PageLoading>
                </SidebarInset>
              </SidebarProvider>
            </Show>
          </ToastProvider>
        );
      }}
    </Router>
  );
}
