// Deterministic randomness. Every generator draws from a stream derived from
// (seed, salt) so changing one generator's parameters never reshuffles another.

export type Rng = {
  (): number;
  range(min: number, max: number): number;
  int(min: number, maxInclusive: number): number;
  pick<T>(items: readonly T[]): T;
  chance(p: number): boolean;
  sign(): number;
  gauss(): number;
  fork(salt: string | number): Rng;
};

export function hashString(input: string): number {
  // FNV-1a, 32-bit
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function mulberry32(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createRng(seed: number, salt: string | number = 0): Rng {
  const base = mulberry32((seed >>> 0) ^ hashString(String(salt)));
  const rng = base as Rng;
  rng.range = (min, max) => min + (max - min) * base();
  rng.int = (min, maxInclusive) => Math.floor(min + (maxInclusive - min + 1) * base());
  rng.pick = (items) => items[Math.floor(base() * items.length) % items.length];
  rng.chance = (p) => base() < p;
  rng.sign = () => (base() < 0.5 ? -1 : 1);
  rng.gauss = () => {
    // Box–Muller, clamped to avoid log(0)
    const u = Math.max(1e-9, base());
    const v = base();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
  rng.fork = (s) => createRng(Math.floor(base() * 4294967296), `${salt}/${s}`);
  return rng;
}

export function randomSeed(): number {
  return Math.floor(Math.random() * 1_000_000);
}

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smoothstep = (e0: number, e1: number, x: number) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
