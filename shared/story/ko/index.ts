import type { StoryPack } from "../types";
import { COMMON } from "./common";
import { EVENTS } from "./events";

export const KO: StoryPack = { events: EVENTS, ...COMMON };
