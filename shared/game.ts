// 게임의 흐름 (시작 → 단계별 지도와 사건 → 단계 끝의 짐승 → 수도의 최종장 → 결말).
// 상태의 주인은 이 코드 하나다. 장면의 글은 미리 써 둔 글 (shared/story) 에서 고른다 (AiPort).
// 지도·싸움·상점·사건 추첨·배신 판정·결말 계열은 모두 여기서 코드가 정한다.

import { combatIntro } from "./data/engage";
import { combatRound, startCombat, type CombatOpts } from "./combat";
import { endingFamily } from "./data/endings";
import { bMoral } from "./data/moral";
import { ALIGN_EVENTS, eventDef, EVENTS, QUIET_DAY, type Cond, type Effect, type EventDef, type OutcomeId } from "./data/events";
import { BAG_MAX, item, ITEMS } from "./data/items";
import { midBoss, MIDBOSSES } from "./data/midbosses";
import { TIERS, enemy as enemyDef } from "./data/enemies";
import { CAPITAL_PLACES, character, mapDef, MAPS, OPENING, PREMISE, WORLD_ID, type PlayableId } from "./data/world";
import { CHANGE_TEXT, FLAG_NAMES, STAT_NAMES, type L, type Lang } from "./i18n";
import type { EndingBrief, EndingProposal, SceneBrief, TurnProposal } from "./proposal";
import { chance, next, pick, weighted, type Rng } from "./rng";
import { affinityGainMult, alignStage, BASE, betrayChance, clamp, computeProgress, decideFamily, derived, initialAffinity, MAX_TURNS, mindLoss, THRESHOLDS, tryRevive } from "./rules";
import { V2 } from "./data/eventsV2";
import { castOf, rollCameo } from "./cast";
import { heroName, remember, spreadRumors } from "./memory";
import { aftermathNotes, bChoice, bChoices, drainGuided, gateAftermath } from "./deep";
import { beastOpts, devilOpts, evidenceCount, slainCount, trueFormOpen, walterOpts, BEAST_BOUNTY } from "./beasts";
import { storyLabel } from "./story";
import { bondList, pickReunion, recordBonds, reunionAt } from "./reunion";
import { buy, equip, giveItem, makeDarkShop, makeShop, rollMerchant, sell, useItem } from "./shop";
import type { Action, ChangeView, Choice, EndReason, FixedChoice, GameState, Segment, TurnView } from "./types";
import { wantsChoices } from "./validate";

export const DECISION_ALIGN = 15;
export const RECENT_SCENES = 4;
export const PRE_CAPITAL_MERCHANT = true;
/** 即位式の前夜に野営して回復する体力 */
export const INTERLUDE_REST = 30;
/** 北の塔: 鍵があれば灰の騎士は手負い (この体力から) */
export const KNIGHT_KEY_HP = 60;
/** 北の塔で王を救うと、一行の体力が回復する */
export const TOWER_HEAL = 30;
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


/** 코드가 내는 짧은 문구 (선택지와 변화 알림) */
const TXT = {
  ja: {
    opening: "赤い月まで六日",
    escaped: "狼を退け、王都を発った",
    midboss: (e: string) => `立ちはだかる${e}`,
    midbossGoal: (e: string) => `${e}と向き合う`,
    midbossWin: (e: string) => `${e}を倒した`,
    midbossFled: (e: string) => `${e}の前から逃れた`,
    beastKill: "心臓を切り取る",
    beastSpare: "剣を収める",
    bounty: "獣の心臓の前金",
    campRest: "火を見つめて休む",
    campWatch: "剣を研ぎながら見張る",
    campTalk: "火のそばで休んだ",
    campWatched: "ひとりで見張りに立った",
    interlude: "赤い月の前夜",
    backNear: "王都の近くで、夜明けを待つ",
    entry: "入城",
    inside: "城壁の内側",
    tower: "鐘楼の地下牢",
    throne: "大聖堂の祭壇",
    toTower: "鐘楼の地下牢へ行き、イルサを探す",
    toThrone: "まっすぐ大聖堂の祭壇へ向かう",
    moralReason: (t: string) => `「${t}」を選んだ`,
    mindRest: "次の土地へ移って一息ついた",
    sealDown: "祭壇の下へ降りて、立ち向かう",
    sealFace: "背を向けて、大聖堂を出る",
    pitRest: "祭壇の下で息を整えた",
    bagFull: (i: string) => `鞄がいっぱいで${i}を持てなかった`,
  },
  ko: {
    opening: "붉은 달까지 엿새",
    escaped: "늑대를 물리치고 수도를 떠났다",
    midboss: (e: string) => `막아서는 ${e}`,
    midbossGoal: (e: string) => `${e}와 맞선다`,
    midbossWin: (e: string) => `${e}를 쓰러뜨렸다`,
    midbossFled: (e: string) => `${e} 앞에서 달아났다`,
    beastKill: "심장을 도려낸다",
    beastSpare: "칼을 거둔다",
    bounty: "짐승의 심장에 걸린 선금",
    campRest: "불을 바라보며 쉰다",
    campWatch: "칼을 갈며 망을 본다",
    campTalk: "불 곁에서 쉬었다",
    campWatched: "혼자 망을 봤다",
    interlude: "붉은 달 전야",
    backNear: "수도 근처에서 새벽을 기다린다",
    entry: "입성",
    inside: "성벽 안쪽",
    tower: "종탑 지하 감옥",
    throne: "대성당 제단",
    toTower: "종탑 지하 감옥으로 가서 이르사를 찾는다",
    toThrone: "곧장 대성당 제단으로 간다",
    moralReason: (t: string) => `「${t}」을(를) 골랐다`,
    mindRest: "다음 땅으로 옮기며 한숨 돌렸다",
    sealDown: "제단 아래로 내려가 맞선다",
    sealFace: "등을 돌려 대성당을 나선다",
    pitRest: "제단 아래에서 숨을 골랐다",
    bagFull: (i: string) => `가방이 가득 차서 ${i}을(를) 챙기지 못했다`,
  },
} satisfies Record<Lang, unknown>;

// ---------------------------------------------------------------------------
// 처음 상태
// ---------------------------------------------------------------------------

/** 시작 장면의 개수 */
export const OPENING_VARIANTS = 1;
/** 판마다 다른 시작 장면: 시드에서 고른다 (난수는 쓰지 않아 그 뒤의 전개는 그대로다) */
export function openingVariantOf(seed: number): number {
  const x = Math.imul((seed | 0) ^ 0x9e3779b9, 0x85ebca6b) >>> 0;
  return (x >>> 16) % OPENING_VARIANTS;
}

export function createInitialState(characterId: PlayableId, lang: Lang, seed: number): GameState {
  const b = BASE[characterId];
  const s: GameState = {
    v: 3,
    lang,
    worldId: WORLD_ID,
    characterId,
    rng: seed | 0,
    openingVariant: openingVariantOf(seed),
    turn: 0,
    day: 1,
    tier: 1,
    phase: "story",
    pending: null,
    seg: seg("opening", "opening", null, 3),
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
    omens: 0,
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
    knows: [],
    progress: 0,
    finale: { route: null, tower: null },
    endReason: null,
    ending: null,
    ended: false,
  };
  return s;
}

/** 시작 장면의 싸움 상대 */
const OPENING_FOE = "plague_wolf";
/** 밤에 쉬거나 망을 볼 때의 회복 */
export const CAMP_REST_MIND = 5;
export const CAMP_WATCH_HP = 5;

/** 中ボスに勝ったあとの回復 */
export const MIDBOSS_HEAL = 15;
/** 중간 보스가 서는 단계 */
export const MIDBOSS_TIERS: number[] = [2, 4, 5];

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
      if (combatDone) afterCombat(s, changes);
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
    case "sell": {
      if (s.phase !== "shop") fail();
      const g = sell(s, action.itemId);
      if (g === null) fail();
      changes.push({ label: `${STAT_NAMES[s.lang].gold} +${g}`, reason: item(action.itemId).name[s.lang], tone: "up" });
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
    // 결단은 한 판에 몇 번뿐이므로 무겁게 센다
    const d = (c.moral === "good" ? 1 : -1) * (c.fixed ? DECISION_ALIGN : c.moralSize === "big" ? 10 : 5);
    changeAlignment(s, d, TXT[s.lang].moralReason(c.text), changes);
  }
  // 사건 안에서 나쁜 수단을 골랐다면, 그 사건의 인물은 협박당했다고 기억한다
  if (c.moral === "evil" && s.seg.kind === "event" && !c.fixed) s.seg.threat = true;
  if (c.fixed) {
    switch (c.fixed) {
      case "to_tower":
        s.seg = seg("tower", "tower", "north_tower", 1);
        return storyStep(s, c.text, ai, changes);
      case "to_throne":
        s.finale.tower = "skipped";
        s.seg = throneSeg(s);
        return storyStep(s, c.text, ai, changes);
      case "seal_down":
        s.seg = seg("throne", "devil_true", "throne_hall", 1);
        return storyStep(s, c.text, ai, changes);
      case "seal_face":
        // 풀려난 악마에게 등을 돌린다: 떠나는 결말
        s.endReason = "boss_flee";
        s.pending = "ending";
        return "";
      case "beast_kill":
      case "beast_spare": {
        // 쓰러뜨린 짐승의 심장을 도려낼지, 칼을 거둘지
        const id = s.seg.id;
        const kill = c.fixed === "beast_kill";
        const flag = `${kill ? "slain" : "spared"}_${id}`;
        s.flags[flag] = true;
        changes.push({ label: CHANGE_TEXT[s.lang].flag(FLAG_NAMES[flag]?.[s.lang] ?? flag), reason: c.text, tone: "info" });
        if (kill) {
          const g = Math.round(BEAST_BOUNTY * TIERS[s.tier].gold);
          s.gold += g;
          changes.push({ label: `${STAT_NAMES[s.lang].gold} +${g}`, reason: TXT[s.lang].bounty, tone: "up" });
        }
        return storyStep(s, c.text, ai, changes);
      }
      case "camp_talk":
      case "camp_watch": {
        // 밤: 불 곁에서 쉬면 정신력, 망을 보면 체력
        const T = TXT[s.lang];
        const N = STAT_NAMES[s.lang];
        s.seg.camped = true;
        s.campNote = campLine(s, c.fixed === "camp_talk");
        if (c.fixed === "camp_talk") {
          const before = s.mind;
          s.mind = Math.min(100, s.mind + CAMP_REST_MIND);
          if (s.mind > before) changes.push({ label: `${N.mind} +${s.mind - before}`, reason: T.campTalk, tone: "up" });
        } else {
          const before = s.hp;
          s.hp = Math.min(derived(s).maxHp, s.hp + CAMP_WATCH_HP);
          if (s.hp > before) changes.push({ label: `${N.hp} +${s.hp - before}`, reason: T.campWatched, tone: "up" });
        }
        return advance(s, ai, changes);
      }
      case "a0":
      case "a1":
      case "a2":
        return onApproach(s, Number(c.fixed[1]), c.text, ai, changes);
      case "b0":
      case "b1":
      case "b2":
      case "b3": {
        const ev = eventDef(s.seg.id);
        const i = Number(c.fixed[1]);
        const opt = bChoice(ev.id, i);
        if (!opt || (opt.hidden && !bChoices(s, ev.id)[i]?.hidden)) throw new ActionError("bad_action");
        s.seg.bPick = i;
        // 결단의 대가는 바로 치른다 (쉬운 정답은 없다)
        if (opt.cost) {
          const { consume, ...eff } = opt.cost;
          if (consume) {
            const k = s.bag.indexOf(consume);
            if (k >= 0) {
              s.bag.splice(k, 1);
              changes.push({ label: CHANGE_TEXT[s.lang].used(item(consume).name[s.lang]), reason: c.text, tone: "info" });
            }
          }
          if (Object.keys(eff).length) applyEffects(s, ev, eff, c.text, changes, false);
        }
        if (opt.outcome) s.seg.outcome = opt.outcome;
        if (opt.omen) gainOmen(s, opt.omen, changes);
        if (opt.betray) {
          const rng = { seed: s.rng };
          if (opt.betray > 0 && !s.seg.betrayIntent && chance(rng, opt.betray)) s.seg.betrayIntent = true;
          if (opt.betray < 0 && s.seg.betrayIntent && chance(rng, -opt.betray)) s.seg.betrayIntent = false;
          s.rng = rng.seed;
        }
        if (opt.fight && ev.combat && s.seg.combat?.status === "none") {
          s.seg.combat.status = "pending";
          beginCombat(s, ev.combat.enemy, eventCombatOpts(s), c.text);
          return "";
        }
        return storyStep(s, c.text, ai, changes);
      }
    }
  }
  if (s.seg.kind === "opening" && s.seg.step === 1 && s.seg.total < 3) {
    s.seg.combat = { enemy: OPENING_FOE, status: "pending" };
    beginCombat(s, OPENING_FOE, { fixedHp: 15 }, c.text);
    return "";
  }
  if (c.startsCombat && s.seg.combat && s.seg.combat.status === "none") {
    s.seg.combat.status = "pending";
    beginCombat(s, s.seg.combat.enemy, undefined, c.text);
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
      beginCombat(s, sc.enemy, s.seg.kind === "event" ? eventCombatOpts(s) : s.seg.kind === "opening" ? { fixedHp: 15 } : finaleCombatOpts(s, sc.enemy));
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

function beginCombat(s: GameState, enemyId: string, opts?: CombatOpts, choice?: string | null) {
  const c = startCombat(s, enemyId, opts);
  c.intro = combatIntro(s, enemyId, choice);
  s.choices = [];
  s.pending = null;
}

/** 사건 밖의 싸움 (짐승·최종장) 에서, 지금까지의 선택이 싸움을 어떻게 바꾸는가 */
export function finaleCombatOpts(s: GameState, enemyId: string): CombatOpts {
  const f = s.flags;
  if (midBoss(enemyId)) return beastOpts(s, enemyId);
  if (enemyId === "gate_guard") {
    // 성문의 재회: 은혜라면 성기사가 줄고, 원한이라면 는다. 사건의 뒤끝도 더한다
    const r = reunionAt(s, "gate");
    const base = r ? (r.kind === "helped" ? -20 : 10) : 0;
    return { hpAdd: base + gateAftermath(f) };
  }
  if (enemyId === "walter") return walterOpts(s, s.seg.kind === "tower", reunionAt(s, "tower"));
  if (enemyId === "devil") return devilOpts(s, reunionAt(s, "throne"));
  return {};
}

/** 싸움이 끝난 뒤 (「다음」을 눌렀을 때) 의 처리 */
function afterCombat(s: GameState, changes: ChangeView[]) {
  const c = s.combat!;
  const result = c.result!;
  s.lastCombat = { enemy: c.enemy, result, rounds: c.round, revived: s.revived };
  s.combat = null;
  s.phase = "story";
  s.choices = [];
  const sc = s.seg.combat;
  if (sc) sc.status = result === "win" ? "won" : result === "flee" ? "fled" : "lost";

  // 숨은 보스: 이기면 숨은 결말, 지면 악마가 풀려난다
  if (c.enemy === "devil_true" || c.enemy === "devil_bound") {
    if (result === "win") {
      s.flags[c.enemy === "devil_bound" ? "rebound" : "true_slain"] = true;
      s.hp = Math.max(1, s.hp);
      s.endReason = "boss_win";
    } else {
      s.flags.true_fled = true;
      s.endReason = "down";
    }
    s.pending = "ending";
    return;
  }
  if (result === "lose" && !c.duel) {
    s.endReason = "down";
    s.pending = "ending";
    return;
  }
  switch (s.seg.kind) {
    case "entry":
      if (result === "win" || s.finale.route === "drain") {
        s.seg = seg("inside", "inside", "castle_gate", 1);
        s.pending = "story";
      } else {
        s.endReason = "entry_fail";
        s.pending = "ending";
      }
      return;
    case "tower":
      if (result === "win") {
        s.flags.irsa_freed = true;
        s.flags.walter_down = true;
        const before = s.hp;
        s.hp = Math.min(derived(s).maxHp, s.hp + TOWER_HEAL);
        changes.push({ label: CHANGE_TEXT[s.lang].flag(FLAG_NAMES.irsa_freed[s.lang]), reason: "", tone: "up" });
        if (s.hp > before) changes.push({ label: `${STAT_NAMES[s.lang].hp} +${s.hp - before}`, reason: FLAG_NAMES.irsa_freed[s.lang], tone: "up" });
      }
      s.finale.tower = "fight";
      s.seg = throneSeg(s);
      s.pending = "story";
      return;
    case "throne":
      if (result !== "win") {
        s.endReason = "boss_flee";
        s.pending = "ending";
        return;
      }
      if (c.enemy === "walter") {
        s.flags.walter_down = true;
        s.seg = throneSeg(s);
      } else {
        s.flags.boss_win = true;
        if (!trueFormOpen(s)) {
          s.endReason = "boss_win";
          s.pending = "ending";
          return;
        }
        s.seg = seg("throne", "seal", "throne_hall", 1);
      }
      s.pending = "story";
      return;
  }
  s.pending = "story";
}

// ---------------------------------------------------------------------------
// 性向
// ---------------------------------------------------------------------------

function changeAlignment(s: GameState, delta: number, _reason: string, _changes: ChangeView[]) {
  const before = s.alignment;
  s.alignment = clamp(before + delta, -100, 100);
  const d = s.alignment - before;
  if (!d) return;
  // 性向の数値は画面に出さない (変化の一覧にも載せない)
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
    cands.map((e) => ({ item: e, weight: e.weight * (e.weightMods ?? []).reduce((m, w) => (condOk(s, w.if) ? m * w.mult : m), 1) })),
  );
  return picked ?? QUIET_DAY;
}

/** 行き先はプレイヤーが選ばない。今の段階の3つのマップから運命 (乱数) で決まる */
export function pickMap(s: GameState, rng: { seed: number }): string {
  const cands = MAPS.filter((m) => m.tier === s.tier && !s.visited.includes(m.id));
  return pick(rng, cands).id;
}

async function travel(s: GameState, ai: AiPort, changes: ChangeView[]): Promise<string> {
  // マップを移るあいだに、前に会った人物へ噂が届く
  const last = s.history.at(-1);
  if (last) {
    const ev = eventDef(last.event);
    spreadRumors(s, last.map, ev.title[s.lang], (last.outcome ? ev.outcomes[last.outcome]?.label : undefined)?.[s.lang] ?? null);
  }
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
  const sg = seg("event", ev.id, mapId, V2[ev.id] ? 5 : 2);
  if (ev.combat) sg.combat = { enemy: ev.combat.enemy, status: "none" };
  for (const id of ev.npcs) {
    if (!s.npcs[id]) s.npcs[id] = { affinity: initialAffinity(s, id), met: true, relation: null };
  }
  if (ev.npc) sg.betrayIntent = chance(rng, betrayChance(s, ev.npc) * 100);
  if (V2[ev.id]) sg.cameo = rollCameo(ev.id, rng);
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
    // 이어서 다음 선악 사건, 없으면 예약해 둔 지도의 사건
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
  } else if (k === "event" && s.tier <= LAST_STAGE) {
    // 단계의 끝: 그 단계의 중간 보스 후보 가운데 하나가 막아선다. 후보가 없는 단계는 싸움 없이 밤을 맞는다 (상인은 그 뒤)
    const cands = MIDBOSSES.filter((m) => m.tier === s.tier);
    if (cands.length) s.seg = seg("midboss", pick(rng, cands).enemy.id, s.seg.map, 2);
    else {
      s.seg = seg("midboss", "none", s.seg.map, 2);
      s.seg.quiet = true;
      s.seg.step = 1;
    }
    s.rng = rng.seed;
    return storyStep(s, null, ai, changes);
  } else if (k === "midboss") {
    if (s.tier < LAST_STAGE) {
      // 상인이 올지는 결말 장면에서 정해 두었다 (그 장면에서 귀띔하려고)
      const shop = s.merchantNext ?? rollMerchant(s, rng);
      s.merchantNext = undefined;
      if (shop) s.shop = makeShop(s, rng, "map");
      s.tier = (s.tier + 1) as GameState["tier"];
      s.rng = rng.seed;
      if (s.shop) s.phase = "shop";
      else return travel(s, ai, changes);
    } else {
      s.tier = CAPITAL_TIER;
      s.day = 6;
      const inter = seg("interlude", "interlude", null, 1);
      if (s.pendingAlign.length) {
        // 마지막 사건에서 넘은 선악의 문턱도 놓치지 않는다
        const al = s.pendingAlign.shift()!;
        s.seg = seg("align", al, s.seg.map, 2);
        s.seg.queuedEvent = "interlude";
        s.queuedSeg = inter;
      } else s.seg = inter;
      s.rng = rng.seed;
      return storyStep(s, null, ai, changes);
    }
  } else if (k === "interlude") {
    // 수도 앞에서는 반드시 상인이 기다린다 (마지막 준비)
    if (PRE_CAPITAL_MERCHANT) {
      s.shop = makeShop(s, rng, "finale");
      s.phase = "shop";
    } else {
      s.rng = rng.seed;
      enterFinale(s);
      return storyStep(s, null, ai, changes);
    }
  } else if (k === "tower") {
    s.seg = throneSeg(s);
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

function decideOutcome(s: GameState, ev: EventDef): OutcomeId {
  const sc = s.seg.combat?.status;
  const chosen = s.seg.bPick !== undefined ? bChoice(ev.id, s.seg.bPick)?.outcome : undefined;
  if (chosen) {
    // 싸워서 졌거나 달아난 의뢰는 실패. 손잡기를 골라도, 배신할 마음인 인물은 배신한다
    if (ev.kind === "request" && (sc === "fled" || sc === "lost")) return "fail";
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
  // 策 (選択 A) で慎重に動いた発見事件は、けがが半分
  if (ev.kind === "discovery" && s.seg.approach === "wile" && hp < 0) hp = Math.round(hp / 2);
  if (eff.omen) gainOmen(s, eff.omen, changes);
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
  for (const [id, d] of Object.entries(eff.npcAffinity ?? {})) {
    if (!s.npcs[id]) s.npcs[id] = { affinity: initialAffinity(s, id), met: false, relation: null };
    bump(id, d);
  }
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
  // 選択 B の上乗せ・置き換えは、失敗・逃走・裏切りのときは使わない
  const opt = s.seg.bPick !== undefined ? bChoice(ev.id, s.seg.bPick) : undefined;
  const good = !["fail", "flee", "betray"].includes(outcome);
  applyEffects(s, ev, good && opt?.replace ? opt.replace : o.effects, o.label[s.lang], changes, ev.kind !== "alignment");
  if (good && opt?.extra) applyEffects(s, ev, opt.extra, o.label[s.lang], changes, true);
  if (o.onWin && s.seg.combat?.status === "won") applyEffects(s, ev, o.onWin, o.label[s.lang], changes, true);
  // マップの事件を終えるたびに兆しが1つ
  if (V2[ev.id]) gainOmen(s, 1, changes);
  recordBonds(s, ev, outcome, !!s.seg.threat, s.seg.combat?.status === "won");
  // 記憶カード: この事件の人物 (正史の人物・事件の人物) と相棒が、結果を覚える
  if (ev.kind !== "alignment") {
    const ja = s.lang === "ja";
    const t = ev.title[s.lang];
    const lbl = o.label[s.lang] + (s.seg.threat ? (ja ? "（脅されて従った）" : "(협박을 받아 따랐다)") : "");
    for (const id of [...ev.npcs, ...castOf(ev.id).map((c) => c.id)]) remember(s, id, ja ? `${heroName(s)}と「${t}」: ${lbl}` : `${heroName(s)}와 「${t}」: ${lbl}`);
  }
  if (ev.kind !== "alignment") s.history.push({ day: s.day, map: s.seg.map ?? "", event: ev.id, outcome });
}

/** 悪魔の兆し (真相の星は兆し2つで1つ) */
function gainOmen(s: GameState, n: number, _changes: ChangeView[]) {
  // 真相の段階は画面に出さない (兆しの数だけ数える)
  s.omens = (s.omens ?? 0) + n;
}

/** 選択 A: 正面 / 探る / 策・説得 */
async function onApproach(s: GameState, i: number, text: string, ai: AiPort, changes: ChangeView[]): Promise<string> {
  const sg = s.seg;
  const ev = eventDef(sg.id);
  const v = V2[ev.id];
  sg.approach = (["front", "probe", "wile"] as const)[i];
  if (sg.approach === "probe") gainOmen(s, 1, changes);
  if (sg.approach === "wile") {
    if (v?.wile) applyEffects(s, ev, v.wile, text, changes, true);
    // 策で動くと、その人物が割を食う (深掘り v3: 好感度 -5)
    if (ev.npc && s.npcs[ev.npc]) s.npcs[ev.npc].affinity = clamp(s.npcs[ev.npc].affinity + WILE_AFFINITY, -100, 100);
    if (sg.betrayIntent) {
      const rng = { seed: s.rng };
      if (chance(rng, 20)) sg.betrayIntent = false;
      s.rng = rng.seed;
    }
  }
  // 正面から行くと、その場で戦いになる
  if (sg.approach === "front" && ev.combat?.start === "choice" && sg.combat?.status === "none") {
    sg.combat.status = "pending";
    beginCombat(s, ev.combat.enemy, eventCombatOpts(s), text);
    return "";
  }
  return storyStep(s, text, ai, changes);
}

/** 事件の戦闘: 策で回り込んだなら先制 (敵は1ラウンド動かない) */
export const WILE_FIRST_STRIKE_UNTIL = 2;
/** 策で動いたとき、その事件の人物の好感度 */
export const WILE_AFFINITY = -5;
function eventCombatOpts(s: GameState): CombatOpts {
  // 策で回り込んだ先制は序盤 (1〜2段階) だけ。後半の敵は油断しない
  return s.seg.approach === "wile" && s.tier <= WILE_FIRST_STRIKE_UNTIL ? { foeSkip: 1 } : {};
}

/** 玉座の間: 兆しが十分なら、封印石へ降りる選択が先に出る */
function throneSeg(s: GameState): Segment {
  // 발터가 남아 있으면 제단 앞을 막아선다
  return seg("throne", s.flags.walter_down ? "devil" : "knight", "throne_hall", 1);
}

// ---------------------------------------------------------------------------
// 이야기의 한 장면
// ---------------------------------------------------------------------------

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
    tags: [],
  };
}

function placeName(s: GameState, id: string | null): string {
  if (!id) return "";
  const m = MAPS.find((x) => x.id === id);
  if (m) return m.name[s.lang];
  return CAPITAL_PLACES.find((p) => p.id === id)?.name[s.lang] ?? id;
}

/** 단계의 끝은 밤이다. 불 곁에서 쉴지, 망을 볼지 고른다 */
function campBrief(s: GameState, b: SceneBrief) {
  if (s.seg.camped) return;
  b.tags.push("camp");
  b.fixedChoices = [TXT[s.lang].campRest, TXT[s.lang].campWatch];
  b.fixedIds = ["camp_talk", "camp_watch"];
}

/** 이 장면에서 코드가 정하는 것 (결과·싸움·정해진 선택지) 을 모은다. 결과의 효과도 여기서 반영한다 */
export function buildBrief(s: GameState, choiceText: string | null, changes: ChangeView[]): SceneBrief {
  const T = TXT[s.lang];
  const sg = s.seg;
  const enemyName = (id: string) => enemyDef(id).name[s.lang];
  let b: SceneBrief;

  switch (sg.kind) {
    case "opening": {
      b = blankBrief(s, T.opening, OPENING[s.characterId], PREMISE, placeName(s, "castle_gate"));
      if (sg.step === 2 && sg.total >= 3) {
        // 고른 행동의 결과 → 싸움이 붙기까지 (다음은 싸움)
        sg.combat = { enemy: OPENING_FOE, status: "none" };
        b.enemy = enemyName(OPENING_FOE);
        b.combatNext = enemyName(OPENING_FOE);
      } else if (sg.step >= 3) {
        b.isConclusion = true;
        b.outcomeLabel = T.escaped;
        b.outcome = "done";
      }
      break;
    }
    case "midboss": {
      // 단계 끝의 중간 보스: 1 막아선다 → 싸움 → (짐승이면 심장을 벨지 고른다) → 여운과 밤
      const mb = midBoss(sg.id);
      const foe = mb?.enemy.name[s.lang] ?? "";
      b = blankBrief(s, mb ? T.midboss(foe) : T.campTalk, mb?.intro ?? "", mb ? T.midbossGoal(foe) : "", placeName(s, sg.map));
      if (mb && sg.step === 1) {
        sg.combat = { enemy: mb.enemy.id, status: "none" };
        b.enemy = foe;
        b.combatNext = foe;
        break;
      }
      const won = !!mb && sg.combat?.status === "won";
      if (won && !sg.applied) {
        sg.applied = true;
        // 이기면 한숨 돌린다 (체력·정신력 +15) 그리고 회복약을 하나 줍는다
        const before = s.hp;
        s.hp = Math.min(derived(s).maxHp, s.hp + MIDBOSS_HEAL);
        if (s.hp > before) changes.push({ label: `${STAT_NAMES[s.lang].hp} +${s.hp - before}`, reason: foe, tone: "up" });
        const mBefore = s.mind;
        s.mind = Math.min(100, s.mind + MIDBOSS_HEAL);
        if (s.mind > mBefore) changes.push({ label: `${STAT_NAMES[s.lang].mind} +${s.mind - mBefore}`, reason: foe, tone: "up" });
        const reward = s.tier <= 2 ? "potion" : "hi_potion";
        if (s.bag.length < BAG_MAX) {
          s.bag.push(reward);
          changes.push({ label: CHANGE_TEXT[s.lang].got(item(reward).name[s.lang]), reason: foe, tone: "up" });
        }
      }
      const decided = !!mb && (s.flags[`slain_${mb.enemy.id}`] || s.flags[`spared_${mb.enemy.id}`]);
      if (won && mb!.beast && !decided) {
        // 쓰러진 짐승 앞에서: 심장을 도려낼지, 칼을 거둘지
        sg.total = 3;
        b.tags.push("beast_down");
        b.fixedChoices = [T.beastKill, T.beastSpare];
        b.fixedIds = ["beast_kill", "beast_spare"];
        b.fixedMoral = ["neutral", "good"];
        break;
      }
      b.isConclusion = true;
      b.outcome = sg.quiet ? "done" : won ? "win" : "flee";
      b.outcomeLabel = sg.quiet ? "" : won ? T.midbossWin(foe) : T.midbossFled(foe);
      if (mb && s.flags[`slain_${mb.enemy.id}`]) b.tags.push("beast_killed");
      else if (mb && s.flags[`spared_${mb.enemy.id}`]) b.tags.push("beast_spared");
      campBrief(s, b);
      break;
    }
    case "align": {
      const ev = eventDef(sg.id);
      b = blankBrief(s, ev.title, ev.premise, ev.goal, placeName(s, sg.map));
      b.eventId = ev.id;
      b.eventKind = ev.kind;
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
      const cmb = ev.combat;
      if (cmb) b.enemy = enemyName(cmb.enemy);
      const status = sg.combat?.status ?? "none";
      const v = V2[ev.id];
      // 이 사건의 싸움에서 이기지 못했으면 (도망·패배) 남은 장면을 건너뛰고 바로 결말로 간다
      if (v && (status === "fled" || status === "lost") && sg.step < sg.total) sg.step = sg.total;
      if (v && sg.step === 3 && !sg.twisted) {
        if (v.twistEffect) applyEffects(s, ev, v.twistEffect, ev.title[s.lang], changes, false);
        sg.twisted = true;
      }
      // 싸움으로 시작하는 사건
      if (cmb?.start === "start" && sg.step === 1 && status === "none") {
        b.combatNext = enemyName(cmb.enemy);
        break;
      }
      // 선택 A
      if (v && sg.step === 2 && !sg.approach) {
        b.fixedChoices = v.a.map((x, i) => storyLabel(s, ev.id, "a", i) ?? x[s.lang]);
        b.fixedIds = ["a0", "a1", "a2"];
        break;
      }
      // 정면으로 가지 않았다면, 반전 장면의 끝에서 싸움이 붙는다
      if (v && sg.step === 3 && cmb?.start === "choice" && status === "none") {
        b.combatNext = enemyName(cmb.enemy);
        break;
      }
      // 선택 B
      if (v && sg.step === 4 && sg.bPick === undefined) {
        const bs = bChoices(s, ev.id);
        b.fixedChoices = bs.map((x, i) => storyLabel(s, ev.id, "b", i) ?? x.label[s.lang]);
        b.fixedIds = bs.map((_, i) => `b${i}` as FixedChoice);
        b.fixedMoral = bs.map((_, i) => bMoral(ev.id, i));
        if (bs.some((x) => x.hidden)) b.tags.push("hidden");
        break;
      }
      if (sg.step >= sg.total) {
        // 사건 뒤에 상인이 온다면, 이 장면에서 넌지시 귀띔한다 (단계 끝의 밤이 지난 뒤에 온다)
        if (s.merchantNext === undefined && s.tier < LAST_STAGE) {
          const rng = { seed: s.rng };
          s.merchantNext = rollMerchant(s, rng);
          s.rng = rng.seed;
        }
        const outcome = sg.applied && sg.outcome ? sg.outcome : decideOutcome(s, ev);
        const betrayFight = outcome === "betray" && cmb?.start === "betrayal" && status === "none";
        if (!sg.applied) {
          concludeEvent(s, ev, outcome, changes);
          sg.applied = true;
        }
        b.outcome = outcome;
        b.outcomeLabel = ev.outcomes[outcome]?.label[s.lang] ?? null;
        if (betrayFight) {
          // 배신의 장면 → 싸움 → 여운의 장면 (구간을 하나 늘린다)
          sg.total += 1;
          sg.combat = { enemy: cmb!.enemy, status: "none" };
          b.combatNext = enemyName(cmb!.enemy);
        } else {
          b.isConclusion = true;
        }
        break;
      }
      b.needsCombatChoice = !v && cmb?.start === "choice" && status === "none";
      break;
    }
    case "interlude": {
      b = blankBrief(s, T.interlude, T.interlude, T.backNear, placeName(s, "castle_gate"));
      const before = s.hp;
      s.hp = Math.min(derived(s).maxHp, s.hp + INTERLUDE_REST);
      if (s.hp > before) changes.push({ label: `${STAT_NAMES[s.lang].hp} +${s.hp - before}`, reason: T.backNear, tone: "up" });
      b.isConclusion = true;
      b.outcome = "done";
      b.outcomeLabel = T.backNear;
      if (PRE_CAPITAL_MERCHANT) b.tags.push("merchant");
      break;
    }
    case "entry": {
      const f = s.flags;
      // 심장을 하나라도 들고 왔으면 성문이 열린다. 빈손이면 납골당 길로 숨어들거나, 성문을 힘으로 뚫는다
      const route = slainCount(f) > 0 ? "pass" : f.drain_route ? "drain" : "force";
      s.finale.route = route;
      b = blankBrief(s, T.entry, PREMISE, T.entry, placeName(s, route === "drain" ? "drain" : "castle_gate"));
      pickReunion(s, route === "drain" ? "drain" : "gate");
      if (route === "force") {
        sg.combat = { enemy: "gate_guard", status: "none" };
        b.combatNext = enemyName("gate_guard");
      } else if (route === "drain" && !drainGuided(f)) {
        // 납골당 길에는 죽은 자들이 떠돈다 (달아나도 앞으로 갈 수 있다. 이르사에게 길을 배웠으면 피해 간다)
        sg.combat = { enemy: "shade_hound", status: "none" };
        b.combatNext = enemyName("shade_hound");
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
      if (f.tower_key) {
        s.finale.tower = "key";
        b.tags.push("tower_key");
      }
      pickReunion(s, "tower");
      sg.combat = { enemy: "walter", status: "none" };
      b.combatNext = enemyName("walter");
      break;
    }
    case "throne": {
      const f = s.flags;
      b = blankBrief(s, T.throne, PREMISE, T.throne, placeName(s, sg.map ?? "throne_hall"));
      if (sg.id === "knight") {
        // 종탑에 가지 않았으면 발터가 제단 앞을 막는다
        sg.combat = { enemy: "walter", status: "none" };
        b.combatNext = enemyName("walter");
        break;
      }
      if (sg.id === "devil") {
        pickReunion(s, "throne");
        if (s.lastCombat?.enemy === "walter" && s.lastCombat.result === "win" && s.finale.tower === "fight" && f.irsa_freed) b.tags.push("tower_win");
        const ev = evidenceCount(f);
        b.tags.push(ev >= 2 ? "evidence_strong" : ev === 1 ? "evidence_weak" : "evidence_none");
        b.tags.push(`hearts${slainCount(f)}`);
        if (f.irsa_freed) b.tags.push("irsa");
        if (f.keepers_join) b.tags.push("keepers");
        if (f.saint_letter) b.tags.push("letter");
        sg.combat = { enemy: "devil", status: "none" };
        b.combatNext = enemyName("devil");
        break;
      }
      if (sg.id === "seal") {
        // 세 짐승을 모두 벴다: 성녀의 몸이 쓰러지자 제단 아래에서 악마가 온전히 풀려난다
        b.fixedChoices = [T.sealDown, T.sealFace];
        b.fixedIds = ["seal_down", "seal_face"];
        break;
      }
      // sg.id === "devil_true": 제단 아래. 싸우기 전에 체력과 정신력이 절반 돌아온다
      const foe = f.irsa_freed ? "devil_bound" : "devil_true";
      if (!sg.applied) {
        sg.applied = true;
        const max = derived(s).maxHp;
        const before = { hp: s.hp, mind: s.mind };
        s.hp = Math.min(max, s.hp + Math.round(max / 2));
        s.mind = Math.min(100, s.mind + 50);
        b.tags.push(f.irsa_freed ? "heal_irsa" : "heal_none");
        const N = STAT_NAMES[s.lang];
        const gain = [s.hp > before.hp ? `${N.hp} +${s.hp - before.hp}` : "", s.mind > before.mind ? `${N.mind} +${s.mind - before.mind}` : ""].filter(Boolean);
        if (gain.length) changes.push({ label: gain.join("・"), reason: T.pitRest, tone: "up" });
      }
      sg.combat = { enemy: foe, status: "none" };
      b.combatNext = enemyName(foe);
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
      moral: b.fixedMoral?.[i] ?? "neutral",
      moralSize: b.fixedMoral?.[i] && b.fixedMoral[i] !== "neutral" ? "big" : "small",
      startsCombat: false,
      fixed: kinds[i],
    }));
  }
  if (!wantsChoices(b)) return [];
  // 글 묶음이 내는 선택지 (시작 장면)
  return p.choices.slice(0, 3).map((c, i) => ({
    id: `${prefix}${i + 1}`,
    text: c.text,
    tag: c.tag,
    action: c.action,
    target: c.target,
    moral: c.moral,
    moralSize: c.moral_size,
    startsCombat: b.needsCombatChoice && c.starts_combat,
  }));
}

/** 밤을 어떻게 보냈는지의 한 문장 (다음 장면 첫머리에 한 번 나온다) */
function campLine(s: GameState, rest: boolean): string {
  const k = (Math.min(Math.max(s.tier, 1), 5) - 1) % 5; // 밤마다 다른 글 (밤은 다섯 번)
  if (s.lang === "ja")
    return rest
      ? [
          "ゆうべは火が消えるまで、何も考えずに炎を見ていた。足が少し軽くなった。",
          "火のそばで眠ったおかげで、川の冷たさは骨から抜けていた。",
          "ゆうべ火を見ながら考えたことは、歩いているあいだも頭に残っていた。",
          "火のそばで長く眠った。夢は見たが、目覚めたときには覚えていなかった。",
          "最後の夜は静かだった。火が消えるころには、心は決まっていた。",
        ][k]
      : [
          "ひとりで夜通し見張りに立った。何事もなく夜が明けた。",
          "剣を研ぎながら夜を明かした。目は重いが、体は前の日より軽かった。",
          "夜通し見張りに立った。夜明けまで、だれも来なかった。",
          "ひと晩じゅう森のほうを見ていた。何も出てこなかった。",
          "夜明けまで王都の灯を見ていた。研いだ刃に、赤い月が映った。",
        ][k];
  return rest
    ? [
        "지난밤에는 불이 꺼질 때까지 아무 생각 없이 불꽃만 보았다. 걸음이 조금 가벼워졌다.",
        "불 곁에서 잔 덕에 강물의 냉기가 뼈에서 빠졌다.",
        "지난밤 불을 보며 한 생각이 걷는 동안에도 머리에 남았다.",
        "불 곁에서 오래 잤다. 꿈을 꾸었지만 깨었을 때는 기억나지 않았다.",
        "마지막 밤은 조용했다. 불이 꺼질 무렵에는 마음이 정해져 있었다.",
      ][k]
    : [
        "혼자 밤새 망을 봤다. 별일 없이 날이 밝았다.",
        "칼을 갈며 밤을 새웠다. 눈은 뻑뻑했지만 몸은 전날보다 가벼웠다.",
        "밤새 망을 봤다. 날이 밝을 때까지 아무도 오지 않았다.",
        "밤새 숲 쪽을 지켜보았다. 아무것도 나오지 않았다.",
        "새벽까지 수도의 불빛을 보았다. 갈아 둔 칼날에 붉은 달이 비쳤다.",
      ][k];
}

/**
 * 이야기 장면을 한 번 보여 준다. 선택지도 싸움도 결말도 없는 장면 (도입, 반전) 은
 * 그다음 장면과 이어서 한 화면에 낸다 (읽는 사람이 고를 것이 있을 때만 멈춘다).
 */
async function storyStep(s: GameState, choiceText: string | null, ai: AiPort, changes: ChangeView[]): Promise<string> {
  const scenes: string[] = [];
  let choice = choiceText;
  for (let i = 0; i < 4; i++) {
    const more = await oneScene(s, choice, ai, changes, scenes);
    if (!more) break;
    choice = null;
  }
  return scenes.filter(Boolean).join("\n");
}

/** 한 장면. 돌려주는 값이 true 면 이어서 다음 장면을 쓴다 */
async function oneScene(s: GameState, choiceText: string | null, ai: AiPort, changes: ChangeView[], scenes: string[]): Promise<boolean> {
  s.phase = "story";
  s.seg.step += 1;
  s.turn += 1;
  const b = buildBrief(s, choiceText, changes);
  if (s.campNote) {
    // 지난밤의 일을 다음 장면 첫머리에서 한마디 짚는다
    b.campNote = s.campNote;
    s.campNote = undefined;
  }
  if (s.arrived) {
    b.tags.push("arrived");
    s.arrived = false;
  }
  if (s.merchantNext && b.isConclusion && s.seg.kind === "midboss") b.tags.push("merchant");
  const p = await ai.turn(s, b);
  scenes.push(p.scene);
  s.recent = [...s.recent, { turn: s.turn, choice: choiceText, scene: p.scene }].slice(-RECENT_SCENES);
  s.lastCombat = null;
  s.choices = toChoices(s, b, p);
  const narration = !s.choices.length && !b.combatNext && !b.isConclusion;
  s.pending = s.choices.length ? null : b.combatNext ? "combat" : narration ? "story" : "advance";

  // 이야기 장면에서도 체력·정신력이 다하면 쓰러진다
  let over = false;
  if (s.hp <= 0 || s.mind <= 0) {
    const r = tryRevive(s);
    if (r) changes.push({ label: CHANGE_TEXT[s.lang].revive, reason: "", tone: "up" });
    else {
      s.choices = [];
      s.endReason = "down";
      s.pending = "ending";
      over = true;
    }
  }
  if (s.turn >= MAX_TURNS && s.pending !== "ending" && s.seg.kind !== "throne") {
    s.choices = [];
    s.endReason = "turn_limit";
    s.pending = "ending";
    over = true;
  }
  s.progress = computeProgress(s);
  return narration && !over;
}

// ---------------------------------------------------------------------------
// 결말
// ---------------------------------------------------------------------------

const END_REASON: Record<Lang, Record<EndReason, string>> = {
  ja: { boss_win: "聖女の口を借りるものを倒した", boss_flee: "最後の戦いから背を向けた", down: "力尽きて倒れた", entry_fail: "王都に入れなかった", turn_limit: "赤い月の夜に間に合わなかった" },
  ko: { boss_win: "성녀의 입을 빌린 것을 쓰러뜨렸다", boss_flee: "마지막 싸움에서 등을 돌렸다", down: "힘이 다해 쓰러졌다", entry_fail: "수도에 들어가지 못했다", turn_limit: "붉은 달이 뜨는 밤에 늦었다" },
};

export async function finishGame(s: GameState, reason: EndReason, ai: AiPort) {
  const base = endingFamily(decideFamily(s, reason));
  // 풀려난 악마까지 쓰러뜨렸으면 숨은 결말이 그 위에 겹친다
  const fam = s.flags.true_slain ? endingFamily("true_slain") : s.flags.rebound ? endingFamily("fourth_guardian") : base;
  const brief: EndingBrief = {
    family: fam.id,
    familyTitle: fam.title[s.lang],
    category: fam.category,
    skeleton: fam.skeleton[s.lang],
    reason: END_REASON[s.lang][reason],
    base: base.id,
    reasonId: reason,
    afterLines: aftermathNotes(s),
  };
  const e = await ai.ending(s, brief);
  s.ending = {
    family: fam.id,
    familyTitle: fam.title[s.lang],
    category: fam.category,
    title: e.title || fam.title[s.lang],
    text: e.text,
    keyChoice: e.key_choice,
    ...(fam !== base ? { baseFamily: base.id } : {}),
  };
  s.endReason = reason;
  s.ended = true;
  s.phase = "ended";
  s.pending = null;
  s.choices = [];
  s.progress = 100;
}

/** 난수를 쓰는 작은 함수 (테스트용으로 내놓는다) */
export const _internal = { next, alignStage };
