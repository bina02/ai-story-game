import type { StoryPack } from "../types";
import { TIER1 } from "./tier1";
import { TIER2 } from "./tier2";
import { TIER3 } from "./tier3";
import { TIER4 } from "./tier4";
import { TIER5 } from "./tier5";

export const KO: StoryPack = {
  events: { ...TIER1, ...TIER2, ...TIER3, ...TIER4, ...TIER5 },
  simple: {},
  quietSigns: [],
  arrive: {},
  opening: {
    rian: { intro: "", choices: ["a", "b", "c"], result: ["", "", ""], escaped: "" },
    mira: { intro: "", choices: ["a", "b", "c"], result: ["", "", ""], escaped: "" },
  },
  meeting: { intro: "", after: "", memo: "" },
  midboss: {},
  blackhandDown: "",
  camp: { night: "", leave: "", confess: "" },
  prefer: { rian: { trust: [], normal: [], cold: [] }, mira: { trust: [], normal: [], cold: [] } },
  noPrefer: { rian: [], mira: [] },
  hiddenHint: [],
  combat: { win: [], flee: [], lose: [], revived: "" },
  betrayEnd: { win: "", flee: "" },
  merchant: [],
  interlude: "",
  finale: {},
  reunion: {},
  endings: {} as StoryPack["endings"],
  coda: {},
  bonds: {},
  pickaxe: "",
};
