// 日本語版の文章をひとつにまとめる。
import type { StoryPack } from "../types";
import { COMMON } from "./common";
import { TIER1 } from "./tier1";
import { TIER2 } from "./tier2";
import { TIER3 } from "./tier3";
import { TIER4 } from "./tier4";
import { TIER5 } from "./tier5";

export const JA: StoryPack = { events: { ...TIER1, ...TIER2, ...TIER3, ...TIER4, ...TIER5 }, ...COMMON };
