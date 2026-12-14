import { expect, it } from "vitest";
import { josa } from "../shared/josa";
it("韓国語の助詞を語に合わせる", () => {
  expect(josa("재상의 추격대", "을")).toBe("재상의 추격대를");
  expect(josa("로우", "이")).toBe("로우가");
  expect(josa("잿빛 큰늑대", "과")).toBe("잿빛 큰늑대와");
  expect(josa("미라", "이")).toBe("미라가");
  expect(josa("검", "으로")).toBe("검으로");
  expect(josa("길", "으로")).toBe("길로");
  expect(josa("「상자를 건네준다」", "을")).toBe("「상자를 건네준다」를");
});
