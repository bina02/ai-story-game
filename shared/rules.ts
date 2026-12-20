// 数値の規則 (装備込みの能力値、性向、好感度、復活、エンディング系列、進捗)。すべてコードが決める。

import { item, type ItemDef } from "./data/items";
import { character } from "./data/world";
import type { EndingFamilyId } from "./data/endings";
import type { EndReason, GameState } from "./types";
import { slainCount } from "./beasts";

export const BASE = {
  karel: { atk: [8, 12] as [number, number], def: 2, crit: 10, flee: 0, gold: 20, mind: 100 },
};

export const MAX_TURNS = 55; // 中ボス (段階ごとに2場面) の分を足した
export const PLANNED_TURNS = 35;

export function equipped(s: GameState): ItemDef[] {
  return [s.equip.weapon, s.equip.armor, s.equip.accessory].filter((x): x is string => !!x).map(item);
}

const sum = (xs: ItemDef[], k: keyof ItemDef) => xs.reduce((a, x) => a + (typeof x[k] === "number" ? (x[k] as number) : 0), 0);

export type Derived = {
  atk: [number, number];
  def: number;
  hit: number;
  crit: number;
  flee: number;
  maxHp: number;
  spellCost: number;
  mindSave: boolean;
  goldBonus: number;
  discount: number;
  bossGuard: number;
  magic: boolean;
  holy: number; // 悪魔の系統の敵への攻撃 + (ミラの光、王家の血、聖剣)
};

/** 装備込みの能力値 */
export function derived(s: GameState): Derived {
  const b = BASE[s.characterId];
  const eq = equipped(s);
  const plus = sum(eq, "atk") + (s.combat?.whet ? 3 : 0);
  const staff = eq.find((x) => x.slot === "weapon");
  return {
    atk: [b.atk[0] + plus, b.atk[1] + plus],
    def: b.def + sum(eq, "def"),
    hit: clamp(Math.min(90, 65 + Math.floor(s.mind / 5)) + sum(eq, "hit"), 30, 95),
    crit: Math.min(30, b.crit + sum(eq, "crit")),
    flee: b.flee + sum(eq, "flee"),
    maxHp: 100 + sum(eq, "maxHp"),
    spellCost: staff?.spellCost ?? 3,
    mindSave: eq.some((x) => x.mindSave),
    goldBonus: sum(eq, "goldBonus"),
    discount: sum(eq, "discount"),
    bossGuard: sum(eq, "bossGuard"),
    magic: false,
    holy: sum(eq, "holy"),
  };
}

/** 精神力が減る量 (集中の耳飾りで -30%) */
export function mindLoss(s: GameState, amount: number): number {
  return derived(s).mindSave ? Math.max(1, Math.round(amount * 0.7)) : amount;
}

// ---- 性向 ----

export type AlignZone = "good" | "neutral" | "evil";
export function alignZone(a: number): AlignZone {
  return a >= 30 ? "good" : a <= -30 ? "evil" : "neutral";
}
/** 越えた文턱の数 (善は +、悪は -) */
export function alignStage(a: number): number {
  const st = a >= 90 ? 3 : a >= 60 ? 2 : a >= 30 ? 1 : 0;
  const ev = a <= -90 ? 3 : a <= -60 ? 2 : a <= -30 ? 1 : 0;
  return st || -ev;
}
export const THRESHOLDS = [30, 60, 90, -30, -60, -90];

/** 好感度の初期値 (性向で変わる) */
export function initialAffinity(s: GameState, npcId: string): number {
  const st = alignStage(s.alignment);
  const t = character(npcId).temperament;
  if (st < 0 && t === "shady") return 10;
  return st * 10;
}

/** 好感度が上がるときの倍率 (悪 ×0.5、善 ×1.5) */
export function affinityGainMult(s: GameState): number {
  const z = alignZone(s.alignment);
  return z === "evil" ? 0.5 : z === "good" ? 1.5 : 1;
}

/** 裏切り確率 (性向の段階ごとに ±10%p) */
export function betrayChance(s: GameState, npcId: string): number {
  const base = character(npcId).betrayBase;
  if (base <= 0) return 0;
  return clamp(base - alignStage(s.alignment) * 0.1, 0, 1);
}

// ---- 復活 ----

export type ReviveKind = "charm" | "blessing" | "ally" | "pact";

/** 倒れたときの一度だけの復活。条件を上から確かめ、最初に合うものを使う */
export function tryRevive(s: GameState): ReviveKind | null {
  if (s.revived) return null;
  const max = derived(s).maxHp;
  let kind: ReviveKind | null = null;
  if (s.gear.includes("goddess_charm")) {
    kind = "charm";
    s.hp = 30;
    s.mind = 30;
    s.gear = s.gear.filter((x) => x !== "goddess_charm");
    if (s.equip.accessory === "goddess_charm") s.equip.accessory = null;
  } else if (s.flags.keeper_blessing) {
    kind = "blessing";
    s.hp = 50;
    s.mind = 50;
  } else if (Object.values(s.npcs).some((n) => n.relation === "cooperate" && n.affinity >= 60)) {
    kind = "ally";
    s.hp = 20;
    s.mind = 20;
  } else if (s.flags.black_pact) {
    kind = "pact";
    s.hp = 40;
    s.mind = 10;
    s.alignment = clamp(s.alignment - 10, -100, 100);
  }
  if (kind) {
    s.revived = kind;
    s.hp = Math.min(s.hp, max);
  }
  return kind;
}

// ---- 결말 ----

/** 결말 계열의 판정 (위에서부터 처음 맞는 것). 숨은 결말 둘은 finishGame 이 그 위에 겹친다 */
export function decideFamily(s: GameState, reason: EndReason): EndingFamilyId {
  if (reason === "down" || reason === "entry_fail" || reason === "turn_limit") return "devil_freed";
  if (reason === "boss_flee") return "walk_away";
  const f = s.flags;
  // 악한 길을 끝까지 걸은 사냥꾼은, 쓰러뜨린 것의 힘을 제 것으로 삼는다
  if (s.alignment <= -60 || f.black_pact) return "new_beast";
  // 세 짐승이 모두 살아 있으면 봉인은 그대로다
  if (slainCount(f) === 0) return "seal_kept";
  // 싸움 한가운데서 엘리아의 진짜 이름을 불렀다
  if (f.elia_called) return "elia_saved";
  return "devil_slain";
}

// ---- 進捗 ----

/** 旅の進捗 (%)。戻らないように前の値と比べて大きいほうを使う */
export function computeProgress(s: GameState): number {
  const seg = s.seg;
  let p = 0;
  switch (seg.kind) {
    case "opening":
      p = (Math.min(seg.step, 2) / 2) * 10;
      break;
    case "align":
    case "event":
      p = 10 + (Math.min(s.tier, 5) - 1) * 15 + (Math.min(seg.step, 3) / 3) * 15;
      break;
    case "midboss":
      // 段階の終わりの中ボス
      p = 10 + Math.min(s.tier, 5) * 15;
      break;
    case "interlude":
      p = 85;
      break;
    case "entry":
      p = 87;
      break;
    case "inside":
      p = 90;
      break;
    case "tower":
      p = 93;
      break;
    case "throne":
      p = 95;
      break;
  }
  if (s.ended) p = 100;
  return Math.max(s.progress, Math.round(p));
}

export function clamp(v: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, v));
}
