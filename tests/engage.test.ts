import { describe, expect, it } from "vitest";
import { combatIntro, ENGAGE } from "../shared/data/engage";
import { ENEMIES } from "../shared/data/enemies";
import { MIDBOSSES } from "../shared/data/midbosses";
import { createInitialState } from "../shared/game";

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

import { makeShop, makeDarkShop } from "../shared/shop";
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
  it("列で手のひらを改める追っ手が、布を巻いた左手に目を留める", () => {
    const s = createInitialState("rian", "ko", 1);
    expect(s.seg.kind).toBe("opening");
    expect(combatIntro(s, "pursuer").text).toContain("천을 감은 리안의 왼손");
  });
});

import { scriptEnding as demoEnding, scriptTurn as demoTurn } from "../shared/story";
import { act, startGame, type AiPort } from "../shared/game";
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
