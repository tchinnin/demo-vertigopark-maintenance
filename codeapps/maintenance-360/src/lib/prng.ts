/** Deterministic pseudo-random numbers seeded by a string (fixtures that stay identical between sessions). */
function hash(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

/** mulberry32 generator seeded by `seed`: returns floats in [0, 1). */
export function rng(seed: string): () => number {
  let a = hash(seed)
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Value picked from `steps`: [[cumulative probability, value]…]. */
export function pick<T>(r: number, steps: ReadonlyArray<readonly [number, T]>): T {
  return (steps.find(([p]) => r < p) ?? steps[steps.length - 1]!)[1]
}
