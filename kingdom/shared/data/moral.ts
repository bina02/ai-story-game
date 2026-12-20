// 決断 (選択 B) の善悪。AI がいたころは場面ごとの自由な選択肢が性向を動かしていた。
// 今は決断そのものが性向を動かす: 1 = 人のために身を削る、-1 = 人を踏みつける、0 = どちらでもない。
// 並びは選択 B の順 (隠しの選択肢は最後)。ここにない事件はすべて 0。
import type { Moral } from "../types";

export const B_MORAL: Record<string, number[]> = {
  // 1段階
  bv_escort: [1, 0, 0, 0],
  bv_informant: [1, 0, 0, 0],
  bv_pursuers: [-1, 1, 0],
  bv_pass: [0, 0, -1, 1],
  bv_fever: [1, -1, 1],
  bv_smuggle: [-1, 1, 0],
  ferry_seba: [-1, 0, 1],
  fort_bram: [-1, 1, 1],
  fort_poster: [0, -1, 0],
  // 2段階
  fo_wolves: [0, 0, 0, 1],
  fo_herbs: [1, -1, 0, 0],
  fo_spy: [-1, 1, 1],
  fo_courier: [1, 0, 0],
  fo_bear: [0, 0, 1],
  fen_grave: [-1, 0, 1],
  pass_lodge: [0, -1, 1],
  pass_hounds: [1, -1, 1],
  // 3段階
  mi_rescue: [-1, 1, 0, 0],
  mi_guide: [1, 0, 0, 0],
  mi_cavein: [1, -1, 1],
  mi_bandits: [1, -1, 1],
  mi_crystal: [0, -1, 0],
  sm_furnace: [0, -1, 1],
  mi_wages: [0, 1, 0, 1],
  st_chains: [1, -1, 1],
  st_pass: [-1, 1, 0],
  // 4段階
  mo_relic: [1, -1, 0],
  mo_bandits: [0, -1, 1],
  mo_confession: [1, 0, 0],
  mo_shrine: [1, -1, 1],
  ar_ledger: [-1, 1, 1],
  kh_oath: [-1, 1, 1],
  // 5段階
  rm_letters: [-1, 1, 0, 1],
  rm_steward: [0, 1, 0],
  rm_guards: [0, 1, 0],
  rm_vault: [0, -1, 1],
  rm_zaid: [-1, 0, 0],
  ce_grave: [-1, 1, 0],
  ce_roster: [0, -1, 1],
  cm_fiona: [0, 0, 1],
};

export function bMoral(evId: string, i: number): Moral {
  const v = B_MORAL[evId]?.[i] ?? 0;
  return v > 0 ? "good" : v < 0 ? "evil" : "neutral";
}
