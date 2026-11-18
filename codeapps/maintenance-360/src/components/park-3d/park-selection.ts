/** Selection on the Parc screen, kept in the URL (`?zone=` or `?equipement=`). */
export type ParkSelection = { kind: "park" } | { kind: "zone"; zone: string } | { kind: "asset"; asset: string }
