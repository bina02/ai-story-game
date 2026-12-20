// 세 짐승 (악마의 눈·손·심장을 가둔 수호자) 과, 그 선택이 마지막 싸움을 바꾸는 규칙.
// 짐승을 벨 때마다 악마가 조각을 되찾는다: 나할 = 눈 (명중), 오른 = 손 (공격력), 베스 = 심장 (한 번 되살아난다).

import type { CombatOpts } from "./combat";
import type { GameState, Reunion } from "./types";

export const BEASTS = ["nahal", "orn", "bes"] as const;
export type BeastId = (typeof BEASTS)[number];

/** 짐승의 심장 하나에 성녀가 건 선금 (단계의 금화 배율을 곱한다) */
export const BEAST_BOUNTY = 40;
/** 나할이 살아 있으면 악마는 눈이 멀었다: 명중 - */
export const BLIND_HIT = -15;
/** 오른이 살아 있으면 악마는 손을 못 쓴다: 공격력 × */
export const WEAK_ATK = 0.8;
/** 베스를 벴으면 악마는 심장을 되찾아, 쓰러져도 한 번 되살아난다 (체력의 이만큼) */
export const SECOND_LIFE = 0.35;
/** 징조를 이만큼 모았으면 목소리의 거짓을 꿰뚫어 본다 (악마의 방어 -2) */
export const OMENS_WEAKNESS = 4;

export const slain = (f: Record<string, boolean>, id: BeastId): boolean => !!f[`slain_${id}`];
export function slainCount(f: Record<string, boolean>): number {
  return BEASTS.filter((b) => slain(f, b)).length;
}

/** 사람들 앞에 내밀 수 있는 증거 (벽화 탁본·성녀의 밀서) */
export function evidenceCount(f: Record<string, boolean>): number {
  return (f.mural_rubbing ? 1 : 0) + (f.saint_letter ? 1 : 0);
}

/** 세 짐승을 모두 벴다면, 성녀의 몸이 쓰러진 뒤 악마가 온전히 풀려난다 (악의 길에서는 싸우지 않고 그 힘을 받는다) */
export function trueFormOpen(s: GameState): boolean {
  return slainCount(s.flags) === BEASTS.length && s.alignment > -60 && !s.flags.black_pact;
}

/** 짐승과의 싸움: 그 단계의 사건에서 한 일이 싸움을 바꾼다 */
export function beastOpts(s: GameState, id: string): CombatOpts {
  const f = s.flags;
  if (id === "nahal") return { foeSkip: f.jona_boat ? 1 : 0, hpAdd: f.hanna_pact ? -8 : 0 }; // 요나의 배로 먼저 다가간다, 한나의 석궁이 거든다
  if (id === "orn") return { foeSkip: f.bf_fire_stopped ? 1 : 0, hpAdd: f.bf_burned ? -12 : 0 }; // 불을 막은 사람 앞에서 사슴이 망설인다, 불에 덴 사슴은 약하다
  if (id === "bes") return { foeSkip: f.spared_nahal && f.spared_orn ? 1 : 0 }; // 두 짐승을 살려 둔 사람을 까마귀는 알아본다
  return {};
}

/** 성기사 대장 발터. 종탑에서는 열쇠가 있으면 뒷문으로 먼저 치고 들어간다 */
export function walterOpts(s: GameState, atTower: boolean, met: Reunion | null): CombatOpts {
  const f = s.flags;
  const o: CombatOpts = {};
  if (atTower && f.tower_key) Object.assign(o, { foeSkip: 1, hpMult: 0.75 });
  else if (atTower && f.irsa_trust) o.foeSkip = 1; // 이르사가 일러 준 옛 통로
  if (atTower && met?.id === "gillen") {
    if (met.kind === "helped") o.hpAdd = -10;
    else Object.assign(o, { foeSkip: 0, foeFirst: true });
  }
  return o;
}

/** 마지막 싸움: 성녀의 입을 빌린 것 */
export function devilOpts(s: GameState, met: Reunion | null): CombatOpts {
  const f = s.flags;
  const k = slainCount(f);
  return {
    hpMult: (0.85 + 0.1 * k) * (f.keepers_join ? 0.9 : 1),
    hitMod: slain(f, "nahal") ? 0 : BLIND_HIT,
    atkMult: slain(f, "orn") ? 1 : WEAK_ATK,
    secondLife: slain(f, "bes") ? SECOND_LIFE : 0,
    defMod: ((s.omens ?? 0) >= OMENS_WEAKNESS ? -2 : 0) + (met?.id === "hanna" && met.kind === "helped" ? -1 : 0),
    foeSkip: f.saint_letter ? 1 : 0, // 성녀 자신의 글씨를 들이밀면 한순간 멈칫한다
  };
}
