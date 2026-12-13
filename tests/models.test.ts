import { describe, expect, it } from "vitest";
import { sceneModel } from "../functions/_lib/env";
import { SCENE_MODELS, yenPerPlay } from "../shared/models";

describe("場面モデルの選択", () => {
  it("一覧にあるモデルはそのまま使う", () => {
    expect(sceneModel({}, "claude-sonnet-5-5")).toBe("claude-sonnet-5-5");
    expect(sceneModel({}, "claude-opus-5-5")).toBe("claude-opus-5-5");
  });
  it("一覧にないモデルや未指定は既定 (Haiku) にする", () => {
    expect(sceneModel({}, "claude-fable-5-2")).toBe("claude-haiku-5-5");
    expect(sceneModel({}, undefined)).toBe("claude-haiku-5-5");
    expect(sceneModel({ SCENE_MODEL: "claude-sonnet-5-5" }, "evil")).toBe("claude-sonnet-5-5");
  });
  it("1プレイの目安は Haiku が一番安い", () => {
    const [h, s, o] = SCENE_MODELS.map(yenPerPlay);
    expect(h).toBeLessThan(s);
    expect(s).toBeLessThan(o);
  });
});
