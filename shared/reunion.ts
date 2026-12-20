// 最終章の再会: マップで出会った人物が王都に戻り、プレイヤーがその人にしたことに応じて助けたり邪魔したりする。
// 場面は増やさない。最終章の既存の場面の中に「席」が3つ (城門 or 地下水路、北の塔、玉座の間) あり、
// 席ごとに順番どおりで条件に合う最初の1人だけが出る。

import type { EventDef, OutcomeId } from "./data/events";
import { character } from "./data/world";
import type { Bond, BondKind, GameState, Reunion, ReunionSlot } from "./types";

/** 원한을 품지 않는 인물 */
const NO_GRUDGE: string[] = [];
/** 성향 -60 이하에서는 나타나지 않는 선한 인물 */
const KIND = ["dora", "gillen"];
/** 자리마다의 순서 */
export const SLOT_ORDER: Record<ReunionSlot, string[]> = {
  gate: ["dora"],
  drain: [],
  tower: ["gillen"],
  throne: ["hanna"],
};

/** 恩とみなす結末 */
const GOOD: OutcomeId[] = ["success", "cooperate", "found", "half", "win"];
export const HELP_AFFINITY = 20;
export const GRUDGE_AFFINITY = -10;

/** 調整用 (シミュレーションで効果を切って比べる) */
export const REUNION = { effects: true };

/** 事件が終わったとき、その事件の人物ごとに縁を記録する */
export function recordBonds(s: GameState, ev: EventDef, outcome: OutcomeId, threat: boolean, wonFight: boolean) {
  if (ev.kind === "alignment") return;
  const o = ev.outcomes[outcome];
  if (!o) return;
  s.bonds ??= {};
  for (const id of ev.npcs) {
    const aff = s.npcs[id]?.affinity ?? 0;
    let kind: BondKind = "none";
    {
      const betrayed = outcome === "betray" && id === ev.npc;
      if (betrayed || outcome === "fail" || threat || aff <= GRUDGE_AFFINITY) kind = "wronged";
      else if (GOOD.includes(outcome) && aff >= HELP_AFFINITY) kind = "helped";
    }
    if (kind === "wronged" && NO_GRUDGE.includes(id)) kind = "none";
    const memo = `${ev.title[s.lang]}: ${o.label[s.lang]}${threat ? (s.lang === "ja" ? "（脅して従わせた）" : "(협박해서 따르게 했다)") : ""}`;
    s.bonds[id] = { kind, memo, event: ev.id };
  }
}

/** 席に出る人物を決める (一度決めたら変えない) */
export function pickReunion(s: GameState, slot: ReunionSlot): Reunion | null {
  if (!REUNION.effects) return null;
  s.finale.reunion ??= {};
  const done = s.finale.reunion[slot];
  if (done !== undefined) return done;
  const bonds = s.bonds ?? {};
  const evil = s.alignment <= -60;
  let r: Reunion | null = null;
  if (!r)
    for (const id of SLOT_ORDER[slot]) {
      const b = bonds[id];
      if (!b || b.kind === "none") continue;
      if (evil && KIND.includes(id)) continue;
      if (!SCENE[id]?.[b.kind as "helped" | "wronged"]) continue; // その縁で起きることがない (席に出ない)
      r = { id, kind: b.kind as "helped" | "wronged" };
      break;
    }
  s.finale.reunion[slot] = r;
  return r;
}

export function reunionAt(s: GameState, slot: ReunionSlot): Reunion | null {
  if (!REUNION.effects) return null;
  return s.finale.reunion?.[slot] ?? null;
}

/** 그 인연으로 자리에 나오는가 (글은 story 의 reunion 에 있다) */
const SCENE: Record<string, { helped?: boolean; wronged?: boolean }> = {
  dora: { helped: true, wronged: true },
  gillen: { helped: true, wronged: true },
  hanna: { helped: true },
};

/** エンディングに渡す、出会った人物の縁 */
export function bondList(s: GameState): { id: string; name: string; bond: BondKind; memo: string }[] {
  return Object.entries(s.bonds ?? {}).map(([id, b]: [string, Bond]) => ({ id, name: character(id).name[s.lang], bond: b.kind, memo: b.memo }));
}
