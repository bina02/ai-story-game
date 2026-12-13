import { describe, expect, it } from "vitest";
import { advanceTurn, applyChanges, createInitialState, validateProposal } from "../shared/engine";
import type { StateChange, TurnProposal } from "../shared/proposal";

const base = { key: null, amount: null, value: null, name: null, desc: null };
const scene = "雨が石畳を叩いている。".repeat(10);

function proposal(over: Partial<TurnProposal> = {}): TurnProposal {
  return {
    scene,
    mentions: [{ id: "baren", acting: true }],
    state_changes: [],
    choices: [
      { text: "名乗り出る", tag: "bold", action: "talk", target: "baren" },
      { text: "隠れる", tag: "careful", action: "move", target: "none" },
      { text: "手を組む", tag: "social", action: "talk", target: "mira" },
    ],
    ending_signal: "none",
    ending_reason: "",
    summary_update: null,
    ...over,
  };
}

describe("初期状態", () => {
  it("リアンを選ぶとミラは NPC になり、指輪はミラが持つ", () => {
    const s = createInitialState("fallen_kingdom", "rian");
    expect(s.npcs.mira).toBeDefined();
    expect(s.npcs.rian).toBeUndefined();
    expect(s.items.royal_ring.owner).toBe("mira");
    expect(s.items.rian_sword.owner).toBe("player");
    expect(s.knows).toEqual([]);
  });
  it("ミラは王の秘密を知って始まる", () => {
    const s = createInitialState("fallen_kingdom", "mira");
    expect(s.items.royal_ring.owner).toBe("player");
    expect(s.knows.length).toBe(2);
  });
});

describe("検証", () => {
  const s = createInitialState("fallen_kingdom", "rian");

  it("正しい提案は通る", () => {
    expect(validateProposal(s, proposal()).fatal).toEqual([]);
  });
  it("選択肢が3つでなければ再生成", () => {
    const p = proposal();
    p.choices = p.choices.slice(0, 2);
    expect(validateProposal(s, p).fatal.length).toBeGreaterThan(0);
  });
  it("タグが1種類だけなら再生成", () => {
    const p = proposal();
    p.choices = p.choices.map((c) => ({ ...c, tag: "bold" as const }));
    expect(validateProposal(s, p).fatal.length).toBeGreaterThan(0);
  });
  it("禁止語 (魔法) があれば再生成", () => {
    expect(validateProposal(s, proposal({ scene: scene + "魔法の光が走った。" })).fatal.join()).toContain("魔法");
  });
  it("未登録の人物が出れば再生成、同じ応答で登録すれば通る", () => {
    const p = proposal({ mentions: [{ id: "innkeeper", acting: true }] });
    expect(validateProposal(s, p).fatal.length).toBe(1);
    p.state_changes = [{ ...base, op: "register_npc", target: "innkeeper", name: "宿屋の主人", desc: "噂好き", reason: "登場" }];
    expect(validateProposal(s, p).fatal).toEqual([]);
  });
  it("死んだ人物が行動したら再生成", () => {
    const dead = structuredClone(s);
    dead.npcs.baren.alive = false;
    expect(validateProposal(dead, proposal()).fatal.join()).toContain("死亡");
  });
  it("数値変化は ±30 に切り詰め、reason がなければ捨てる", () => {
    const changes: StateChange[] = [
      { ...base, op: "stat", target: "player", key: "hp", amount: -80, reason: "槍で突かれた" },
      { ...base, op: "stat", target: "player", key: "money", amount: 10, reason: "" },
    ];
    const v = validateProposal(s, proposal({ state_changes: changes }));
    expect(v.accepted).toHaveLength(1);
    expect(v.accepted[0].amount).toBe(-30);
    expect(v.dropped).toHaveLength(1);
  });
  it("1ターンの登録は2つまで、正史の id は上書きできない", () => {
    const reg = (id: string): StateChange => ({ ...base, op: "register_npc", target: id, name: "誰か", reason: "登場" });
    const v = validateProposal(s, proposal({ state_changes: [reg("baren"), reg("a_one"), reg("a_two"), reg("a_three")] }));
    expect(v.accepted.map((c) => c.target)).toEqual(["a_one", "a_two"]);
    expect(v.dropped).toHaveLength(2);
  });
  it("許可されていない op や存在しない場所への移動は捨てる", () => {
    const v = validateProposal(
      s,
      proposal({ state_changes: [{ ...base, op: "move", target: "player", value: "moon", reason: "飛んだ" }] }),
    );
    expect(v.accepted).toHaveLength(0);
  });
});

describe("反映とエンディング", () => {
  it("変化は理由つきで表示され、体力は 0〜100 に収まる", () => {
    const s = createInitialState("fallen_kingdom", "rian");
    const r = applyChanges(s, [{ ...base, op: "stat", target: "player", key: "hp", amount: 30, reason: "休んだ" }]);
    expect(r.state.stats.hp).toBe(100);
    expect(r.changes).toHaveLength(0); // 変化なしなら表示しない
    const r2 = applyChanges(s, [{ ...base, op: "stat", target: "player", key: "hp", amount: -10, reason: "槍に掠った" }]);
    expect(r2.changes[0]).toMatchObject({ label: "体力 -10", reason: "槍に掠った", tone: "down" });
  });
  it("体力が 0 になれば即エンディング", () => {
    const s = createInitialState("fallen_kingdom", "rian");
    s.stats.hp = 0;
    const { ending, state } = advanceTurn(s, proposal(), "突撃", []);
    expect(ending.kind).toBe("now");
    expect(state.ended).toBe(true);
    expect(state.choices).toHaveLength(0);
  });
  it("12ターン前の now は無視し、それ以降は最後の決断になる", () => {
    const s = createInitialState("fallen_kingdom", "rian");
    s.turn = 5;
    expect(advanceTurn(s, proposal({ ending_signal: "now" }), "x", []).ending.kind).toBe("continue");
    s.turn = 14;
    const r = advanceTurn(s, proposal({ ending_signal: "now" }), "x", []);
    expect(r.ending.kind).toBe("final_choice");
    expect(r.state.endAfterChoice).toBe(true);
    expect(r.state.choices).toHaveLength(3);
  });
  it("三日目の正午になれば最後の決断", () => {
    const s = createInitialState("fallen_kingdom", "rian");
    s.time = 6;
    expect(advanceTurn(s, proposal(), "x", []).ending.kind).toBe("final_choice");
  });
  it("approaching 承認から3ターンで次が最後の場面になる", () => {
    let s = createInitialState("fallen_kingdom", "rian");
    s.turn = 12;
    s = advanceTurn(s, proposal({ ending_signal: "approaching" }), "x", []).state;
    expect(s.approachingSince).toBe(12);
    expect(s.stage).toBe("climax");
    for (let i = 0; i < 3; i++) s = advanceTurn(s, proposal(), "x", []).state;
    expect(s.finalTurn).toBe(16);
    expect(s.turn).toBe(16);
    const r = advanceTurn(s, proposal(), "x", []);
    expect(r.ending.kind).toBe("final_choice");
  });
  it("フラグを変えた選択は決定的な選択として記録される", () => {
    const s = createInitialState("fallen_kingdom", "rian");
    const r = applyChanges(s, [{ ...base, op: "flag", target: "player", key: "treaty_exposed", value: "true", reason: "密約書を見つけた" }]);
    const n = advanceTurn(r.state, proposal(), "封書を奪う", r.newFlags).state;
    expect(n.keyChoices).toEqual([{ turn: 1, text: "封書を奪う", flags: ["treaty_exposed"] }]);
  });
});

describe("言語 (韓国語)", () => {
  it("韓国語で始めると正史と表示が韓国語になる", () => {
    const s = createInitialState("fallen_kingdom", "mira", "ko");
    expect(s.lang).toBe("ko");
    expect(s.npcs.rian.name).toBe("리안");
    expect(s.knows[0]).toContain("북탑");
    const r = applyChanges(s, [{ ...base, op: "stat", target: "player", key: "hp", amount: -10, reason: "넘어졌다" }]);
    expect(r.changes[0].label).toBe("체력 -10");
  });
  it("韓国語の禁止語 (마법) で再生成", () => {
    const s = createInitialState("fallen_kingdom", "rian", "ko");
    const p = proposal({ scene: "빗줄기가 돌바닥을 때리고 있다. ".repeat(6) + "마법의 빛이 번쩍였다." });
    expect(validateProposal(s, p).fatal.join()).toContain("마법");
  });
  it("日本語と韓国語の正史は id が同じ", async () => {
    const { WORLDS } = await import("../shared/world");
    const ids = (l: "ja" | "ko") => {
      const w = WORLDS.fallen_kingdom[l];
      return [w.characters, w.places, w.items, w.endingHooks].map((xs) => xs.map((x) => x.id).join(","));
    };
    expect(ids("ko")).toEqual(ids("ja"));
  });
});
