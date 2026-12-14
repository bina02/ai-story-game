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
