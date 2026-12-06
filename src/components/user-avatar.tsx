import { Avatar, AvatarFallback, AvatarImage } from '~/components/ui/avatar';

// A user's round avatar: the picture from the provider they signed up with,
// or their initial when they have none (or it fails to load). `class` sizes
// it (e.g. "size-8"); a large one sizes the initial too (`initialClass`).
export default function UserAvatar(props: {
  name: string;
  image?: string | null;
  class?: string;
  initialClass?: string;
}) {
  return (
    <Avatar class={props.class}>
      <AvatarImage src={props.image ?? undefined} alt="" referrerpolicy="no-referrer" />
      <AvatarFallback class={props.initialClass}>
        {props.name.charAt(0).toUpperCase()}
      </AvatarFallback>
    </Avatar>
  );
}
