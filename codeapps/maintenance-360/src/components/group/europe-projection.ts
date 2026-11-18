/**
 * Projection of the Europe basemap (./europe-basemap.data.ts), without a d3 dependency:
 * d3.geoAzimuthalEqualArea().rotate([-10, -52]).scale(2305.877).translate([869.798, 337.518]),
 * i.e. Lambert azimuthal equal-area centred on 10° E, 52° N, in the basemap's 1440 × 1000 space.
 */
export const MAP_WIDTH = 1440
export const MAP_HEIGHT = 1000

const RAD = Math.PI / 180
const LON0 = 10 * RAD
const SIN_LAT0 = Math.sin(52 * RAD)
const COS_LAT0 = Math.cos(52 * RAD)
const SCALE = 2305.877
const TX = 869.798
const TY = 337.518

/** [lon, lat] in degrees → [x, y] in basemap units. */
export function project(lon: number, lat: number): [number, number] {
  const dl = lon * RAD - LON0
  const phi = lat * RAD
  const cosPhi = Math.cos(phi)
  const k = Math.sqrt(2 / (1 + SIN_LAT0 * Math.sin(phi) + COS_LAT0 * cosPhi * Math.cos(dl)))
  return [
    TX + SCALE * k * cosPhi * Math.sin(dl),
    TY - SCALE * k * (COS_LAT0 * Math.sin(phi) - SIN_LAT0 * cosPhi * Math.cos(dl)),
  ]
}
