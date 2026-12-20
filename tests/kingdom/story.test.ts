import { describe, expect, it } from "vitest";
import { EVENTS } from "../../kingdom/shared/data/events";
import { V2 } from "../../kingdom/shared/data/eventsV2";
import { V3 } from "../../kingdom/shared/data/eventsV3";
import { B_MORAL } from "../../kingdom/shared/data/moral";
import { MAPS } from "../../kingdom/shared/data/world";
import { bBase } from "../../kingdom/shared/deep";
import { createInitialState, OPENING_VARIANTS, openingVariantOf } from "../../kingdom/shared/game";
import { KO } from "../../kingdom/shared/story/ko";
import { JA } from "../../kingdom/shared/story/ja";
import type { EventStory, StoryPack } from "../../kingdom/shared/story/types";

const PACKS: Record<string, StoryPack> = { ko: KO, ja: JA };
const v2 = EVENTS.filter((e) => V2[e.id]);
const bCount = (id: string) => bBase(id).length + (V3[id]?.hidden ? 1 : 0);
const texts = (st: EventStory): string[] =>
  [st.intro, st.ask, ...st.a, st.decide, ...st.b, ...Object.values(st.out ?? {}), st.fled, st.after, ...(Array.isArray(st.fight) ? st.fight : [st.fight]), st.fightB, ...(st.aLabel ?? []), ...(st.bLabel ?? [])].filter(
    (x): x is string => !!x,
  );

/** [条件:文] の角かっこが対になっていて、条件が知っている語だけか */
function badBlocks(t: string): string | null {
  let depth = 0;
  for (let i = 0; i < t.length; i++) {
    if (t[i] === "[") {
      depth++;
      if (depth > 2) return "nested too deep";
      const m = /^\[([^:\[\]]*):/.exec(t.slice(i));
      if (!m) return `no condition at ${i}: ${t.slice(i, i + 20)}`;
      for (const c of m[1].split(",")) if (!/^(R|M|A|S|[+-][a-z_]+)$/.test(c)) return `unknown condition "${c}"`;
    } else if (t[i] === "]") {
      depth--;
      if (depth < 0) return "unbalanced ]";
    }
  }
  return depth ? "unbalanced [" : null;
}

describe("始まりの場面の抽選", () => {
  it("シードごとに決まり、3つとも出る", () => {
    const seen = new Set<number>();
    for (let seed = 1; seed <= 60; seed++) {
      const v = openingVariantOf(seed);
      expect(v).toBe(openingVariantOf(seed));
      expect(createInitialState("rian", "ko", seed).openingVariant).toBe(v);
      seen.add(v);
    }
    expect([...seen].sort()).toEqual([0, 1, 2]);
  });
});

describe("書いておいた文章", () => {
  for (const [lang, P] of Object.entries(PACKS)) {
    it(`${lang}: すべての事件に、選択の数だけ文章がある`, () => {
      for (const ev of v2) {
        const st = P.events[ev.id];
        expect(st, ev.id).toBeTruthy();
        expect(st.a, ev.id).toHaveLength(3);
        expect(st.b.length, ev.id).toBe(bCount(ev.id));
        for (const t of [st.intro, ...st.a, st.decide, ...st.b]) expect(t.length, ev.id).toBeGreaterThan(10);
        if (ev.combat && ev.combat.start !== "betrayal") expect(st.fled, ev.id).toBeTruthy(); // 裏切りの戦いは共通の文で締める
        if (ev.combat && ev.combat.start !== "betrayal" && ev.combat.start !== "refuse") expect(st.fight, ev.id).toBeTruthy();
        if (ev.combat?.start === "start") expect(st.ask, ev.id).toBeTruthy();
        if ((ev.combat?.start === "betrayal" && ev.npc) || ev.combat?.start === "refuse") expect(st.fightB, ev.id).toBeTruthy(); // 人物のいない事件に裏切りはない
      }
    });

    it(`${lang}: 条件つきの文の書き方が正しい`, () => {
      for (const [id, st] of Object.entries(P.events)) for (const t of texts(st)) expect(badBlocks(t), `${id}: ${t.slice(0, 30)}`).toBeNull();
      const rest = JSON.stringify({ ...P, events: undefined });
      expect(rest).not.toMatch(/\{(ally|hero|name)\}/);
    });

    it(`${lang}: 4段階より前に悪魔の名は出ない`, () => {
      const early = v2.filter((e) => (MAPS.find((m) => m.id === e.map)?.tier ?? 9) <= 3);
      const banned = lang === "ko" ? /악마|마왕|아즈렘/ : /悪魔|魔王|アズレム/;
      for (const ev of early) for (const t of texts(P.events[ev.id])) expect(t, ev.id).not.toMatch(banned);
      for (const k of ["rian", "mira"] as const) expect(JSON.stringify(P.opening[k])).not.toMatch(banned);
    });

    it(`${lang}: 始まりの場面は主人公ごとに3つあり、どれも選択肢3つと結果3つを持つ`, () => {
      for (const k of ["rian", "mira"] as const) {
        expect(P.opening[k].length).toBe(OPENING_VARIANTS);
        expect(new Set(P.opening[k].map((o) => o.intro)).size).toBe(OPENING_VARIANTS);
        for (const o of P.opening[k]) {
          expect(new Set(o.choices).size).toBe(3);
          expect(o.result.length).toBe(3);
          for (const t of [o.intro, ...o.result, o.escaped]) expect(t.length).toBeGreaterThan(80);
        }
      }
    });

    it(`${lang}: 結末は8系列そろっている`, () => {
      for (const k of ["dawn_coronation", "dark_crown", "kings_return", "hidden_prince", "eternal_dawn", "azrem_slain"] as const) expect((P.endings[k] as string).length).toBeGreaterThan(100);
      expect((P.endings.exile as { default: string }).default.length).toBeGreaterThan(100);
      expect((P.endings.regent_crowned as { default: string }).default.length).toBeGreaterThan(100);
    });
  }

  it("韓国語は「당신」と過去形、日本語は「あなた」で書く", () => {
    for (const st of Object.values(KO.events)) expect(st.intro + st.decide).not.toMatch(/あなた|[ぁ-ん]{3}/);
    for (const st of Object.values(JA.events)) expect(st.intro + st.decide).not.toMatch(/[가-힣]/);
  });

  it("決断の善悪の表は、選択の数と合っている", () => {
    for (const [id, arr] of Object.entries(B_MORAL)) {
      expect(V2[id], id).toBeTruthy();
      expect(arr.length, id).toBe(bCount(id));
    }
  });
});

import { act, startGame } from "../../kingdom/shared/game";
import { storyWriter } from "../../kingdom/shared/story/port";
import type { Action } from "../../kingdom/shared/types";

describe("最後まで遊んでも、文章に穴がない", () => {
  it("どの場面にも文章があり、かっこや抜けが残らない", async () => {
    const seen = new Set<string>();
    const fams = new Set<string>();
    for (let seed = 1; seed <= 120; seed++) {
      const lang = seed % 2 ? "ko" : "ja";
      const other = lang === "ko" ? /[ぁ-んァ-ヶ]/ : /[가-힣]/;
      let { state, view } = await startGame(seed % 4 < 2 ? "rian" : "mira", lang, seed, storyWriter);
      let n = seed;
      for (let i = 0; i < 600 && !state.ended; i++) {
        const where = `seed ${seed} ${state.seg.kind}:${state.seg.id} step ${state.seg.step}`;
        expect(view.scene, where).not.toMatch(/[\[\]{}]|undefined|null/);
        expect(view.scene, where).not.toMatch(other);
        if (state.seg.kind === "event") seen.add(state.seg.id);
        let a: Action;
        if (state.phase === "combat") a = state.combat!.result ? { type: "continue" } : { type: "combat", move: seed % 7 === 0 ? "flee" : "attack" };
        else if (state.phase === "shop") a = { type: "leave_shop" };
        else if (state.choices.length) {
          for (const c of state.choices) expect(c.text, where).not.toMatch(/[\[\]{}]|undefined/);
          a = { type: "choose", choiceId: state.choices[n++ % state.choices.length].id };
          const r = await act(state, a, storyWriter);
          // 選んだあとは、かならず続きの文章か戦いがある
          if (!r.state.ended && !r.state.pending && r.state.phase !== "combat" && r.state.phase !== "shop") expect(r.view.scene.length, where).toBeGreaterThan(10);
          ({ state, view } = r);
          continue;
        } else a = { type: "continue" };
        ({ state, view } = await act(state, a, storyWriter));
      }
      expect(state.ended, `seed ${seed}`).toBe(true);
      expect(state.ending!.text.length, `seed ${seed}`).toBeGreaterThan(100);
      expect(state.ending!.text, `seed ${seed}`).not.toMatch(/[\[\]{}]|undefined/);
      expect(state.ending!.text, `seed ${seed}`).not.toMatch(other);
      fams.add(state.ending!.family);
    }
    // 120 판이면 사건 45개가 거의 다 한 번씩은 나온다
    expect(seen.size).toBeGreaterThanOrEqual(40);
    expect(fams.size).toBeGreaterThanOrEqual(3);
  }, 120000);
});
