// 世界観 v2: 5場面の事件、兆し、封印、魔の敵、聖水と塩、禁止語、商人の匂わせ
import { describe, expect, it } from "vitest";
import { combatRound, startCombat } from "../../kingdom/shared/combat";
import { item } from "../../kingdom/shared/data/items";
import { V2 } from "../../kingdom/shared/data/eventsV2";
import { scriptEnding as demoEnding, scriptTurn as demoTurn } from "../../kingdom/shared/story";
import { act, buildBrief, createInitialState, startGame, type AiPort } from "../../kingdom/shared/game";
import type { TurnProposal } from "../../kingdom/shared/proposal";
import { OMENS_SEAL, truthStars } from "../../kingdom/shared/rules";
import type { Action, Choice, GameState } from "../../kingdom/shared/types";
import { validateProposal } from "../../kingdom/shared/validate";

const demo: AiPort = { demo: true, model: null, turn: async (s, b) => demoTurn(s, b), ending: async (s, b) => demoEnding(s, b) };

type Pick = { seg: string; step: number; fixed: Choice["fixed"] };

/** 選択 A をいつも同じ番号で選び、最後まで遊ぶ。選んだ固定の選択と、商人の予告と実際を記録する */
async function play(seed: number, a = 0, char: "rian" | "mira" = "rian", sturdy = false) {
  let { state } = await startGame(char, "ja", seed, demo);
  const picks: Pick[] = [];
  const merchant: { told: boolean; came: boolean }[] = [];
  let told: boolean | undefined;
  let sawSeal = false;
  for (let i = 0; i < 800 && !state.ended; i++) {
    let act1: Action;
    if (state.phase === "combat") act1 = state.combat!.result ? { type: "continue" } : { type: "combat", move: "attack" };
    else if (state.phase === "shop") act1 = { type: "leave_shop" };
    else if (state.choices.length) {
      const fx = state.choices.map((c) => c.fixed);
      if (fx.includes("seal_down")) sawSeal = true;
      const c =
        state.choices.find((x) => x.fixed === `a${a}`) ??
        state.choices.find((x) => x.fixed === "seal_down") ??
        state.choices.find((x) => x.startsCombat) ??
        state.choices[0];
      if (c.fixed) picks.push({ seg: state.seg.id, step: state.seg.step, fixed: c.fixed });
      act1 = { type: "choose", choiceId: c.id };
    } else act1 = { type: "continue" };
    const wasEvent = state.seg.kind === "event" && state.tier < 5 && state.merchantNext !== undefined;
    if (wasEvent) told = state.merchantNext;
    const before = state;
    state = (await act(state, act1, demo)).state;
    // 流れだけを確かめるときは倒れないようにする (強さの確認は別)
    if (sturdy && !state.ended) {
      state.hp = Math.max(state.hp, 80);
      state.mind = Math.max(state.mind, 60);
    }
    // 事件が終わって次へ進んだとき、予告どおりに商人が来たか
    if (told !== undefined && before.seg.kind === "midboss" && (state.phase === "shop" || state.tier !== before.tier)) {
      merchant.push({ told, came: state.phase === "shop" });
      told = undefined;
    }
  }
  return { state, picks, merchant, sawSeal };
}

describe("5場面の事件", () => {
  it("選択Aは2場面目、選択Bは4場面目に出る", async () => {
    for (const seed of [1, 2, 3]) {
      const { picks } = await play(seed, 0, "rian", true);
      const as = picks.filter((p) => p.fixed?.startsWith("a"));
      const bs = picks.filter((p) => p.fixed?.startsWith("b"));
      expect(as.length).toBeGreaterThanOrEqual(3);
      for (const p of as) expect(p.step).toBe(2);
      for (const p of bs) expect(p.step).toBe(4);
      for (const p of [...as, ...bs]) expect(V2[p.seg]).toBeDefined();
    }
  });
  it("2場面目の条件は固定の選択A、反転の場面には twist の描写が入る", () => {
    const s = createInitialState("rian", "ja", 1);
    s.tier = 1;
    const base = { kind: "event" as const, id: "bv_fever", map: "border_village", total: 5, combat: null, outcome: null, betrayIntent: false, queuedEvent: null, applied: false };
    s.seg = { ...base, step: 2 };
    expect(buildBrief(s, null, []).fixedIds).toEqual(["a0", "a1", "a2"]);
    s.seg = { ...base, step: 3, approach: "probe" };
    expect(buildBrief(s, null, []).beats.join()).toContain(V2.bv_fever.twist.ja);
  });
});

describe("兆しと真相の星", () => {
  it("調べる (A2) を選ぶと兆しが多く集まり、星は兆し2つで1つ (最大5)", async () => {
    const front = await play(7, 0);
    const probe = await play(7, 1);
    expect(probe.state.omens).toBeGreaterThan(front.state.omens);
    for (const s of [front.state, probe.state]) expect(truthStars(s)).toBe(Math.min(5, Math.floor(s.omens / 2)));
  });
  it(`ヴォルグを倒し、兆しが${OMENS_SEAL}以上なら封印石へ降りてアズレムと戦える`, async () => {
    let checked = 0;
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) {
      const r = await play(seed, 1, "mira", true);
      if (r.sawSeal) {
        expect(r.state.omens).toBeGreaterThanOrEqual(OMENS_SEAL);
        expect(r.state.flags.boss_win).toBe(true);
        expect(r.state.flags.azrem_win || r.state.flags.azrem_fled).toBe(true);
        expect(r.state.endReason).toBe("boss_win");
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(0);
  });
  it("兆しが少なければ結末に「灰が降っている」の一行が付く", async () => {
    const { state } = await play(3, 0);
    if (state.omens <= 3) expect(state.ending!.text).toContain("灰が降っている");
    else expect(state.ending!.text).not.toContain("灰が降っている");
  });
});

describe("魔の敵", () => {
  const s0 = () => {
    const s = createInitialState("rian", "ja", 11);
    s.tier = 2;
    return s;
  };
  it("聖水は魔の敵に防御を無視して20点、袋から消える", () => {
    const s = s0();
    s.bag.push("holy_water");
    startCombat(s, "ash_possessed");
    const hp = s.combat!.hp;
    combatRound(s, "holy");
    expect(s.combat!.hp).toBe(Math.max(0, hp - item("holy_water").holyWater!));
    expect(s.bag).not.toContain("holy_water");
  });
  it("塩の袋は魔の敵の最初の一撃を防ぐ", () => {
    const s = s0();
    s.buffs.salt = true;
    startCombat(s, "shade_hound");
    s.combat!.hit = 100;
    s.combat!.hp = 9999;
    const hp = s.hp;
    combatRound(s, "attack");
    expect(s.hp).toBe(hp);
    expect(s.buffs.salt).toBe(false);
    combatRound(s, "attack");
    expect(s.hp).toBeLessThan(hp);
  });
  it("人の敵には塩を使わない", () => {
    const s = s0();
    s.buffs.salt = true;
    startCombat(s, "bandit");
    expect(s.combat!.salt).toBe(false);
    expect(s.buffs.salt).toBe(true);
  });
  it("灰に憑かれた者は倒すと気を失う (死なない)", () => {
    const s = s0();
    startCombat(s, "ash_possessed");
    s.combat!.hp = 1;
    s.combat!.def = 0;
    for (let i = 0; i < 10 && !s.combat!.result; i++) combatRound(s, "attack");
    if (s.combat!.result === "win") expect(s.combat!.log.join()).toMatch(/気を失/);
  });
  it("ミラは魔の敵に強い", () => {
    const s = createInitialState("mira", "ja", 1);
    s.tier = 2;
    startCombat(s, "shade_hound");
    s.combat!.hp = 9999;
    s.combat!.def = 0;
    s.combat!.hit = 0;
    const hpBefore = s.combat!.hp;
    combatRound(s, "attack");
    const dmg = hpBefore - s.combat!.hp;
    // 外れていなければ聖なる補正 (+3) 以上が乗る
    if (dmg > 0) expect(dmg).toBeGreaterThanOrEqual(4);
  });
});

describe("1〜3段階では魔の正体を口にしない", () => {
  const proposal = (scene: string): TurnProposal => ({ scene: scene.padEnd(260, "。"), mentions: [], state_changes: [], choices: [], summary_update: null });
  const brief = (s: GameState) => ({ ...buildBrief(s, null, []), isConclusion: true });
  it("2段階目で「悪魔」と書けば差し戻す", () => {
    const s = createInitialState("rian", "ja", 1);
    s.tier = 2;
    expect(validateProposal(s, brief(s), proposal("悪魔の影がよぎった")).fatal.join()).toMatch(/悪魔/);
  });
  it("4段階目からは使ってよい", () => {
    const s = createInitialState("rian", "ko", 1);
    s.tier = 4;
    expect(validateProposal(s, brief(s), proposal("악마의 그림자가 스쳤다")).fatal.join()).not.toMatch(/악마/);
  });
});

describe("商人ロッコは来る前に匂わせる", () => {
  it("事件の結末の場面で予告した通りに来る (来ないときは予告しない)", async () => {
    let came = 0;
    let notCame = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const { merchant } = await play(seed);
      for (const m of merchant) {
        expect(m.came).toBe(m.told);
        if (m.came) came++;
        else notCame++;
      }
    }
    expect(came).toBeGreaterThan(0);
    expect(notCame).toBeGreaterThan(0);
  });
  it("予告がある場面の条件には商人の気配が入る", () => {
    const s = createInitialState("rian", "ja", 1);
    s.tier = 1;
    s.merchantNext = true;
    s.seg = { kind: "event", id: "bv_fever", map: "border_village", step: 5, total: 5, combat: null, outcome: null, betrayIntent: false, queuedEvent: null, applied: false, bPick: 0 };
    expect(buildBrief(s, null, []).extra.join()).toContain("ロッコ");
    const t = createInitialState("rian", "ja", 1);
    t.tier = 1;
    t.merchantNext = false;
    t.seg = { ...s.seg, applied: false };
    expect(buildBrief(t, null, []).extra.join()).not.toContain("ロッコ");
  });
});
