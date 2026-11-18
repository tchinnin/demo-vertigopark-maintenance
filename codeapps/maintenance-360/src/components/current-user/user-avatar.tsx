import { cn } from "@/lib/utils"
import type { CurrentUser } from "./current-user.queries"

type Props = { user?: CurrentUser; className?: string }

/** Round avatar of the mockup (`.avatar`): photo when available, initials otherwise. */
export function UserAvatar({ user, className }: Props) {
  return (
    <span className={cn("vm-avatar", className)} aria-hidden="true">
      {user?.photoUrl ? <img src={user.photoUrl} alt="" className="vm-avatar-img" /> : user?.initials}
    </span>
  )
}
