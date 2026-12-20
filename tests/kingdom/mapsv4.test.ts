import { describe, expect, it } from "vitest";
import { EVENTS } from "../../kingdom/shared/data/events";
import { V2 } from "../../kingdom/shared/data/eventsV2";
import { V3 } from "../../kingdom/shared/data/eventsV3";
import { CAST } from "../../kingdom/shared/data/eventsV4";
import { CHARACTERS, MAPS, character, mapDef } from "../../kingdom/shared/data/world";
import { enemy } from "../../kingdom/shared/data/enemies";
import { item } from "../../kingdom/shared/data/items";
import { bBase } from "../../kingdom/shared/deep";
import { characterTiers, rollCameo } from "../../kingdom/shared/cast";
import { findOffTier } from "../../kingdom/shared/validate";
import { createInitialState, drawEvent, finaleCombatOpts } from "../../kingdom/shared/game";
import { gateAftermath, shakeCount } from "../../kingdom/shared/deep";
import { strongEvidence } from "../../kingdom/shared/rules";
import type { SceneBrief } from "../../kingdom/shared/proposal";
import type { Effect } from "../../kingdom/shared/data/events";

const tierOf = (evId: string) => mapDef(EVENTS.find((e) => e.id === evId)!.map).tier;

describe("マップ15か所・事件45個 (v4)", () => {
  it("どの事件にも5場面の骨組み・深掘り・人物の一覧がある", () => {
    for (const e of EVENTS) {
      expect(V2[e.id], e.id).toBeTruthy();
      expect(V3[e.id], e.id).toBeTruthy();
      expect(CAST[e.id], e.id).toBeTruthy();
      if (e.combat) expect(() => enemy(e.combat!.enemy)).not.toThrow();
    }
    expect(Object.keys(CAST).sort()).toEqual(EVENTS.map((e) => e.id).sort());
  });
  it("事件の人物の id は重ならず、正史の人物とも重ならない", () => {
    const ids = Object.values(CAST).flat().map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(CHARACTERS.some((c) => c.id === id), id).toBe(false);
  });
  it("正史の人物は自分の段階のマップの事件にだけ出る", () => {
    for (const e of EVENTS)
      for (const id of [...e.npcs, ...(e.npc ? [e.npc] : [])]) {
        const maps = character(id).maps;
        expect(maps.includes(e.map) || maps.includes("any"), `${e.id} ${id}`).toBe(true);
      }
  });
  it("報酬の品はすべて存在し、協力を判定する人物のいない人物事件は選択 B で結果が決まる", () => {
    const check = (x: Effect | undefined) => (x?.items ?? []).forEach((i) => expect(() => item(i)).not.toThrow());
    for (const e of EVENTS) {
      Object.values(e.outcomes).forEach((o) => check(o?.effects));
      for (const b of bBase(e.id)) {
        check(b.extra);
        check(b.replace);
        if (e.kind === "character" && !e.npc) expect(b.outcome, e.id).toBeTruthy();
      }
      if (e.kind === "character" && !e.npc) expect(V3[e.id].hidden.outcome, e.id).toBeTruthy();
    }
  });
  it("黒手 (흑수) と戦う事件がある", () => {
    const ids = EVENTS.filter((e) => e.combat?.enemy === "black_hand").map((e) => e.id);
    expect(ids.sort()).toEqual(["ce_roster", "ferry_seba", "fort_poster", "pass_lodge"]);
    expect(enemy("black_hand").demonic).toBe(true);
  });
  it("1回の訪問で、そのマップの3つの事件のうち1つだけが起きる", () => {
    for (const m of MAPS) {
      const seen = new Set<string>();
      for (let seed = 1; seed < 60; seed++) {
        const s = createInitialState("mira", "ja", seed);
        s.tier = m.tier;
        seen.add(drawEvent(s, m.id, { seed }).id);
      }
      expect([...seen].every((id) => EVENTS.find((e) => e.id === id)!.map === m.id), m.id).toBe(true);
      expect(seen.size, m.id).toBe(3);
    }
  });
});

describe("同じ段階の人物 (カメオ) と、ほかの段階の人物の禁止", () => {
  it("カメオは同じ段階の別の事件の人物だけ。出ないこともある", () => {
    for (const e of EVENTS) {
      let none = 0;
      for (let seed = 1; seed < 80; seed++) {
        const id = rollCameo(e.id, { seed });
        if (!id) { none++; continue; }
        expect(CAST[e.id].some((c) => c.id === id), e.id).toBe(false);
        expect([...characterTiers(id)!], `${e.id} ${id}`).toEqual([tierOf(e.id)]);
      }
      expect(none, e.id).toBeGreaterThan(0);
    }
  });
  const brief = (npcs: string[] = []) => ({ npcs: npcs.map((id) => ({ id })) }) as unknown as SceneBrief;
  it("ほかの段階の人物が登場すると不合格。話題に出すだけ・最終章・コードが渡した人物はよい", () => {
    const s = createInitialState("rian", "ja", 1);
    s.tier = 4;
    expect(findOffTier(s, brief(), [{ id: "kyle", acting: true }])).toEqual(["kyle"]);
    expect(findOffTier(s, brief(), [{ id: "elna", acting: true }])).toEqual(["elna"]);
    expect(findOffTier(s, brief(), [{ id: "elna", acting: false }])).toEqual([]);
    expect(findOffTier(s, brief(["elna"]), [{ id: "elna", acting: true }])).toEqual([]);
    expect(findOffTier(s, brief(), [{ id: "sera", acting: true }, { id: "ada", acting: true }, { id: "volg", acting: true }, { id: "mira", acting: true }])).toEqual([]);
    s.tier = 6;
    expect(findOffTier(s, brief(), [{ id: "kyle", acting: true }])).toEqual([]);
  });
});

describe("新しい事件の後を引くフラグ", () => {
  it("城門の衛兵・ヴォルグを揺さぶる手がかり・証拠", () => {
    expect(gateAftermath({ fiona_route: true })).toBe(-15);
    expect(gateAftermath({ fiona_route: true, fiona_known: true, fin_grudge: true })).toBe(5);
    expect(shakeCount({ teo_story: true })).toBe(1);
    expect(shakeCount({ volg_note: true })).toBe(0);
    expect(shakeCount({ volg_note: true, volg_letter: true })).toBe(1);
    expect(strongEvidence({ regent_order: true, black_roster: true })).toBe(true);
  });
  it("解き放った騎士とマグダの騎士は灰の騎士を弱らせ、通行札があれば先手を取れる", () => {
    const s = createInitialState("rian", "ja", 1);
    s.seg = { ...s.seg, kind: "tower" };
    expect(finaleCombatOpts(s, "ash_knight")).toEqual({});
    s.flags = { knights_freed: true, magda_join: true, tower_pass: true };
    expect(finaleCombatOpts(s, "ash_knight")).toEqual({ foeSkip: 1, hpMult: 0.8 });
    s.seg = { ...s.seg, kind: "throne" };
    expect(finaleCombatOpts(s, "ash_knight")).toEqual({ hpMult: 0.8 });
  });
});

describe("段階ごとの中ボス", () => {
  it("各段階に3人ずつ、計15人。どれも存在する敵", async () => {
    const { MIDBOSSES } = await import("../../kingdom/shared/data/midbosses");
    for (const t of [1, 2, 3, 4, 5]) expect(MIDBOSSES.filter((m) => m.tier === t)).toHaveLength(3);
    for (const m of MIDBOSSES) expect(enemy(m.enemy.id).name.ko).toBeTruthy();
  });
  it("黒手の幹部を倒すたびにヴォルグの体力が減る", () => {
    const s = createInitialState("rian", "ja", 1);
    const base = finaleCombatOpts(s, "volg_demon").hpMult!;
    s.flags = { down_mb_collector: true, down_mb_righthand: true };
    expect(finaleCombatOpts(s, "volg_demon").hpMult!).toBeCloseTo(base * 0.92);
  });
});
