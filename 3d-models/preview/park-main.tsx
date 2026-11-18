import { createRoot } from "react-dom/client"
import "./tokens.css"
import ParkMapPage from "./park-map"

// No StrictMode here: under React 19 its double mount makes drei <Html> lose some overlays
// ("Attempted to synchronously unmount a root while React was already rendering").
createRoot(document.getElementById("root")!).render(<ParkMapPage />)
