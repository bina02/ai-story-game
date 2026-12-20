// 判定に使う乱数。状態に保存した種から引くので、同じ状態からは同じ結果になる
// (再接続しても結果が変わらず、バグも再現できる)。署名付きの状態に入るので、画面側で振り直しはできない。

export type Rng = { seed: number };

/** mulberry32。0 以上 1 未満を返し、rng.seed を進める */
export function next(rng: Rng): number {
  let t = (rng.seed = (rng.seed + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** 確率 p% で true */
export function chance(rng: Rng, pct: number): boolean {
  return next(rng) * 100 < pct;
}

/** lo 以上 hi 以下の整数 */
export function int(rng: Rng, lo: number, hi: number): number {
  return lo + Math.floor(next(rng) * (hi - lo + 1));
}

export function pick<T>(rng: Rng, xs: readonly T[]): T {
  return xs[Math.floor(next(rng) * xs.length)];
}

/** 重み付きで1つ選ぶ */
export function weighted<T>(rng: Rng, xs: readonly { item: T; weight: number }[]): T | null {
  const total = xs.reduce((a, x) => a + Math.max(0, x.weight), 0);
  if (total <= 0) return null;
  let r = next(rng) * total;
  for (const x of xs) {
    r -= Math.max(0, x.weight);
    if (r < 0) return x.item;
  }
  return xs[xs.length - 1].item;
}

export function newSeed(): number {
  return (Math.random() * 2 ** 32) | 0;
}
