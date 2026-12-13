// ゲームの流れ (オープニング → 序盤・中盤・後半のマップ → 王都の最終章 → エンディング)。
// 状態の唯一の持ち主はこのコード。AI は「場面の文章と選択肢と小さな変化の提案」だけを書く (AiPort)。
// 地図・戦闘・商店・事件の抽選・裏切り判定・エンディング系列はすべてここでコードが決める。

import { combatRound, startCombat, type CombatOpts } from "./combat";
import { endingFamily } from "./data/endings";
import { ALIGN_EVENTS, eventDef, EVENTS, QUIET_DAY, type Cond, type Effect, type EventDef, type OutcomeId } from "./data/events";
import { item, ITEMS } from "./data/items";
import { TIERS, enemy as enemyDef } from "./data/enemies";
import { CAPITAL_PLACES, character, companionOf, mapDef, MAPS, OPENING, PREMISE, type PlayableId } from "./data/world";
import { CHANGE_TEXT, FLAG_NAMES, STAT_NAMES, type L, type Lang } from "./i18n";
import type { EndingBrief, EndingProposal, SceneBrief, TurnProposal } from "./proposal";
import { chance, next, pick, weighted, type Rng } from "./rng";
import {
  affinityGainMult,
  alignStage,
  BASE,
  betrayChance,
  clamp,
  computeProgress,
  decideFamily,
  derived,
  initialAffinity,
  MAX_TURNS,
  mindLoss,
  strongEvidence,
  THRESHOLDS,
  tryRevive,
} from "./rules";
import { buy, equip, giveItem, makeDarkShop, makeShop, rollMerchant, useItem } from "./shop";
import type { Action, ChangeView, Choice, EndReason, FixedChoice, GameState, Segment, TurnView } from "./types";
import { applyChanges, validateProposal, wantsChoices } from "./validate";

export const RECENT_SCENES = 4;
export const PRE_CAPITAL_MERCHANT = true;
/** 即位式の前夜に野営して回復する体力 */
export const INTERLUDE_REST = 30;
/** マップの最後の段階 (後半) と王都の段階 */
export const LAST_STAGE = 5;
export const CAPITAL_TIER = 6;
export const SUMMARY_EVERY = 5;
export const SUMMARY_MAX = 400;

/** AI (またはデモ) の窓口。turn は検査・再生成まで済ませた提案を返す */
export type AiPort = {
  demo: boolean;
  model: string | null;
  turn(s: GameState, brief: SceneBrief): Promise<TurnProposal>;
  ending(s: GameState, brief: EndingBrief): Promise<EndingProposal>;
};

export class ActionError extends Error {}

const TXT = {
  ja: {
    opening: "城門の夜",
    escaped: "追っ手を振り切り、王都を脱出した",
    interlude: "即位式の前夜",
    interludePremise: "五日目の夜。旅を終えて王都の近くへ戻り、明日の潜入に備える。",
    backNear: "王都の近くに戻り、夜明けを待つ",
    entry: "入城",
    inside: "城壁の内側",
    tower: "北の塔",
    throne: "戴冠の大広間",
    toTower: "北の塔へ向かい、王を救う",
    toThrone: "まっすぐ玉座の間へ向かう",
    moralReason: (t: string) => `「${t}」を選んだ`,
    mindRest: "マップを移って一息ついた",
    kingHint: "ミラが小さくつぶやく。「陛下は……まだ」。続きは雨音にかき消された。",
    anselmIntro: "アンセルムは、かつて北の塔の牢で囚人たちの告解を聞いていた司祭だった。塔の中を知る者は、今では彼しかいない。",
    miraHalf: "ミラ「北の塔に、どうしても助けたい方がいるんです」——それ以上は言わず、唇を結んだ。",
    miraHalfRule: "ミラは王が生きていることをまだリアンに明かしていない。この場面でも明かさない（「助けたい方がいる」までにとどめる）。",
    miraClear: "ミラ「陛下をお救いするためです。陛下は北の塔の地下にいらっしゃいます。塔の造りを教えてください」",
    fated: (p: string) => `行き先は自分で選んだのではない。追っ手を避け、道に流されるうち、運命に導かれるように「${p}」へたどり着いた。場面の冒頭でその成り行きを短く描くこと。`,
    bagFull: (i: string) => `鞄がいっぱいで${i}を持てなかった`,
  },
  ko: {
    opening: "성문의 밤",
    escaped: "추격대를 따돌리고 왕도를 빠져나왔다",
    interlude: "즉위식 전야",
    interludePremise: "다섯째 날 밤. 여정을 마치고 왕도 근처로 돌아와 내일의 잠입을 준비한다.",
    backNear: "왕도 근처로 돌아와 새벽을 기다린다",
    entry: "입성",
    inside: "성벽 안쪽",
    tower: "북탑",
    throne: "대관의 대전",
    toTower: "북탑으로 가서 왕을 구한다",
    toThrone: "곧장 왕좌의 간으로 간다",
    moralReason: (t: string) => `「${t}」을(를) 골랐다`,
    mindRest: "맵을 옮기며 한숨 돌렸다",
    kingHint: "미라가 작게 중얼거린다. 「폐하는…… 아직」. 뒷말은 빗소리에 묻혔다.",
    anselmIntro: "안셀름은 예전에 북탑 감옥에서 죄수들의 고해를 듣던 사제였다. 지금 탑 안을 아는 사람은 그밖에 없다.",
    miraHalf: "미라 「북탑에, 꼭 구하고 싶은 분이 계세요」 — 그 이상은 말하지 않고 입술을 다물었다.",
    miraHalfRule: "미라는 왕이 살아 있다는 것을 아직 리안에게 밝히지 않았다. 이 장면에서도 밝히지 않는다(「구하고 싶은 분이 있다」까지만).",
    miraClear: "미라 「폐하를 구하기 위해서예요. 폐하는 북탑 지하에 계세요. 탑의 구조를 알려 주세요」",
    fated: (p: string) => `행선지는 스스로 고른 것이 아니다. 추격을 피해 길을 따라 흘러가다 보니 운명에 이끌리듯 「${p}」에 닿았다. 장면 첫머리에 그 경위를 짧게 그릴 것.`,
    bagFull: (i: string) => `가방이 가득 차서 ${i}을(를) 가질 수 없었다`,
  },
} satisfies Record<Lang, unknown>;

const FINALE_ROUTE: Record<Lang, Record<string, string>> = {
  ja: {
    baren: "救われた娘の礼に、バレンが城門の小扉を開けて迎え入れる。戦闘はない。",
    drain: "地下水路を通って、ひそかに城壁の内側へ忍び込む。戦闘はない。",
    pass: "通行証を見せて検問を通る。精神力が保たれていたので怪しまれずに通れた。戦闘はない。",
    pass_fail: "通行証を見せたが、疲れ切った様子を怪しまれ、城門の衛兵に囲まれる。この場面のあと戦闘になる。",
    force: "入る手立てがなく、城門を正面から突破するしかない。この場面のあと城門の衛兵との戦闘になる。",
  },
  ko: {
    baren: "구출된 딸의 보답으로 바렌이 성문 쪽문을 열어 맞아들인다. 전투는 없다.",
    drain: "지하 수로를 지나 몰래 성벽 안으로 숨어든다. 전투는 없다.",
    pass: "통행증을 보여 검문을 통과한다. 정신력이 유지되어 의심받지 않았다. 전투는 없다.",
    pass_fail: "통행증을 보였지만 지친 기색을 의심받아 성문 경비병에게 둘러싸인다. 이 장면 뒤 전투가 된다.",
    force: "들어갈 방법이 없어 성문을 정면으로 돌파할 수밖에 없다. 이 장면 뒤 성문 경비병과 전투가 된다.",
  },
};

// ---------------------------------------------------------------------------
// 初期状態
// ---------------------------------------------------------------------------

export function createInitialState(characterId: PlayableId, lang: Lang, seed: number): GameState {
  const b = BASE[characterId];
  const s: GameState = {
    v: 2,
    lang,
    worldId: "fallen_kingdom",
    characterId,
    rng: seed | 0,
    turn: 0,
    day: 1,
    tier: 1,
    phase: "story",
    pending: null,
    seg: seg("opening", "opening", null, 2),
    queuedSeg: null,
    hp: 100,
    mind: b.mind,
    gold: b.gold,
    alignment: 0,
    alignPassed: [],
    pendingAlign: [],
    equip: { weapon: null, armor: null, accessory: null },
    gear: [],
    bag: ["potion"],
    buffs: { whet: false, smoke: false, torch: false },
    flags: {},
    npcs: {},
    extras: [],
    visited: [],
    seenEvents: [],
    history: [],
    merchantMiss: 0,
    shop: null,
    combat: null,
    lastCombat: null,
    revived: null,
    improvGold: 0,
    summary: "",
    recent: [],
    choices: [],
    keyChoices: [],
    knows:
      characterId === "mira"
        ? [
            lang === "ja" ? "王は生きていて、北の塔の地下に幽閉されている。" : "왕은 살아 있고, 북탑 지하에 갇혀 있다.",
            lang === "ja" ? "リアンは王の隠し子である（王本人から聞いた）。" : "리안은 왕의 숨겨진 아들이다(왕에게서 직접 들었다).",
          ]
        : [],
    progress: 0,
    finale: { route: null, tower: null },
    endReason: null,
    ending: null,
    ended: false,
  };
  return s;
}

function seg(kind: Segment["kind"], id: string, map: string | null, total: number): Segment {
  return { kind, id, map, step: 0, total, combat: null, outcome: null, betrayIntent: false, queuedEvent: null, applied: false };
}

export async function startGame(characterId: PlayableId, lang: Lang, seed: number, ai: AiPort) {
  const s = createInitialState(characterId, lang, seed);
  const changes: ChangeView[] = [];
  const scene = await storyStep(s, null, ai, changes);
  return { state: s, view: view(ai, scene, changes, []) };
}

function view(ai: AiPort, scene: string, changes: ChangeView[], combatLog: string[]): TurnView {
  return { scene, changes, combatLog, demo: ai.demo, model: scene ? ai.model : null };
}

// ---------------------------------------------------------------------------
// 行動
// ---------------------------------------------------------------------------

export async function act(prev: GameState, action: Action, ai: AiPort): Promise<{ state: GameState; view: TurnView }> {
  const s: GameState = structuredClone(prev);
  if (s.ended) throw new ActionError("ended");
  const changes: ChangeView[] = [];
  let scene = "";
  let combatLog: string[] = [];
  const fail = () => {
    throw new ActionError("bad_action");
  };

  switch (action.type) {
    case "choose": {
      if (s.phase !== "story") fail();
      const c = s.choices.find((x) => x.id === action.choiceId);
      if (!c) fail();
      scene = await onChoose(s, c!, ai, changes);
      break;
    }
    case "continue": {
      const combatDone = s.phase === "combat" && !!s.combat?.result;
      if (!(s.phase === "story" && s.choices.length === 0) && !combatDone) fail();
      if (combatDone) afterCombat(s);
      scene = await onContinue(s, ai, changes);
      break;
    }
    case "combat": {
      if (s.phase !== "combat" || !s.combat || s.combat.result) fail();
      combatLog = combatRound(s, action.move);
      break;
    }
    case "buy": {
      if (s.phase !== "shop") fail();
      const r = buy(s, action.itemId);
      if (r !== "ok") throw new ActionError(r);
      changes.push({ label: CHANGE_TEXT[s.lang].got(item(action.itemId).name[s.lang]), reason: "", tone: "up" });
      break;
    }
    case "leave_shop": {
      if (s.phase !== "shop" || !s.shop) fail();
      const then = s.shop!.then;
      s.shop = null;
      if (then === "map") scene = await travel(s, ai, changes);
      else {
        s.phase = "story";
        if (then === "finale") enterFinale(s);
        scene = await storyStep(s, null, ai, changes);
      }
      break;
    }
    case "equip": {
      if (s.phase === "combat" || !equip(s, action.itemId)) fail();
      break;
    }
    case "use": {
      if (s.phase === "combat") fail();
      const it = item(action.itemId);
      const before = { hp: s.hp, mind: s.mind };
      if (!useItem(s, action.itemId)) fail();
      changes.push({ label: CHANGE_TEXT[s.lang].used(it.name[s.lang]), reason: statDiff(s, before), tone: "up" });
      break;
    }
    default:
      fail();
  }
  s.progress = computeProgress(s);
  if (s.pending === "ending" && s.ended) s.progress = 100;
  return { state: s, view: view(ai, scene, changes, combatLog) };
}

function statDiff(s: GameState, before: { hp: number; mind: number }): string {
  const N = STAT_NAMES[s.lang];
  const p: string[] = [];
  if (s.hp !== before.hp) p.push(`${N.hp} ${s.hp - before.hp > 0 ? "+" : ""}${s.hp - before.hp}`);
  if (s.mind !== before.mind) p.push(`${N.mind} ${s.mind - before.mind > 0 ? "+" : ""}${s.mind - before.mind}`);
  return p.join(" / ");
}

async function onChoose(s: GameState, c: Choice, ai: AiPort, changes: ChangeView[]): Promise<string> {
  s.keyChoices = [...s.keyChoices, { turn: s.turn, text: c.text }].slice(-12);
  s.choices = [];
  if (c.moral !== "neutral") {
    const d = (c.moral === "good" ? 1 : -1) * (c.moralSize === "big" ? 10 : 5);
    changeAlignment(s, d, TXT[s.lang].moralReason(c.text), changes);
  }
  if (c.fixed) {
    switch (c.fixed) {
      case "to_tower":
        s.seg = seg("tower", "tower", "north_tower", 1);
        return storyStep(s, c.text, ai, changes);
      case "to_throne":
        s.finale.tower = "skipped";
        s.seg = seg("throne", "throne", "throne_hall", 1);
        return storyStep(s, c.text, ai, changes);
      case "decide0":
      case "decide1":
      case "decide2": {
        const ev = eventDef(s.seg.id);
        const opt = ev.decision?.options[Number(c.fixed.slice(6))];
        if (!opt) throw new ActionError("bad_action");
        s.seg.outcome = opt.outcome;
        if (ev.id === "bv_fever" && opt.outcome === "success") feverCost(s, changes);
        if (opt.fight && ev.combat) {
          s.seg.combat = { enemy: ev.combat.enemy, status: "pending" };
          beginCombat(s, ev.combat.enemy);
          return "";
        }
        return storyStep(s, c.text, ai, changes);
      }
    }
  }
  if (s.seg.kind === "opening" && s.seg.step === 1) {
    // どの選択の後も追っ手が襲ってくる (チュートリアル戦闘)
    s.seg.combat = { enemy: "pursuer", status: "pending" };
    beginCombat(s, "pursuer", { fixedHp: 15 });
    return "";
  }
  if (c.startsCombat && s.seg.combat && s.seg.combat.status === "none") {
    s.seg.combat.status = "pending";
    beginCombat(s, s.seg.combat.enemy);
    return "";
  }
  return storyStep(s, c.text, ai, changes);
}

async function onContinue(s: GameState, ai: AiPort, changes: ChangeView[]): Promise<string> {
  const p = s.pending;
  s.pending = null;
  switch (p) {
    case "combat": {
      const sc = s.seg.combat;
      if (!sc) throw new ActionError("bad_action");
      sc.status = "pending";
      beginCombat(s, sc.enemy, finaleCombatOpts(s, sc.enemy));
      return "";
    }
    case "story":
      return storyStep(s, null, ai, changes);
    case "advance":
      return advance(s, ai, changes);
    case "ending":
      await finishGame(s, s.endReason ?? "down", ai);
      return "";
    default:
      throw new ActionError("bad_action");
  }
}

function beginCombat(s: GameState, enemyId: string, opts?: CombatOpts) {
  startCombat(s, enemyId, opts);
  s.choices = [];
  s.pending = null;
}

function finaleCombatOpts(s: GameState, enemyId: string): CombatOpts {
  const f = s.flags;
  if (enemyId === "gate_guard") return { hpMult: f.gren_betrayed ? 1.2 : 1 };
  if (enemyId === "tower_guard") return { hpMult: f.tower_layout ? 0.7 : 1 };
  if (enemyId === "imperial_blade") return { hpMult: (f.rebels_join ? 0.75 : 1) * (f.knights_join ? 0.85 : 1) };
  return {};
}

/** 戦闘が終わった後 (「次へ」を押したとき) の処理 */
function afterCombat(s: GameState) {
  const c = s.combat!;
  const result = c.result!;
  s.lastCombat = { enemy: c.enemy, result, rounds: c.round, revived: s.revived };
  s.combat = null;
  s.phase = "story";
  s.choices = [];
  const sc = s.seg.combat;
  if (sc) sc.status = result === "win" ? "won" : result === "flee" ? "fled" : "lost";

  if (result === "lose" && !c.duel) {
    s.endReason = "down";
    s.pending = "ending";
    return;
  }
  switch (s.seg.kind) {
    case "entry":
      if (result === "win") {
        s.seg = seg("inside", "inside", "castle_gate", 1);
        s.pending = "story";
      } else {
        s.endReason = "entry_fail";
        s.pending = "ending";
      }
      return;
    case "tower":
      if (result === "win") s.flags.king_rescued = true;
      s.finale.tower = "fight";
      s.seg = seg("throne", "throne", "throne_hall", 1);
      s.pending = "story";
      return;
    case "throne":
      if (result === "win") s.flags.boss_win = true;
      s.endReason = result === "win" ? "boss_win" : "boss_flee";
      s.pending = "ending";
      return;
  }
  s.pending = "story";
}

// ---------------------------------------------------------------------------
// 性向
// ---------------------------------------------------------------------------

function changeAlignment(s: GameState, delta: number, reason: string, changes: ChangeView[]) {
  const before = s.alignment;
  s.alignment = clamp(before + delta, -100, 100);
  const d = s.alignment - before;
  if (!d) return;
  changes.push({ label: CHANGE_TEXT[s.lang].align(`${d > 0 ? "+" : ""}${d}`), reason, tone: d > 0 ? "up" : "down" });
  for (const t of THRESHOLDS) {
    const crossed = t > 0 ? s.alignment >= t : s.alignment <= t;
    if (crossed && !s.alignPassed.includes(t)) {
      s.alignPassed.push(t);
      const ev = ALIGN_EVENTS.find((e) => e.threshold === t);
      if (ev) s.pendingAlign.push(ev.id);
    }
  }
}

// ---------------------------------------------------------------------------
// 地図と事件の抽選
// ---------------------------------------------------------------------------

function condOk(s: GameState, c: Cond | undefined): boolean {
  if (!c) return true;
  if (c.flags?.some((f) => !s.flags[f])) return false;
  if (c.notFlags?.some((f) => s.flags[f])) return false;
  if (c.dayMin !== undefined && s.day < c.dayMin) return false;
  return true;
}

export function drawEvent(s: GameState, mapId: string, rng: Rng): EventDef {
  const cands = EVENTS.filter((e) => e.map === mapId && !s.seenEvents.includes(e.id) && condOk(s, e.requires));
  const picked = weighted(
    rng,
    cands.map((e) => ({
      item: e,
      weight: e.weight * (e.weightMods ?? []).reduce((m, w) => (condOk(s, w.if) ? m * w.mult : m), 1),
    })),
  );
  return picked ?? QUIET_DAY;
}

/** 行き先はプレイヤーが選ばない。今の段階の2つのマップから運命 (乱数) で決まる */
export function pickMap(s: GameState, rng: { seed: number }): string {
  const cands = MAPS.filter((m) => m.tier === s.tier && !s.visited.includes(m.id));
  return pick(rng, cands).id;
}

async function travel(s: GameState, ai: AiPort, changes: ChangeView[]): Promise<string> {
  const rng = { seed: s.rng };
  const mapId = pickMap(s, rng);
  s.rng = rng.seed;
  return arrive(s, mapId, ai, changes);
}

async function arrive(s: GameState, mapId: string, ai: AiPort, changes: ChangeView[]): Promise<string> {
  const rng = { seed: s.rng };
  s.arrived = true;
  const prevDay = s.day;
  s.day = mapDef(mapId).day;
  s.visited.push(mapId);
  s.improvGold = 0;
  s.phase = "story";
  const before = s.mind;
  s.mind = Math.min(100, s.mind + 15);
  if (s.mind > before) changes.push({ label: `${STAT_NAMES[s.lang].mind} +${s.mind - before}`, reason: TXT[s.lang].mindRest, tone: "up" });
  changes.push({ label: s.day !== prevDay ? CHANGE_TEXT[s.lang].newDay(s.day) : mapDef(mapId).name[s.lang], reason: s.day !== prevDay ? mapDef(mapId).name[s.lang] : "", tone: "info" });

  const ev = drawEvent(s, mapId, rng);
  s.seenEvents.push(ev.id);
  s.rng = rng.seed;
  const evSeg = makeEventSeg(s, ev, mapId);
  if (s.pendingAlign.length) {
    const al = s.pendingAlign.shift()!;
    s.seg = seg("align", al, mapId, 2);
    s.seg.queuedEvent = ev.id;
    s.queuedSeg = evSeg;
  } else {
    s.seg = evSeg;
  }
  return storyStep(s, null, ai, changes);
}

function makeEventSeg(s: GameState, ev: EventDef, mapId: string): Segment {
  const rng = { seed: s.rng };
  const sg = seg("event", ev.id, mapId, ev.kind === "quiet" ? 2 : 3);
  if (ev.combat) sg.combat = { enemy: ev.combat.enemy, status: "none" };
  for (const id of ev.npcs) {
    if (!s.npcs[id]) s.npcs[id] = { affinity: initialAffinity(s, id), met: true, relation: null };
  }
  if (ev.npc) sg.betrayIntent = chance(rng, betrayChance(s, ev.npc) * 100);
  s.rng = rng.seed;
  return sg;
}

// ---------------------------------------------------------------------------
// 区間の終わり → 次へ
// ---------------------------------------------------------------------------

async function advance(s: GameState, ai: AiPort, changes: ChangeView[]): Promise<string> {
  const rng = { seed: s.rng };
  const k = s.seg.kind;
  let out = "";
  if (k === "opening") {
    s.tier = 1;
    s.rng = rng.seed;
    return travel(s, ai, changes);
  } else if (k === "align") {
    // 続けて次の性向イベント、なければ予約していたマップの事件
    const evSeg = s.queuedSeg!;
    if (s.pendingAlign.length) {
      const al = s.pendingAlign.shift()!;
      s.seg = seg("align", al, evSeg.map, 2);
      s.seg.queuedEvent = evSeg.id;
    } else {
      s.seg = evSeg;
      s.queuedSeg = null;
    }
    if (s.shop) s.phase = "shop";
    else out = await storyStep(s, null, ai, changes);
  } else if (k === "event") {
    if (s.tier < LAST_STAGE) {
      const shop = rollMerchant(s, rng);
      if (shop) s.shop = makeShop(s, rng, "map");
      s.tier = (s.tier + 1) as GameState["tier"];
      s.rng = rng.seed;
      if (s.shop) s.phase = "shop";
      else return travel(s, ai, changes);
    } else {
      s.tier = CAPITAL_TIER;
      s.day = 5;
      s.seg = seg("interlude", "interlude", null, 1);
      s.rng = rng.seed;
      return storyStep(s, null, ai, changes);
    }
  } else if (k === "interlude") {
    // 王都の前では必ずロッコが待っている (最後の準備。プレイテストで調整)
    if (PRE_CAPITAL_MERCHANT) {
      s.shop = makeShop(s, rng, "finale");
      s.phase = "shop";
    } else {
      s.rng = rng.seed;
      enterFinale(s);
      return storyStep(s, null, ai, changes);
    }
  } else if (k === "tower") {
    s.seg = seg("throne", "throne", "throne_hall", 1);
    s.rng = rng.seed;
    return storyStep(s, null, ai, changes);
  }
  s.rng = rng.seed;
  return out;
}

function enterFinale(s: GameState) {
  s.day = 6;
  s.tier = CAPITAL_TIER;
  s.seg = seg("entry", "entry", "castle_gate", 1);
}

// ---------------------------------------------------------------------------
// 事件の結果 (コードが決める)
// ---------------------------------------------------------------------------

/** 熱病の子: ミラは光の魔法、薬があれば薬、なければ夜通しの看病 */
function feverCost(s: GameState, changes: ChangeView[]) {
  const N = STAT_NAMES[s.lang];
  const potion = s.bag.find((x) => x === "potion" || x === "hi_potion");
  if (s.characterId !== "mira" && potion) {
    s.bag.splice(s.bag.indexOf(potion), 1);
    changes.push({ label: CHANGE_TEXT[s.lang].used(item(potion).name[s.lang]), reason: "", tone: "info" });
  } else {
    s.mind = Math.max(1, s.mind - 10);
    changes.push({ label: `${N.mind} -10`, reason: "", tone: "down" });
  }
}

function decideOutcome(s: GameState, ev: EventDef): OutcomeId {
  const sc = s.seg.combat?.status;
  if (ev.decision) {
    const chosen = s.seg.outcome ?? ev.decision.options[ev.decision.options.length - 1].outcome;
    // 協力を選んでも、裏切るつもりの人物は裏切る
    if (chosen === "cooperate" && ev.npc && s.seg.betrayIntent && (s.npcs[ev.npc]?.affinity ?? 0) < 30) return "betray";
    return chosen;
  }
  switch (ev.kind) {
    case "request":
      return sc === "fled" || sc === "lost" ? "fail" : "success";
    case "ambush":
      return sc === "won" ? "win" : "flee";
    case "discovery":
      return "found";
    case "quiet":
    case "alignment":
      return "done";
    case "character": {
      if (s.seg.outcome) return s.seg.outcome;
      if (ev.id === "fo_outlaws" && sc && sc !== "none") return sc === "won" ? "cooperate" : "refuse";
      const npc = ev.npc!;
      const aff = s.npcs[npc]?.affinity ?? 0;
      if (s.seg.betrayIntent && aff < 30) return "betray";
      if (aff < -30) return "refuse";
      if (character(npc).temperament === "kind" && s.alignment <= -60) return "refuse";
      return "cooperate";
    }
  }
}

function applyEffects(s: GameState, ev: EventDef, eff: Effect, reason: string, changes: ChangeView[], scaleGold: boolean) {
  const T = CHANGE_TEXT[s.lang];
  const N = STAT_NAMES[s.lang];
  const rng = { seed: s.rng };
  for (const f of eff.flags ?? []) {
    if (!s.flags[f]) changes.push({ label: T.flag(FLAG_NAMES[f]?.[s.lang] ?? f), reason, tone: "info" });
    s.flags[f] = true;
  }
  if (eff.halveGold) {
    const lost = Math.floor(s.gold / 2);
    s.gold -= lost;
    if (lost) changes.push({ label: `${N.gold} -${lost}`, reason, tone: "down" });
  }
  if (eff.gold) {
    const g = eff.gold > 0 && scaleGold ? Math.round(eff.gold * TIERS[s.tier].gold) : eff.gold;
    const before = s.gold;
    s.gold = Math.max(0, s.gold + g);
    const d = s.gold - before;
    if (d) changes.push({ label: `${N.gold} ${d > 0 ? "+" : ""}${d}`, reason, tone: d > 0 ? "up" : "down" });
  }
  let hp = eff.hp ?? 0;
  let mind = eff.mind ?? 0;
  if (ev.kind === "discovery" && s.buffs.torch) {
    hp = Math.round(hp / 2);
    mind = Math.round(mind / 2);
    s.buffs.torch = false;
  }
  if (hp) {
    const before = s.hp;
    s.hp = clamp(s.hp + hp, 0, derived(s).maxHp);
    if (s.hp !== before) changes.push({ label: `${N.hp} ${s.hp - before > 0 ? "+" : ""}${s.hp - before}`, reason, tone: s.hp > before ? "up" : "down" });
  }
  if (mind) {
    const before = s.mind;
    s.mind = clamp(s.mind + (mind < 0 ? -mindLoss(s, -mind) : mind), 0, 100);
    if (s.mind !== before) changes.push({ label: `${N.mind} ${s.mind - before > 0 ? "+" : ""}${s.mind - before}`, reason, tone: s.mind > before ? "up" : "down" });
  }
  if (eff.mindFull && s.mind < 100) {
    changes.push({ label: `${N.mind} +${100 - s.mind}`, reason, tone: "up" });
    s.mind = 100;
  }
  if (eff.alignment) changeAlignment(s, eff.alignment, reason, changes);
  const bump = (id: string, d: number) => {
    const rel = s.npcs[id];
    if (!rel) return;
    const amt = d > 0 ? Math.round(d * affinityGainMult(s)) : d;
    rel.affinity = clamp(rel.affinity + amt, -100, 100);
    changes.push({ label: T.trust(character(id).name[s.lang], `${amt > 0 ? "+" : ""}${amt}`), reason, tone: amt > 0 ? "up" : "down" });
  };
  if (eff.affinity && ev.npc) bump(ev.npc, eff.affinity);
  if (eff.affinityAll) for (const id of Object.keys(s.npcs)) bump(id, eff.affinityAll);
  if (eff.kindAffinity) for (const id of Object.keys(s.npcs)) if (character(id).temperament === "kind") bump(id, eff.kindAffinity);
  const items = [...(eff.items ?? [])];
  if (eff.randomEpicAccessory) {
    items.push(pick(rng, ITEMS.filter((x) => x.slot === "accessory" && x.rarity === "epic")).id);
  }
  for (const id of items) {
    const name = item(id).name[s.lang];
    if (giveItem(s, id) === "ok") changes.push({ label: T.got(name), reason, tone: "up" });
    else changes.push({ label: TXT[s.lang].bagFull(name), reason, tone: "down" });
  }
  if (eff.darkShop) s.shop = makeDarkShop(s, rng, "event");
  s.rng = rng.seed;
}

function concludeEvent(s: GameState, ev: EventDef, outcome: OutcomeId, changes: ChangeView[]) {
  const o = ev.outcomes[outcome];
  s.seg.outcome = outcome;
  if (!o) return;
  if (ev.npc && s.npcs[ev.npc] && (outcome === "cooperate" || outcome === "refuse" || outcome === "betray")) {
    s.npcs[ev.npc].relation = outcome === "betray" ? "betrayed" : outcome;
  }
  applyEffects(s, ev, o.effects, o.label[s.lang], changes, ev.kind !== "alignment");
  if (o.onWin && s.seg.combat?.status === "won") applyEffects(s, ev, o.onWin, o.label[s.lang], changes, true);
  if (ev.kind !== "alignment") s.history.push({ day: s.day, map: s.seg.map ?? "", event: ev.id, outcome });
}

// ---------------------------------------------------------------------------
// 物語の1場面 (AI を1回呼ぶ)
// ---------------------------------------------------------------------------

function npcBrief(s: GameState, ids: string[], betrayer: string | null) {
  return ids.map((id) => {
    const c = character(id);
    return {
      id,
      name: c.name[s.lang],
      role: c.role[s.lang],
      speech: c.speech[s.lang],
      personality: c.personality[s.lang],
      affinity: s.npcs[id]?.affinity ?? 0,
      betrayHint: id === betrayer,
    };
  });
}

/** 修道院の告解: ミラがなぜ塔の造りを知りたいのかを見せる */
function confessionBeats(s: GameState, b: SceneBrief) {
  const T = TXT[s.lang];
  b.beats.push(T.anselmIntro);
  const secret = s.characterId === "rian" && !s.flags.mira_tells_truth;
  if (secret) {
    b.beats.push(T.miraHalf);
    b.extra.push(T.miraHalfRule);
  } else b.beats.push(T.miraClear);
}

function blankBrief(s: GameState, title: L | string, premise: L | string, goal: L | string, place: string): SceneBrief {
  const t = (x: L | string) => (typeof x === "string" ? x : x[s.lang]);
  return {
    segKind: s.seg.kind,
    eventId: null,
    eventKind: null,
    title: t(title),
    premise: t(premise),
    goal: t(goal),
    place,
    step: s.seg.step,
    total: s.seg.total,
    isConclusion: false,
    outcomeLabel: null,
    outcome: null,
    needsCombatChoice: false,
    combatNext: null,
    fixedChoices: null,
    fixedIds: null,
    npcs: [],
    enemy: null,
    lastCombat: s.lastCombat
      ? { enemy: enemyDef(s.lastCombat.enemy).name[s.lang], result: s.lastCombat.result, rounds: s.lastCombat.rounds, revived: s.lastCombat.revived }
      : null,
    choiceText: null,
    extra: [],
    beats: [],
  };
}

function placeName(s: GameState, id: string | null): string {
  if (!id) return "";
  const m = MAPS.find((x) => x.id === id);
  if (m) return m.name[s.lang];
  return CAPITAL_PLACES.find((p) => p.id === id)?.name[s.lang] ?? id;
}

/** この場面でコードが決めること (結果・戦闘・固定の選択肢) をまとめる。結果の効果もここで反映する */
export function buildBrief(s: GameState, choiceText: string | null, changes: ChangeView[]): SceneBrief {
  const T = TXT[s.lang];
  const sg = s.seg;
  const enemyName = (id: string) => enemyDef(id).name[s.lang];
  let b: SceneBrief;

  switch (sg.kind) {
    case "opening": {
      b = blankBrief(s, T.opening, OPENING, PREMISE, placeName(s, "castle_gate"));
      b.npcs = npcBrief(s, [companionOf(s.characterId)], null);
      if (sg.step === 1) {
        if (s.characterId === "rian") b.beats.push(T.kingHint); // 王の生存の伏線 (ミラは知っている)
        b.enemy = enemyName("pursuer");
        b.extra.push(s.lang === "ja" ? "どの選択肢を選んでも、この後すぐ宰相の追っ手が襲ってくる（チュートリアルの戦闘）。追っ手の気配を場面に入れること。" : "어느 선택지를 골라도 이 뒤 곧바로 재상의 추격대가 덮쳐 온다(튜토리얼 전투). 추격대의 기척을 장면에 넣을 것.");
      } else {
        b.isConclusion = true;
        b.outcomeLabel = T.escaped;
        b.outcome = "done";
      }
      break;
    }
    case "align": {
      const ev = eventDef(sg.id);
      b = blankBrief(s, ev.title, ev.premise, ev.goal, placeName(s, sg.map));
      b.eventId = ev.id;
      b.eventKind = ev.kind;
      b.npcs = npcBrief(s, ev.npcs, null);
      if (sg.step >= sg.total && !sg.applied) {
        sg.applied = true;
        concludeEvent(s, ev, "done", changes);
        b.isConclusion = true;
        b.outcome = "done";
        b.outcomeLabel = ev.outcomes.done!.label[s.lang];
      }
      break;
    }
    case "event": {
      const ev = eventDef(sg.id);
      b = blankBrief(s, ev.title, ev.premise, ev.goal, placeName(s, sg.map));
      b.eventId = ev.id;
      b.eventKind = ev.kind;
      b.npcs = npcBrief(s, ev.npcs, sg.betrayIntent ? ev.npc ?? null : null);
      const cmb = ev.combat;
      if (cmb) b.enemy = enemyName(cmb.enemy);
      const status = sg.combat?.status ?? "none";
      if (ev.id === "mo_confession" && sg.step === 1) confessionBeats(s, b);

      if (cmb?.start === "start" && sg.step === 1 && status === "none") {
        b.combatNext = enemyName(cmb.enemy);
        break;
      }
      if (ev.decision && sg.step === ev.decision.step && !sg.outcome) {
        b.fixedChoices = ev.decision.options.map((o) => o.label[s.lang]);
        b.fixedIds = ev.decision.options.map((_, i) => `decide${i}` as FixedChoice);
        break;
      }
      if (sg.step >= sg.total) {
        const outcome = sg.applied && sg.outcome ? sg.outcome : decideOutcome(s, ev);
        const betrayFight = outcome === "betray" && cmb?.start === "betrayal" && status === "none";
        if (!sg.applied) {
          concludeEvent(s, ev, outcome, changes);
          sg.applied = true;
        }
        b.outcome = outcome;
        b.outcomeLabel = ev.outcomes[outcome]?.label[s.lang] ?? null;
        if (betrayFight) {
          // 裏切りの場面 → 戦闘 → 余韻の場面 (区間を1つ延ばす)
          sg.total += 1;
          sg.combat = { enemy: cmb!.enemy, status: "none" };
          b.combatNext = enemyName(cmb!.enemy);
        } else {
          b.isConclusion = true;
        }
        break;
      }
      b.needsCombatChoice = cmb?.start === "choice" && status === "none";
      break;
    }
    case "interlude": {
      b = blankBrief(s, T.interlude, T.interludePremise, T.backNear, placeName(s, "castle_gate"));
      const before = s.hp;
      s.hp = Math.min(derived(s).maxHp, s.hp + INTERLUDE_REST);
      if (s.hp > before) changes.push({ label: `${STAT_NAMES[s.lang].hp} +${s.hp - before}`, reason: T.backNear, tone: "up" });
      b.isConclusion = true;
      b.outcome = "done";
      b.outcomeLabel = T.backNear;
      break;
    }
    case "entry": {
      const f = s.flags;
      const route = f.baren_ally ? "baren" : f.drain_route ? "drain" : f.forged_pass ? (s.mind >= 40 ? "pass" : "pass_fail") : "force";
      s.finale.route = route;
      b = blankBrief(s, T.entry, PREMISE, T.entry, placeName(s, route === "drain" ? "drain" : "castle_gate"));
      b.extra.push(FINALE_ROUTE[s.lang][route]);
      if (f.gren_betrayed) b.extra.push(s.lang === "ja" ? "グレンが情報を流したため、城門の警備が厚い。" : "그렌이 정보를 흘려 성문 경비가 삼엄하다.");
      b.npcs = npcBrief(s, route === "baren" ? ["baren"] : [], null);
      if (route === "pass_fail" || route === "force") {
        sg.combat = { enemy: "gate_guard", status: "none" };
        b.combatNext = enemyName("gate_guard");
      } else {
        b.fixedChoices = [T.toTower, T.toThrone];
      }
      break;
    }
    case "inside": {
      b = blankBrief(s, T.inside, PREMISE, T.inside, placeName(s, "castle_gate"));
      b.fixedChoices = [T.toTower, T.toThrone];
      break;
    }
    case "tower": {
      const f = s.flags;
      b = blankBrief(s, T.tower, PREMISE, T.toTower, placeName(s, "north_tower"));
      b.npcs = npcBrief(s, ["edric"], null);
      if (f.tower_key || f.baren_ally) {
        s.finale.tower = "key";
        f.king_rescued = true;
        changes.push({ label: CHANGE_TEXT[s.lang].flag(FLAG_NAMES.king_rescued[s.lang]), reason: T.tower, tone: "up" });
        b.extra.push(s.lang === "ja" ? "鍵で北の塔の扉を開け、地下牢の王を救い出す。戦闘はない。" : "열쇠로 북탑 문을 열고 지하 감옥의 왕을 구해 낸다. 전투는 없다.");
        b.isConclusion = true;
        b.outcome = "rescued";
        b.outcomeLabel = FLAG_NAMES.king_rescued[s.lang];
      } else {
        sg.combat = { enemy: "tower_guard", status: "none" };
        b.combatNext = enemyName("tower_guard");
        b.extra.push(
          s.lang === "ja"
            ? `鍵がないので看守と戦うしかない。${f.tower_layout ? "塔の構造を知っているので、看守の隙をつける。" : ""}`
            : `열쇠가 없어 간수와 싸울 수밖에 없다. ${f.tower_layout ? "탑의 구조를 알고 있어 간수의 빈틈을 노릴 수 있다." : ""}`,
        );
      }
      break;
    }
    case "throne": {
      const f = s.flags;
      b = blankBrief(s, T.throne, PREMISE, T.throne, placeName(s, "throne_hall"));
      b.npcs = npcBrief(s, f.king_rescued ? ["volg", "edric"] : ["volg"], null);
      sg.combat = { enemy: "imperial_blade", status: "none" };
      b.combatNext = enemyName("imperial_blade");
      const ja = s.lang === "ja";
      b.extra.push(
        strongEvidence(f)
          ? ja ? "強い証拠（密約書など）を人々の前に突きつける。" : "강한 증거(밀약서 등)를 사람들 앞에 내민다."
          : f.regent_order || f.spy_confession || f.treaty_proof
            ? ja ? "証拠は弱く、人々は半信半疑だ。" : "증거가 약해 사람들은 반신반의한다."
            : ja ? "証拠はない。" : "증거는 없다.",
      );
      if (f.king_rescued) b.extra.push(ja ? "救い出した王が姿を現す。" : "구해 낸 왕이 모습을 드러낸다.");
      if (f.heir_proof && (f.mira_tells_truth || s.characterId === "mira")) b.extra.push(ja ? "リアンの出生の秘密が明かされる。" : "리안의 출생의 비밀이 밝혀진다.");
      if (f.rebels_join) b.extra.push(ja ? "ロウの義賊たちが加勢に駆けつける。" : "로우의 의적들이 가세하러 달려온다.");
      if (f.knights_join) b.extra.push(ja ? "騎士団の生き残りが隣に並ぶ。" : "기사단의 생존자들이 곁에 선다.");
      b.extra.push(ja ? "追い詰められたヴォルグが帝国の剣士をけしかける。場面の終わりで最後の戦いが始まる。" : "궁지에 몰린 볼그가 제국의 검사를 내보낸다. 장면 끝에서 마지막 싸움이 시작된다.");
      break;
    }
  }
  b!.step = sg.step;
  b!.total = sg.total;
  b!.choiceText = choiceText;
  return b!;
}

function toChoices(s: GameState, b: SceneBrief, p: TurnProposal): Choice[] {
  const prefix = `t${s.turn}c`;
  if (b.fixedChoices) {
    const kinds: Choice["fixed"][] = b.fixedIds ?? ["to_tower", "to_throne"];
    return b.fixedChoices.map((text, i) => ({
      id: `${prefix}${i + 1}`,
      text,
      tag: i === 0 ? "bold" : "careful",
      action: "move",
      target: "none",
      moral: "neutral",
      moralSize: "small",
      startsCombat: false,
      fixed: kinds[i],
    }));
  }
  if (!wantsChoices(b)) return [];
  const cs: Choice[] = p.choices.slice(0, 3).map((c, i) => ({
    id: `${prefix}${i + 1}`,
    text: c.text,
    tag: c.tag,
    action: c.action,
    target: c.target,
    moral: c.moral,
    moralSize: c.moral_size,
    startsCombat: b.needsCombatChoice && c.starts_combat,
  }));
  // 戦闘が「選択」の事件では、戦闘につながる選択肢を必ず1つ入れる (なければコードが直す)
  if (b.needsCombatChoice && !cs.some((c) => c.startsCombat) && cs.length) {
    const i = Math.max(0, cs.findIndex((c) => c.action === "attack" || c.tag === "bold"));
    cs[i].startsCombat = true;
  }
  if (b.needsCombatChoice) {
    let seen = false;
    for (const c of cs) {
      if (c.startsCombat && seen) c.startsCombat = false;
      if (c.startsCombat) seen = true;
    }
  }
  return cs;
}

async function storyStep(s: GameState, choiceText: string | null, ai: AiPort, changes: ChangeView[]): Promise<string> {
  s.phase = "story";
  s.seg.step += 1;
  s.turn += 1;
  const b = buildBrief(s, choiceText, changes);
  if (s.arrived) {
    b.extra.unshift(TXT[s.lang].fated(b.place));
    s.arrived = false;
  }
  const p = await ai.turn(s, b);
  const v = validateProposal(s, b, p);
  changes.push(...applyChanges(s, v.fatal.length ? [] : v.accepted));
  if (p.summary_update && p.summary_update.trim()) s.summary = [...p.summary_update.trim()].slice(0, SUMMARY_MAX).join("");
  s.recent = [...s.recent, { turn: s.turn, choice: choiceText, scene: p.scene }].slice(-RECENT_SCENES);
  s.lastCombat = null;
  s.choices = toChoices(s, b, p);
  s.pending = s.choices.length ? null : b.combatNext ? "combat" : "advance";

  // 物語の場面でも体力・精神力が尽きれば倒れる
  if (s.hp <= 0 || s.mind <= 0) {
    const r = tryRevive(s);
    if (r) changes.push({ label: CHANGE_TEXT[s.lang].revive, reason: "", tone: "up" });
    else {
      s.choices = [];
      s.endReason = "down";
      s.pending = "ending";
    }
  }
  if (s.turn >= MAX_TURNS && s.pending !== "ending" && s.seg.kind !== "throne") {
    s.choices = [];
    s.endReason = "turn_limit";
    s.pending = "ending";
  }
  s.progress = computeProgress(s);
  return p.scene;
}

export function needsSummaryUpdate(s: GameState): boolean {
  return s.turn > 1 && s.turn % SUMMARY_EVERY === 0;
}

// ---------------------------------------------------------------------------
// エンディング
// ---------------------------------------------------------------------------

const END_REASON: Record<Lang, Record<EndReason, string>> = {
  ja: { boss_win: "帝国の剣士に勝った", boss_flee: "最後の戦いから逃れた", down: "力尽きて倒れた", entry_fail: "王都に入れなかった", turn_limit: "時間切れで即位式に間に合わなかった" },
  ko: { boss_win: "제국의 검사를 이겼다", boss_flee: "마지막 싸움에서 빠져나왔다", down: "힘이 다해 쓰러졌다", entry_fail: "왕도에 들어가지 못했다", turn_limit: "시간이 다해 즉위식에 늦었다" },
};

export async function finishGame(s: GameState, reason: EndReason, ai: AiPort) {
  const famId = decideFamily(s, reason);
  const fam = endingFamily(famId);
  const brief: EndingBrief = {
    family: fam.id,
    familyTitle: fam.title[s.lang],
    category: fam.category,
    skeleton: fam.skeleton[s.lang],
    reason: END_REASON[s.lang][reason],
  };
  const e = await ai.ending(s, brief);
  s.ending = {
    family: fam.id,
    familyTitle: fam.title[s.lang],
    category: fam.category,
    title: e.title || fam.title[s.lang],
    text: e.text,
    keyChoice: e.key_choice,
  };
  s.endReason = reason;
  s.ended = true;
  s.phase = "ended";
  s.pending = null;
  s.choices = [];
  s.progress = 100;
}

/** 乱数を使う小さな関数 (テスト用に公開) */
export const _internal = { next, alignStage };
