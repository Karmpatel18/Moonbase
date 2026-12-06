// Seeded deterministic PRNG (Mulberry32) so any village can be replayed from a seed.

export interface RngState {
  seed: number;
  state: number;
}

export function hashSeed(input: string | number): number {
  if (typeof input === 'number' && Number.isFinite(input)) {
    return (input >>> 0) || 1;
  }
  const str = String(input || 'moonbase');
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) || 1;
}

export function createRng(seed: string | number): RngState {
  const hashed = hashSeed(seed);
  return { seed: hashed, state: hashed };
}

export function nextFloat(rng: RngState): number {
  rng.state = (rng.state + 0x6d2b79f5) >>> 0;
  let t = Math.imul(rng.state ^ (rng.state >>> 15), 1 | rng.state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function nextInt(rng: RngState, min: number, maxInclusive: number): number {
  if (maxInclusive <= min) return min;
  return min + Math.floor(nextFloat(rng) * (maxInclusive - min + 1));
}

export function pickOne<T>(rng: RngState, items: readonly T[]): T {
  return items[Math.floor(nextFloat(rng) * items.length)];
}

export function chance(rng: RngState, probability: number): boolean {
  return nextFloat(rng) < probability;
}
