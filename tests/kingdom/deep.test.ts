import { describe, expect, it } from "vitest";
import { scriptEnding as demoEnding, scriptTurn as demoTurn } from "../../kingdom/shared/story";
import { act, buildBrief, createInitialState, finaleCombatOpts, startGame, type AiPort } from "../../kingdom/shared/game";
import { canPlead, combatRound, startCombat } from "../../kingdom/shared/combat";
import { eventDef } from "../../kingdom/shared/data/events";
import { V2 } from "../../kingdom/shared/data/eventsV2";
import { V3 } from "../../kingdom/shared/data/eventsV3";
import { bBase, bChoice, bChoices, gateAftermath, type BChoice } from "../../kingdom/shared/deep";
import type { Effect } from "../../kingdom/shared/data/events";
import type { GameState } from "../../kingdom/shared/types";

const demo: AiPort = { demo: true, model: null, turn: async (s, b) => demoTurn(s, b), ending: async (s, b) => demoEnding(s, b) };

const neg = (e?: Effect) =>
  !!e && ((e.hp ?? 0) < 0 || (e.mind ?? 0) < 0 || (e.gold ?? 0) < 0 || (e.alignment ?? 0) < 0 || (e.affinity ?? 0) < 0 || (e.kindAffinity ?? 0) < 0 || Object.values(e.npcAffinity ?? {}).some((x) => x < 0));

/** その選択で何かを失うか (代価・結果の効果・置き換えで報酬が減る・失敗) */
function loses(evId: string, o: BChoice): boolean {
  const ev = eventDef(evId);
  if (neg(o.cost) || o.cost?.consume || neg(o.extra)) return true;
  if (o.outcome && neg(ev.outcomes[o.outcome]?.effects) && !o.replace) return true;
  if (o.outcome === "fail" || o.outcome === "refuse" || o.outcome === "half") return true;
  if (o.replace) return true; // 報酬の置き換え = 本来の報酬 (証拠・金貨) を失う
  if (o.fight) return true;
  if (o.extra?.flags?.some((f) => f.endsWith("_half") || f === "crystal_delivered" || f === "feast_alarm" || f === "letters_both")) return true; // 加勢が半分・最終章で不利
  if (o.betray === undefined && (o.outcome === "accept" || o.outcome === "done")) return true; // 悪の選択 (性向が下がる)
  if (o.betray && o.betray > 0) return true;
  return false;
}

describe("事件の深掘り v3 のデータ", () => {
  it("30の事件すべてに事情・決断 B・隠れた選択肢がある", () => {
    expect(Object.keys(V3).sort()).toEqual(Object.keys(V2).sort());
    for (const [id, v] of Object.entries(V3)) {
      expect(v.motive.ja.length, id).toBeGreaterThan(5);
      expect(v.motive.ko.length, id).toBeGreaterThan(5);
      expect(v.b.length, id).toBe(V2[id].b.length);
      expect(v.hidden.label.ko.length, id).toBeGreaterThan(3);
    }
  });

  it("決断 B はどれも何かを失う (楽な正解がない)", () => {
    for (const id of Object.keys(V3)) for (const [i, o] of bBase(id).entries()) expect(loses(id, o), `${id} b${i}`).toBe(true);
  });

  it("隠れた選択肢はプレイヤーが代価を払う", () => {
    for (const [id, v] of Object.entries(V3)) {
      const c = v.hidden.cost;
      expect(neg(c) || !!c.consume, id).toBe(true);
    }
  });
});

function eventState(evId: string, approach: "front" | "probe" | "wile"): GameState {
  const s = createInitialState("rian", "ja", 5);
  const ev = eventDef(evId);
  s.seg = { kind: "event", id: evId, map: ev.map, step: 3, total: 5, combat: null, outcome: null, betrayIntent: false, queuedEvent: null, applied: false, approach };
  s.companion!.joined = true;
  for (const n of ev.npcs) s.npcs[n] = { affinity: 0, met: true, relation: null };
  return s;
}

describe("接近のしかたで変わること", () => {
  it("探ったときだけ3つめの選択肢が開く (塩袋・名前の手がかりが要るものもある)", () => {
    expect(bChoices(eventState("bv_escort", "front"), "bv_escort")).toHaveLength(3);
    expect(bChoices(eventState("bv_escort", "wile"), "bv_escort")).toHaveLength(3);
    const p = eventState("bv_escort", "probe");
    expect(bChoices(p, "bv_escort")).toHaveLength(4);
    expect(bChoices(p, "bv_escort")[3].hidden).toBe(true);
    const w = eventState("fo_wolves", "probe");
    w.bag = [];
    expect(bChoices(w, "fo_wolves").some((x) => x.hidden)).toBe(false);
    w.bag = ["salt_pouch"];
    expect(bChoices(w, "fo_wolves").some((x) => x.hidden)).toBe(true);
    const f = eventState("rm_feast", "probe");
    expect(bChoices(f, "rm_feast").some((x) => x.hidden)).toBe(false);
    f.flags.irene_name = true;
    expect(bChoices(f, "rm_feast").some((x) => x.hidden)).toBe(true);
  });

  it("反転の場面: 正面は事情の半分、探るとすべて", () => {
    const front = buildBrief(eventState("bv_pursuers", "front"), null, []);
    const probe = buildBrief(eventState("bv_pursuers", "probe"), null, []);
    expect(front.beats.join()).toContain("半分");
    expect(probe.beats.join()).toContain("すべて明らか");
    expect(probe.beats.join()).toContain("人質");
  });

  it("策で動くと事件の人物の好感度 -5", async () => {
    for (let seed = 1; seed < 40; seed++) {
      let { state } = await startGame("rian", "ja", seed, demo);
      for (let i = 0; i < 80 && !state.choices.some((c) => c.fixed === "a2"); i++) {
        const a = state.phase === "combat" ? (state.combat!.result ? { type: "continue" as const } : { type: "combat" as const, move: "attack" as const }) : state.choices.length ? { type: "choose" as const, choiceId: state.choices[0].id } : { type: "continue" as const };
        state = (await act(state, a, demo)).state;
      }
      const ev = eventDef(state.seg.id);
      if (!ev.npc) continue;
      const before = state.npcs[ev.npc].affinity;
      const c = state.choices.find((x) => x.fixed === "a2")!;
      state = (await act(state, { type: "choose", choiceId: c.id }, demo)).state;
      expect(state.npcs[ev.npc].affinity).toBe(before - 5);
      return;
    }
    throw new Error("no npc event");
  });

  it("決断 B の代価はすぐ払う (隠れた選択肢の塩袋は鞄から消える)", async () => {
    const s = eventState("fo_wolves", "probe");
    s.seg.step = 4;
    s.bag = ["salt_pouch"];
    s.choices = [{ id: "x", text: "salt", tag: "careful", action: "use", target: "none", moral: "neutral", moralSize: "small", startsCombat: false, fixed: "b3" }];
    const { state } = await act(s, { type: "choose", choiceId: "x" }, demo);
    expect(state.bag).not.toContain("salt_pouch");
    expect(state.seg.bPick).toBe(3);
  });
});

describe("後を引くフラグ", () => {
  it("城門の衛兵が増減する", () => {
    expect(gateAftermath({ gren_lie: true, commander_spared: true })).toBe(-30);
    expect(gateAftermath({ letters_both: true, feast_alarm: true })).toBe(20);
    const s = createInitialState("rian", "ja", 1);
    s.finale.reunion = { gate: null };
    s.flags.gren_lie = true;
    expect(finaleCombatOpts(s, "gate_guard").hpAdd).toBe(-20);
  });
  it("黒魔石が届くとヴォルグとアズレムの体力 +10", () => {
    const s = createInitialState("rian", "ja", 1);
    s.flags.crystal_delivered = true;
    expect(finaleCombatOpts(s, "volg_demon").hpAdd).toBe(10);
    expect(finaleCombatOpts(s, "azrem").hpAdd).toBe(10);
  });
  it("看守の一家が無事なら灰の騎士に先制、監督の名と塔の塩で防御 -2", () => {
    const s = createInitialState("rian", "ja", 1);
    s.seg = { ...s.seg, kind: "tower" };
    s.finale.reunion = { tower: null };
    Object.assign(s.flags, { guard_family: true, overseer_name: true, tower_salt: true });
    const o = finaleCombatOpts(s, "ash_knight");
    expect(o.foeSkip).toBe(1);
    expect(o.defMod).toBe(-2);
  });
});

describe("ヴォルグを揺さぶる", () => {
  function volg(flags: string[]) {
    const s = createInitialState("rian", "ja", 3);
    s.tier = 6;
    for (const f of flags) s.flags[f] = true;
    startCombat(s, "volg_demon");
    return s;
  }
  it("手がかり2つで「イレーネとソルの話をする」が開き、2ラウンド攻撃しない", () => {
    expect(canPlead(volg(["irene_name"]))).toBe(false);
    const s = volg(["irene_name", "oscar_story"]);
    expect(canPlead(s)).toBe(true);
    const hp = s.hp;
    combatRound(s, "plead");
    combatRound(s, "attack");
    expect(s.hp).toBe(hp);
    expect(s.flags.volg_thanks).toBe(true);
    expect(canPlead(s)).toBe(false);
  });
});
