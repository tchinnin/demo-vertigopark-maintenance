import { Outlet } from "react-router-dom"
import { AppHeader } from "@/components/shell/app-header"
import { AppRail } from "@/components/shell/app-rail"
import "@/components/shell/shell.css"
import "@/components/shell/panels.css"

/** App shell — mockup root `.vm`: top bar, then rail + content area. */
export default function Layout() {
  return (
    <div className="vm">
      <AppHeader />
      <div className="vm-body">
        <AppRail />
        <main className="vm-main">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
