// 「세 짐승의 봉인」: 글이 빠짐없이 있는지, 한 판이 끝까지 가는지, 짐승을 벨지 살릴지가 결말을 바꾸는지.
import { describe, expect, it } from "vitest";
import { BEASTS } from "../shared/beasts";
import { ENDING_FAMILIES } from "../shared/data/endings";
import { EVENTS, ALIGN_EVENTS } from "../shared/data/events";
import { V2 } from "../shared/data/eventsV2";
import { V3 } from "../shared/data/eventsV3";
import { MIDBOSSES } from "../shared/data/midbosses";
import { DEMON_WORDS, FORBIDDEN, MAPS } from "../shared/data/world";
import { act, startGame } from "../shared/game";
import type { Lang } from "../shared/i18n";
import { decideFamily } from "../shared/rules";
import { PACKS } from "../shared/story";
import { storyWriter } from "../shared/story/port";
import { leftoverBrackets } from "../shared/story/render";
import type { Action, GameState } from "../shared/types";

const LANGS: Lang[] = ["ko", "ja"];

function strings(x: unknown, out: string[] = []): string[] {
  if (typeof x === "string") out.push(x);
  else if (Array.isArray(x)) x.forEach((y) => strings(y, out));
  else if (x && typeof x === "object") Object.values(x).forEach((y) => strings(y, out));
  return out;
}

describe("글 묶음", () => {
  for (const lang of LANGS) {
    const P = PACKS[lang];
    it(`${lang}: 모든 사건에 다섯 장면의 글이 있다`, () => {
      for (const ev of EVENTS) {
        const st = P.events[ev.id];
        expect(st, ev.id).toBeTruthy();
        expect(st.intro.length).toBeGreaterThan(40);
        expect(st.a.every((x) => x.length > 40)).toBe(true);
        expect(st.decide.length).toBeGreaterThan(20);
        // 선택 B 는 기본 선택지 + 숨은 선택지 하나
        expect(st.b.length, ev.id).toBe(V2[ev.id].b.length + (V3[ev.id]?.hidden ? 1 : 0));
        expect(st.b.every((x) => x.length > 5)).toBe(true);
        if (ev.combat && ev.combat.start !== "betrayal") expect(st.fled, ev.id).toBeTruthy();
        if (ev.combat?.start === "start") expect(st.ask, ev.id).toBeTruthy();
        if (ev.kind === "character") for (const o of Object.keys(ev.outcomes)) expect(st.out?.[o as "cooperate"], `${ev.id}.${o}`).toBeTruthy();
      }
    });
    it(`${lang}: 장소·짐승·밤·선악 사건·결말의 글이 있다`, () => {
      for (const m of MAPS) expect(P.arrive[m.id], m.id).toBeTruthy();
      for (const mb of MIDBOSSES) {
        const t = P.midboss[mb.enemy.id];
        for (const k of ["intro", "win", "kill", "spare", "fled"] as const) expect(t?.[k], `${mb.enemy.id}.${k}`).toBeTruthy();
      }
      expect(P.camp.night.length).toBe(5);
      expect(P.camp.road.length).toBe(5);
      for (const a of ALIGN_EVENTS) expect(P.simple[a.id], a.id).toBeTruthy();
      expect(P.simple.quiet_day).toBeTruthy();
      for (const f of ENDING_FAMILIES) expect(P.endings[f.id], f.id).toBeTruthy();
      for (const ev of EVENTS) for (const id of ev.npcs) for (const k of ["helped", "wronged", "none"] as const) expect(P.bonds[id]?.[k], `${id}.${k}`).toBeTruthy();
      const finale = ["route_pass", "route_drain", "route_force", "gate_fight", "drain_hound", "drain_guided", "inside_gate", "inside_drain", "inside_drain_fled", "choose", "tower", "tower_key", "tower_knight", "tower_win", "throne_enter", "throne_after_tower_flee", "eclipse", "throne_knight", "walter_down", "hearts0", "hearts1", "hearts2", "hearts3", "evidence_strong", "evidence_weak", "evidence_none", "irsa", "keepers", "letter", "devil_rise", "devil_fall", "elia_called", "seal_hint", "seal_broken", "abyss", "abyss_full", "heal_irsa", "heal_none"];
      for (const k of finale) expect(P.finale[k], k).toBeTruthy();
    });
    it(`${lang}: 조건 블록의 문법이 맞고, 예전 세계의 이름이 없다`, () => {
      for (const t of strings(P)) {
        expect(leftoverBrackets(t), t.slice(0, 40)).toEqual([]);
        for (const w of FORBIDDEN[lang]) expect(t.includes(w), `${w}: ${t.slice(0, 30)}`).toBe(false);
      }
    });
    it(`${lang}: 흑막의 정체는 4단계가 되기 전에는 글에 나오지 않는다`, () => {
      const early = [
        ...EVENTS.filter((e) => MAPS.find((m) => m.id === e.map)!.tier <= 3).map((e) => P.events[e.id]),
        ...MAPS.filter((m) => m.tier <= 3).map((m) => P.arrive[m.id]),
        P.opening,
        P.midboss.nahal,
        P.camp.night.slice(0, 3),
        P.camp.road.slice(0, 3),
        P.simple,
      ];
      for (const t of strings(early)) for (const w of DEMON_WORDS[lang]) expect(t.includes(w), t.slice(0, 40)).toBe(false);
    });
  }
});

type Policy = {
  /** 쓰러뜨린 짐승을 벨 것인가 */
  kill: (id: string) => boolean;
  a?: number; // 선택 A (0 정면 / 1 살핀다 / 2 꾀)
  b?: "first" | "last" | "good" | "evil" | number;
  tower?: boolean;
  seal?: "down" | "face";
  /** 싸움을 어떻게 끝낼지 (win = 반드시 이긴다) */
  fight?: (enemy: string) => "win" | "flee" | "lose";
  plead?: boolean;
};

/** 화면과 같은 행동만으로 끝까지 간다. 싸움의 승패는 정책이 정한다 (주사위에 기대지 않으려고) */
async function play(lang: Lang, seed: number, p: Policy) {
  let { state, view } = await startGame("karel", lang, seed, storyWriter);
  const scenes: string[] = [view.scene];
  const fought: string[] = [];
  for (let i = 0; i < 500 && !state.ended; i++) {
    let a: Action;
    if (state.phase === "combat") {
      const c = state.combat!;
      if (c.result) a = { type: "continue" };
      else {
        if (c.round === 1 && !fought.includes(c.enemy)) fought.push(c.enemy);
        const how = p.fight?.(c.enemy) ?? "win";
        if (how === "win") {
          state.hp = 200;
          state.mind = 100;
          c.hp = Math.min(c.hp, 1);
        } else if (how === "lose") state.hp = 1;
        if (p.plead && c.enemy === "devil" && !c.pleaded && !c.phase) {
          c.hp = 50;
          a = { type: "combat", move: "plead" };
        } else a = { type: "combat", move: how === "flee" ? "flee" : "attack" };
      }
    } else if (state.phase === "shop") a = { type: "leave_shop" };
    else if (state.choices.length) {
      const cs = state.choices;
      const by = (f: string) => cs.find((x) => x.fixed === f);
      let c = cs[0];
      if (by("beast_kill")) c = p.kill(state.seg.id) ? by("beast_kill")! : by("beast_spare")!;
      else if (by("a0")) c = cs[p.a ?? 0];
      else if (by("b0")) c = typeof p.b === "number" ? cs[Math.min(p.b, cs.length - 1)] : p.b === "last" ? cs[cs.length - 1] : p.b === "good" ? (cs.find((x) => x.moral === "good") ?? cs[0]) : p.b === "evil" ? (cs.find((x) => x.moral === "evil") ?? cs[0]) : cs[0];
      else if (by("to_tower")) c = p.tower ? by("to_tower")! : by("to_throne")!;
      else if (by("seal_down")) c = p.seal === "face" ? by("seal_face")! : by("seal_down")!;
      a = { type: "choose", choiceId: c.id };
    } else a = { type: "continue" };
    ({ state, view } = await act(state, a, storyWriter));
    if (view.scene) scenes.push(view.scene);
  }
  return { state, scenes, fought };
}

function clean(scenes: string[], s: GameState) {
  for (const t of [...scenes, s.ending?.text ?? ""]) {
    expect(t).not.toMatch(/undefined|\[|\]|\{|\}/);
  }
}

describe("한 판", () => {
  it("세 짐승을 모두 살리면 「지켜진 봉인」", async () => {
    for (const lang of LANGS) {
      const r = await play(lang, 7, { kill: () => false, a: 1, b: "last", tower: true });
      expect(r.state.ended).toBe(true);
      expect(r.state.ending?.family).toBe("seal_kept");
      expect(r.fought).toEqual(expect.arrayContaining(["plague_wolf", "nahal", "orn", "bes", "walter", "devil"]));
      for (const b of BEASTS) expect(r.state.flags[`spared_${b}`]).toBe(true);
      // 살피고 숨은 선택지를 골랐으면 이르사에게 길을 배웠다: 납골당 길로 싸우지 않고 들어간다
      expect(r.state.finale.route).toBe("drain");
      expect(r.fought).not.toContain("shade_hound");
      expect(r.state.flags.irsa_freed).toBe(true);
      clean(r.scenes, r.state);
    }
  });
  it("짐승을 하나라도 베면 성문이 열리고 「짐승 없는 아침」", async () => {
    const r = await play("ko", 11, { kill: (id) => id === "nahal", a: 0, b: "first", tower: false });
    expect(r.state.finale.route).toBe("pass");
    expect(r.state.flags.slain_nahal).toBe(true);
    expect(r.state.ending?.family).toBe("devil_slain");
    clean(r.scenes, r.state);
  });
  it("빈손에 길도 모르면 성문을 힘으로 뚫어야 한다", async () => {
    const r = await play("ko", 5, { kill: () => false, a: 0, b: 1, tower: false });
    expect(r.state.finale.route).toBe("force");
    expect(r.fought).toContain("gate_guard");
    expect(r.state.ending?.family).toBe("seal_kept");
  });
  it("세 짐승을 모두 베면 악마가 풀려난다: 내려가 이기면 숨은 결말, 등을 돌리면 떠나는 결말", async () => {
    for (const lang of LANGS) {
      const down = await play(lang, 3, { kill: () => true, a: 0, b: "first", tower: false, seal: "down" });
      expect(down.fought).toContain("devil_true");
      expect(down.state.ending?.family).toBe("true_slain");
      clean(down.scenes, down.state);
    }
    const bound = await play("ko", 3, { kill: () => true, a: 0, b: "first", tower: true, seal: "down" });
    expect(bound.fought).toContain("devil_bound");
    expect(bound.state.ending?.family).toBe("fourth_guardian");
    const face = await play("ko", 3, { kill: () => true, a: 0, b: "first", tower: false, seal: "face" });
    expect(face.state.ending?.family).toBe("walk_away");
    const lost = await play("ko", 3, { kill: () => true, a: 0, b: "first", tower: false, seal: "down", fight: (e) => (e === "devil_true" ? "lose" : "win") });
    expect(lost.state.ending?.family).toBe("devil_freed");
  });
  it("단서를 모아 진짜 이름을 부르면 「엘리라는 이름」", async () => {
    const r = await play("ja", 9, { kill: (id) => id === "orn", a: 1, b: "last", tower: true, plead: true });
    expect(r.state.flags.elia_called).toBe(true);
    expect(r.state.ending?.family).toBe("elia_saved");
    clean(r.scenes, r.state);
  });
  it("나쁜 길만 고르면 「새로운 마수」, 쓰러지면 「세 개의 심장」", async () => {
    const evil = await play("ko", 13, { kill: () => true, a: 2, b: "evil", tower: false });
    expect(evil.state.alignment).toBeLessThanOrEqual(-30);
    const down = await play("ko", 13, { kill: () => false, a: 0, b: "first", fight: (e) => (e === "devil" ? "lose" : "win") });
    expect(down.state.ending?.family).toBe("devil_freed");
    clean(down.scenes, down.state);
  });
  it("싸움마다 달아나도 끝까지 간다", async () => {
    for (const seed of [1, 2, 3, 4]) {
      const r = await play(seed % 2 ? "ko" : "ja", seed, { kill: () => false, a: seed % 3, b: "first", tower: seed % 2 === 0, fight: (e) => (e === "plague_wolf" ? "win" : "flee") });
      expect(r.state.ended).toBe(true);
      clean(r.scenes, r.state);
    }
  });
  it("심장을 벨 때마다 선금을 받고, 칼을 거두면 선한 쪽으로 기운다", async () => {
    const kill = await play("ko", 21, { kill: (id) => id === "nahal", a: 0, b: "first" });
    const spare = await play("ko", 21, { kill: () => false, a: 0, b: "first" });
    expect(spare.state.alignment).toBeGreaterThan(kill.state.alignment);
  });
});

describe("결말의 규칙", () => {
  const base = async () => (await startGame("karel", "ko", 1, storyWriter)).state;
  it("decideFamily", async () => {
    const s = await base();
    expect(decideFamily(s, "down")).toBe("devil_freed");
    expect(decideFamily(s, "boss_flee")).toBe("walk_away");
    expect(decideFamily(s, "boss_win")).toBe("seal_kept");
    s.flags.slain_orn = true;
    expect(decideFamily(s, "boss_win")).toBe("devil_slain");
    s.flags.elia_called = true;
    expect(decideFamily(s, "boss_win")).toBe("elia_saved");
    s.alignment = -60;
    expect(decideFamily(s, "boss_win")).toBe("new_beast");
  });
});

describe("길에서 쓰러졌을 때", () => {
  it("짐승을 살려 둔 채 4단계에서 쓰러지면, 다른 사냥꾼들이 뒤를 잇는 결말이 나온다 (짐승이 모두 죽었다는 글이 아니다)", async () => {
    const r = await play("ko", 7, { kill: () => false, a: 1, b: "last", fight: (e) => (e === "orn" ? "lose" : "win") });
    expect(r.state.ending?.family).toBe("devil_freed");
    expect(r.state.ending?.text).toContain("길 위에서 쓰러졌다");
    expect(r.state.ending?.text).not.toContain("눈을 지킬 것이 없었고");
  });
});
