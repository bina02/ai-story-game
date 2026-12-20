// 장면과 엔딩의 글은 모두 미리 써 둔 것에서 고른다 (shared/story). AI 는 부르지 않는다.
// 이야기는 둘이고 규칙·글이 따로 있다: 세 짐승의 봉인 (shared/, 상태 v3) 과 몰락한 왕국 (kingdom/shared/, 상태 v2).
import { act, ActionError, startGame } from "../../shared/game";
import { isPlayable } from "../../shared/data/world";
import { storyWriter } from "../../shared/story/port";
import { act as kAct, ActionError as KActionError, startGame as kStartGame } from "../../kingdom/shared/game";
import { isPlayable as kIsPlayable } from "../../kingdom/shared/data/world";
import { storyWriter as kStoryWriter } from "../../kingdom/shared/story/port";
import type { Lang } from "../../shared/i18n";

export { storyWriter };

/** 서버가 돌려주는 것. 이야기마다 상태의 속은 다르지만 서명과 응답은 같은 꼴로 다룬다 */
export type Played = { state: { v: number; lang: Lang; ended: boolean }; view: unknown };

export type Story = {
  id: "seals" | "kingdom";
  version: number;
  isPlayable: (id: unknown) => boolean;
  start: (characterId: string, lang: Lang, seed: number) => Promise<Played>;
  act: (state: unknown, action: unknown) => Promise<Played>;
  isActionError: (e: unknown) => boolean;
};

const seals: Story = {
  id: "seals",
  version: 3,
  isPlayable,
  start: (c, lang, seed) => startGame(c as Parameters<typeof startGame>[0], lang, seed, storyWriter),
  act: (s, a) => act(s as Parameters<typeof act>[0], a as Parameters<typeof act>[1], storyWriter),
  isActionError: (e) => e instanceof ActionError,
};

const kingdom: Story = {
  id: "kingdom",
  version: 2,
  isPlayable: kIsPlayable,
  start: (c, lang, seed) => kStartGame(c as Parameters<typeof kStartGame>[0], lang, seed, kStoryWriter),
  act: (s, a) => kAct(s as Parameters<typeof kAct>[0], a as Parameters<typeof kAct>[1], kStoryWriter),
  isActionError: (e) => e instanceof KActionError,
};

const STORIES = [seals, kingdom];

/** 새 게임: 이름으로 고른다. 이름이 없으면 (예전 화면) 세 짐승의 봉인 */
export function storyById(id: unknown): Story | null {
  if (id === undefined || id === null) return seals;
  return STORIES.find((s) => s.id === id) ?? null;
}

/** 이어하기: 상태의 형식 번호로 고른다 */
export function storyOfState(state: { v?: unknown } | null | undefined): Story | null {
  return STORIES.find((s) => s.version === state?.v) ?? null;
}
