// ゲームのルールエンジン。状態の唯一の持ち主はこのコード。
// AI の提案 (TurnProposal) を検査し、通ったものだけを状態に反映する。

import type { StateChange, TurnProposal } from "./proposal";
import { CHANGE_TEXT, ENDING_REASON, STAT_NAMES, TIME_SLOT_NAMES, type Lang } from "./i18n";
import {
  TIME_SLOT_COUNT,
  type ChangeView,
  type Choice,
  type GameState,
  type Stage,
  type StatKey,
} from "./types";
import { WORLDS, type World } from "./world";

export const MAX_TURNS = 30;
export const MIN_TURNS_FOR_NATURAL_ENDING = 12;
export const MAX_STAT_DELTA = 30;
export const MAX_REGISTER_PER_TURN = 2;
export const MAX_REGISTERED_NPCS = 6;
export const SUMMARY_EVERY = 5;
export const SUMMARY_MAX = 400;
export const RECENT_SCENES = 4;
export const STAT_KEYS: StatKey[] = ["hp", "mental", "money"];

export function getWorld(id: string, lang: Lang = "ja"): World {
  const w = WORLDS[id]?.[lang];
  if (!w) throw new Error(`unknown world: ${id}`);
  return w;
}

const STARTING_KNOWLEDGE: Record<Lang, Record<string, string[]>> = {
  ja: { mira: ["王は生きていて、北の塔の地下に幽閉されている。", "リアンは王の隠し子である（王本人から聞いた）。"] },
  ko: { mira: ["왕은 살아 있고, 북탑 지하에 갇혀 있다.", "리안은 왕의 숨겨진 아들이다(왕에게서 직접 들었다)."] },
};

export function createInitialState(worldId: string, characterId: string, lang: Lang = "ja"): GameState {
  const world = getWorld(worldId, lang);
  if (!world.playable.includes(characterId)) throw new Error(`not playable: ${characterId}`);
  const me = world.characters.find((c) => c.id === characterId)!;

  const npcs: GameState["npcs"] = {};
  for (const c of world.characters) {
    if (c.id === characterId) continue;
    npcs[c.id] = {
      id: c.id,
      name: c.name,
      desc: c.role,
      alive: true,
      location: c.startLocation,
      affinity: 0,
      origin: "canon",
    };
  }
  const places: GameState["places"] = {};
  for (const p of world.places) places[p.id] = { ...p, origin: "canon" };
  const items: GameState["items"] = {};
  for (const i of world.items) {
    items[i.id] = { id: i.id, name: i.name, owner: i.owner === characterId ? "player" : i.owner, origin: "canon" };
  }

  // ミラは王の生存とリアンの秘密を知って始まる
  const knows: string[] = [...(STARTING_KNOWLEDGE[lang][characterId] ?? [])];

  return {
    v: 1,
    lang,
    worldId,
    characterId,
    turn: 1,
    time: 0,
    stats: { hp: 100, mental: 100, money: 30 },
    location: me.startLocation,
    knows,
    npcs,
    places,
    items,
    flags: {},
    summary: "",
    recentScenes: [],
    choices: [],
    stage: "intro",
    approachingSince: null,
    finalTurn: null,
    endAfterChoice: false,
    keyChoices: [],
    registeredNpcCount: 0,
    ended: false,
  };
}

// ---------------------------------------------------------------------------
// 検証
// ---------------------------------------------------------------------------

export type Validation = {
  fatal: string[]; // 1つでもあれば再生成
  accepted: StateChange[];
  dropped: string[]; // 捨てた変更 (ログ用)
};

const ID_RE = /^[a-z][a-z0-9_]{1,39}$/;

function knownIds(state: GameState): Set<string> {
  return new Set<string>([
    "player",
    state.characterId,
    ...Object.keys(state.npcs),
    ...Object.keys(state.places),
    ...Object.keys(state.items),
  ]);
}

export function findForbidden(world: World, texts: string[]): string[] {
  const hits = new Set<string>();
  for (const t of texts) for (const w of world.forbidden) if (t.includes(w)) hits.add(w);
  return [...hits];
}

export function validateProposal(state: GameState, p: TurnProposal): Validation {
  const world = getWorld(state.worldId, state.lang);
  const fatal: string[] = [];
  const dropped: string[] = [];
  const accepted: StateChange[] = [];

  // 場面の長さ (目安 200〜400 文字。大きく外れたら再生成)
  const len = [...p.scene].length;
  if (len < 80) fatal.push(`場面が短すぎる (${len}文字)。200〜400文字で書くこと。`);
  if (len > 900) fatal.push(`場面が長すぎる (${len}文字)。200〜400文字で書くこと。`);

  // 選択肢: 3つ、タグ2種類以上、短く
  if (p.choices.length !== 3) fatal.push(`選択肢は必ず3つ (今は${p.choices.length}つ)。`);
  if (new Set(p.choices.map((c) => c.tag)).size < 2) fatal.push("選択肢のタグは2種類以上にすること。");
  for (const c of p.choices) {
    const l = [...c.text].length;
    if (l === 0 || l > 40) fatal.push(`選択肢「${c.text}」は1〜25文字程度にすること。`);
  }

  // 禁止語
  const bad = findForbidden(world, [p.scene, ...p.choices.map((c) => c.text)]);
  if (bad.length) fatal.push(`世界観にない語を使った: ${bad.join("、")}`);

  // 新要素の登録 (1ターン最大2つ、登録人物は1プレイ最大6人)
  const ids = knownIds(state);
  const registeredNow = new Set<string>();
  let registerCount = 0;
  let npcCount = state.registeredNpcCount;
  for (const ch of p.state_changes) {
    if (!ch.op.startsWith("register_")) continue;
    const why = (msg: string) => dropped.push(`${ch.op} ${ch.target}: ${msg}`);
    if (!ID_RE.test(ch.target)) { why("id形式が不正"); continue; }
    if (ids.has(ch.target) || registeredNow.has(ch.target)) { why("既存のidと重複"); continue; }
    if (!ch.name) { why("nameがない"); continue; }
    if (registerCount >= MAX_REGISTER_PER_TURN) { why("1ターンの登録上限"); continue; }
    if (ch.op === "register_npc" && npcCount >= MAX_REGISTERED_NPCS) { why("登録人物の上限"); continue; }
    if (findForbidden(world, [ch.name, ch.desc ?? ""]).length) { why("禁止語"); continue; }
    registerCount++;
    if (ch.op === "register_npc") npcCount++;
    registeredNow.add(ch.target);
    accepted.push(ch);
  }
  const allIds = new Set([...ids, ...registeredNow]);

  // mentions: すべて存在するか、今回登録されるか
  for (const m of p.mentions) {
    if (!allIds.has(m.id)) fatal.push(`未登録の要素「${m.id}」が登場した。先に register_* で登録すること。`);
    const npc = state.npcs[m.id];
    if (npc && !npc.alive && m.acting) fatal.push(`死亡した人物「${npc.name}」が行動している。`);
  }

  // 登録以外の変更
  const isOwnerId = (id: string) => allIds.has(id);
  for (const ch of p.state_changes) {
    if (ch.op.startsWith("register_")) continue;
    const why = (msg: string) => dropped.push(`${ch.op} ${ch.target}: ${msg}`);
    if (!ch.reason || !ch.reason.trim()) { why("reasonがない"); continue; }
    switch (ch.op) {
      case "stat": {
        if (!STAT_KEYS.includes(ch.key as StatKey)) { why("statのkeyが不正"); continue; }
        if (ch.amount === null || !Number.isFinite(ch.amount) || ch.amount === 0) { why("amountが不正"); continue; }
        accepted.push({ ...ch, target: "player", amount: clamp(Math.round(ch.amount), -MAX_STAT_DELTA, MAX_STAT_DELTA) });
        break;
      }
      case "affinity": {
        const npc = state.npcs[ch.target];
        if (!npc || !npc.alive) { why("対象の人物がいない"); continue; }
        if (ch.amount === null || !Number.isFinite(ch.amount) || ch.amount === 0) { why("amountが不正"); continue; }
        accepted.push({ ...ch, amount: clamp(Math.round(ch.amount), -MAX_STAT_DELTA, MAX_STAT_DELTA) });
        break;
      }
      case "flag": {
        if (!ch.key || !ID_RE.test(ch.key)) { why("flagのkeyが不正"); continue; }
        accepted.push(ch);
        break;
      }
      case "move": {
        const dest = ch.value ?? "";
        if (!state.places[dest] && !registeredNow.has(dest)) { why("移動先の場所がない"); continue; }
        if (ch.target !== "player" && ch.target !== state.characterId) {
          const npc = state.npcs[ch.target];
          if (!npc && !registeredNow.has(ch.target)) { why("移動する人物がいない"); continue; }
          if (npc && !npc.alive) { why("死亡した人物は動けない"); continue; }
        }
        accepted.push(ch);
        break;
      }
      case "item_give": {
        const item = state.items[ch.target];
        if (!item && !registeredNow.has(ch.target)) { why("物がない"); continue; }
        if (!ch.value || !isOwnerId(ch.value)) { why("受け取り手がいない"); continue; }
        accepted.push(ch);
        break;
      }
      case "item_remove": {
        const item = state.items[ch.target];
        if (!item) { why("物がない"); continue; }
        accepted.push(ch);
        break;
      }
      case "npc_dead": {
        const npc = state.npcs[ch.target];
        if (!npc || !npc.alive) { why("対象の人物がいないか既に死亡"); continue; }
        accepted.push(ch);
        break;
      }
      case "reveal_fact": {
        if (!ch.value || !ch.value.trim()) { why("事実の内容がない"); continue; }
        accepted.push(ch);
        break;
      }
      case "time_advance": {
        const a = clamp(Math.round(ch.amount ?? 1), 1, 2);
        accepted.push({ ...ch, amount: a });
        break;
      }
      default:
        why("許可されていないop");
    }
  }

  return { fatal, accepted, dropped };
}

// ---------------------------------------------------------------------------
// 反映
// ---------------------------------------------------------------------------

export type ApplyResult = { state: GameState; changes: ChangeView[]; newFlags: string[] };

export function applyChanges(prev: GameState, changes: StateChange[]): ApplyResult {
  const s: GameState = structuredClone(prev);
  const views: ChangeView[] = [];
  const newFlags: string[] = [];
  const T = CHANGE_TEXT[s.lang];
  const nameOf = (id: string) =>
    id === "player" || id === s.characterId ? T.you : s.npcs[id]?.name ?? s.places[id]?.name ?? s.items[id]?.name ?? id;

  for (const ch of changes) {
    switch (ch.op) {
      case "register_npc":
        s.npcs[ch.target] = {
          id: ch.target,
          name: ch.name!,
          desc: ch.desc ?? "",
          alive: true,
          location: ch.value && s.places[ch.value] ? ch.value : s.location,
          affinity: 0,
          origin: "registered",
        };
        s.registeredNpcCount++;
        views.push({ label: T.newNpc(ch.name!), reason: ch.reason, tone: "info" });
        break;
      case "register_place":
        s.places[ch.target] = { id: ch.target, name: ch.name!, desc: ch.desc ?? "", origin: "registered" };
        views.push({ label: T.newPlace(ch.name!), reason: ch.reason, tone: "info" });
        break;
      case "register_item":
        s.items[ch.target] = { id: ch.target, name: ch.name!, owner: ch.value ?? s.location, origin: "registered" };
        if (s.items[ch.target].owner === s.characterId) s.items[ch.target].owner = "player";
        break;
      case "stat": {
        const k = ch.key as StatKey;
        const before = s.stats[k];
        const max = k === "money" ? Number.MAX_SAFE_INTEGER : 100;
        s.stats[k] = clamp(before + ch.amount!, 0, max);
        const d = s.stats[k] - before;
        if (d !== 0)
          views.push({ label: `${STAT_NAMES[s.lang][k]} ${d > 0 ? "+" : ""}${d}`, reason: ch.reason, tone: d > 0 ? "up" : "down" });
        break;
      }
      case "affinity": {
        const npc = s.npcs[ch.target];
        npc.affinity = clamp(npc.affinity + ch.amount!, -100, 100);
        views.push({
          label: T.trust(npc.name, `${ch.amount! > 0 ? "+" : ""}${ch.amount}`),
          reason: ch.reason,
          tone: ch.amount! > 0 ? "up" : "down",
        });
        break;
      }
      case "flag": {
        const on = ch.value !== "false";
        if (on && !s.flags[ch.key!]) newFlags.push(ch.key!);
        s.flags[ch.key!] = on;
        break;
      }
      case "move":
        if (ch.target === "player" || ch.target === s.characterId) {
          s.location = ch.value!;
          views.push({ label: T.moved(s.places[ch.value!].name), reason: ch.reason, tone: "info" });
        } else if (s.npcs[ch.target]) {
          s.npcs[ch.target].location = ch.value!;
        }
        break;
      case "item_give": {
        const owner = ch.value === s.characterId ? "player" : ch.value!;
        s.items[ch.target].owner = owner;
        if (owner === "player") views.push({ label: T.got(s.items[ch.target].name), reason: ch.reason, tone: "up" });
        else views.push({ label: T.gave(s.items[ch.target].name, nameOf(owner)), reason: ch.reason, tone: "info" });
        break;
      }
      case "item_remove": {
        const item = s.items[ch.target];
        if (item.owner === "player") views.push({ label: T.lost(item.name), reason: ch.reason, tone: "down" });
        delete s.items[ch.target];
        break;
      }
      case "npc_dead":
        s.npcs[ch.target].alive = false;
        views.push({ label: T.fell(s.npcs[ch.target].name), reason: ch.reason, tone: "down" });
        break;
      case "reveal_fact":
        if (!s.knows.includes(ch.value!)) {
          s.knows.push(ch.value!);
          views.push({ label: T.fact, reason: ch.value!, tone: "info" });
        }
        break;
      case "time_advance": {
        const before = s.time;
        s.time = Math.min(TIME_SLOT_COUNT - 1, s.time + (ch.amount ?? 1));
        if (s.time !== before) views.push({ label: T.time(TIME_SLOT_NAMES[s.lang][s.time]), reason: ch.reason, tone: "info" });
        break;
      }
    }
  }
  return { state: s, changes: views, newFlags };
}

// ---------------------------------------------------------------------------
// 緊張度とエンディング判定 (タイミングはコードが決める)
// ---------------------------------------------------------------------------

const STAGES: Stage[] = ["intro", "rising", "crisis", "climax"];

export function computeStage(s: GameState): Stage {
  let i = s.turn <= 4 ? 0 : s.turn <= 12 ? 1 : s.turn <= 18 ? 2 : 3;
  const world = getWorld(s.worldId, s.lang);
  const keyOn = world.keyFlags.filter((f) => s.flags[f]).length;
  i = Math.min(3, i + Math.min(2, keyOn)); // 重要フラグが立つと段階を上げる
  if (s.approachingSince !== null || s.time >= TIME_SLOT_COUNT - 1) i = 3;
  return STAGES[Math.max(i, STAGES.indexOf(s.stage))]; // 段階は戻らない
}

export type EndingDecision =
  | { kind: "continue" }
  | { kind: "final_choice"; reason: string } // 今の選択肢が最後。選んだらエンディングへ
  | { kind: "now"; reason: string }; // 選択肢なしで即エンディング

export function decideEnding(s: GameState, signal: TurnProposal["ending_signal"]): EndingDecision {
  const R = ENDING_REASON[s.lang];
  if (s.stats.hp <= 0) return { kind: "now", reason: R.hp };
  if (s.stats.mental <= 0) return { kind: "now", reason: R.mental };
  if (s.turn >= MAX_TURNS) return { kind: "now", reason: R.maxTurns };
  if (s.finalTurn !== null && s.turn >= s.finalTurn) return { kind: "final_choice", reason: R.final };
  if (s.time >= TIME_SLOT_COUNT - 1) return { kind: "final_choice", reason: R.coronation };
  if (s.turn >= MIN_TURNS_FOR_NATURAL_ENDING && signal === "now") return { kind: "final_choice", reason: R.natural };
  return { kind: "continue" };
}

/** AI の提案を反映した後に呼ぶ。ターンを進め、緊張度とエンディングを更新する。 */
export function advanceTurn(
  s: GameState,
  p: TurnProposal,
  choiceText: string | null,
  newFlags: string[],
): { state: GameState; ending: EndingDecision } {
  const n: GameState = structuredClone(s);
  const choices: Choice[] = p.choices.map((c, i) => ({ ...c, id: `t${n.turn}c${i + 1}` }));

  n.recentScenes = [...n.recentScenes, { turn: n.turn, choice: choiceText, scene: p.scene }].slice(-RECENT_SCENES);
  if (p.summary_update && p.summary_update.trim()) n.summary = [...p.summary_update.trim()].slice(0, SUMMARY_MAX).join("");
  if (choiceText && newFlags.length) n.keyChoices.push({ turn: n.turn, text: choiceText, flags: newFlags });

  // approaching は 12 ターン以降だけ承認。承認後 3 ターン以内に終わらなければ次を最後にする
  if (n.turn >= MIN_TURNS_FOR_NATURAL_ENDING && p.ending_signal === "approaching" && n.approachingSince === null) {
    n.approachingSince = n.turn;
  }
  if (n.approachingSince !== null && n.finalTurn === null && n.turn - n.approachingSince >= 3) {
    n.finalTurn = n.turn + 1;
  }

  n.stage = computeStage(n);
  const ending = decideEnding(n, p.ending_signal);
  n.choices = ending.kind === "now" ? [] : choices;
  n.endAfterChoice = ending.kind !== "continue";
  if (ending.kind === "now") n.ended = true;
  n.turn += 1;
  return { state: n, ending };
}

export function needsSummaryUpdate(s: GameState): boolean {
  return s.turn > 1 && s.turn % SUMMARY_EVERY === 0;
}

function clamp(v: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, v));
}
