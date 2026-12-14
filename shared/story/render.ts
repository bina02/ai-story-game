// 미리 쓴 글의 [조건:문장] 을 지금 상태에 맞춰 풀어낸다.
import { allyActive } from "../companion";
import type { GameState } from "../types";

function holds(tok: string, s: GameState): boolean {
  switch (tok) {
    case "R":
      return s.characterId === "rian";
    case "M":
      return s.characterId === "mira";
    case "A":
      return allyActive(s);
    case "S":
      return !allyActive(s);
  }
  if (tok.startsWith("+")) return !!s.flags[tok.slice(1)];
  if (tok.startsWith("-")) return !s.flags[tok.slice(1)];
  throw new Error(`story: unknown condition "${tok}"`);
}

const BLOCK = /\[([A-Za-z+\-_,0-9]+):([^\[\]]*)\]/g;

export function render(text: string, s: GameState): string {
  let out = text;
  // 안쪽 블록부터 푼다 (한 겹 겹칠 수 있다)
  for (let i = 0; i < 3 && out.includes("["); i++) {
    out = out.replace(BLOCK, (_m, cond: string, body: string) => (cond.split(",").every((t) => holds(t, s)) ? body : ""));
  }
  return tidy(out);
}

export function tidy(t: string): string {
  return t
    .replace(/[ \t]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{2,}/g, "\n")
    .replace(/ ([.,!?。、])/g, "$1")
    .trim();
}

/** 조건 블록의 문법이 맞는지 (테스트용): 풀고 남은 대괄호가 있으면 잘못 쓴 것 */
export function leftoverBrackets(text: string): string[] {
  let out = text;
  for (let i = 0; i < 3; i++) out = out.replace(BLOCK, "");
  return out.match(/[\[\]]/g) ?? [];
}
