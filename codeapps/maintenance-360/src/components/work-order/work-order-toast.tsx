import { toast } from "sonner"

/**
 * "Ordre de travail créé" toast — mockup `Toast` (bottom-right, 440px, success check, Annuler, close).
 * Rendered by sonner outside the `.vm` root, hence inline styles (tokens are global CSS variables).
 * DEMO ONLY: no work order is written to Dataverse yet.
 */
export function showWorkOrderCreated(label: string) {
  const id = `OT-${48200 + Math.floor(Math.random() * 99)}`
  toast.custom(
    (t) => (
      <div
        role="status"
        style={{
          width: 440, display: "flex", alignItems: "center", gap: 12, padding: "12px 10px 12px 14px", background: "var(--raised)",
          border: "1px solid var(--border)", borderRadius: 10, boxShadow: "var(--shadow-pop)", color: "var(--ink)",
          fontFamily: "var(--font-vm-sans)", fontSize: 14, lineHeight: "20px",
        }}
      >
        <span style={{ width: 28, height: 28, borderRadius: 999, background: "color-mix(in srgb, var(--success) 18%, transparent)", color: "var(--success)", display: "flex", alignItems: "center", justifyContent: "center", flex: "none" }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
        </span>
        <span style={{ flex: 1, fontSize: 13.5 }} title={label}>
          Ordre de travail <span style={{ fontFamily: "var(--font-vm-mono)", fontSize: 12.5, fontWeight: 500 }}>{id}</span> créé
        </span>
        <button type="button" onClick={() => toast.dismiss(t)} style={{ height: 28, padding: "0 12px", borderRadius: 7, border: 0, background: "none", color: "var(--primary-ink)", font: "inherit", fontSize: 13, fontWeight: 600, cursor: "pointer" }}>
          Annuler
        </button>
        <button type="button" aria-label="Fermer la notification" onClick={() => toast.dismiss(t)} style={{ width: 28, height: 28, borderRadius: 6, border: 0, background: "none", color: "var(--muted)", display: "inline-flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
        </button>
      </div>
    ),
    { position: "bottom-right", duration: 6000 },
  )
}
