// 게임의 흐름 (shared/game.ts) 에 꽂는, 미리 쓴 글의 창구.
import type { AiPort } from "../game";
import { scriptEnding, scriptTurn } from "./index";

export const storyWriter: AiPort = {
  demo: false,
  model: null,
  turn: async (s, b) => scriptTurn(s, b),
  ending: async (s, b) => scriptEnding(s, b),
};
