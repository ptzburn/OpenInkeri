import { Title } from '@solidjs/meta';
import { useRouteMatches } from '@solidjs/router';
import type { JSX } from '@solidjs/web';
import { Loading, Show, createMemo, createSignal, onSettled } from 'solid-js';
// Typed client env, validated and baked in at build time (see env.ts).
import { env } from 'virtual:solid-env/client';

import Breadcrumbs from './components/breadcrumbs';
import LanguageSwitcher from './components/language-switcher';
import AppSidebar, { type Shortcut, SidebarToggle } from './components/sidebar';
import SignInButton from './components/sign-in-button';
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
                {/* From md up the page is a panel of its own (the inset
                    sidebar's), 0.5rem in from the window but at the
                    sidebar, which clips what it holds to its corners: a
                    clip, not overflow-hidden, under which the header could
                    no longer stick to the window. */}
                <SidebarInset class="min-w-0 md:overflow-clip">
                  {/* shadcn's site header, 3rem tall as dashboard-01's: the
                      sidebar's toggle, the page's breadcrumbs, and the
                      language and theme at the end, then Sign in for a
                      visitor. Sticky to the top as the
                      page scrolls, under the sidebar's sheet; the panel's
                      corners round its top. */}
                  <header class="sticky top-0 z-10 flex h-12 shrink-0 items-center gap-2 border-b bg-background px-4 md:rounded-t-xl">
                    <SidebarToggle shortcut={shortcut()} />
                    <Breadcrumbs />
                    <div class="ml-auto flex items-center gap-1">
                      <LanguageSwitcher size="icon-sm" />
                      <ThemeSwitcher size="icon-sm" />
                      <SignInButton />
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
