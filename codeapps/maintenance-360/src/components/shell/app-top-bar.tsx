import { Button, Count, IconButton } from "@tchinnin-demo-vertigo/ui"
import { AccountMenu } from "./account-menu"
import { AppBreadcrumb } from "./app-breadcrumb"

/** Static until the notifications feature is built (mockup default: 7 unread). */
const UNREAD_NOTIFICATIONS = 7

/**
 * Top bar of the content area: breadcrumb with its level switchers, search (Ctrl K), notifications,
 * account. Logo and navigation live in the design system SideNav. The command palette and the
 * notifications panel come later.
 */
export function AppTopBar() {
  return (
    <header className="vm-tb">
      <AppBreadcrumb />
      <div className="vm-spacer" />
      <Button
        variant="secondary"
        icon="search"
        className="vm-search"
        aria-label="Rechercher ou lancer une action (Ctrl K)"
      >
        <span className="vm-search-label">Rechercher ou lancer une action…</span>
        <kbd className="vm-kbd">Ctrl K</kbd>
      </Button>
      <span className="vm-notif">
        <IconButton icon="bell" label={`Notifications, ${UNREAD_NOTIFICATIONS} non lues`} />
        {UNREAD_NOTIFICATIONS > 0 && <Count label={`${UNREAD_NOTIFICATIONS} non lues`}>{UNREAD_NOTIFICATIONS}</Count>}
      </span>
      <AccountMenu />
    </header>
  )
}
