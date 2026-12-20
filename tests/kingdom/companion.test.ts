import { describe, expect, it } from "vitest";
import { scriptEnding as demoEnding, scriptTurn as demoTurn } from "../../kingdom/shared/story";
import { act, startGame, type AiPort } from "../../kingdom/shared/game";
import { combatRound, startCombat } from "../../kingdom/shared/combat";
import { allyActive, allyStats, canGive, giveToAlly, TRUST_START } from "../../kingdom/shared/companion";
import { DUO, enemy, TIERS } from "../../kingdom/shared/data/enemies";
import { decideFamily, tryRevive } from "../../kingdom/shared/rules";
import type { SceneBrief } from "../../kingdom/shared/proposal";
import type { Action, GameState } from "../../kingdom/shared/types";

const briefs: { kind: string; step: number; tier: number; b: SceneBrief }[] = [];
const demo: AiPort = {
  demo: true,
  model: null,
  turn: async (s, b) => {
    briefs.push({ kind: s.seg.kind, step: s.seg.step, tier: s.tier, b: structuredClone(b) });
    return demoTurn(s, b);
  },
  ending: async (s, b) => demoEnding(s, b),
};

type Hook = (s: GameState) => void;
/** 合流まで (または最後まで) 遊ぶ。choose で野営などの選択を決められる */
async function play(char: "rian" | "mira", seed: number, opts: { until?: (s: GameState) => boolean; pick?: (s: GameState) => string | undefined; each?: Hook } = {}) {
  briefs.length = 0;
  let { state } = await startGame(char, "ja", seed, demo);
  const combats: { enemy: string; ally: boolean; hp: number; tier: number }[] = [];
  for (let i = 0; i < 800 && !state.ended; i++) {
    if (opts.until?.(state)) break;
    let a: Action;
    if (state.phase === "combat") {
      const c = state.combat!;
      if (c.round === 1 && !c.result && !c.fx) combats.push({ enemy: c.enemy, ally: !!c.ally, hp: c.maxHp, tier: state.tier });
      a = c.result ? { type: "continue" } : { type: "combat", move: "attack" };
    } else if (state.phase === "shop") a = { type: "leave_shop" };
    else if (state.choices.length) {
      const id = opts.pick?.(state) ?? state.choices[0].id;
      a = { type: "choose", choiceId: id };
    } else a = { type: "continue" };
    state = (await act(state, a, demo)).state;
    if (!state.ended) {
      state.hp = Math.max(state.hp, 80);
      state.mind = Math.max(state.mind, 60);
    }
    opts.each?.(state);
  }
  return { state, combats };
}

describe("別々に始まるオープニング", () => {
  it("リアンは城門の外、ミラは北の塔の地下。相棒はまだ出てこない", async () => {
    for (const char of ["rian", "mira"] as const) {
      const { state } = await play(char, 3, { until: (s) => s.seg.kind !== "opening" });
      const op = briefs.filter((x) => x.kind === "opening");
      expect(op.length).toBe(3);
      expect(op[0].b.npcs).toHaveLength(0);
      expect(op[0].b.extra.join()).toContain("まだ相棒");
      expect(op[0].b.premise).toContain(char === "rian" ? "城門の外" : "北の塔の地下");
      expect(state.companion!.joined).toBe(false);
    }
  });

  it("チュートリアルの敵: リアンは追っ手、ミラは北の塔の看守", async () => {
    for (const [char, foe] of [["rian", "pursuer"], ["mira", "tower_guard"]] as const) {
      const { combats } = await play(char, 5, { until: (s) => s.seg.kind === "event" });
      expect(combats[0].enemy).toBe(foe);
      expect(combats[0].ally).toBe(false);
    }
  });
});

describe("国境の村の終わりの出会い", () => {
  it("国境の村をひとりで終えると出会いの場面になり、二人で追っ手と戦う", async () => {
    for (const seed of [1, 2, 3, 4]) {
      const { state, combats } = await play("rian", seed, { until: (s) => s.tier === 2 });
      const ev = briefs.filter((x) => x.kind === "event" && x.tier === 1);
      expect(ev.every((x) => x.b.extra.some((e) => e.includes("まだ相棒")))).toBe(true);
      const meet = briefs.filter((x) => x.kind === "meeting");
      expect(meet).toHaveLength(2);
      expect(meet[0].b.combatNext).toBeTruthy();
      expect(meet[1].b.beats.join()).toContain("今は言えません");
      // 野営は段階の終わりの中ボスのあと
      const boss = briefs.filter((x) => x.kind === "midboss" && x.tier === 1);
      // 1段階には中ボスが立たない: 戦いなしで野営だけの場面が1つ
      expect(boss).toHaveLength(1);
      expect(boss[0].b.combatNext).toBeFalsy();
      expect(boss[0].b.fixedChoices).toHaveLength(2);
      const c = state.companion!;
      expect(c.joined).toBe(true);
      expect(c.path).not.toBeNull();
      expect(c.trust).toBeGreaterThanOrEqual(TRUST_START);
      const meetFight = combats.find((x) => x.ally);
      expect(meetFight?.enemy).toBe("pursuer");
      // 二人の基準 (1人の補正なし、DUO の倍率)
      expect(meetFight?.hp).toBe(Math.round(enemy("pursuer").hp * TIERS[1].power * DUO.hp));
    }
  });

  it("合流前の熱病の子: リアンの策は「エルナに民間療法を尋ねる」に替わる", async () => {
    for (let seed = 1; seed < 60; seed++) {
      const { state } = await play("rian", seed, { until: (s) => s.seg.kind === "event" && s.seg.step >= 2 });
      if (state.seg.id !== "bv_fever") continue;
      expect(state.choices.map((c) => c.text)).toContain("エルナに民間療法を尋ねる");
      return;
    }
    throw new Error("bv_fever not drawn");
  });

  it("ミラ視点では、合流前の場面からリアンの名を外す", async () => {
    for (let seed = 1; seed < 80; seed++) {
      await play("mira", seed, { until: (s) => s.seg.kind === "meeting" });
      const tw = briefs.find((x) => x.kind === "event" && x.step === 3);
      if (!tw || !["bv_informant", "bv_pursuers"].includes(tw.b.eventId!)) continue;
      expect(tw.b.beats.join()).not.toContain("リアン");
      expect(tw.b.beats.join()).toContain("ミラ");
      return;
    }
    throw new Error("no POV event");
  });
});

describe("野営と信頼", () => {
  it("野営で話すと信頼 +5、相棒は選択 A・B の前に好みを言う", async () => {
    let talked = 0;
    // ほかの選択は乱数で選ぶので、信頼が下がる事件を引かない種を使う (オープニングが3場面になって種を替えた)
    const { state } = await play("rian", 11, {
      until: (s) => s.tier >= 4,
      pick: (s) => {
        const t = s.choices.find((c) => c.fixed === "camp_talk");
        if (t) talked++;
        return t?.id;
      },
    });
    expect(talked).toBeGreaterThanOrEqual(2);
    expect(state.companion!.trust).toBeGreaterThan(TRUST_START);
    const pref = briefs.filter((x) => x.b.fixedIds?.[0] === "a0" && x.b.extra.some((e) => e.includes("相棒のミラ")));
    expect(pref.length).toBeGreaterThan(0);
  });

  it("信頼が 0 になると次の野営で去り、そのあとは1人の補正で戦う", async () => {
    const { state, combats } = await play("rian", 11, {
      each: (s) => {
        if (s.companion?.joined && s.tier >= 2 && !s.companion.left) s.companion.trust = 0;
      },
      until: (s) => s.tier >= 5,
    });
    expect(state.companion!.left).toBe(true);
    expect(allyActive(state)).toBe(false);
    const after = combats.filter((x) => x.tier >= 4);
    for (const c of after) expect(c.ally).toBe(false);
  });
});

describe("相棒の戦い", () => {
  async function joined(char: "rian" | "mira") {
    const { state } = await play(char, 2, { until: (s) => s.tier === 2 && !!s.companion?.joined });
    return state;
  }

  it("ミラの相棒は精神力があれば魔法、尽きたら杖で弱く打つ", async () => {
    const s = await joined("rian");
    s.companion!.mind = 6;
    startCombat(s, "bandit");
    for (let i = 0; i < 6 && !s.combat!.result; i++) combatRound(s, "attack");
    expect(s.companion!.mind).toBeLessThan(6);
    expect(s.combat!.log.join()).toMatch(/ミラ/);
  });

  it("リアンの相棒は体力が 30% を切ると回復薬を飲む", async () => {
    const s = await joined("mira");
    s.bag = ["potion"];
    s.companion!.hp = 10;
    s.companion!.trust = 50;
    startCombat(s, "wolves");
    combatRound(s, "attack");
    expect(s.bag).not.toContain("potion");
    expect(s.companion!.hp).toBeGreaterThan(10);
  });

  it("倒れた相棒は戦いのあと体力 10 で目を覚ます", async () => {
    const s = await joined("rian");
    s.companion!.hp = 1;
    s.hp = 100;
    let state = s;
    startCombat(state, "mercenary");
    for (let i = 0; i < 30 && !state.combat!.result && !state.combat!.allyDown; i++) combatRound(state, "attack");
    if (!state.combat!.allyDown) return; // まれに一撃も相棒に当たらない
    state.combat!.result = "win";
    state = (await act(state, { type: "continue" }, demo)).state;
    expect(state.companion!.hp).toBe(10);
  });

  it("信頼 60 以上なら、倒れたプレイヤーを相棒が引きずり出す", async () => {
    const s = await joined("rian");
    s.companion!.trust = 60;
    s.revived = null;
    s.gear = [];
    s.flags = {};
    for (const n of Object.values(s.npcs)) n.relation = null;
    expect(tryRevive(s)).toBe("partner");
    expect(s.hp).toBe(20);
  });

  it("相棒の武器は買えば渡り、防具は持ち物から渡せる", async () => {
    const s = await joined("rian");
    s.gear.push("star_staff", "chainmail");
    expect(canGive(s, "star_staff")).toBe(true);
    expect(canGive(s, "iron_sword")).toBe(false);
    const before = allyStats(s).atk[0];
    expect(giveToAlly(s, "star_staff")).toBe(true);
    expect(allyStats(s).atk[0]).toBeGreaterThan(before - 1);
    expect(s.companion!.weapon).toBe("star_staff");
    expect(giveToAlly(s, "chainmail")).toBe(true);
    expect(s.gear).not.toContain("chainmail");
  });
});

describe("暁の戴冠式 (1人でも)", () => {
  it("信頼 80 以上で最終章に来て、王を救い、強い証拠と出生の証があれば届く", async () => {
    const { state } = await play("rian", 2, { until: (s) => s.tier === 2 && !!s.companion?.joined });
    Object.assign(state.flags, { king_rescued: true, treaty_proof: true, heir_proof: true, mira_tells_truth: true, boss_win: true });
    state.alignment = 20;
    state.companion!.trust = 85;
    expect(decideFamily(state, "boss_win")).toBe("dawn_coronation");
    state.companion!.trust = 70;
    expect(decideFamily(state, "boss_win")).toBe("kings_return");
    state.companion!.trust = 90;
    state.companion!.left = true;
    expect(decideFamily(state, "boss_win")).toBe("kings_return");
  });
});

describe("すべての分岐の見直しで直したところ", () => {
  it("1人プレイのリアンでも、信頼 60 以上のミラは修道院の後の野営で王のことを打ち明ける", async () => {
    const { state } = await play("rian", 11, {
      until: (s) => s.tier >= 5,
      each: (s) => {
        if (s.companion?.joined && !s.companion.left) s.companion.trust = Math.max(s.companion.trust, 70);
      },
    });
    expect(state.flags.mira_tells_truth).toBe(true);
    const at = briefs.find((x) => x.b.beats.some((t) => t.includes("陛下は生きておられます")));
    expect(at).toBeDefined();
    expect(at!.tier).toBeGreaterThanOrEqual(4);
  });

  it("信頼が足りなければ野営では打ち明けない", async () => {
    const { state } = await play("rian", 11, {
      until: (s) => s.tier >= 5,
      each: (s) => {
        if (s.companion?.joined && !s.companion.left) s.companion.trust = Math.min(Math.max(s.companion.trust, 35), 55);
      },
    });
    expect(briefs.some((x) => x.b.beats.some((t) => t.includes("陛下は生きておられます")))).toBe(false);
    if (!state.seenEvents.includes("mo_confession")) expect(state.flags.mira_tells_truth).toBeFalsy();
  });

  it("相棒が推す選択肢は、画面に出ている選択肢から選ぶ (探らなかったときの3つめの道を推さない)", async () => {
    await play("rian", 5, { until: (s) => s.tier >= 3, pick: (s) => s.choices.find((c) => c.fixed === "a0")?.id });
    for (const x of briefs) for (const e of x.b.extra) expect(e).not.toContain("undefined");
  });

  it("ミラが去ったあとのリアンには、ミラが動く選択肢が出ない", async () => {
    const { state } = await play("rian", 7, {
      each: (s) => {
        if (s.companion?.joined && s.tier >= 2) s.companion.left = true;
      },
    });
    expect(state.ended).toBe(true);
    for (const x of briefs.filter((y) => y.tier >= 2)) for (const c of x.b.fixedChoices ?? []) expect(c).not.toMatch(/^ミラが|ミラが錠/);
  });
});
