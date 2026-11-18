import * as DropdownMenu from "@radix-ui/react-dropdown-menu"
import { useTheme } from "@/hooks/use-theme"
import { useCurrentUser } from "@/components/current-user/current-user.queries"
import { UserAvatar } from "@/components/current-user/user-avatar"
import { ChevronDownIcon, KeyboardIcon, LogoutIcon, MoonIcon, SlidersIcon, UserIcon } from "./icons"

/*
 * Account menu (mockup: avatar "CM" + `.menu.right`, 280px wide, 38px under the 36px trigger
 * → sideOffset 2). Name and photo of the signed-in user come from the Office 365 Users connector
 * (initials while the photo loads or when there is none); the role line is still static. Rendered without portal so the mockup cascade (`.vm button`) applies.
 * Profile / preferences / shortcuts / sign-out are placeholders until those features exist;
 * "Thème" toggles dark ↔ light.
 */
export function AccountMenu() {
  const { theme, setTheme } = useTheme()
  const isLight = theme === "light"
  const { user } = useCurrentUser()
  const displayName = user?.displayName ?? ""

  const handleToggleTheme = () => setTheme(isLight ? "dark" : "light")

  return (
    <div className="vm-account-wrap">
      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
          <button type="button" className="vm-account" aria-label={displayName ? `Compte de ${displayName}` : "Compte"}>
            <UserAvatar user={user} />
            <ChevronDownIcon className="vm-chevron" />
          </button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Content
          className="vm-menu vm-menu-account"
          side="bottom"
          align="end"
          sideOffset={2}
          avoidCollisions={false}
        >
          <div className="vm-row vm-acc-head">
            <UserAvatar user={user} className="vm-avatar-lg" />
            <div>
              <div className="vm-acc-name">{displayName}</div>
              <div className="vm-muted vm-acc-role">Directrice maintenance · groupe</div>
            </div>
          </div>
          <DropdownMenu.Separator className="vm-msep" />
          <DropdownMenu.Item asChild>
            <button type="button" className="vm-mi"><UserIcon />Mon profil</button>
          </DropdownMenu.Item>
          <DropdownMenu.Item asChild>
            <button type="button" className="vm-mi"><SlidersIcon />Préférences</button>
          </DropdownMenu.Item>
          <DropdownMenu.Item asChild onSelect={handleToggleTheme}>
            <button type="button" className="vm-mi">
              <MoonIcon />Thème<span className="meta">{isLight ? "Clair" : "Sombre"}</span>
            </button>
          </DropdownMenu.Item>
          <DropdownMenu.Item asChild>
            <button type="button" className="vm-mi">
              <KeyboardIcon />Raccourcis clavier<span className="meta"><span className="vm-kbd">?</span></span>
            </button>
          </DropdownMenu.Item>
          <DropdownMenu.Separator className="vm-msep" />
          <DropdownMenu.Item asChild>
            <button type="button" className="vm-mi"><LogoutIcon />Se déconnecter</button>
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Root>
    </div>
  )
}
