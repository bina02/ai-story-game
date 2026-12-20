import { describe, expect, it } from "vitest";
import { createInitialState } from "../../kingdom/shared/game";
import { checkLines, MEMORY_MAX, memoriesOf, remember, spreadRumors } from "../../kingdom/shared/memory";
import { speechViolation } from "../../kingdom/shared/data/speech";
import type { SceneBrief, TurnProposal } from "../../kingdom/shared/proposal";

const brief = (npcs: string[], extra: Partial<SceneBrief> = {}) =>
  ({ premise: "", goal: "", beats: [], extra: [], npcs: npcs.map((id) => ({ id })), ...extra }) as unknown as SceneBrief;
const prop = (lines: TurnProposal["lines"]) => ({ scene: "", lines, mentions: [], state_changes: [], choices: [], summary_update: null }) as TurnProposal;

describe("記憶カード", () => {
  it("記憶はコードが番号つきで書き、上限を超えると古いものから忘れる", () => {
    const s = createInitialState("rian", "ko", 1);
    for (let i = 0; i < MEMORY_MAX + 2; i++) remember(s, "elna", `일 ${i}`);
    const m = memoriesOf(s, "elna");
    expect(m).toHaveLength(MEMORY_MAX);
    expect(m[0].text).toBe("일 2");
    expect(m.at(-1)!.id).toBe(`m${MEMORY_MAX + 2}`);
  });
  it("噂は、その事件を知らない人物にだけ届く", () => {
    const s = createInitialState("rian", "ko", 1);
    remember(s, "elna", "리안와 「엘나의 부탁」: 성공");
    remember(s, "gren", "리안와 「정보상 그렌」: 협력");
    spreadRumors(s, "border_village", "엘나의 부탁", "피난민은 국경을 넘었다");
    expect(memoriesOf(s, "elna")).toHaveLength(1);
    expect(memoriesOf(s, "gren").at(-1)!.text).toContain("소문");
  });
  it("日記帳にない記憶の番号・この場面にいない話し手・知らないはずの名前は不合格", () => {
    const s = createInitialState("rian", "ko", 1);
    remember(s, "elna", "리안와 「엘나의 부탁」: 성공");
    expect(checkLines(s, brief(["elna"]), prop([{ speaker: "elna", text: "그때 고마웠어", memory_refs: ["m1"] }]))).toEqual([]);
    expect(checkLines(s, brief(["elna"]), prop([{ speaker: "elna", text: "그때 고마웠어", memory_refs: ["m9"] }]))).toHaveLength(1);
    expect(checkLines(s, brief(["elna"]), prop([{ speaker: "gren", text: "돈은 받아야겠거든", memory_refs: [] }]))).toHaveLength(1);
    expect(checkLines(s, brief(["elna"]), prop([{ speaker: "elna", text: "피오나가 그러던데 배가 뜬대", memory_refs: [] }]))).toHaveLength(1);
    // 場面の条件に出てくる名前ならよい
    expect(checkLines(s, brief(["elna"], { beats: ["피오나의 배"] }), prop([{ speaker: "elna", text: "피오나가 그러던데 배가 뜬대", memory_refs: [] }]))).toEqual([]);
  });
  it("話し方: 반말の人物が丁寧に終わる・존댓말の人物がくだける・常体の人物が「です」で終わると不合格", () => {
    expect(speechViolation("elna", "ko", "여기서 쉬어요.")).toBe(true);
    expect(speechViolation("elna", "ko", "여기서 쉬어.")).toBe(false);
    expect(speechViolation("mira", "ko", "제가 할게.")).toBe(true);
    expect(speechViolation("mira", "ko", "제가 할게요.")).toBe(false);
    expect(speechViolation("zaid", "ko", "현명한 판단을 기대하겠지요.")).toBe(false);
    expect(speechViolation("gren", "ja", "教えますよ")).toBe(false);
    expect(speechViolation("gren", "ja", "教えます")).toBe(true);
    expect(speechViolation("rian", "ja", "俺がやる")).toBe(false);
  });
});

describe("遊ぶと記憶がたまる", () => {
  it("事件の人物・相棒が記憶を持ち、AI への条件に日記帳が載る", async () => {
    const { demoEnding, demoTurn } = await import("../../kingdom/shared/story").then((m) => ({ demoEnding: m.scriptEnding, demoTurn: m.scriptTurn }));
    const { act, startGame } = await import("../../kingdom/shared/game");
    const briefs: SceneBrief[] = [];
    const ai = { demo: true, model: null, turn: async (s: any, b: SceneBrief) => (briefs.push(structuredClone(b)), demoTurn(s, b)), ending: async (s: any, b: any) => demoEnding(s, b) };
    let { state } = await startGame("rian", "ko", 3, ai as any);
    for (let i = 0; i < 400 && !state.ended && state.tier < 4; i++) {
      const a = state.phase === "combat" ? (state.combat!.result ? { type: "continue" } : { type: "combat", move: "attack" }) : state.phase === "shop" ? { type: "leave_shop" } : state.choices.length ? { type: "choose", choiceId: state.choices[0].id } : { type: "continue" };
      state = (await act(state, a as any, ai as any)).state;
      state.hp = Math.max(state.hp, 80);
      state.mind = Math.max(state.mind, 60);
    }
    expect(memoriesOf(state, "mira").length).toBeGreaterThan(0);
    expect(Object.keys(state.memories ?? {}).length).toBeGreaterThan(1);
    expect(briefs.some((b) => b.npcs.some((n) => n.memory?.length) || b.cast?.some((c) => c.memory?.length))).toBe(true);
  });
});
