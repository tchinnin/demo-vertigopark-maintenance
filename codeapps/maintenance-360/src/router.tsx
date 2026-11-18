import type { ComponentType } from "react"
import { createBrowserRouter, type RouteObject } from "react-router-dom"
import Layout from "@/pages/_layout"
import NotFoundPage from "@/pages/not-found"
import RouteErrorPage from "@/pages/route-error"
import HydrateFallback from "@/pages/hydrate-fallback"
import type { RouteHandle } from "@/lib/routes"

// IMPORTANT: Do not remove or modify the code below!
// Normalize basename when hosted in Power Apps
const BASENAME = new URL(".", location.href).pathname
if (location.pathname.endsWith("/index.html")) {
  history.replaceState(null, "", BASENAME + location.search + location.hash);
}

const handle = (screen: RouteHandle["screen"]): RouteHandle => ({ screen })

/** Lazy page module → route `Component` (one chunk per page). */
const page = (load: () => Promise<{ default: ComponentType }>) => async () => ({
  Component: (await load()).default,
})

/**
 * Outils de développement : jamais enregistrés dans le build de production.
 * Ouverte directement, l'URL /dev/model-preview donne BASENAME = "/dev/" (normalisation Power Apps
 * ci-dessus), d'où le second chemin "/model-preview".
 */
const modelPreview = page(() => import("@/pages/dev/model-preview"))
const devRoutes: RouteObject[] = import.meta.env.DEV
  ? [
      { path: "/dev/model-preview", lazy: modelPreview, HydrateFallback },
      { path: "/model-preview", lazy: modelPreview, HydrateFallback },
    ]
  : []

const routes: RouteObject[] = [
  ...devRoutes,
  {
    path: "/",
    element: <Layout />,
    HydrateFallback,
    errorElement: <div className="vm"><RouteErrorPage /></div>,
    children: [
      {
        // Pathless boundary: a page error is shown inside the shell (header + rail stay).
        errorElement: <RouteErrorPage />,
        children: [
          { index: true, handle: handle("groupe"), lazy: page(() => import("@/pages/group")) },
          { path: "parcs/:parkId?", handle: handle("parcs"), lazy: page(() => import("@/pages/parks")) },
          { path: "parcs/:parkId/equipements/:assetId", handle: handle("equipement"), lazy: page(() => import("@/pages/asset")) },
          { path: "planning", handle: handle("planning"), lazy: page(() => import("@/pages/planning")) },
          { path: "ordres-travail", handle: handle("ot"), lazy: page(() => import("@/pages/work-orders")) },
          { path: "pieces", handle: handle("pieces"), lazy: page(() => import("@/pages/parts")) },
          { path: "techniciens", handle: handle("techniciens"), lazy: page(() => import("@/pages/technicians")) },
          { path: "*", element: <NotFoundPage /> },
        ],
      },
    ],
  },
]

export const router = createBrowserRouter(routes, {
  basename: BASENAME // IMPORTANT: Set basename for proper routing when hosted in Power Apps
})
