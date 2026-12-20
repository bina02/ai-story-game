// 두 이야기를 모두 고를 수 있는지: 새 게임은 이름으로, 이어하기는 상태의 형식 번호로 가린다.
import { describe, expect, it } from "vitest";
import { storyById, storyOfState } from "../functions/_lib/game";

describe("이야기 고르기", () => {
  it("이름으로 이야기를 고른다 (이름이 없으면 세 짐승의 봉인)", () => {
    expect(storyById("kingdom")?.id).toBe("kingdom");
    expect(storyById("seals")?.id).toBe("seals");
    expect(storyById(undefined)?.id).toBe("seals");
    expect(storyById("nope")).toBeNull();
  });

  it("주인공은 자기 이야기에서만 고를 수 있다", () => {
    expect(storyById("kingdom")!.isPlayable("rian")).toBe(true);
    expect(storyById("kingdom")!.isPlayable("mira")).toBe(true);
    expect(storyById("kingdom")!.isPlayable("karel")).toBe(false);
    expect(storyById("seals")!.isPlayable("karel")).toBe(true);
    expect(storyById("seals")!.isPlayable("rian")).toBe(false);
  });

  for (const [id, hero] of [["kingdom", "rian"], ["kingdom", "mira"], ["seals", "karel"]] as const)
    it(`${id}/${hero}: 시작한 상태는 같은 이야기로 이어진다`, async () => {
      const story = storyById(id)!;
      const first = await story.start(hero, "ko", 7);
      expect(first.state.v).toBe(story.version);
      expect(storyOfState(first.state)?.id).toBe(id);
      const next = await storyOfState(first.state)!.act(first.state, { type: "continue" }).catch((e) => {
        // 첫 장면에 선택지가 있으면 「다음」은 받지 않는다. 그 이야기의 규칙이 거절한 것이면 된다
        expect(story.isActionError(e)).toBe(true);
        return first;
      });
      expect(next.state.v).toBe(story.version);
    });

  it("모르는 형식의 상태는 받지 않는다", () => {
    expect(storyOfState({ v: 1 })).toBeNull();
    expect(storyOfState(null)).toBeNull();
  });
});
