// 결단 (선택 B) 의 선악: 1 = 남을 위해 제 몸을 깎는다, -1 = 남을 짓밟는다, 0 = 어느 쪽도 아니다.
// 순서는 선택 B 의 순서 (숨은 선택지는 마지막). 여기에 없는 사건은 모두 0.
import type { Moral } from "../types";

export const B_MORAL: Record<string, number[]> = {
  pv_house: [1, -1, 0, 1],
  gr_hanna: [0, 1, 0],
  ab_mural: [1, 0, -1, 1],
  bf_roots: [1, -1, 1],
  cr_gillen: [0, 0, -1, 1],
};

export function bMoral(evId: string, i: number): Moral {
  const v = B_MORAL[evId]?.[i] ?? 0;
  return v > 0 ? "good" : v < 0 ? "evil" : "neutral";
}
