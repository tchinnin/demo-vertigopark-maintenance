import { queryOptions, useQuery } from "@tanstack/react-query"
import { currentUserService } from "@/services/current-user.service"

export const currentUserKeys = {
  all: ["current-user"] as const,
  profile: () => [...currentUserKeys.all, "profile"] as const,
  photo: (userId: string) => [...currentUserKeys.all, "photo", userId] as const,
}

/** The signed-in user does not change during a session. */
const SESSION = { staleTime: Infinity, gcTime: Infinity } as const

export const currentUserProfileOptions = () =>
  queryOptions({ queryKey: currentUserKeys.profile(), queryFn: currentUserService.profile, ...SESSION })

export const currentUserPhotoOptions = (userId: string) =>
  queryOptions({
    queryKey: currentUserKeys.photo(userId),
    queryFn: () => currentUserService.photo(userId),
    ...SESSION,
  })

export type CurrentUser = {
  displayName: string
  initials: string
  /** Data URL, `undefined` while loading or when the user has no photo. */
  photoUrl?: string
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  const first = parts[0]?.[0] ?? ""
  const last = parts.length > 1 ? (parts.at(-1)?.[0] ?? "") : ""
  return (first + last).toUpperCase()
}

/** Display name + photo of the signed-in user (Office 365 Users connector). */
export function useCurrentUser(): { user?: CurrentUser; isPending: boolean } {
  const profile = useQuery(currentUserProfileOptions())
  const userId = profile.data?.id
  const photo = useQuery({ ...currentUserPhotoOptions(userId ?? ""), enabled: Boolean(userId) })

  if (!profile.data) return { isPending: profile.isPending }
  const displayName = profile.data.displayName ?? ""
  return {
    isPending: false,
    user: { displayName, initials: initialsOf(displayName), photoUrl: photo.data ?? undefined },
  }
}
