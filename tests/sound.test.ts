import { describe, expect, it } from "vitest";
import { chapterOf, endingBgm, storyBgm } from "../src/sound";

const st = (day: number, hp = 80, mind = 80, phase: "story" | "combat" | "shop" = "story") => ({ day, hp, mind, phase });

describe("BGM の選び方", () => {
  it("日付から章が決まる", () => {
    expect([1, 2, 3, 4, 5, 6].map((day) => chapterOf({ day }))).toEqual([1, 2, 3, 4, 5, 5]);
  });
  it("普段は章の曲", () => {
    expect(storyBgm(st(1))).toBe("ch1");
    expect(storyBgm(st(3, 80, 80, "shop"))).toBe("ch3");
  });
  it("戦闘中や危ないときは緊迫曲、ただし即位式の章は戦闘以外そのまま", () => {
    expect(storyBgm(st(2, 80, 80, "combat"))).toBe("tense");
    expect(storyBgm(st(2, 30))).toBe("tense");
    expect(storyBgm(st(3, 80, 20))).toBe("tense");
    expect(storyBgm(st(6, 10, 10))).toBe("ch5");
    expect(storyBgm(st(6, 80, 80, "combat"))).toBe("tense");
  });
  it("エンディングの曲", () => {
    expect(endingBgm("happy")).toBe("good");
    expect(endingBgm("twist")).toBe("good");
    expect(endingBgm("open")).toBe("good");
    expect(endingBgm("tragic")).toBe("bad");
    expect(endingBgm("dark")).toBe("bad");
  });
});
