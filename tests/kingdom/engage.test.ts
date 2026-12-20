import { describe, expect, it } from "vitest";
import { combatIntro, ENGAGE } from "../../kingdom/shared/data/engage";
import { ENEMIES } from "../../kingdom/shared/data/enemies";
import { MIDBOSSES } from "../../kingdom/shared/data/midbosses";
import { createInitialState } from "../../kingdom/shared/game";

describe("戦う理由の台詞", () => {
  it("すべての敵に日本語・韓国語の台詞がある", () => {
    for (const e of ENEMIES) {
      if (MIDBOSSES.some((m) => m.enemy.id === e.id)) continue;
      expect(ENGAGE[e.id]?.ja, e.id).toBeTruthy();
      expect(ENGAGE[e.id]?.ko, e.id).toBeTruthy();
    }
  });
  it("事件の戦闘は事件名と選んだ行動を添える。中ボスは名前を入れる", () => {
    const s = createInitialState("rian", "ko", 1);
    s.seg = { ...s.seg, kind: "event", id: "bv_escort" };
    const a = combatIntro(s, "pursuer", "큰길 검문소로 간다");
    expect(a.title).toBe("엘나의 부탁");
    expect(a.choice).toBe("큰길 검문소로 간다");
    expect(a.text).toContain("추격대");
    s.seg = { ...s.seg, kind: "midboss", id: "mb_hagel" };
    const b = combatIntro(s, "mb_hagel");
    expect(b.text).toContain(MIDBOSSES.find((m) => m.enemy.id === "mb_hagel")!.enemy.name.ko);
  });
});

import { makeShop, makeDarkShop } from "../../kingdom/shared/shop";
describe("商人が来る台詞", () => {
  it("初めてはロッコが名乗り、2回目からは名前で出る。闇の行商は別の台詞", () => {
    const s = createInitialState("rian", "ko", 1);
    const a = makeShop(s, { seed: 1 }, "map");
    expect(a.arrival?.text).toContain("이 몸은 떠돌이 상인 로코입죠");
    const b = makeShop(s, { seed: 2 }, "map");
    expect(b.arrival?.text).toContain("로코가 짐수레 위에서");
    expect(makeDarkShop(s, { seed: 3 }, "event").arrival?.title).toBe("뒷골목 행상");
  });
});

describe("リアンの始まり", () => {
  it("直前の場面の台詞を繰り返さず、どの始まりの場面にも合う (列に触れない)", () => {
    const s = createInitialState("rian", "ko", 1);
    expect(s.seg.kind).toBe("opening");
    const text = combatIntro(s, "pursuer").text;
    expect(text).toContain("검자루");
    expect(text).not.toContain("줄을");
    expect(text).not.toContain("왼손을 보여");
    const m = createInitialState("mira", "ko", 1);
    expect(combatIntro(m, "tower_guard").text).not.toContain("탈옥이다");
  });
});

import { scriptEnding as demoEnding, scriptTurn as demoTurn } from "../../kingdom/shared/story";
import { act, startGame, type AiPort } from "../../kingdom/shared/game";
const demo: AiPort = { demo: true, model: null, turn: async (s, b) => demoTurn(s, b), ending: async (s, b) => demoEnding(s, b) };

describe("始まりの戦いは、選んだ行動の結果のあとに起きる", () => {
  for (const char of ["rian", "mira"] as const) {
    it(char, async () => {
      let { state } = await startGame(char, "ko", 5, demo);
      expect(state.choices.length).toBeGreaterThan(0);
      ({ state } = await act(state, { type: "choose", choiceId: state.choices[0].id }, demo));
      // すぐには戦わない: 結果の場面が出て「싸운다」で戦闘へ
      expect(state.phase).toBe("story");
      expect(state.pending).toBe("combat");
      ({ state } = await act(state, { type: "continue" }, demo));
      expect(state.phase).toBe("combat");
      expect(state.combat!.maxHp).toBe(15);
      expect(state.combat!.enemy).toBe(char === "mira" ? "tower_guard" : "pursuer");
    });
  }
});
