/**
 * Contrats partagés entre le serveur et le widget (structuredContent des outils).
 * Aucun import : le widget compile ce fichier tel quel.
 */

/** Seuils d'usure (tokens wear-1…4 des guidelines UX) : < 50, 50–70, 70–85, > 85 %. */
export const WEAR_THRESHOLDS = { watch: 50, warn: 70, critical: 85 } as const;

/** Taille maximale d'une réponse d'outil (octets, JSON) : marge sous les limites des hôtes. */
export const MAX_RESPONSE_BYTES = 64_000;

export type WorkOrderType = "Preventive" | "Corrective" | "Regulatory";
export type WorkOrderPriority = "Low" | "Normal" | "High" | "Urgent";
export type WorkOrderStatus = "Created" | "Planned" | "InProgress" | "Closed" | "Cancelled";

export interface RideSummary {
  id: string;
  code: string;
  name: string;
  parkId: string;
  parkName: string;
  zoneName: string | null;
  typeId: string;
  typeCode: string;
  typeName: string;
  /** Libellé français du statut (Ouvert, Fermé pour maintenance, En panne). */
  status: string;
  maxWear: number | null;
  criticalParts: number | null;
}

export interface PartReferenceInfo {
  id: string;
  code: string;
  name: string;
  unitPrice: number | null;
  leadTimeDays: number | null;
  replacementMinutes: number | null;
}

export interface PartView {
  /** Id de la pièce installée (tchinnin_vtgmnt_installedpart). */
  id: string;
  /** Nom du nœud glTF (P_*) : lien avec le modèle 3D. */
  meshName: string | null;
  label: string;
  /** Chemin dans l'arbre, segments séparés par « / » (« Voiture 3/Roues porteuses »). */
  treePath: string;
  family: string;
  criticality: string;
  counter: number;
  lifespan: number;
  unit: string;
  /** % d'usure = min(100, compteur / durée de vie × 100), arrondi à l'unité. */
  wear: number;
  dailyWear: number | null;
  endOfLife: string | null;
  installationDate: string | null;
  reference: PartReferenceInfo;
  /** Stock de la référence dans le magasin du parc (null : pas de ligne de stock). */
  stock: number | null;
  /** OT ouvert (créé, planifié ou en cours) qui porte déjà une ligne sur cette pièce. */
  openWorkOrder: { id: string; number: string } | null;
}

export interface WorkOrderSummary {
  id: string;
  number: string;
  title: string;
  type: string;
  status: string;
  priority: string;
  plannedStart: string | null;
  plannedEnd: string | null;
  partIds: string[];
}

export interface CalendarDay {
  date: string;
  isOpen: boolean;
  /** Minutes depuis minuit, heure locale du parc. */
  openingMinute: number | null;
  closingMinute: number | null;
}

export interface RideView {
  kind: "ride";
  today: string;
  ride: RideSummary;
  /** Modèle 3D du type d'équipement (colonne Fichier tchinnin_modelfile). */
  model: { assetTypeId: string; fileName: string | null };
  parts: PartView[];
  workOrders: WorkOrderSummary[];
  /** Calendrier d'ouverture du parc sur les 14 prochains jours, pour placer l'OT hors ouverture. */
  calendar: CalendarDay[];
  /** OT tout juste créé (bandeau de confirmation dans le widget). */
  created?: WorkOrderSummary;
}

export interface RideModelChunk {
  kind: "model-chunk";
  assetTypeId: string;
  fileName: string | null;
  totalBytes: number;
  chunk: number;
  chunks: number;
  /** Octets du morceau, en base64. */
  data: string;
}

export type WidgetData = RideView | RideModelChunk;
