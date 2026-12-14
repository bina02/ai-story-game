import type { StoryPack } from "../types";

export const KO: StoryPack = {
  events: {},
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
