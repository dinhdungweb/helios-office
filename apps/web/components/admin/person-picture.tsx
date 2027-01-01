import { RequestPersonAvatar } from "@/components/user/request-person-avatar";

/** Who created, changed or closed a row: a picture with the name on hover, or "--" for the system. */
export function PersonPicture({ name, avatarUrl }: { name?: string | null; avatarUrl?: string | null }) {
  return name ? <span title={name}><RequestPersonAvatar person={{ fullName: name, avatarUrl: avatarUrl ?? null }} /><span className="sr-only">{name}</span></span> : <>--</>;
}
