/**
 * Matériaux PBR partagés, neutres et mats. Aucun vert / jaune / orange / rouge vif :
 * ces teintes sont réservées à l'échelle d'usure appliquée à l'exécution.
 * L'accent des voitures reprend un violet nuit dérivé du `primary` de la charte.
 */
export interface MatDef {
  color: string
  metallic: number
  roughness: number
}

export const MATERIALS = {
  RAIL: { color: "#c4cbd4", metallic: 0.55, roughness: 0.4 },
  ACIER: { color: "#8e97a3", metallic: 0.5, roughness: 0.5 },
  SUPPORT: { color: "#6c7480", metallic: 0.25, roughness: 0.65 },
  ANTHRACITE: { color: "#3a3f48", metallic: 0.15, roughness: 0.75 },
  BETON: { color: "#a9adb5", metallic: 0, roughness: 0.9 },
  TOIT: { color: "#4a4f5a", metallic: 0.2, roughness: 0.7 },
  CAISSE: { color: "#3b2f6e", metallic: 0.2, roughness: 0.45 },
  SIEGE: { color: "#25232d", metallic: 0, roughness: 0.85 },
  // Matériaux de base des pièces (recolorés à l'exécution selon l'usure).
  PIECE_ACIER: { color: "#b3bac4", metallic: 0.45, roughness: 0.45 },
  PIECE_SOMBRE: { color: "#4b505a", metallic: 0.1, roughness: 0.7 },
  PIECE_CLAIR: { color: "#d9dde3", metallic: 0.1, roughness: 0.55 },
} satisfies Record<string, MatDef>

export type MatKey = keyof typeof MATERIALS
