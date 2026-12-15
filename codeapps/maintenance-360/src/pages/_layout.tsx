import { useEffect, useState } from "react"
import { Outlet, useNavigate } from "react-router-dom"
import { AppShell, Toaster } from "@tchinnin-demo-vertigo/ui"
import { AppTopBar } from "@/components/shell/app-top-bar"
import { NAV_SECTIONS, navIdOf, navTarget } from "@/components/shell/navigation"
import { useShellContext } from "@/components/shell/use-shell-context"
import { useCurrentUser } from "@/components/current-user/current-user.queries"
import "@/components/shell/shell.css"
import "@/components/shell/panels.css"

/** Role line of the navigation user block (not in the Office 365 profile of the demo tenant). */
const USER_ROLE = "Directrice maintenance · groupe"
const COLLAPSED_KEY = "vm360-nav-collapsed"

function isEditableTarget(target: EventTarget | null) {
  return target instanceof HTMLElement && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)
}

/**
 * App shell — design system AppShell: SideNav (BottomNav under 760 px) with the Vertigo
 * Maintenance logo and the signed-in user, then the top bar (breadcrumb, search, notifications,
 * account) and the screen. `[` folds the navigation, the choice is remembered.
 */
export default function Layout() {
  const navigate = useNavigate()
  const { screen, parkCode } = useShellContext()
  const { user } = useCurrentUser()
  const [collapsed, setCollapsed] = useState<boolean | undefined>(() => {
    const saved = localStorage.getItem(COLLAPSED_KEY)
    return saved === null ? undefined : saved === "1"
  })

  const handleCollapsed = (value: boolean) => {
    localStorage.setItem(COLLAPSED_KEY, value ? "1" : "0")
    setCollapsed(value)
  }

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "[" || isEditableTarget(event.target)) return
      setCollapsed((c) => {
        const next = !(c ?? window.innerWidth < 1080)
        localStorage.setItem(COLLAPSED_KEY, next ? "1" : "0")
        return next
      })
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [])

  return (
    <>
      <AppShell
        sections={NAV_SECTIONS}
        active={navIdOf(screen)}
        onNavigate={(id) => {
          const to = navTarget(id, parkCode)
          if (to) navigate(to)
        }}
        user={user ? { name: user.displayName, role: USER_ROLE } : undefined}
        product="maintenance"
        collapsed={collapsed}
        onCollapsedChange={handleCollapsed}
        style={{ height: "100%" }}
        contentStyle={{ padding: 0, overflow: "hidden", display: "flex", flexDirection: "column" }}
      >
        <div className="vm">
          <AppTopBar />
          <main className="vm-main">
            <Outlet />
          </main>
        </div>
      </AppShell>
      <Toaster />
    </>
  )
}
