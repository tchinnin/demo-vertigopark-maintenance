/** Petit bouton icône au rendu IconButton du design system (vp-btn icon-only ghost sm), pour les outils 3D dont le pictogramme n'est pas dans @tchinnin-demo-vertigo/icons. */
import type { ButtonHTMLAttributes, ReactNode } from "react";

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "aria-label"> & { label: string; on?: boolean; children: ReactNode };

export function ToolButton({ label, on, children, className, ...rest }: Props) {
  return (
    <button type="button" title={label} aria-label={label} {...rest} className={`vp-btn icon-only ghost sm${on ? " rt-tool-on" : ""}${className ? ` ${className}` : ""}`}>
      {children}
    </button>
  );
}
