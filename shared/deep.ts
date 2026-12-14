// 결단 (선택 B) 의 규칙 (자료는 data/eventsV2.ts, data/eventsV3.ts).
// 선택 B 를 두 자료에서 짜 맞추고, 살폈을 때만 숨은 선택지를 연다.
// 뒤끝 플래그의 효과도 여기에 모은다 (최종장·결말의 후일담).

import { V2, type BOption } from "./data/eventsV2";
import { V3, type Cost, type HiddenOption } from "./data/eventsV3";
import type { L } from "./i18n";
import type { GameState } from "./types";

export type BChoice = BOption & { cost?: Cost; hidden?: boolean };

/** v2 の選択 B に v3 の代価・ラベルの差し替えを重ねたもの (隠れた選択肢は含まない) */
export function bBase(evId: string): BChoice[] {
  const v2 = V2[evId]?.b ?? [];
  const v3 = V3[evId]?.b ?? [];
  return v2.map((o, i) => {
    const x = v3[i] ?? {};
    return {
      ...o,
      ...x,
      label: x.label ?? o.label,
      extra: o.extra || x.extra ? { ...(o.extra ?? {}), ...(x.extra ?? {}), flags: [...(o.extra?.flags ?? []), ...(x.extra?.flags ?? [])] } : undefined,
    };
  });
}

/** 隠れた選択肢が開いているか: 選択 A で「探る」を選び、必要な品・手がかりがある */
export function hiddenOpen(s: GameState, evId: string): boolean {
  const h = V3[evId]?.hidden;
  if (!h || s.seg.approach !== "probe") return false;
  if (h.needs?.item && !s.bag.includes(h.needs.item)) return false;
  if (h.needs?.flag && !s.flags[h.needs.flag]) return false;
  return true;
}

function hiddenAsB(h: HiddenOption): BChoice {
  return { label: h.label, outcome: h.outcome, extra: h.extra, replace: h.replace, omen: h.omen, fight: h.fight, betray: h.betray, cost: h.cost, hidden: true };
}

/** この場面で出す選択 B (探っていれば最後に隠れた選択肢) */
export function bChoices(s: GameState, evId: string): BChoice[] {
  const base = bBase(evId);
  const h = V3[evId]?.hidden;
  return h && hiddenOpen(s, evId) ? [...base, hiddenAsB(h)] : base;
}

/** i 番目の選択 B (隠れた選択肢は v2 の数の次の番号) */
export function bChoice(evId: string, i: number): BChoice | undefined {
  const base = bBase(evId);
  if (i < base.length) return base[i];
  const h = V3[evId]?.hidden;
  return h && i === base.length ? hiddenAsB(h) : undefined;
}

// ---------------------------------------------------------------------------
// 뒤끝 플래그
// ---------------------------------------------------------------------------

/** 성문 성기사의 체력 증감 */
export function gateAftermath(f: Record<string, boolean>): number {
  let d = 0;
  if (f.pv_well) d -= 10; // 우물을 메운 헤른 사람들이 성문 앞에 와 있다
  if (f.bf_reunited) d -= 10; // 숲에서 돌아온 사람들이 성문 앞에서 길을 막는다
  if (f.gillen_safe) d -= 10; // 길렌이 일러 준 교대 시간
  if (f.gillen_sold) d += 10; // 발터가 사냥꾼을 믿고 성문 경계를 늦추지 않았다
  return d;
}

/** 납골당 길을 이르사에게 직접 배웠다 (죽은 자들을 피해 간다) */
export function drainGuided(f: Record<string, boolean>): boolean {
  return !!f.irsa_trust;
}

/** 성녀를 흔드는 단서 (셋 중 둘이면 싸움에서 「엘리아의 진짜 이름을 부른다」가 열린다) */
export const SHAKE_FLAGS = ["elia_past", "elia_prayer", "elia_letter"];
export const SHAKE_NEED = 2;
/** 이름을 부른 뒤, 손을 멈추는 라운드 수 */
export const SHAKE_ROUNDS = 2;
export function shakeCount(f: Record<string, boolean>): number {
  return SHAKE_FLAGS.filter((x) => f[x]).length;
}
export function canShake(f: Record<string, boolean>): boolean {
  return shakeCount(f) >= SHAKE_NEED;
}

/** 결말의 후일담에 넣는 한 문장 */
const EPILOGUE: Record<string, L> = {
  pv_well: { ja: "ヘルンの村では、埋めた井戸の上に石が積まれ、新しい病人は出なかった。", ko: "헤른 마을에서는 메운 우물 위에 돌무더기가 쌓였고, 새 환자는 나오지 않았다." },
  pv_burned: { ja: "ヘルンの焼け跡には、いまも草が生えない。", ko: "헤른의 불탄 자리에는 아직도 풀이 나지 않는다." },
  hanna_doubt: { ja: "赤いハンナは賞金首の札を川に捨て、渡しの村で舟を直している。", ko: "붉은 한나는 현상금 패를 강에 버리고, 나루 마을에서 배를 고치고 있다." },
  bf_reunited: { ja: "黒い森のはずれでは、村人と森の人々が同じ火を囲むようになった。", ko: "검은 숲 가장자리에서는 마을 사람들과 숲의 사람들이 한 불가에 둘러앉게 되었다." },
  bf_burned: { ja: "黒い森の焼け跡から、黒い霧がまだ立ちのぼっている。", ko: "검은 숲의 불탄 자리에서는 아직 검은 안개가 피어오른다." },
  gillen_safe: { ja: "ギレンは廃墟の町で、鐘楼を建て直す石を運んでいる。", ko: "길렌은 폐허의 마을에서 종탑을 다시 세울 돌을 나르고 있다." },
};

export function aftermathNotes(s: GameState): string[] {
  return Object.keys(EPILOGUE)
    .filter((k) => s.flags[k])
    .map((k) => EPILOGUE[k][s.lang]);
}
