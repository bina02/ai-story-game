import { describe, expect, it } from "vitest";
import { chapterOf, endingBgm, storyBgm } from "../src/sound";

const st = (time: number, hp = 80, mental = 80, stage: "intro" | "rising" | "crisis" | "climax" = "intro") => ({
  time,
  stats: { hp, mental, money: 10 },
  stage,
});

describe("BGM の選び方", () => {
  it("時間帯から章が決まる", () => {
    expect([0, 1, 2, 3, 4, 5, 6].map((time) => chapterOf({ time }))).toEqual([1, 2, 2, 3, 4, 4, 5]);
  });
  it("普段は章の曲", () => {
    expect(storyBgm(st(0))).toBe("ch1");
    expect(storyBgm(st(3, 80, 80, "rising"))).toBe("ch3");
  });
  it("危ないときは緊迫曲、ただし即位式の章はそのまま", () => {
    expect(storyBgm(st(1, 30))).toBe("tense");
    expect(storyBgm(st(2, 80, 20))).toBe("tense");
    expect(storyBgm(st(4, 80, 80, "crisis"))).toBe("tense");
    expect(storyBgm(st(6, 10, 10, "climax"))).toBe("ch5");
  });
  it("エンディングの曲", () => {
    expect(endingBgm("happy")).toBe("good");
    expect(endingBgm("twist")).toBe("good");
    expect(endingBgm("open")).toBe("good");
    expect(endingBgm("tragic")).toBe("bad");
    expect(endingBgm("bad")).toBe("bad");
  });
});
