// 고를 수 있는 이야기 목록. 이야기마다 규칙·글·화면이 따로 있고 (shared/ 와 kingdom/shared/),
// 타이틀·설정·도감 같은 바깥 화면만 같이 쓴다. 세이브와 도감도 이야기마다 따로 남는다.
import type { ComponentType } from "react";
import type { Lang } from "../shared/i18n";
import type { Action, ServerResponse } from "../shared/types";
import { ENDING_FAMILIES, ETERNAL_DAWN_TITLE } from "../shared/data/endings";
import { character, PLAYABLE, PREMISE } from "../shared/data/world";
import { BASE } from "../shared/rules";
import { GameScreen } from "./game";
import { UI, type UIText } from "./i18n";
import { ENDING_FAMILIES as K_FAMILIES, ETERNAL_DAWN_TITLE as K_HONOR_TITLE } from "../kingdom/shared/data/endings";
import { character as kCharacter, PLAYABLE as K_PLAYABLE, PREMISE as K_PREMISE } from "../kingdom/shared/data/world";
import { BASE as K_BASE } from "../kingdom/shared/rules";
import { GameScreen as KingdomGameScreen } from "./kingdom/game";
import { UI as K_UI } from "./kingdom/i18n";
import type { LogEntry } from "./storage";

export const STORY_IDS = ["seals", "kingdom"] as const;
export type StoryId = (typeof STORY_IDS)[number];

/** 바깥 화면이 쓰는 글. 이야기마다 있는 것만 다른 항목은 없어도 된다 */
export type ShellText = Omit<UIText, "startStory"> & { startStory?: string; coopOnly?: string };

export type GameProps = {
  t: ShellText;
  save: ServerResponse;
  log: LogEntry[];
  busy: boolean;
  error: string | null;
  textSpeed: number;
  onAction: (a: Action) => void;
  onTitle: () => void;
  onEnding: () => void;
};

type L = Record<Lang, string>;
type Family = { id: string; category: string; title: L; hidden?: boolean; coopOnly?: boolean };
type Stats = { atk: readonly [number, number] | number[]; def: number; crit: number };

export type StoryDef = {
  id: StoryId;
  /** 세이브 형식의 번호. 서버는 이 번호로 어느 이야기의 상태인지 가린다 */
  version: number;
  ui: Record<Lang, ShellText>;
  premise: L;
  heroes: { id: string; name: L; age: L; base: Stats }[];
  heroName: (id: string, lang: Lang) => string;
  families: Family[];
  /** 이 결말을 보면 칭호가 붙는다 */
  honorFamilies: string[];
  honorTitle: L;
  Game: ComponentType<GameProps>;
};

export const STORIES: Record<StoryId, StoryDef> = {
  seals: {
    id: "seals",
    version: 3,
    ui: UI,
    premise: PREMISE,
    heroes: PLAYABLE.map((id) => ({ id, name: character(id).name, age: character(id).age, base: BASE[id] })),
    heroName: (id, lang) => character(id).name[lang],
    families: ENDING_FAMILIES,
    honorFamilies: ["fourth_guardian", "true_slain"],
    honorTitle: ETERNAL_DAWN_TITLE,
    Game: GameScreen as unknown as ComponentType<GameProps>,
  },
  kingdom: {
    id: "kingdom",
    version: 2,
    ui: K_UI,
    premise: K_PREMISE,
    heroes: K_PLAYABLE.map((id) => ({ id, name: kCharacter(id).name, age: kCharacter(id).age, base: K_BASE[id] })),
    heroName: (id, lang) => kCharacter(id).name[lang],
    families: K_FAMILIES,
    honorFamilies: ["eternal_dawn", "azrem_slain"],
    honorTitle: K_HONOR_TITLE,
    // 몰락한 왕국의 상태는 형식이 조금 다르다 (동료 등). 화면 안에서는 자기 형식으로 읽는다
    Game: KingdomGameScreen as unknown as ComponentType<GameProps>,
  },
};

export const asStory = (x: unknown): StoryId => (STORY_IDS.includes(x as StoryId) ? (x as StoryId) : "seals");

const STORY_KEY = "asg.story";
export const initialStory = (): StoryId => asStory(localStorage.getItem(STORY_KEY));
export const rememberStory = (id: StoryId) => localStorage.setItem(STORY_KEY, id);
