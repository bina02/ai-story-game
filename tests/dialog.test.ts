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

import { findLeaks } from "../shared/validate";
import { createInitialState as _cis } from "../shared/game";
describe("まだ明かしてはいけない秘密", () => {
  const brief = (over: Record<string, unknown> = {}) => ({ premise: "", goal: "", beats: [], extra: [], eventId: "bv_escort", ...over }) as never;
  it("リアンには、ミラが打ち明けるまで王が生きていると言わない", () => {
    const s = _cis("rian", "ja", 1);
    s.tier = 2;
    expect(findLeaks(s, brief(), ["ミラ「陛下は生きておられます」"])).toEqual(["陛下は生きて"]);
    s.flags.mira_tells_truth = true;
    expect(findLeaks(s, brief(), ["ミラ「陛下は生きておられます」"])).toEqual([]);
  });
  it("コードが beats で渡した台詞なら言ってよい。extra の「明かさない」指示は許可にならない", () => {
    const s = _cis("rian", "ko", 1);
    s.tier = 4;
    expect(findLeaks(s, brief({ beats: ["\"폐하는 살아 계세요. 북탑 지하에.\""] }), ["미라: \"폐하는 살아 계세요.\""])).toEqual([]);
    expect(findLeaks(s, brief({ eventId: "mo_confession", extra: ["미라는 왕이 살아 있다는 것을 아직 리안에게 밝히지 않았다. 이 장면에서도 밝히지 않는다"] }), ["왕이 살아 있다"])).toEqual(["왕이 살아"]);
  });
  it("リアンの出生は、記録か告解の事件までは誰も口にしない", () => {
    const s = _cis("mira", "ko", 1);
    s.tier = 3;
    expect(findLeaks(s, brief(), ["리안은 왕의 아들이다"])).toEqual(["왕의 아들"]);
    expect(findLeaks(s, brief({ eventId: "mo_records" }), ["리안은 왕의 아들이다"])).toEqual([]);
    s.flags.heir_copy = true;
    expect(findLeaks(s, brief(), ["리안은 왕의 아들이다"])).toEqual([]);
  });
});
