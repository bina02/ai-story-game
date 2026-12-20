// 事件の深掘り v3 の規則 (データは data/eventsV3.ts)。
// 決断 B の選択肢を v2 と v3 から組み立て、探ったときだけ3つめ (隠れた選択肢) を開く。
// 後を引くフラグの効果もここにまとめる (最終章・エンディングの後日談)。

import { V2, type BOption } from "./data/eventsV2";
import { V3, type Cost, type HiddenOption } from "./data/eventsV3";
import type { L, Lang } from "./i18n";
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
// 人物の事情 (AI への指示)
// ---------------------------------------------------------------------------

const MOTIVE = {
  ja: {
    hide: (m: string) => `この事件の人物には隠れた事情がある（「${m}」）。この場面ではまだ明かさない。気配だけ。`,
    full: (m: string) => `反転で、人物の隠れた事情がすべて明らかになる: 「${m}」`,
    half: (m: string) => `正面から動いたので、反転は戦いのさなかに来る。人物の事情は半分しかわからない（「${m}」の一部だけを、はっきりしないまま見せる）。`,
    wile: "策で動いたぶん、その人物が代わりに割を食った。相手は少し傷ついている。",
    hidden: "プレイヤーは周りを探っていたので、ふつうは見えない3つめの道に気づいている（最後の選択肢）。",
  },
  ko: {
    hide: (m: string) => `이 사건의 인물에게는 숨은 사정이 있다(「${m}」). 이 장면에서는 아직 밝히지 않는다. 기척만.`,
    full: (m: string) => `반전에서 인물의 숨은 사정이 모두 드러난다: 「${m}」`,
    half: (m: string) => `정면으로 움직였기 때문에 반전은 싸움 한가운데서 온다. 인물의 사정은 절반만 알게 된다(「${m}」의 일부만 흐릿하게 보여 준다).`,
    wile: "꾀로 움직인 만큼, 그 인물이 대신 손해를 봤다. 상대는 조금 상처를 받았다.",
    hidden: "플레이어는 주변을 살폈기 때문에 보통은 보이지 않는 세 번째 길을 알아챘다(마지막 선택지).",
  },
} satisfies Record<Lang, unknown>;

export function motiveText(evId: string, lang: Lang): string | null {
  return V3[evId]?.motive[lang] ?? null;
}

export function motiveHide(evId: string, lang: Lang): string | null {
  const m = motiveText(evId, lang);
  return m ? MOTIVE[lang].hide(m) : null;
}

/** ③ 反転: 正面は半分、探る・策はすべて明かす */
export function motiveTwist(s: GameState, evId: string): string | null {
  const m = motiveText(evId, s.lang);
  if (!m) return null;
  return s.seg.approach === "front" ? MOTIVE[s.lang].half(m) : MOTIVE[s.lang].full(m);
}
export const MOTIVE_WILE = (lang: Lang) => MOTIVE[lang].wile;
export const HIDDEN_NOTE = (lang: Lang) => MOTIVE[lang].hidden;

// ---------------------------------------------------------------------------
// 後を引くフラグ
// ---------------------------------------------------------------------------

/** 城門の衛兵の体力の増減 */
export function gateAftermath(f: Record<string, boolean>): number {
  let d = 0;
  if (f.gren_lie) d -= 20;
  if (f.commander_spared) d -= 10;
  if (f.fever_child) d -= 10;
  if (f.rou_false_date) d -= 10;
  if (f.lize_merc) d -= 10;
  if (f.letters_both) d += 10;
  if (f.feast_alarm) d += 10;
  // v4 の事件
  if (f.seba_left) d -= 10; // 名前を取り戻した黒手の下っ端が、城門の合図を教える
  if (f.ferry_swap) d -= 10; // 川石に替えた箱のせいで、城門の衛兵が北の塔へ回された
  if (f.fin_grudge) d += 10; // 恨んだ少年が手配書を城門に届けた
  if (f.berta_safe) d -= 10;
  if (f.ulf_hounds) d -= 5;
  if (f.furnace_out) d -= 10; // 帝国行きの鉄塊が止まり、衛兵の武具が足りない
  if (f.fiona_route) d -= 15; // 運河の抜け道で衛兵の背後に回る
  if (f.fiona_known) d += 10; // 抜け道のことが宰相に漏れている
  return d;
}

/** 地下水路に案内人がいる (影の猟犬を避けられる) */
export function drainGuided(f: Record<string, boolean>): boolean {
  return !!(f.dolf_son || f.miners_freed || f.wages_returned);
}

/** 宰相のもとに黒魔石が届いた: ヴォルグとアズレムの体力 +10 */
export const CRYSTAL_HP = 10;

/** ヴォルグを揺さぶる手がかり (5つ中2つで「イレーネとソルの話をする」が開く。娘の紙片と墓の手紙は2つそろって1つ) */
export const SHAKE_FLAGS = ["irene_name", "volg_confession", "oscar_story", "irene_whisper", "teo_story"];
export const SHAKE_NEED = 2;
/** 話しかけたあと、ヴォルグが手を止めるラウンド数 */
export const SHAKE_ROUNDS = 2;
export function shakeCount(f: Record<string, boolean>): number {
  return SHAKE_FLAGS.filter((x) => f[x]).length + (f.volg_note && f.volg_letter ? 1 : 0);
}
export function canShake(f: Record<string, boolean>): boolean {
  return shakeCount(f) >= SHAKE_NEED;
}

/** エンディングの後日談に入れる一文 */
const EPILOGUE: Record<string, L> = {
  border_evacuated: { ja: "国境の村は、灰が来る前に避難を終えていた。", ko: "국경 마을은 재가 오기 전에 대피를 마쳤다." },
  gren_free: { ja: "借金から解かれたグレンは、どこかで真っ当な商売を始めたらしい。", ko: "빚에서 풀려난 그렌은 어딘가에서 제대로 된 장사를 시작했다고 한다." },
  bandit_rebuild: { ja: "お守りを捨てた盗掘団の頭は、記録院を守る番人になった。", ko: "부적을 버린 도굴꾼 두목은 기록원을 지키는 사람이 되었다." },
  pilgrim_son: { ja: "巡礼の老婆は、目を覚ました息子と並んで祈りの道を歩いた。", ko: "순례자 할머니는 깨어난 아들과 나란히 순례길을 걸었다." },
  empire_closed: { ja: "帝国の黒魔石の工房は、静かに門を閉じた。", ko: "제국의 흑마석 공방은 조용히 문을 닫았다." },
  elna_lastword: { ja: "エルナは、坑道の壁に残されたハンスの最後の言葉を受け取った。", ko: "엘나는 갱도 벽에 남은 한스의 마지막 말을 전해 받았다." },
  owen_located: { ja: "北の塔の地下から、騎士団長オーウェンも救い出された。", ko: "북탑 지하에서 기사단장 오웬도 구출되었다." },
  seba_left: { ja: "渡し場の黒手の男は手袋を捨て、毎朝息子の名前を呼んでいる。", ko: "나루터의 흑수 남자는 장갑을 버리고, 아침마다 아들의 이름을 부른다." },
  ulf_hounds: { ja: "峠の猟犬たちは影を取り戻し、ウルフと山を歩いている。", ko: "고개의 사냥개들은 그림자를 되찾아 울프와 함께 산을 누빈다." },
  lena_story: { ja: "レナは、名を隠さずに王都へ戻れる日を待っていた。", ko: "레나는 이름을 숨기지 않고 왕도로 돌아올 날을 기다리고 있었다." },
  knights_freed: { ja: "鎖の馬車から解かれた騎士たちは、修練場で新しい誓いを立てた。", ko: "쇠사슬 마차에서 풀려난 기사들은 수련장에서 새로운 맹세를 세웠다." },
  volg_thanks: { ja: "ヴォルグは最後に、妻と娘の名ではなく「ありがとう」とだけ言った。", ko: "볼그는 마지막에 아내와 딸의 이름 대신 \"고맙다\"고만 말했다." },
};

export function aftermathNotes(s: GameState): string[] {
  const f = s.flags;
  const keys = Object.keys(EPILOGUE).filter((k) => (k === "elna_lastword" ? f.hans_pickaxe && f.hans_words : f[k]));
  return keys.map((k) => EPILOGUE[k][s.lang]);
}
