// 1人プレイの AI の相棒 (設計文書「1인 플레이의 AI 동료」)。
// 選ばなかったほうの主人公が、1段階のマップの終わりの「出会い」で合流する。
// 行動 (戦闘・好み・信頼) はすべてコードが決め、台詞は場面の呼び出しの中で AI が書く (AI の呼び出しは増えない)。

import { josa } from "./josa";
import { eventDef, EVENTS, type EventDef, type OutcomeId } from "./data/events";
import { item, type ItemDef } from "./data/items";
import { V2 } from "./data/eventsV2";
import { bBase, bChoice } from "./deep";
import { character, companionOf, type PlayableId } from "./data/world";
import type { L, Lang } from "./i18n";
import { chance, weighted, type Rng } from "./rng";
import { BASE, clamp } from "./rules";
import { recordBonds } from "./reunion";
import type { Companion, GameState } from "./types";

const n = (ja: string, ko: string): L => ({ ja, ko });

export const TRUST_START = 30;
export const TRUST_MATCH = 10; // 合流前の一日が、プレイヤーと同じ向きだった
export const TRUST_LIKE = 5;
export const TRUST_DISLIKE = -5;
export const TRUST_EVIL = -10; // 性向 -10 以上の悪行
export const TRUST_TALK = 5; // 野営で話す
export const TRUST_HIGH = 60; // 信頼: 追い打ち +2、倒れたとき引きずり出す、ミラは告解ですべてを話す
export const TRUST_LOW = 30; // 未満は気まずい: 20% でためらう、ミラは半分だけ話す
export const TRUST_DAWN = 80; // 1人でも「暁の戴冠式」に届く
export const HESITATE = 20;
export const FOLLOW_UP = 2;
export const ALLY_WAKE_HP = 10;
export const ALLY_REVIVE_HP = 20;
export const PATH_FAIL_HP = 60;
export const ALLY_POTION_AT = 0.3;
export const ALLY_SPELL = 3;
/** マップに着くたびに相棒が回復する量 */
export const ALLY_REST = { hp: 20, mind: 15 };
/** 野営の「ひとりで見張りに立つ」で戻る体力 */
export const CAMP_WATCH_HP = 5;
export const CAMP_TALK_MIND = 5;

export type Mood = "trust" | "normal" | "cold";
export function mood(t: number): Mood {
  return t >= TRUST_HIGH ? "trust" : t >= TRUST_LOW ? "normal" : "cold";
}
export const MOOD_FACE: Record<Mood, string> = { trust: "😊", normal: "😐", cold: "😒" };
export const MOOD_NAME: Record<Mood, L> = { trust: n("信頼", "믿음"), normal: n("ふつう", "보통"), cold: n("気まずい", "서먹함") };

export function newCompanion(player: PlayableId): Companion {
  const id = companionOf(player);
  return { id, joined: false, left: false, hp: 100, mind: BASE[id].mind, trust: TRUST_START, weapon: null, armor: null, path: null };
}

/** 相棒が今いっしょにいるか */
export function allyActive(s: GameState): boolean {
  return !!s.companion && s.companion.joined && !s.companion.left;
}

/** 合流前 (1段階のマップをひとりで旅している) */
export function beforeMeeting(s: GameState): boolean {
  return !!s.companion && !s.companion.joined && !s.companion.left;
}

// ---------------------------------------------------------------------------
// 装備と能力値
// ---------------------------------------------------------------------------

/** 渡されていなければ段階の基本装備 (1〜2段階は一般、3〜4はレアの武器、5以降はレアの武器と防具) */
export function allyGear(s: GameState): { weapon: ItemDef | null; armor: ItemDef | null } {
  const c = s.companion!;
  const t = s.tier;
  const defWeapon = c.id === "rian" ? (t >= 3 ? "knight_longsword" : "iron_sword") : t >= 3 ? "star_staff" : "oak_staff";
  const defArmor = t >= 5 ? (c.id === "rian" ? "chainmail" : "hunter_leather") : null;
  return { weapon: item(c.weapon ?? defWeapon), armor: c.armor ? item(c.armor) : defArmor ? item(defArmor) : null };
}

export type AllyStats = { atk: [number, number]; def: number; hit: number; crit: number; maxHp: number; magic: boolean; spellCost: number; holy: number };

export function allyStats(s: GameState): AllyStats {
  const c = s.companion!;
  const b = BASE[c.id];
  const g = allyGear(s);
  const plus = (g.weapon?.atk ?? 0) + (g.armor?.atk ?? 0);
  return {
    atk: [b.atk[0] + plus, b.atk[1] + plus],
    def: b.def + (g.weapon?.def ?? 0) + (g.armor?.def ?? 0),
    hit: clamp(Math.min(90, 65 + Math.floor(c.mind / 5)) + (g.weapon?.hit ?? 0) + (g.armor?.hit ?? 0), 30, 95),
    crit: Math.min(30, b.crit + (g.weapon?.crit ?? 0)),
    maxHp: 100 + (g.armor?.maxHp ?? 0),
    magic: c.id === "mira",
    spellCost: g.weapon?.spellCost ?? ALLY_SPELL,
    holy: c.id === "mira" ? 3 : s.flags.heir_proof ? 2 : 0,
  };
}

/** 相棒に渡せる装備か (武器は使い手の制限そのまま) */
export function canGive(s: GameState, id: string): boolean {
  if (!allyActive(s) || !s.gear.includes(id)) return false;
  const it = item(id);
  if (it.slot === "weapon") return it.user === s.companion!.id;
  return it.slot === "armor";
}

/** 装備を相棒に渡す。前に渡していたものはプレイヤーの持ち物に戻る */
export function giveToAlly(s: GameState, id: string): boolean {
  if (!canGive(s, id)) return false;
  const c = s.companion!;
  const it = item(id);
  const slot = it.slot as "weapon" | "armor";
  const old = c[slot];
  c[slot] = id;
  s.gear = s.gear.filter((x) => x !== id);
  if (s.equip[slot] === id) s.equip[slot] = null;
  if (old && !s.gear.includes(old)) s.gear.push(old);
  c.hp = Math.min(c.hp, allyStats(s).maxHp);
  return true;
}

// ---------------------------------------------------------------------------
// 信頼
// ---------------------------------------------------------------------------

export function addTrust(s: GameState, d: number): number {
  const c = s.companion;
  if (!c || !allyActive(s) || !d) return 0;
  const before = c.trust;
  c.trust = clamp(c.trust + d, 0, 100);
  return c.trust - before;
}

/** 選択 A の好み (0 正面 / 1 探る / 2 策)。リアンは正面、ミラは探ると策 (戦いになる事件での正面は無謀) */
function aPref(id: PlayableId, ev: EventDef): { like: number[]; dislike: number[] } {
  if (id === "rian") return { like: [0], dislike: [] };
  return { like: [1, 2], dislike: ev.combat ? [0] : [] };
}

/**
 * 選択 B の好み。リアン: 弱い者を守る・正直 / 見捨てる・裏切り・献金箱・賄賂を嫌う。
 * ミラ: 記録を守る・憑かれた人を呼び戻す / 黒魔石を掘る・ザイドの金を嫌う。
 */
const B_PREF: Record<string, Partial<Record<PlayableId, { like?: number[]; dislike?: number[] }>>> = {
  bv_escort: { rian: { like: [0, 1], dislike: [2] } },
  bv_informant: { mira: { like: [1] } },
  bv_pursuers: { rian: { like: [1] }, mira: { like: [0] } },
  bv_pass: { rian: { dislike: [2] }, mira: { like: [1] } },
  bv_fever: { rian: { like: [0], dislike: [1] }, mira: { like: [0] } },
  bv_smuggle: { rian: { like: [1], dislike: [0] }, mira: { like: [1], dislike: [0] } },
  fo_wolves: { mira: { like: [2] } },
  fo_outlaws: { rian: { like: [0] } },
  fo_herbs: { rian: { dislike: [2] }, mira: { like: [1] } },
  fo_spy: { rian: { like: [1] }, mira: { like: [0] } },
  fo_courier: { rian: { like: [0], dislike: [1] }, mira: { like: [0] } },
  mi_rescue: { rian: { like: [0], dislike: [2] }, mira: { like: [1] } },
  mi_guide: { mira: { like: [0] } },
  mi_cavein: { rian: { like: [0] } },
  mi_bandits: { rian: { like: [0] }, mira: { like: [0] } },
  mi_wages: { rian: { like: [1], dislike: [2] }, mira: { like: [0] } },
  mi_crystal: { mira: { like: [0], dislike: [1] } },
  mo_records: { rian: { like: [0] }, mira: { like: [1] } },
  mo_relic: { rian: { like: [0] } },
  mo_bandits: { rian: { dislike: [1] }, mira: { like: [0], dislike: [1] } },
  mo_pilgrims: { rian: { like: [0], dislike: [2] }, mira: { like: [0] } },
  mo_shrine: { rian: { like: [0], dislike: [1] }, mira: { like: [0] } },
  rm_letters: { rian: { dislike: [2] }, mira: { like: [0] } },
  rm_steward: { rian: { like: [0] } },
  rm_guards: { mira: { like: [1] } },
  rm_vault: { mira: { like: [1] } },
  rm_feast: { mira: { like: [0] } },
  rm_zaid: { rian: { like: [1], dislike: [0] }, mira: { like: [1], dislike: [0] } },
};

/** 固定の選択肢 (A か B) のうち、相棒が好むもの・嫌うもの */
export function preference(s: GameState, which: "a" | "b"): { like: number[]; dislike: number[] } {
  if (!allyActive(s)) return { like: [], dislike: [] };
  const id = s.companion!.id;
  const ev = eventDef(s.seg.id);
  if (ev.id === "mo_confession") return { like: [], dislike: [] }; // ミラの告解は信頼で決まる
  if (which === "a") return aPref(id, ev);
  const p = B_PREF[ev.id]?.[id];
  // 探って開いた3つめの道 (自分が代価を払って人物を救う) は、どちらの相棒も好む
  const hidden = bBase(ev.id).length;
  return { like: [...(p?.like ?? []), hidden], dislike: p?.dislike ?? [] };
}

/** 選択 B の性向の動き (結果の効果も含む) */
export function bAlignment(evId: string, i: number): number {
  const opt = bChoice(evId, i);
  if (!opt) return 0;
  const own = (opt.extra?.alignment ?? 0) + (opt.replace?.alignment ?? 0);
  const out = opt.outcome ? eventDef(evId).outcomes[opt.outcome]?.effects.alignment ?? 0 : 0;
  return own + (opt.replace ? 0 : out);
}

/** 固定の選択のあとで信頼を動かす。戻り値は動いた量 */
export function trustAfterFixed(s: GameState, which: "a" | "b", i: number): number {
  if (!allyActive(s)) return 0;
  if (which === "b" && bAlignment(s.seg.id, i) <= -10) return addTrust(s, TRUST_EVIL);
  const p = preference(s, which);
  if (p.like.includes(i)) return addTrust(s, TRUST_LIKE);
  if (p.dislike.includes(i)) return addTrust(s, TRUST_DISLIKE);
  return 0;
}

// ---------------------------------------------------------------------------
// 合流前の一日 (画面には出ない)
// ---------------------------------------------------------------------------

const GOOD: OutcomeId[] = ["success", "cooperate", "found", "half", "win"];

/**
 * 相棒もプレイヤーと同じ1段階のマップで事件を1つ経験したことにする。プレイヤーと重ならない事件を選び、
 * 結果は相棒の性格どおりに転がす (リアンは正面と助ける、ミラは探ると策)。
 */
export function rollPath(s: GameState, rng: Rng): void {
  const c = s.companion;
  if (!c || c.path) return;
  const map = s.visited[0] ?? "border_village";
  const cands = EVENTS.filter((e) => e.map === map && !s.seenEvents.includes(e.id) && V2[e.id]);
  const ev = weighted(rng, cands.map((e) => ({ item: e, weight: e.weight })));
  if (!ev) return;
  // 成功の見込み: リアンは正面からでも 70%、ミラは探って策で動くので 80%
  const ok = chance(rng, c.id === "rian" ? 70 : 80);
  const b = bBase(ev.id);
  const pref = B_PREF[ev.id]?.[c.id]?.like ?? [];
  // 好む選択 B があればそれ。なければ最初の選択
  const pickB = pref[0] ?? 0;
  let outcome: OutcomeId = b[pickB]?.outcome ?? defaultOutcome(ev, ok);
  if (!ok && GOOD.includes(outcome)) outcome = ev.outcomes.fail ? "fail" : ev.outcomes.refuse ? "refuse" : ev.outcomes.flee ? "flee" : outcome;
  if (outcome === "betray") outcome = "refuse";
  const o = ev.outcomes[outcome];
  c.path = { event: ev.id, outcome, memo: `${ev.title[s.lang]}: ${o?.label[s.lang] ?? ""}` };
  if (!GOOD.includes(outcome)) c.hp = PATH_FAIL_HP;
  // 相棒が助けた人物も、最終章の再会に出る (プレイヤーの縁があればそちらが優先)
  const mine = { ...(s.bonds ?? {}) };
  for (const id of ev.npcs) {
    if (!s.npcs[id]) s.npcs[id] = { affinity: GOOD.includes(outcome) ? 20 : 0, met: false, relation: null };
  }
  recordBonds(s, ev, outcome, false, false);
  for (const [id, b0] of Object.entries(mine)) if (b0.kind !== "none") s.bonds![id] = b0;
  // 同じ向き (どちらも助けた、どちらもうまくいった) なら信頼 +10
  const mineOut = s.history.find((h) => h.map === map)?.outcome ?? null;
  if (mineOut && GOOD.includes(mineOut) === GOOD.includes(outcome)) c.trust = clamp(c.trust + TRUST_MATCH, 0, 100);
}

function defaultOutcome(ev: EventDef, ok: boolean): OutcomeId {
  switch (ev.kind) {
    case "request":
      return ok ? "success" : "fail";
    case "ambush":
      return ok ? "win" : "flee";
    case "discovery":
      return "found";
    case "character":
      return ok ? "cooperate" : "refuse";
    default:
      return "done";
  }
}

// ---------------------------------------------------------------------------
// AI への指示 (台詞は AI が書く)
// ---------------------------------------------------------------------------

const SAY = {
  ja: {
    prefer: (who: string, label: string, m: Mood) =>
      `選択肢の直前に、相棒の${who}が「${label}」を推す一言を言う（${m === "cold" ? "そっけなく" : m === "trust" ? "信頼をこめて" : "率直に"}）。決めるのはプレイヤー。`,
    noPrefer: (who: string) => `選択肢の直前に、相棒の${who}が「あなたに任せる」という態度を見せる。`,
    mood: { trust: "相棒はあなたを深く信頼している。台詞は温かい。", normal: "", cold: "相棒はあなたに不信感を抱いている。台詞は冷たく短い。" } as Record<Mood, string>,
    alone: (who: string) => `まだ相棒（${who}）には出会っていない。プレイヤーはひとりで行動している。${who}を場面に出さない。`,
    leave: (who: string) => `野営の夜、${who}は「ここで別れます」と告げて一行を去る。信頼を失ったからだ。引き止めても戻らない。`,
    camp: (who: string) => `場面の終わりは野営の夜。焚き火のそばに${who}がいる。この後どう過ごすかはコードの選択肢で決める。`,
    talk: "相棒と話をする",
    watch: "ひとりで見張りに立つ",
    gone: "相棒はもういない。ひとりで旅を続けている。",
    confess: "焚き火のそばで、ミラがついに打ち明ける。「陛下は生きておられます。北の塔の地下に」。修道院で言えなかったことを、信頼したリアンにだけ話す。",
  },
  ko: {
    prefer: (who: string, label: string, m: Mood) =>
      `선택지 직전에 동료 ${josa(who, "이")} 「${label}」 쪽을 권하는 한마디를 한다(${m === "cold" ? "퉁명스럽게" : m === "trust" ? "믿음을 담아" : "솔직하게"}). 정하는 것은 플레이어다.`,
    noPrefer: (who: string) => `선택지 직전에 동료 ${josa(who, "이")} "당신에게 맡기겠다"는 태도를 보인다.`,
    mood: { trust: "동료는 당신을 깊이 믿는다. 대사가 따뜻하다.", normal: "", cold: "동료는 당신을 믿지 못한다. 대사가 차갑고 짧다." } as Record<Mood, string>,
    alone: (who: string) => `아직 동료(${who})를 만나지 않았다. 플레이어는 혼자 움직이고 있다. ${josa(who, "을")} 장면에 내지 않는다.`,
    leave: (who: string) => `야영하는 밤, ${josa(who, "이")} "여기서 헤어지죠"라고 말하고 일행을 떠난다. 믿음을 잃었기 때문이다. 붙잡아도 돌아오지 않는다.`,
    camp: (who: string) => `장면의 끝은 야영하는 밤. 모닥불 곁에 ${josa(who, "이")} 있다. 이 뒤 어떻게 보낼지는 코드의 선택지로 정한다.`,
    talk: "동료와 이야기를 나눈다",
    watch: "혼자 경계를 선다",
    gone: "동료는 이제 없다. 혼자 여행을 계속하고 있다.",
    confess: "모닥불 곁에서 미라가 마침내 털어놓는다. \"폐하는 살아 계세요. 북탑 지하에.\" 수도원에서 말하지 못한 것을, 믿게 된 리안에게만 말한다.",
  },
} satisfies Record<Lang, unknown>;

export const CAMP_CHOICES = (lang: Lang): [string, string] => [SAY[lang].talk, SAY[lang].watch];

export function allyName(s: GameState): string {
  return character(s.companion!.id).name[s.lang];
}

/** 選択 A・B の直前の場面に足す指示 */
export function preferExtra(s: GameState, labels: string[], which: "a" | "b"): string | null {
  if (!allyActive(s)) return null;
  const p = preference(s, which);
  const who = allyName(s);
  const m = mood(s.companion!.trust);
  const T = SAY[s.lang];
  // 探らなかったときは3つめの道が出ていないので、出ている選択肢だけから推す
  const like = p.like.filter((i) => i < labels.length);
  return like.length ? T.prefer(who, labels[like[0]], m) : T.noPrefer(who);
}

/** 동료가 권하는 선택지의 글 (null = 맡긴다, undefined = 동료가 없다) */
export function preferLabel(s: GameState, labels: string[], which: "a" | "b"): string | null | undefined {
  if (!allyActive(s)) return undefined;
  const like = preference(s, which).like.filter((i) => i < labels.length);
  return like.length ? labels[like[0]] : null;
}

export function moodExtra(s: GameState): string | null {
  if (!allyActive(s)) return null;
  return SAY[s.lang].mood[mood(s.companion!.trust)] || null;
}

export function aloneExtra(s: GameState): string {
  return SAY[s.lang].alone(character(s.companion!.id).name[s.lang]);
}
export function leaveExtra(s: GameState): string {
  return SAY[s.lang].leave(allyName(s));
}
export function campExtra(s: GameState): string {
  return SAY[s.lang].camp(allyName(s));
}
/**
 * 1人プレイのリアン: 修道院では告解か洗礼の記録のどちらか1つしか起きない。
 * 信頼 60 以上のミラは、修道院の後 (段階 4 以上) の野営で王のことを打ち明ける (隠された王子・暁の戴冠式に届く)
 */
export const CONFESS_TIER = 4;
export function campConfession(s: GameState): string | null {
  if (s.characterId !== "rian" || !allyActive(s) || s.flags.mira_tells_truth) return null;
  if (s.tier < CONFESS_TIER || s.companion!.trust < TRUST_HIGH) return null;
  s.flags.mira_tells_truth = true;
  return SAY[s.lang].confess;
}

/** ミラが去ったあとのリアンには、ミラが動く選択肢を自分の動きに替える */
const SOLO_RIAN: Record<string, { a?: Record<number, L>; b?: Record<number, L> }> = {
  fo_wolves: { b: { 1: n("松明の火を当てる", "횃불을 비춘다") } },
  mi_crystal: { a: { 1: n("耳を当てて原石の歌を聞く", "귀를 대고 원석의 노래를 듣는다") } },
  mo_records: { a: { 2: n("騎士団の紋章を見せる", "기사단 문장을 보인다") } },
  rm_letters: { a: { 2: n("エルザに見張りを頼み、錠をこじ開ける", "엘자에게 망을 부탁하고 자물쇠를 비틀어 연다") } },
  rm_vault: { a: { 2: n("松明で罠の糸を照らす", "횃불로 함정 줄을 비춘다") } },
};
export function soloLabel(s: GameState, evId: string, which: "a" | "b", i: number): string | null {
  if (s.characterId !== "rian" || !s.companion?.left) return null;
  return SOLO_RIAN[evId]?.[which]?.[i]?.[s.lang] ?? null;
}

export function goneExtra(s: GameState): string {
  return SAY[s.lang].gone;
}
