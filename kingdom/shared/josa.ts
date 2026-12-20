// 韓国語の助詞を、前の語の最後の文字 (パッチムの有無) に合わせて選ぶ。
// 「추격대을(를)」のような併記をやめ、「추격대를」と出すため。

function lastSyllable(word: string): number | null {
  for (let i = word.length - 1; i >= 0; i--) {
    const c = word.charCodeAt(i);
    if (c >= 0xac00 && c <= 0xd7a3) return c;
    if (/[0-9A-Za-z]/.test(word[i])) return null;
    if (/[\s)」』"'.!?…]/.test(word[i])) continue;
    return null;
  }
  return null;
}

/** パッチムがあるか (ハングル以外は「ある」として扱う) */
export function hasBatchim(word: string): boolean {
  const c = lastSyllable(word);
  return c === null ? true : (c - 0xac00) % 28 !== 0;
}

/** ㄹパッチムか (으로/로 の選択用) */
function rieul(word: string): boolean {
  const c = lastSyllable(word);
  return c !== null && (c - 0xac00) % 28 === 8;
}

const PAIRS: Record<string, [string, string]> = {
  "이": ["이", "가"], "가": ["이", "가"],
  "을": ["을", "를"], "를": ["을", "를"],
  "은": ["은", "는"], "는": ["은", "는"],
  "과": ["과", "와"], "와": ["과", "와"],
  "아": ["아", "야"], "야": ["아", "야"],
  "이야": ["이야", "야"],
};

/** 語 + 正しい助詞。josa("추격대", "을") → "추격대를" */
export function josa(word: string, p: string): string {
  if (p === "으로" || p === "로") return word + (hasBatchim(word) && !rieul(word) ? "으로" : "로");
  const pair = PAIRS[p];
  if (!pair) return word + p;
  return word + (hasBatchim(word) ? pair[0] : pair[1]);
}
