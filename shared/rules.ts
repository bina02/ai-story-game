// 数値の規則 (装備込みの能力値、性向、好感度、復活、エンディング系列、進捗)。すべてコードが決める。

import { item, type ItemDef } from "./data/items";
import { character } from "./data/world";
import type { EndingFamilyId } from "./data/endings";
import type { EndReason, GameState } from "./types";

export const BASE = {
  rian: { atk: [8, 12] as [number, number], def: 2, crit: 10, flee: 0, gold: 20, mind: 100 },
  mira: { atk: [6, 9] as [number, number], def: 2, crit: 15, flee: 15, gold: 40, mind: 40 },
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
    magic: s.characterId === "mira",
    holy: sum(eq, "holy") + (s.characterId === "mira" ? 3 : s.flags.heir_proof ? 2 : 0),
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

export type ReviveKind = "charm" | "blessing" | "ally" | "partner" | "pact";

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
  } else if (s.flags.goddess_blessing) {
    kind = "blessing";
    s.hp = 50;
    s.mind = 50;
  } else if (Object.values(s.npcs).some((n) => n.relation === "cooperate" && n.affinity >= 60)) {
    kind = "ally";
    s.hp = 20;
    s.mind = 20;
  } else if (partnerCanDrag(s)) {
    // 信頼 60 以上の AI の相棒が、倒れたプレイヤーを引きずり出す
    kind = "partner";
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

/** 信頼 60 以上の相棒が立っていれば、倒れたプレイヤーを引きずり出せる (相棒の規則は companion.ts) */
function partnerCanDrag(s: GameState): boolean {
  const c = s.companion;
  return !!c && c.joined && !c.left && c.trust >= 60 && !s.combat?.allyDown && c.hp > 0;
}

// ---- エンディング ----

export function strongEvidence(f: Record<string, boolean>): boolean {
  const weak = (f.regent_order ? 1 : 0) + (f.spy_confession || f.black_roster ? 1 : 0); // 黒手の名簿は密偵の自白と同じ重み
  if (f.imperial_debt) return false; // 帝国への借りがあると一段階低く見る
  // 貴族たちの疑い (public_doubt) があれば、弱い証拠1つでも十分
  return !!f.treaty_proof || weak >= 2 || (weak >= 1 && !!f.public_doubt);
}

/** 1人プレイでも、信頼 80 以上の相棒と最終章に来れば「暁の戴冠式」に届く (他の条件は2人の協力と同じ) */
export const DAWN_TRUST = 80;
export function dawnEligible(s: GameState): boolean {
  const c = s.companion;
  const f = s.flags;
  if (!c || !c.joined || c.left || c.trust < DAWN_TRUST) return false;
  // 구해 낸 왕이 직접 아들을 알아본다 (미라에게 반지를 맡기며 찾아 달라고 한 사람이 왕이다). 예전에는 출생 기록이나 증인까지 따로 있어야 해서 100판에 1판밖에 나오지 않았다
  return !!f.king_rescued && strongEvidence(f) && !!(f.mira_tells_truth || s.characterId === "mira") && s.alignment > -30;
}

/** エンディング系列の判定 (上から最初に合うもの) */
export function decideFamily(s: GameState, reason: EndReason): EndingFamilyId {
  if (reason === "down" || reason === "entry_fail" || reason === "turn_limit") return "regent_crowned";
  if (reason === "boss_flee") return "exile";
  const f = s.flags;
  // 악한 길을 끝까지 걸어 재상을 쓰러뜨리면 스스로 왕관을 쓴다 (예전에는 검은 거래나 출생 기록까지 있어야 해서 거의 볼 수 없었다)
  if (s.alignment <= -60) return "dark_crown";
  if (dawnEligible(s)) return "dawn_coronation";
  if (f.king_rescued && strongEvidence(f)) return "kings_return";
  // セラの証言 (最終章の再会) は出生記録の代わりになる
  if (!f.king_rescued && (f.heir_proof || f.heir_witness || f.ada_witness) && (f.mira_tells_truth || s.characterId === "mira")) return "hidden_prince";
  return "exile";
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
    case "meeting":
      // 出会いは1段階 (10〜25%) の中に入る
      p = 25;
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

/** 真相の進み具合 (5つ中いくつ) — 悪魔の兆し2つで1つ */
export function truthStars(s: Pick<GameState, "omens">): number {
  return Math.min(5, Math.floor((s.omens ?? 0) / 2));
}
/** 兆しがこれだけあれば、魔に堕ちたヴォルグの弱点を知っている (防御 -2) */
export const OMENS_WEAKNESS = 4;
/** 兆しがこれだけあれば、ヴォルグを倒した後に封印石へ降りる道が開く (隠しボス) */
export const OMENS_SEAL = 8;
/** 兆しがこれ以下なら、結末に「まだ灰が降る」余韻が付く */
export const OMENS_FEW = 3;

export function clamp(v: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, v));
}
