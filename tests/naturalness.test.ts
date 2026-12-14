import { describe, expect, it } from "vitest";
import { createInitialState } from "../shared/game";
import { findMarkAsScar } from "../shared/validate";
import type { SceneBrief } from "../shared/proposal";

const brief = (beats: string[] = []) => ({ premise: "", goal: "", beats, extra: [] }) as unknown as SceneBrief;

describe("リアンの痣を傷と書かない", () => {
  const s = createInitialState("rian", "ko", 1);
  it("흉터と書いたら見つける", () => {
    expect(findMarkAsScar(s, brief(), ["리안의 왼손에 흉터가 있었다."])).toBe(true);
    expect(findMarkAsScar(s, brief(), ["손바닥의 상처가 욱신거렸다."])).toBe(true);
  });
  it("반점なら通す", () => {
    expect(findMarkAsScar(s, brief(), ["왼 손바닥의 반점이 욱신거렸다."])).toBe(false);
  });
  it("コードが「흉터」と渡した場面 (手配書) は通す", () => {
    expect(findMarkAsScar(s, brief(['전단 속 사내 그림 아래에 "왼손에 흉터"라고 적혀 있다.']), ["전단에는 왼손에 흉터라고 적혀 있었다."])).toBe(false);
  });
});

describe("AI の id の書き間違いを直す", () => {
  it("companion・npc_・名前は正しい id に、名前のない端役は none に", async () => {
    const { resolveId } = await import("../shared/memory");
    const { startGame } = await import("../shared/game");
    const { demoEnding, demoTurn } = await import("../shared/demo");
    const { state } = await startGame("rian", "ko", 1, { demo: true, model: null, turn: async (s, b) => demoTurn(s, b), ending: async (s, b) => demoEnding(s, b) });
    const known = new Set(["player", "mira", "ada"]);
    expect(resolveId(state, "companion", known)).toBe("mira");
    expect(resolveId(state, "npc_ada", known)).toBe("ada");
    expect(resolveId(state, "미라", known)).toBe("mira");
    expect(resolveId(state, "guard_captain", known)).toBe("none");
  });
});

describe("말투 검사가 자연스러운 대사를 막지 않는다", () => {
  it("「아니다」「~니까」는 반말, 「이만큼이나」 같은 말끝 생략은 존댓말 인물도 괜찮다", async () => {
    const { speechViolation } = await import("../shared/data/speech");
    expect(speechViolation("rian", "ko", "지금 그걸 물을 때가 아니다.")).toBe(false);
    expect(speechViolation("rian", "ko", "곧 해가 지니까")).toBe(false);
    expect(speechViolation("rian", "ko", "제가 하겠습니다")).toBe(true);
    expect(speechViolation("mira", "ko", "흑마석이 벌써 이만큼이나.")).toBe(false);
    expect(speechViolation("lize", "ko", "성문 위에 재가 내리면 문을 닫으라고.")).toBe(false);
    expect(speechViolation("mira", "ko", "빨리 가자")).toBe(true);
  });
});

describe("처음 만나는 인물의 이름", () => {
  it("이름을 대기 전에 지문에서 이름을 쓰면 다시 쓰게 한다", async () => {
    const { findNamedBeforeIntro } = await import("../shared/validate");
    const { createInitialState } = await import("../shared/game");
    const s = createInitialState("rian", "ko", 1);
    const b = { npcs: [], cast: [{ id: "ada", name: "아다", story: "", firstMeet: true }], cameo: null } as unknown as SceneBrief;
    expect(findNamedBeforeIntro(s, b, "노파가 고개를 들었다. 아다는 명부를 덮었다.")).toEqual(["아다"]);
    expect(findNamedBeforeIntro(s, b, "노파가 고개를 들었다. \"나는 아다라네.\" 아다는 명부를 덮었다.")).toEqual([]);
    expect(findNamedBeforeIntro(s, b, "당신은 서가를 찾아다녔다.")).toEqual([]);
  });
});

describe("다음 장면의 정해진 선택지를 앞질러 내지 않는다", () => {
  it("거의 같은 문장의 선택지는 다시 쓰게 하고, 다른 행동은 통과시킨다", async () => {
    const { findPreempted } = await import("../shared/validate");
    const b = { upcomingFixed: ["남자를 몰아세운다", "남자의 장갑을 몰래 살핀다", "뱃사공인 척 말을 건다"] } as unknown as SceneBrief;
    expect(findPreempted(b, ["뱃사공인 척 말을 건넨다", "잔교 기둥 뒤에서 지켜본다", "강물에 비친 그림자를 본다"])).toEqual(["뱃사공인 척 말을 건넨다"]);
    expect(findPreempted(b, ["남자에게 길을 묻는다", "잔교 기둥 뒤에서 지켜본다", "수면을 살핀다"])).toEqual([]);
    expect(findPreempted({} as unknown as SceneBrief, ["뱃사공인 척 말을 건다"])).toEqual([]);
  });
});
