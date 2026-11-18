import { Link } from "react-router-dom"
import { paths } from "@/lib/routes"
import { AccountMenu } from "./account-menu"
import { AppBreadcrumb } from "./app-breadcrumb"
import wordmarkReversed from "@/assets/vertigo-wordmark-reversed.svg"
import { BellIcon, SearchIcon } from "./icons"

/** Static until the notifications feature is built (mockup default: 7 unread). */
const UNREAD_NOTIFICATIONS = 7

/**
 * Top bar — mockup `<header class="tb">`: brand, breadcrumb, search (Ctrl K), notifications,
 * account. The command palette and the notifications panel come later.
 */
export function AppHeader() {
  return (
    <header className="vm-tb">
      <Link to={paths.group()} className="vm-brand" aria-label="Vertigo Maintenance 360, accueil">
        {/* Official wordmark, reversed variant: the top bar is dark (`nav`) in both themes. */}
        <img src={wordmarkReversed} alt="" className="vm-brand-logo" />
        <span className="vm-brand-sub">Maintenance 360</span>
      </Link>

      <AppBreadcrumb />

      <div className="vm-spacer" />
      <button type="button" className="vm-search" aria-label="Rechercher ou lancer une action (Ctrl K)">
        <SearchIcon />
        <span className="vm-search-label">Rechercher ou lancer une action…</span>
        <span className="vm-kbd">Ctrl</span>
        <span className="vm-kbd">K</span>
      </button>
      <div className="vm-spacer-search" />

      <button
        type="button"
        className="vm-ibtn"
        aria-label={`Notifications, ${UNREAD_NOTIFICATIONS} non lues`}
      >
        <BellIcon className="vm-ic18" />
        {UNREAD_NOTIFICATIONS > 0 && <span className="vm-badge-n">{UNREAD_NOTIFICATIONS}</span>}
      </button>
      <AccountMenu />
    </header>
  )
}
