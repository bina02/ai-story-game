import { describe, expect, it } from "vitest";
import { hideName } from "../shared/demo";

describe("初めて会う人物は名前から出さない", () => {
  it("前置きの文から名前を外す (助詞も直す)", () => {
    expect(hideName("宿の女将エルナが、避難民の一家を頼む。", "エルナ", "ja")).toBe("宿の女将が、避難民の一家を頼む。");
    expect(hideName("여관 안주인 엘나가 피난민 가족을 부탁한다.", "엘나", "ko")).toBe("여관 안주인이 피난민 가족을 부탁한다.");
    expect(hideName("정보상 그렌이 다가온다.", "그렌", "ko")).toBe("정보상이 다가온다.");
    expect(hideName("노사제 안셀름은 말했다.", "안셀름", "ko")).toBe("노사제는 말했다.");
  });
});
