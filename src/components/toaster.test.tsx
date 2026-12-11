import { flush } from 'solid-js';
import { captureArtifact } from '~/testing/capture';
import '@solidjs/diagnostics/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@solidjs/testing-library';
import { afterEach, describe, expect, test, vi } from 'vite-plus/test';

import { toast } from '~/components/ui/toast';

import { ToastProvider, useToast } from './toaster';

function Trigger() {
  const toast = useToast();
  return (
    <button type="button" onClick={() => toast('Parish Hevaa deleted.')}>
      Delete
    </button>
  );
}

function renderToaster() {
  render(() => (
    <ToastProvider>
      <Trigger />
    </ToastProvider>
  ));
  // Solid UI's toasts list in a region of their own (a landmark while it has any).
  return document.querySelector<HTMLElement>('[data-slot="toast-region"]')!;
}

afterEach(() => {
  // The toasts' queue is the module's (UI SDK's toaster), not the provider's.
  toast.dismiss();
  cleanup();
  vi.useRealTimers();
});

describe('toaster', () => {
  test('shows a toast until it is closed', async () => {
    const region = renderToaster();
    expect(region).not.toHaveTextContent('Parish Hevaa deleted.');

    const { artifact } = await captureArtifact(
      async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
        flush();
        expect(region).toHaveTextContent('Parish Hevaa deleted.');
        fireEvent.click(screen.getByRole('button', { name: 'Close' }));
        flush();
      },
      { scenario: 'toast-close' },
    );
    // Gone once its exit (an animation, none in jsdom) has run.
    await waitFor(() => expect(region).not.toHaveTextContent('Parish Hevaa deleted.'));
    expect(artifact).toHaveNoDiagnostics();
  });

  test('closes itself after five seconds', () => {
    vi.useFakeTimers();
    const region = renderToaster();
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    flush();

    vi.advanceTimersByTime(4900);
    flush();
    expect(region).toHaveTextContent('Parish Hevaa deleted.');
    vi.advanceTimersByTime(100);
    flush();
    // Then its exit.
    vi.advanceTimersByTime(100);
    flush();
    expect(region).not.toHaveTextContent('Parish Hevaa deleted.');
  });
});
