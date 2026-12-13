import { describe, expect, it } from "vitest";
import { paginate, splitSentences } from "../src/dialog";

describe("会話ウィンドウのページ分け", () => {
  it("文の終わりと閉じかっこで区切る", () => {
    expect(splitSentences("雨が降る。エルナ「行くよ！」と言った。")).toEqual(["雨が降る。", "エルナ「行くよ！」", "と言った。"]);
    expect(splitSentences("비가 온다. 엘나가 \"가자!\" 했다.")).toEqual(["비가 온다.", "엘나가 \"가자!\"", "했다."]);
  });
  it("収まる分だけ詰め、はみ出す1文は読点で切る", () => {
    const fits = (t: string) => [...t].length <= 20;
    const pages = paginate("一二三四五。六七八九十。あいうえおかきくけこさしすせそ、たちつてとなにぬねの。", "", fits);
    for (const p of pages) expect([...p].length).toBeLessThanOrEqual(20);
    expect(pages.join("")).toBe("一二三四五。六七八九十。あいうえおかきくけこさしすせそ、たちつてとなにぬねの。");
    expect(pages[0]).toBe("一二三四五。六七八九十。");
    expect(pages[1]).toBe("あいうえおかきくけこさしすせそ、");
  });
});
