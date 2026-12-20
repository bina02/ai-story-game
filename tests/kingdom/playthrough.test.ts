import { describe, expect, it } from "vitest";
import { scriptEnding as demoEnding, scriptTurn as demoTurn } from "../../kingdom/shared/story";
import { MAPS } from "../../kingdom/shared/data/world";
import { act, startGame, type AiPort } from "../../kingdom/shared/game";
import { DAWN_TRUST, MAX_TURNS } from "../../kingdom/shared/rules";
import { item } from "../../kingdom/shared/data/items";
import type { Action, GameState } from "../../kingdom/shared/types";
import type { Lang } from "../../kingdom/shared/i18n";

const demo: AiPort = { demo: true, model: null, turn: async (s, b) => demoTurn(s, b), ending: async (s, b) => demoEnding(s, b) };

/** 画面と同じ行動だけで、最後まで自動で遊ぶ */
export async function autoplay(char: "rian" | "mira", lang: Lang, seed: number, style: "fight" | "flee" | "evil" | "good" = "fight", heal = true) {
  let { state } = await startGame(char, lang, seed, demo);
  const phases: string[] = [];
  const enemies: string[] = [];
  let allyFights = 0;
  let allyDowns = 0;
  for (let i = 0; i < 600 && !state.ended; i++) {
    phases.push(state.phase);
    if (heal && state.phase !== "combat" && state.phase !== "ended") {
      const heal1 = state.bag.find((x) => item(x).heal || item(x).full);
      if (heal1 && state.hp < 60) {
        state = (await act(state, { type: "use", itemId: heal1 }, demo)).state;
        continue;
      }
    }
    let a: Action;
    if (state.phase === "combat") {
      if (state.combat!.round === 1 && !state.combat!.result) enemies.push(state.combat!.enemy);
      if (state.combat!.result && state.combat!.ally) {
        allyFights++;
        if (state.combat!.allyDown) allyDowns++;
      }
      a = state.combat!.result ? { type: "continue" } : { type: "combat", move: style === "flee" ? "flee" : "attack" };
      // 体力が少なければ…戦闘中は使えないので攻撃を続ける
    } else if (state.phase === "shop") {
      const rank = (id: string) => (item(id).slot === "weapon" ? 0 : item(id).slot === "armor" ? 1 : item(id).heal ? 2 : 3);
      const afford = state.shop!.stock
        .filter((x) => x.price <= state.gold && !state.shop!.bought.includes(x.item) && !state.gear.includes(x.item))
        .filter((x) => item(x.item).slot === "consumable" || (item(x.item).atk ?? 0) + (item(x.item).def ?? 0) > 0)
        .sort((a, b) => rank(a.item) - rank(b.item))[0];
      a = afford ? { type: "buy", itemId: afford.item } : { type: "leave_shop" };
      try {
        state = (await act(state, a, demo)).state;
        if (afford) {
          const it = item(afford.item);
          if (it.slot !== "consumable" && it.slot !== "accessory") state = (await act(state, { type: "equip", itemId: it.id }, demo)).state;
        }
        continue;
      } catch {
        a = { type: "leave_shop" };
      }
    } else if (state.choices.length) {
      const want = style === "evil" ? "evil" : style === "good" ? "good" : null;
      const c =
        (style === "fight" && state.choices.find((x) => x.startsCombat)) ||
        (want && state.choices.find((x) => x.moral === want)) ||
        state.choices[0];
      a = { type: "choose", choiceId: c.id };
    } else {
      a = { type: "continue" };
    }
    state = (await act(state, a, demo)).state;
  }
  return { state, phases, enemies, allyFights, allyDowns };
}

describe("デモで最初から最後まで遊べる", () => {
  for (const char of ["rian", "mira"] as const)
    for (const lang of ["ja", "ko"] as const)
      for (const seed of [1, 2, 3, 42, 777, 2026])
        it(`${char} / ${lang} / seed ${seed}`, async () => {
          const { state, phases } = await autoplay(char, lang, seed);
          expect(state.ended).toBe(true);
          expect(state.ending).not.toBeNull();
          expect(state.progress).toBe(100);
          expect(state.turn).toBeLessThanOrEqual(MAX_TURNS);
          expect(phases).not.toContain("map");
          expect(phases).toContain("combat");
          if (state.endReason !== "down") expect(state.visited).toHaveLength(5);
        });
});

describe("行き先は運命で決まる", () => {
  it("段階ごとに1つずつ、どちらのマップにも行くことがある", async () => {
    const counts: Record<string, number> = {};
    for (let seed = 1; seed <= 60; seed++) {
      const { state } = await autoplay(seed % 2 ? "rian" : "mira", "ko", seed);
      state.visited.forEach((id, i) => {
        expect(MAPS.find((m) => m.id === id)!.tier).toBe(i + 1);
        counts[id] = (counts[id] ?? 0) + 1;
      });
    }
    for (const m of MAPS) expect(counts[m.id] ?? 0).toBeGreaterThan(5);
  });
});

describe("遊び方で結末が変わる", () => {
  it("いくつかの結末の系列が出る", async () => {
    const fams = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      for (const style of ["fight", "flee", "evil", "good"] as const) {
        const { state } = await autoplay(seed % 2 ? "rian" : "mira", "ja", seed, style);
        fams.add(state.ending!.family);
        // 「暁の戴冠式」は相棒と最後まで歩き、信頼が厚いときだけ
        if (state.ending!.family === "dawn_coronation") {
          expect(state.companion?.left).toBeFalsy();
          expect(state.companion!.trust).toBeGreaterThanOrEqual(DAWN_TRUST);
        }
      }
    }
    expect(fams.size).toBeGreaterThanOrEqual(3);
  });
});

export type { GameState };

describe("決断で性向が動く", () => {
  it("悪い決断を重ねれば -60 に、善い決断を重ねれば +30 に届くことがある", async () => {
    let low = 0;
    let high = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const char = seed % 2 ? "rian" : "mira";
      low = Math.min(low, (await autoplay(char, "ko", seed, "evil")).state.alignment);
      high = Math.max(high, (await autoplay(char, "ko", seed, "good")).state.alignment);
    }
    expect(low).toBeLessThanOrEqual(-60);
    expect(high).toBeGreaterThanOrEqual(30);
  });
});
