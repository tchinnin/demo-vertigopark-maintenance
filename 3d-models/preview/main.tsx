import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import "./tokens.css"
import ModelPreviewPage from "./model-preview"

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ModelPreviewPage />
  </StrictMode>,
)
