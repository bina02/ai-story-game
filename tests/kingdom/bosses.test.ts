// ボス構成: 灰の騎士 (北の塔の中ボス)、魔に堕ちたヴォルグ (最終ボス)、封印が解けたアズレム (隠しボス)
import { describe, expect, it } from "vitest";
import { BLOOD_COST, BREATH_HP, BREATH_MIND, canBlood, combatRound, startCombat } from "../../kingdom/shared/combat";
import { scriptEnding as demoEnding, scriptTurn as demoTurn } from "../../kingdom/shared/story";
import { act, azremEligible, createInitialState, finishGame, type AiPort } from "../../kingdom/shared/game";
import type { GameState } from "../../kingdom/shared/types";

const demo: AiPort = { demo: true, model: null, turn: async (s, b) => demoTurn(s, b), ending: async (s, b) => demoEnding(s, b) };

const tough = (s: GameState) => {
  s.combat!.atk = [1, 1];
  s.combat!.hit = 0;
};

describe("魔に堕ちたヴォルグ", () => {
  it("体力が 60/130 以下になると第2段階: 攻撃 +2、防御 -1、灰の王が語る", () => {
    const s = createInitialState("rian", "ja", 3);
    s.tier = 6;
    startCombat(s, "volg_demon");
    const c = s.combat!;
    tough(s);
    c.atk = [10, 10];
    const def = c.def;
    c.hp = Math.floor(c.maxHp * (60 / 130)) + 1;
    for (let i = 0; i < 8 && !c.phase; i++) combatRound(s, "attack");
    expect(c.phase).toBe(2);
    expect(c.atk).toEqual([12, 12]);
    expect(c.def).toBe(def - 1);
    expect(c.log.join()).toContain("灰の王の声");
  });
});

describe("隠しボス アズレム", () => {
  const start = (char: "rian" | "mira" = "rian") => {
    const s = createInitialState(char, "ja", 9);
    s.tier = 6;
    s.hp = 100;
    s.mind = 100;
    return s;
  };
  it("逃げられない", () => {
    const s = start();
    startCombat(s, "azrem");
    tough(s);
    combatRound(s, "flee");
    expect(s.combat!.result).toBeNull();
  });
  it("3ラウンドごとに灰の息: 命中判定なしで体力と精神力が減る", () => {
    const s = start();
    startCombat(s, "azrem");
    tough(s);
    s.combat!.hp = 9999;
    s.combat!.maxHp = 9999;
    combatRound(s, "attack");
    combatRound(s, "attack");
    const before = { hp: s.hp, mind: s.mind };
    combatRound(s, "attack");
    expect(s.hp).toBe(before.hp - BREATH_HP);
    expect(s.mind).toBe(before.mind - BREATH_MIND);
  });
  it("塩袋は灰の息を一度だけ防ぐ (最初の一撃ではなく)", () => {
    const s = start();
    s.buffs.salt = true;
    startCombat(s, "azrem");
    tough(s);
    s.combat!.hp = 9999;
    s.combat!.maxHp = 9999;
    for (let i = 0; i < 3; i++) combatRound(s, "attack");
    expect(s.hp).toBe(100);
    for (let i = 0; i < 3; i++) combatRound(s, "attack");
    expect(s.hp).toBe(100 - BREATH_HP);
  });
  it("リアンは第2段階から王家の血で守りを崩せる (体力15、2ラウンド防御0)", () => {
    const s = start("rian");
    startCombat(s, "azrem");
    tough(s);
    expect(canBlood(s)).toBe(false);
    s.combat!.hp = Math.floor(s.combat!.maxHp / 2);
    combatRound(s, "attack");
    expect(s.combat!.phase).toBe(2);
    expect(canBlood(s)).toBe(true);
    const hp = s.hp;
    combatRound(s, "blood");
    expect(s.hp).toBe(hp - BLOOD_COST);
    // 血を流してそのまま斬りかかった: 守りが崩れるのはこのラウンドと次のラウンド
    expect(s.combat!.exposed).toBe(1);
    const m = createInitialState("mira", "ja", 9);
    m.combat = { ...s.combat! };
    expect(canBlood(m)).toBe(false);
  });
  it("挑める条件: 兆し8以上・封印の言い伝え・性向 -60 超・黒い取引なし", () => {
    const s = start();
    s.omens = 8;
    s.flags.seal_lore = true;
    expect(azremEligible(s)).toBe(true);
    s.flags.black_pact = true;
    expect(azremEligible(s)).toBe(false);
    s.flags.black_pact = false;
    s.alignment = -60;
    expect(azremEligible(s)).toBe(false);
    s.alignment = 0;
    s.omens = 7;
    expect(azremEligible(s)).toBe(false);
  });
  it("勝てば隠しエンディング「永遠の夜明け」が元の系列に重なる", async () => {
    const s = start();
    s.flags.azrem_win = true;
    s.flags.king_rescued = true;
    s.flags.treaty_proof = true;
    await finishGame(s, "boss_win", demo);
    expect(s.ending!.family).toBe("eternal_dawn");
    expect(s.ending!.baseFamily).toBeDefined();
  });
  it("負けても悪い結末にはならず、灰の冬が始まる余韻が付く", async () => {
    const s = start();
    s.flags.azrem_fled = true;
    await finishGame(s, "boss_win", demo);
    expect(s.ending!.family).not.toBe("regent_crowned");
    expect(s.ending!.text).toContain("灰の冬");
  });
});

describe("最終章の流れ", () => {
  /** 最終章の途中から自動で進める */
  async function runFinale(s: GameState, pickTower: boolean, descend = true) {
    const enemies: string[] = [];
    for (let i = 0; i < 200 && !s.ended; i++) {
      if (s.phase === "combat") {
        if (!enemies.includes(s.combat!.enemy)) enemies.push(s.combat!.enemy);
        if (s.combat!.result) s = (await act(s, { type: "continue" }, demo)).state;
        else {
          s.combat!.hp = 1; // 必ず勝つ
          s.combat!.def = 0;
          s.combat!.hit = 0;
          s = (await act(s, { type: "combat", move: "attack" }, demo)).state;
        }
        continue;
      }
      const c =
        s.choices.find((x) => x.fixed === (pickTower ? "to_tower" : "to_throne")) ??
        s.choices.find((x) => x.fixed === (descend ? "seal_down" : "seal_face")) ??
        s.choices[0];
      s = (await act(s, c ? { type: "choose", choiceId: c.id } : { type: "continue" }, demo)).state;
    }
    return { s, enemies };
  }
  const atInside = () => {
    const s = createInitialState("rian", "ja", 4);
    Object.assign(s, { tier: 6, day: 6, phase: "story", pending: null, choices: [] });
    s.seg = { kind: "inside", id: "inside", map: "castle_gate", step: 0, total: 1, combat: null, outcome: null, betrayIntent: false, queuedEvent: null, applied: false };
    s.pending = "story";
    return s;
  };
  it("北の塔へ行けば灰の騎士 → ヴォルグ。王を救い体力が回復する", async () => {
    const { s, enemies } = await runFinale(atInside(), true);
    expect(enemies.slice(0, 2)).toEqual(["ash_knight", "volg_demon"]);
    expect(s.flags.king_rescued).toBe(true);
    expect(s.endReason).toBe("boss_win");
  });
  it("塔へ行かなければ玉座の間で灰の騎士とヴォルグに続けて挑む", async () => {
    const { s, enemies } = await runFinale(atInside(), false);
    expect(enemies).toEqual(["ash_knight", "volg_demon"]);
    expect(s.flags.king_rescued).toBeFalsy();
  });
  it("王を救っていれば、封印石で半ば目覚めたアズレムを倒して封印し直す", async () => {
    const st = atInside();
    st.omens = 9;
    st.flags.seal_lore = true;
    const { s, enemies } = await runFinale(st, true);
    expect(enemies).toEqual(["ash_knight", "volg_demon", "azrem_bound"]);
    expect(s.flags.seal_restored).toBe(true);
    expect(s.ending!.family).toBe("eternal_dawn");
  });
  it("王を救えなければ正午に封印が解け、完全に目覚めたアズレムを倒して滅ぼす", async () => {
    const st = atInside();
    st.omens = 9;
    st.flags.seal_lore = true;
    const { s, enemies } = await runFinale(st, false);
    expect(enemies).toEqual(["ash_knight", "volg_demon", "azrem"]);
    expect(s.flags.azrem_slain).toBe(true);
    expect(s.ending!.family).toBe("azrem_slain");
  });
  it("玉座の間に残ればアズレムとは戦わない", async () => {
    const st = atInside();
    st.omens = 9;
    st.flags.seal_lore = true;
    const { s, enemies } = await runFinale(st, true, false);
    expect(enemies.some((e) => e.startsWith("azrem"))).toBe(false);
    expect(s.ending!.family).not.toBe("eternal_dawn");
  });
});
