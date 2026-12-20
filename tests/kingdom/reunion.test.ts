// 最終章の再会: 出会った人物が、したことに応じて助けたり邪魔したりする
import { describe, expect, it } from "vitest";
import { eventDef } from "../../kingdom/shared/data/events";
import { scriptEnding as demoEnding, scriptTurn as demoTurn } from "../../kingdom/shared/story";
import { buildBrief, createInitialState, finaleCombatOpts, finishGame, type AiPort } from "../../kingdom/shared/game";
import { pickReunion, recordBonds } from "../../kingdom/shared/reunion";
import { decideFamily } from "../../kingdom/shared/rules";
import type { GameState } from "../../kingdom/shared/types";

const demo: AiPort = { demo: true, model: null, turn: async (s, b) => demoTurn(s, b), ending: async (s, b) => demoEnding(s, b) };

const st = () => {
  const s = createInitialState("rian", "ja", 1);
  s.tier = 6;
  return s;
};
const bond = (s: GameState, id: string, kind: "helped" | "wronged" | "none") => {
  s.bonds ??= {};
  s.bonds[id] = { kind, memo: `${id}の出来事`, event: "x" };
};

describe("縁の記録", () => {
  it("成功して好感度20以上なら恩、失敗・裏切り・脅し・好感度-10以下なら恨み", () => {
    const s = st();
    s.npcs.elna = { affinity: 25, relation: "none" } as never;
    recordBonds(s, eventDef("bv_escort"), "success", false, false);
    expect(s.bonds!.elna.kind).toBe("helped");
    expect(s.bonds!.elna.memo).toContain("避難民");
    recordBonds(s, eventDef("bv_escort"), "success", true, false);
    expect(s.bonds!.elna.kind).toBe("wronged");
    s.npcs.elna.affinity = 10;
    recordBonds(s, eventDef("bv_escort"), "success", false, false);
    expect(s.bonds!.elna.kind).toBe("none");
    recordBonds(s, eventDef("bv_escort"), "fail", false, false);
    expect(s.bonds!.elna.kind).toBe("wronged");
  });
  it("恨みを持たない人物 (アンセルム・マーサ・エルザ・セラ) は恨まない", () => {
    const s = st();
    recordBonds(s, eventDef("mo_confession"), "refuse", false, false);
    expect(s.bonds!.anselm.kind).toBe("none");
  });
  it("決闘で断られたロウは現れない。ザイドは断って勝てば恩、金を受け取れば恨み", () => {
    const s = st();
    recordBonds(s, eventDef("fo_outlaws"), "refuse", false, false);
    expect(s.bonds!.rou.kind).toBe("none");
    recordBonds(s, eventDef("rm_zaid"), "accept", false, false);
    expect(s.bonds!.zaid.kind).toBe("wronged");
  });
});

describe("席ごとに出る人物", () => {
  it("城門は リーゼ → ロウ → エルナ → グレン の順で1人だけ", () => {
    const s = st();
    bond(s, "gren", "helped");
    bond(s, "elna", "helped");
    expect(pickReunion(s, "gate")).toEqual({ id: "elna", kind: "helped" });
    bond(s, "rou", "helped");
    expect(pickReunion(s, "gate")!.id).toBe("elna"); // 一度決めたら変えない
  });
  it("悪の道 (性向 -60 以下) では善い人物は現れず、城門にグレン・玉座の間にロウ", () => {
    const s = st();
    s.alignment = -70;
    bond(s, "elna", "helped");
    bond(s, "gren", "none");
    bond(s, "rou", "none");
    bond(s, "elsa", "helped");
    expect(pickReunion(s, "gate")).toEqual({ id: "gren", kind: "helped" });
    expect(pickReunion(s, "throne")).toEqual({ id: "rou", kind: "helped" });
  });
  it("縁がなければ誰も出ない", () => {
    const s = st();
    bond(s, "elna", "none");
    expect(pickReunion(s, "gate")).toBeNull();
  });
});

describe("再会の効果", () => {
  it("城門: エルナの恩で衛兵 -20、グレンの恨みで +15、グレンの恩で先制", () => {
    let s = st();
    bond(s, "elna", "helped");
    pickReunion(s, "gate");
    expect(finaleCombatOpts(s, "gate_guard").hpAdd).toBe(-20);
    s = st();
    bond(s, "gren", "wronged");
    pickReunion(s, "gate");
    expect(finaleCombatOpts(s, "gate_guard").hpAdd).toBe(15);
    s = st();
    bond(s, "gren", "helped");
    pickReunion(s, "gate");
    expect(finaleCombatOpts(s, "gate_guard").foeSkip).toBe(1);
  });
  it("地下水路: ドルフの恩で影の猟犬を避け、恨みなら猟犬が先制", () => {
    const s = st();
    s.flags.drain_route = true;
    bond(s, "dolf", "helped");
    s.seg = { kind: "entry", id: "entry", map: "castle_gate", step: 1, total: 1, combat: null, outcome: null, betrayIntent: false, queuedEvent: null, applied: false };
    const b = buildBrief(s, null, []);
    expect(b.combatNext).toBeNull();
    expect(b.extra.join()).toContain("ドルフ");
    const t = st();
    bond(t, "dolf", "wronged");
    pickReunion(t, "drain");
    expect(finaleCombatOpts(t, "shade_hound").foeFirst).toBe(true);
  });
  it("北の塔: マーサの恩で塩袋2つ、オスカーの恨みで騎士が先制", () => {
    const s = st();
    s.bag = [];
    bond(s, "martha", "helped");
    s.seg = { kind: "tower", id: "tower", map: "north_tower", step: 1, total: 1, combat: null, outcome: null, betrayIntent: false, queuedEvent: null, applied: false };
    buildBrief(s, null, []);
    expect(s.bag.filter((x) => x === "salt_pouch")).toHaveLength(2);
    const t = st();
    bond(t, "oscar", "wronged");
    t.seg = { ...s.seg };
    pickReunion(t, "tower");
    expect(finaleCombatOpts(t, "ash_knight").foeFirst).toBe(true);
  });
  it("玉座の間: エルザの恩で貴族の疑いとヴォルグ防御 -1、セラの証言は出生記録の代わり", () => {
    const s = st();
    bond(s, "elsa", "helped");
    s.seg = { kind: "throne", id: "volg", map: "throne_hall", step: 1, total: 1, combat: null, outcome: null, betrayIntent: false, queuedEvent: null, applied: false };
    buildBrief(s, null, []);
    expect(s.flags.public_doubt).toBe(true);
    expect(finaleCombatOpts(s, "volg_demon").defMod).toBe(-1);
    const t = st();
    t.characterId = "mira";
    bond(t, "sera", "helped");
    t.seg = { ...s.seg, applied: false };
    buildBrief(t, null, []);
    expect(decideFamily(t, "boss_win")).toBe("hidden_prince");
  });
});

describe("エンディングでの再会", () => {
  it("出会った人物ごとに一文、エルナに恩がありハンスのつるはしを持っていれば手渡す", async () => {
    const s = st();
    bond(s, "elna", "helped");
    bond(s, "gren", "wronged");
    Object.assign(s.flags, { boss_win: true, hans_pickaxe: true });
    await finishGame(s, "boss_win", demo);
    expect(s.ending!.text).toContain("エルナ");
    expect(s.ending!.text).toContain("グレン");
    expect(s.ending!.text).toContain("つるはし");
  });
});

describe("小さな代償", () => {
  it("エルナを見捨てていれば城門の衛兵 +10", () => {
    const s = st();
    bond(s, "elna", "wronged");
    pickReunion(s, "gate");
    expect(finaleCombatOpts(s, "gate_guard").hpAdd).toBe(10);
  });
  it("献金箱を空けるとセラは恨むが、玉座の間の席はふさがない", () => {
    const s = st();
    recordBonds(s, eventDef("mo_shrine"), "done", false, false);
    expect(s.bonds!.sera.kind).toBe("wronged");
    bond(s, "zaid", "helped");
    expect(pickReunion(s, "throne")!.id).toBe("zaid");
  });
});
