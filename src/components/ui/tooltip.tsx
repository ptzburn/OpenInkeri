type TooltipProps = ComponentProps<typeof TooltipPrimitive.Tooltip>;
import { type ComponentProps } from '@solidjs/web';
import * as TooltipPrimitive from '@ui-sdk/solid/tooltip';
import { omit } from 'solid-js';

import { cn } from '~/lib/utils';
const Tooltip = (props: TooltipProps) => <TooltipPrimitive.Tooltip {...props} />;
type TooltipTriggerProps = Omit<ComponentProps<typeof TooltipPrimitive.TooltipTrigger>, 'class'> & {
  class?: string;
};
const TooltipTrigger = (props: TooltipTriggerProps) => (
  <TooltipPrimitive.TooltipTrigger {...props} />
);
type TooltipContentProps = Omit<ComponentProps<typeof TooltipPrimitive.TooltipContent>, 'class'> & {
  class?: string;
};
const TooltipContent = (props: TooltipContentProps) => {
  const others = omit(props, 'class', 'children');
  return (
    <>
      <TooltipPrimitive.TooltipContent
        class={cn(
          'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs has-data-[slot=kbd]:pr-1.5 data-ending-style:animate-out data-ending-style:fade-out-0 data-ending-style:zoom-out-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 **:data-[slot=kbd]:relative **:data-[slot=kbd]:isolate **:data-[slot=kbd]:z-50 **:data-[slot=kbd]:rounded-sm data-[state=delayed-open]:animate-in data-[state=delayed-open]:fade-in-0 data-[state=delayed-open]:zoom-in-95 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 z-50 w-fit max-w-xs origin-(--transform-origin) bg-foreground text-background',
          props.class,
        )}
        {...others}
      >
        {props.children}
        {/* (App) The arrow on the edge facing the trigger, half out of it:
            UI SDK places it only along that edge (left or top) and marks
            the side with data-side, so each side sets which edge. Behind
            the text it may reach under. */}
        <TooltipPrimitive.TooltipArrow
          class={cn(
            'size-2.5 rotate-45 rounded-[2px] -z-10 bg-foreground fill-foreground',
            'data-[side=top]:top-full data-[side=top]:-translate-y-[calc(50%+2px)]',
            'data-[side=bottom]:bottom-full data-[side=bottom]:translate-y-[calc(50%+2px)]',
            'data-[side=left]:left-full data-[side=left]:-translate-x-[calc(50%+2px)]',
            'data-[side=right]:right-full data-[side=right]:translate-x-[calc(50%+2px)]',
          )}
        />
      </TooltipPrimitive.TooltipContent>
    </>
  );
};
export { Tooltip, TooltipContent, TooltipTrigger };
