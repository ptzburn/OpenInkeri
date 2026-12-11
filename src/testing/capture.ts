// captureArtifact for this suite: the reactive diagnostics as they are, with
// compute-time budgets fit for the tests' machine. The engine's 8 ms per
// scope (HOT_SCOPE_TIME) is half a browser frame; jsdom renders a page in
// tens of milliseconds where a browser takes a few, and GitHub's runners
// take twice that again, so a whole form opening tripped it at random. The
// budget here is 100 ms: a scope spending that much in one second is still
// a finding, a big page rendering once is not. WASTED_RECOMPUTE's 2 ms of
// discarded compute a second is browser-sized too: typing six letters into
// a lookup cost UI SDK's input 3 ms there on a runner, a fraction of one in
// a browser. Its budget here is 25 ms, scaled alike; its run count and
// ratio stay the engine's. The engine keeps the strictest budget any
// holder asks for, so these go on each capture.
import { captureArtifact as capture } from '@solidjs/diagnostics';

type CaptureOptions = NonNullable<Parameters<typeof capture>[1]>;

export const HOT_TIME = { budgetMs: 100, windowMs: 1000 };
export const WASTED_RECOMPUTE = { minRuns: 5, ratio: 0.8, budgetMs: 25, windowMs: 1000 };

/** As @solidjs/diagnostics' captureArtifact, with HOT_TIME and WASTED_RECOMPUTE as the compute budgets unless the options say otherwise. */
export function captureArtifact<T>(scenario: () => T | Promise<T>, options: CaptureOptions = {}) {
  const attribution = options.attribution ?? true;
  return capture(scenario, {
    ...options,
    attribution:
      attribution === false
        ? false
        : {
            hotTime: HOT_TIME,
            wastedRecompute: WASTED_RECOMPUTE,
            ...(typeof attribution === 'object' ? attribution : {}),
          },
  });
}
