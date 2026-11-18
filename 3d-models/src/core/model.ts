/**
 * Contrat d'un modèle de type d'équipement : ce qu'une définition `src/types/<slug>.ts` doit produire.
 *
 * Données ↔ 3D : chaque pièce identifiable est un nœud `P_<CODE_FAMILLE>_<LOCALISATION>` ([A-Z0-9_])
 * sous `PIECES`. Ce nom est la valeur de tchinnin_vtgmnt_installedpart.tchinnin_meshname, et sa
 * famille (`famille`) est celle de la référence de pièce associée (FAMILIES du générateur de données).
 */
import type { CameraSpec, GroupSpec, Item } from "./gltf.ts"

/**
 * Familles de pièces — clés identiques à `FAMILIES` de dataverse/data-generator/generate_reference_data.py.
 * `code` : segment obligatoire du nom de nœud (P_<code>_…) ; `libelle` : libellé français de la famille.
 */
export const FAMILIES = {
  wheels: { code: "ROUES", libelle: "Roues porteuses" },
  guide_wheels: { code: "ROUES_GUIDAGE", libelle: "Roues de guidage" },
  magnetic_brakes: { code: "FREIN_MAGN", libelle: "Freins magnétiques" },
  friction_brakes: { code: "FREIN_FRIC", libelle: "Freins à friction" },
  lift_chain: { code: "CHAINE", libelle: "Chaîne de lift" },
  anti_rollback: { code: "ANTIRECUL", libelle: "Anti-recul" },
  lap_bar: { code: "BARRE", libelle: "Barres de sécurité" },
  harness: { code: "HARNAIS", libelle: "Harnais" },
  bearings: { code: "ROULEMENTS", libelle: "Roulements" },
  cables: { code: "CABLE", libelle: "Câbles" },
  motor: { code: "MOTEUR", libelle: "Moteurs" },
  gearbox: { code: "REDUCTEUR", libelle: "Réducteurs" },
  hydraulic_cylinder: { code: "VERIN", libelle: "Vérins hydrauliques" },
  seals: { code: "JOINTS", libelle: "Joints" },
  sensors: { code: "CAPTEUR", libelle: "Capteurs" },
} as const

export type Famille = keyof typeof FAMILIES

export type Vec3 = [number, number, number]

export interface PieceSpec {
  /** Nom du nœud : `P_<FAMILIES[famille].code>_<LOCALISATION>`, ^P_[A-Z0-9_]+$, unique dans le modèle. */
  name: string
  famille: Famille
  /** Libellé français affichable, unique dans le modèle (ex. « Bloc de roues – voiture 1 »). */
  libelle: string
  /** Déplacement (m) appliqué quand le facteur d'éclatement vaut 1. */
  explode: Vec3
  /** Point visé par la caméra à la sélection (défaut : centre de la boîte englobante). */
  focus?: Vec3
  items: Item[]
}

export interface ModelOutput {
  /** Structure non interactive (nœuds S_* sous STRUCTURE). Un groupe peut porter extras.explode. */
  structure: GroupSpec[]
  /** Pièces identifiables (nœuds P_* sous PIECES). */
  pieces: PieceSpec[]
  /** Préréglages caméra : CAM_GLOBAL obligatoire, 2 à 4 autres conseillés. */
  cameras: CameraSpec[]
  /** Géométrie de la version LOD (vue parc) : silhouette, < 5 000 triangles, sans pièces. */
  lod: Item[]
}

export interface ModelDefinition {
  /** Code du type d'équipement (tchinnin_code), ex. "TYP-01". */
  code: string
  build(): ModelOutput
}

export const r3 = (v: { x: number; y: number; z: number }): Vec3 => [
  Math.round(v.x * 100) / 100,
  Math.round(v.y * 100) / 100,
  Math.round(v.z * 100) / 100,
]

/** Nom de pièce conforme : P_<code famille>_<suffixe>. */
export const pieceName = (famille: Famille, suffix: string) => `P_${FAMILIES[famille].code}_${suffix}`
