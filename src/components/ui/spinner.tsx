// (App) Remix icons (~icons/ri), the app's own, in place of the registry's inline Lucide ones.
import { type ComponentProps } from '@solidjs/web';
import LoadingIcon from '~icons/ri/loader-4-line';

import { cn } from '~/lib/utils';

type SpinnerProps = ComponentProps<'svg'>;

const Spinner = (props: SpinnerProps) => (
  <LoadingIcon
    role="status"
    aria-label="Loading"
    data-slot="spinner"
    {...props}
    class={cn('size-4 animate-spin', props.class)}
  />
);

export { Spinner, type SpinnerProps };
