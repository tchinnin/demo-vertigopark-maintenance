import { Icon, Menu } from "@tchinnin-demo-vertigo/ui"
import { useTheme } from "@/hooks/use-theme"
import { useCurrentUser } from "@/components/current-user/current-user.queries"
import { UserAvatar } from "@/components/current-user/user-avatar"

/**
 * Account menu (design system Menu). Name and photo of the signed-in user come from the Office 365
 * Users connector (initials while the photo loads or when there is none). Profile / preferences /
 * shortcuts / sign-out are placeholders until those features exist; "Thème" toggles dark ↔ light.
 */
export function AccountMenu() {
  const { theme, setTheme } = useTheme()
  const isLight = theme === "light"
  const { user } = useCurrentUser()
  const displayName = user?.displayName ?? ""

  return (
    <Menu
      align="right"
      label="Compte"
      trigger={
        <button type="button" className="vm-account" aria-label={displayName ? `Compte de ${displayName}` : "Compte"}>
          <UserAvatar user={user} />
          <Icon name="chevron-down" size={14} className="vm-chevron" />
        </button>
      }
      items={[
        { label: "Mon profil", icon: "users" },
        { label: "Préférences", icon: "settings" },
        { label: "Thème", icon: "refresh", shortcut: isLight ? "Clair" : "Sombre", onSelect: () => setTheme(isLight ? "dark" : "light") },
        { label: "Raccourcis clavier", icon: "info", shortcut: "?" },
        "-",
        { label: "Se déconnecter", icon: "logout" },
      ]}
    />
  )
}
