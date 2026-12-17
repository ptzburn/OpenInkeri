// (App) Remix icons (~icons/ri), the app's own, in place of the registry's inline Lucide ones.
import { dynamic, type ComponentProps, type ValidComponent, type JSX } from '@solidjs/web';
import { isStatic, createContext, omit, useContext, type Accessor } from 'solid-js';
import ChevronRightIcon from '~icons/ri/arrow-right-s-line';
import MoreIcon from '~icons/ri/more-line';

import { cn } from '~/lib/utils';

type PolymorphicProps<T extends ValidComponent, P> = Omit<P, 'as' | 'class' | 'children'> &
  Omit<ComponentProps<T>, keyof P | 'as' | 'class' | 'children' | 'onChange'> & {
    as?: T;
    class?: string | undefined;
    children?: JSX.Element;
  };

const SeparatorContext = createContext<Accessor<JSX.Element>>();

type BreadcrumbProps<T extends ValidComponent = 'nav'> = PolymorphicProps<
  T,
  ComponentProps<'nav'> & { separator?: ComponentProps<'span'>['children'] }
> &
  Pick<ComponentProps<T>, 'class'>;

const Breadcrumb = <T extends ValidComponent = 'nav'>(props: BreadcrumbProps<T>) => {
  const others = omit(props as BreadcrumbProps, 'class', 'as', 'separator');
  const separator = () => props.separator;
  const Comp = dynamic(() => props.as ?? 'nav', {
    static: isStatic(props, 'as'),
  });
  return (
    <SeparatorContext value={separator}>
      <Comp
        aria-label="breadcrumb"
        class={cn('', props.class)}
        data-slot="breadcrumb"
        {...others}
      />
    </SeparatorContext>
  );
};

type BreadcrumbListProps = ComponentProps<'ol'>;

const BreadcrumbList = (props: BreadcrumbListProps) => (
  <ol
    data-slot="breadcrumb-list"
    {...props}
    class={cn(
      'gap-1.5 text-sm text-muted-foreground sm:gap-2.5 flex flex-wrap items-center wrap-break-word',
      props.class,
    )}
  />
);

type BreadcrumbItemProps = ComponentProps<'li'>;

const BreadcrumbItem = (props: BreadcrumbItemProps) => (
  <li
    data-slot="breadcrumb-item"
    {...props}
    class={cn('gap-1.5 inline-flex items-center', props.class)}
  />
);

type BreadcrumbLinkProps<T extends ValidComponent = 'a'> = PolymorphicProps<
  T,
  ComponentProps<'a'>
> &
  Pick<ComponentProps<T>, 'class'>;

const BreadcrumbLink = <T extends ValidComponent = 'a'>(props: BreadcrumbLinkProps<T>) => {
  const others = omit(props as BreadcrumbLinkProps, 'class', 'as');
  const Comp = dynamic(() => props.as ?? 'a', { static: isStatic(props, 'as') });
  return (
    <Comp
      class={cn('transition-colors hover:text-foreground', props.class)}
      data-slot="breadcrumb-link"
      {...others}
    />
  );
};

type BreadcrumbPageProps = ComponentProps<'span'>;

const BreadcrumbPage = (props: BreadcrumbPageProps) => (
  <span
    aria-current="page"
    aria-disabled="true"
    data-slot="breadcrumb-page"
    role="link"
    {...props}
    class={cn('font-normal text-foreground', props.class)}
  />
);

type BreadcrumbSeparatorProps<T extends ValidComponent = 'span'> = PolymorphicProps<
  T,
  ComponentProps<'span'>
> &
  Pick<ComponentProps<T>, 'class'>;

const BreadcrumbSeparator = <T extends ValidComponent = 'span'>(
  props: BreadcrumbSeparatorProps<T>,
) => {
  const others = omit(props as BreadcrumbSeparatorProps, 'class', 'as');
  const separator = useContext(SeparatorContext);
  const Comp = dynamic(() => props.as ?? 'span', {
    static: isStatic(props, 'as'),
  });
  return (
    <Comp
      aria-hidden="true"
      class={cn('[&>svg]:size-3.5', props.class)}
      data-slot="breadcrumb-separator"
      role="presentation"
      {...others}
    >
      {props.children ?? separator?.() ?? <ChevronRightIcon aria-hidden="true" />}
    </Comp>
  );
};

type BreadcrumbEllipsisProps = ComponentProps<'span'>;

const BreadcrumbEllipsis = (props: BreadcrumbEllipsisProps) => (
  <span
    aria-hidden="true"
    data-slot="breadcrumb-ellipsis"
    role="presentation"
    {...props}
    class={cn('size-5 [&>svg]:size-4 flex items-center justify-center', props.class)}
  >
    <MoreIcon aria-hidden="true" />
    <span class="sr-only">More</span>
  </span>
);

export {
  Breadcrumb,
  BreadcrumbEllipsis,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
};
