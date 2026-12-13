// 人物の記憶カード (絶衷案)。AI は1人のまま、人物ごとの「日記帳」をコードが持つ。
// - 記憶を書くのはコードだけ (事件の結果・カメオ・マップの間の噂)。AI は読むだけ
// - 記憶には番号 (m1, m2…) がつき、AI が過去に触れるときはその番号を示す。日記帳にない番号・人物は不合格
// - MEMORY_CARDS を false にすると、記憶も台詞の検査も使わない (元の版と同じ動き)

import { CAST } from "./data/eventsV4";
import { CHARACTERS, character } from "./data/world";
import { SPEECH, speechViolation } from "./data/speech";
import type { Lang } from "./i18n";
import type { SceneBrief, TurnProposal } from "./proposal";
import type { GameState } from "./types";

/** 記憶カードの切り替え。false で元の版に戻る */
export const MEMORY_CARDS = true;
/** 人物ひとりが持つ記憶の上限 (古いものから忘れる) */
export const MEMORY_MAX = 6;

export type Memory = { id: string; text: string; day: number };

export const memoryOn = (s: GameState): boolean => MEMORY_CARDS && !s.memoryOff;

export function remember(s: GameState, who: string, text: string) {
  if (!memoryOn(s)) return;
  s.memories ??= {};
  s.memSeq = (s.memSeq ?? 0) + 1;
  const list = (s.memories[who] ??= []);
  list.push({ id: `m${s.memSeq}`, text, day: s.day });
  while (list.length > MEMORY_MAX) list.shift();
}

export function memoriesOf(s: GameState, who: string): Memory[] {
  return memoryOn(s) ? (s.memories?.[who] ?? []) : [];
}

/** 主人公の名前 (記憶の中の「誰が」) */
export function heroName(s: GameState): string {
  return character(s.characterId).name[s.lang];
}

/**
 * マップを移るあいだに起きたこと (噂)。前の段階で会った人物に、主人公たちの評判が届く。
 * 人物は自分の段階の外には出ないが、噂は届く (最終章の再会で口にできる)。
 */
export function spreadRumors(s: GameState, lastMap: string | null, lastTitle: string | null, lastLabel: string | null) {
  if (!memoryOn(s) || !lastTitle || !lastLabel) return;
  const ja = s.lang === "ja";
  const who = heroName(s);
  for (const id of Object.keys(s.memories ?? {})) {
    if (id === "rian" || id === "mira") continue;
    const mine = s.memories![id];
    // その事件の当人はもう知っている
    if (mine.some((m) => m.text.includes(lastTitle))) continue;
    remember(s, id, ja ? `噂: ${who}たちが「${lastTitle}」で——${lastLabel}` : `소문: ${who} 일행이 「${lastTitle}」에서 —— ${lastLabel}`);
  }
  void lastMap;
}

// ---------------------------------------------------------------------------
// 台詞の検査
// ---------------------------------------------------------------------------

const ALWAYS_OK = new Set(["volg", "edric", "azrem"]); // 誰でも知っている名前 (宰相・王・灰の王)

function allNames(lang: Lang): { id: string; name: string }[] {
  const canon = CHARACTERS.map((c) => ({ id: c.id, name: c.name[lang] }));
  const cast = Object.values(CAST)
    .flat()
    .map((c) => ({ id: c.id, name: c.name[lang] }));
  return [...canon, ...cast];
}

/**
 * 台詞の検査: 話し手がこの場面の人物か、記憶の番号が日記帳にあるか、話し方の規則、知らないはずの人物の名前。
 * 問題がなければ空配列。
 */
export function checkLines(s: GameState, b: SceneBrief, p: TurnProposal): string[] {
  if (!memoryOn(s) || !p.lines?.length) return [];
  const ja = s.lang === "ja";
  const out: string[] = [];
  const companion = s.characterId === "rian" ? "mira" : "rian";
  const speakers = new Set<string>([
    s.characterId,
    companion,
    ...b.npcs.map((x) => x.id),
    ...(b.cast ?? []).map((x) => x.id),
    ...(b.cameo ? [b.cameo.id] : []),
    ...s.extras.map((x) => x.id),
  ]);
  // この場面で名前を出してよい人物 (場面の人物・条件の文に出てくる人物)
  const given = [b.premise, b.goal, ...b.beats, ...b.extra].join("\n");
  const names = allNames(s.lang).filter((x) => [...x.name].length >= 3);
  for (const l of p.lines) {
    if (l.speaker === "player" || l.speaker === "none") continue;
    if (!speakers.has(l.speaker)) {
      out.push(ja ? `台詞の話し手「${l.speaker}」はこの場面にいない。` : `대사의 화자 「${l.speaker}」는 이 장면에 없다.`);
      continue;
    }
    const mem = memoriesOf(s, l.speaker);
    for (const r of l.memory_refs ?? []) {
      if (!mem.some((m) => m.id === r)) out.push(ja ? `「${l.speaker}」の記憶に ${r} はない。日記帳にない出来事を思い出させない。` : `「${l.speaker}」의 기억에 ${r}는 없다. 일기장에 없는 일을 떠올리게 하지 않는다.`);
    }
    if (SPEECH[l.speaker] && speechViolation(l.speaker, s.lang, l.text)) {
      out.push(ja ? `「${l.speaker}」の話し方が違う: 「${l.text}」。正史の口調（${character(l.speaker).speech.ja}）に合わせる。` : `「${l.speaker}」의 말투가 다르다: 「${l.text}」. 정해진 말투(${character(l.speaker).speech.ko})에 맞춘다.`);
    }
    // 知らないはずの人物の名前 (日記帳・この場面・条件の文のどこにもない)
    const memText = mem.map((m) => m.text).join("\n");
    for (const x of names) {
      if (x.id === l.speaker || speakers.has(x.id) || ALWAYS_OK.has(x.id)) continue;
      if (!l.text.includes(x.name)) continue;
      if (memText.includes(x.name) || given.includes(x.name)) continue;
      out.push(ja ? `「${l.speaker}」は「${x.name}」を知らないはず（日記帳にもこの場面にもない）。` : `「${l.speaker}」는 「${x.name}」를 모를 터이다(일기장에도 이 장면에도 없다).`);
    }
  }
  return out;
}

/** AI に渡す人物の日記帳 */
export function memoryBrief(s: GameState, id: string): { id: string; text: string }[] | undefined {
  const m = memoriesOf(s, id);
  return m.length ? m.map((x) => ({ id: x.id, text: x.text })) : undefined;
}

export function speechExamples(id: string, lang: Lang): string[] | undefined {
  return SPEECH[id]?.examples.map((x) => x[lang]);
}
