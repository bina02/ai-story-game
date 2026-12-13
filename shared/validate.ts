// AI の提案 (TurnProposal) を検査し、通ったものだけを状態に反映する。

import { CAPITAL_PLACES, CHARACTERS, DEMON_WORDS, FORBIDDEN, MAPS } from "./data/world";
import { CHANGE_TEXT, STAT_NAMES, type Lang } from "./i18n";
import type { SceneBrief, StateChange, TurnProposal } from "./proposal";
import { affinityGainMult, clamp, derived, mindLoss } from "./rules";
import type { ChangeView, GameState } from "./types";

export const MAX_REGISTER_PER_TURN = 2;
export const MAX_EXTRAS = 6;
export const IMPROV_GOLD_PER_MAP = 20;
const ID_RE = /^[a-z][a-z0-9_]{1,39}$/;

export type Validation = { fatal: string[]; accepted: StateChange[]; dropped: string[] };

/** 魔の正体を口にしてはいけない段階 (1〜3段階目) */
export const DEMON_HIDDEN_UNTIL_TIER = 3;

export function findForbidden(lang: Lang, texts: string[], tier = 99): string[] {
  const hits = new Set<string>();
  const words = tier <= DEMON_HIDDEN_UNTIL_TIER ? [...FORBIDDEN[lang], ...DEMON_WORDS[lang]] : FORBIDDEN[lang];
  for (const t of texts) for (const w of words) if (t.includes(w)) hits.add(w);
  return [...hits];
}

export function knownIds(s: GameState): Set<string> {
  return new Set<string>([
    "player",
    "none",
    ...CHARACTERS.map((c) => c.id),
    ...MAPS.map((m) => m.id),
    ...CAPITAL_PLACES.map((p) => p.id),
    ...s.extras.map((e) => e.id),
  ]);
}

/** この場面で AI が選択肢を書く必要があるか */
export function wantsChoices(b: SceneBrief): boolean {
  return !b.isConclusion && !b.fixedChoices && !b.combatNext;
}

export function validateProposal(s: GameState, b: SceneBrief, p: TurnProposal): Validation {
  const fatal: string[] = [];
  const dropped: string[] = [];
  const accepted: StateChange[] = [];

  const len = [...p.scene].length;
  if (len < 80) fatal.push(`場面が短すぎる (${len}文字)。250〜350文字で書くこと。`);
  if (len > 900) fatal.push(`場面が長すぎる (${len}文字)。250〜350文字で書くこと。`);

  if (wantsChoices(b)) {
    if (p.choices.length !== 3) fatal.push(`選択肢は必ず3つ (今は${p.choices.length}つ)。`);
    if (new Set(p.choices.map((c) => c.tag)).size < 2) fatal.push("選択肢のタグは2種類以上にすること。");
    for (const c of p.choices) {
      const l = [...c.text].length;
      if (l === 0 || l > 40) fatal.push(`選択肢「${c.text}」は1〜25文字程度にすること。`);
    }
  }

  const bad = findForbidden(s.lang, [p.scene, ...(wantsChoices(b) ? p.choices.map((c) => c.text) : [])], s.tier);
  if (bad.length) fatal.push(`世界観にない語を使った: ${bad.join("、")}`);

  // 端役の登録 (1ターン最大2つ、1プレイ最大6人)。名前のある人物は正史の人物しか出せない
  const ids = knownIds(s);
  const canonNames = new Set(CHARACTERS.map((c) => c.name[s.lang]));
  const registeredNow = new Set<string>();
  let regCount = 0;
  for (const ch of p.state_changes) {
    if (ch.op !== "register_npc") continue;
    const why = (msg: string) => dropped.push(`${ch.op} ${ch.target}: ${msg}`);
    if (!ID_RE.test(ch.target)) { why("id形式が不正"); continue; }
    if (ids.has(ch.target) || registeredNow.has(ch.target)) { why("既存のidと重複"); continue; }
    if (!ch.name || canonNames.has(ch.name)) { why("nameが不正"); continue; }
    if (regCount >= MAX_REGISTER_PER_TURN || s.extras.length + regCount >= MAX_EXTRAS) { why("登録の上限"); continue; }
    if (findForbidden(s.lang, [ch.name, ch.desc ?? ""], s.tier).length) { why("禁止語"); continue; }
    regCount++;
    registeredNow.add(ch.target);
    accepted.push(ch);
  }
  const all = new Set([...ids, ...registeredNow]);
  for (const m of p.mentions) {
    if (!all.has(m.id)) fatal.push(`未登録の要素「${m.id}」が登場した。名前のない端役なら register_npc で先に登録すること。`);
  }

  const npcIds = new Set(b.npcs.map((n) => n.id));
  let goldBudget = Math.max(0, IMPROV_GOLD_PER_MAP - s.improvGold);
  for (const ch of p.state_changes) {
    if (ch.op === "register_npc") continue;
    const why = (msg: string) => dropped.push(`${ch.op} ${ch.target}: ${msg}`);
    if (!ch.reason || !ch.reason.trim()) { why("reasonがない"); continue; }
    switch (ch.op) {
      case "stat": {
        const amt = ch.amount;
        if (amt === null || !Number.isFinite(amt) || amt === 0) { why("amountが不正"); continue; }
        if (ch.key === "hp" || ch.key === "mind") {
          accepted.push({ ...ch, target: "player", amount: clamp(Math.round(amt), -10, 10) });
        } else if (ch.key === "gold") {
          let a = clamp(Math.round(amt), -10, 20);
          if (a > 0) {
            a = Math.min(a, goldBudget);
            goldBudget -= a;
          }
          if (a === 0) { why("金貨の予算を超えた"); continue; }
          accepted.push({ ...ch, target: "player", amount: a });
        } else why("statのkeyが不正");
        break;
      }
      case "affinity": {
        if (!npcIds.has(ch.target)) { why("この場面の人物ではない"); continue; }
        if (ch.amount === null || !Number.isFinite(ch.amount) || ch.amount === 0) { why("amountが不正"); continue; }
        accepted.push({ ...ch, amount: clamp(Math.round(ch.amount), -15, 15) });
        break;
      }
      case "flag": {
        if (!ch.key || !/^ev_[a-z0-9_]{1,30}$/.test(ch.key)) { why("ev_で始まる一時フラグだけ"); continue; }
        accepted.push(ch);
        break;
      }
      case "reveal_fact": {
        if (!ch.value || !ch.value.trim()) { why("事実の内容がない"); continue; }
        accepted.push(ch);
        break;
      }
      default:
        why("許可されていないop");
    }
  }
  return { fatal, accepted, dropped };
}

/** 検査済みの変更を反映し、画面に出す変化 (理由つき) を返す */
export function applyChanges(s: GameState, changes: StateChange[]): ChangeView[] {
  const views: ChangeView[] = [];
  const T = CHANGE_TEXT[s.lang];
  for (const ch of changes) {
    switch (ch.op) {
      case "register_npc":
        s.extras.push({ id: ch.target, name: ch.name!, desc: ch.desc ?? "" });
        break;
      case "stat": {
        const k = ch.key as "hp" | "mind" | "gold";
        let amt = ch.amount!;
        if (k === "mind" && amt < 0) amt = -mindLoss(s, -amt);
        const before = s[k];
        const max = k === "gold" ? Number.MAX_SAFE_INTEGER : k === "hp" ? derived(s).maxHp : 100;
        s[k] = clamp(before + amt, 0, max);
        const d = s[k] - before;
        if (k === "gold" && d > 0) s.improvGold += d;
        if (d !== 0) views.push({ label: `${STAT_NAMES[s.lang][k]} ${d > 0 ? "+" : ""}${d}`, reason: ch.reason, tone: d > 0 ? "up" : "down" });
        break;
      }
      case "affinity": {
        const rel = s.npcs[ch.target];
        if (!rel) break;
        const amt = ch.amount! > 0 ? Math.round(ch.amount! * affinityGainMult(s)) : ch.amount!;
        if (amt === 0) break;
        rel.affinity = clamp(rel.affinity + amt, -100, 100);
        const name = CHARACTERS.find((c) => c.id === ch.target)!.name[s.lang];
        views.push({ label: T.trust(name, `${amt > 0 ? "+" : ""}${amt}`), reason: ch.reason, tone: amt > 0 ? "up" : "down" });
        break;
      }
      case "flag":
        s.flags[ch.key!] = ch.value !== "false";
        break;
      case "reveal_fact":
        if (!s.knows.includes(ch.value!)) {
          s.knows.push(ch.value!);
          views.push({ label: T.fact, reason: ch.value!, tone: "info" });
        }
        break;
    }
  }
  return views;
}
