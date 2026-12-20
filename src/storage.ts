// 端末内の保存 (試作版はログインなし)。
import type { EndingView, ServerResponse } from "../shared/types";

import { STORIES, type StoryId } from "./stories";

// 이야기마다 따로 저장한다. 열쇠 끝의 번호는 그 이야기의 세이브 형식 번호 (몰락한 왕국 v2, 세 짐승의 봉인 v3)
const key = (kind: "save" | "endings" | "log", story: StoryId) => `asg.${kind}.v${STORIES[story].version}`;

export type LogEntry = { turn: number; choice: string | null; scene: string };

/** 図鑑はエンディング系列ごとの欄。同じ系列をもう一度見ると「変奏」として積み重なる */
export type DexEntry = {
  family: string;
  variants: (EndingView & { characterId: string; lang: "ja" | "ko"; seenAt: string })[];
};

export function loadSave(story: StoryId): ServerResponse | null {
  try {
    const s = JSON.parse(localStorage.getItem(key("save", story)) ?? "null") as ServerResponse | null;
    return (s?.state?.v as number | undefined) === STORIES[story].version ? s : null;
  } catch {
    return null;
  }
}
export function writeSave(story: StoryId, s: ServerResponse | null) {
  if (s) localStorage.setItem(key("save", story), JSON.stringify(s));
  else localStorage.removeItem(key("save", story));
}

export function loadLog(story: StoryId): LogEntry[] {
  try {
    return JSON.parse(localStorage.getItem(key("log", story)) ?? "[]");
  } catch {
    return [];
  }
}
export function writeLog(story: StoryId, l: LogEntry[]) {
  localStorage.setItem(key("log", story), JSON.stringify(l));
}

export function loadDex(story: StoryId): DexEntry[] {
  try {
    return JSON.parse(localStorage.getItem(key("endings", story)) ?? "[]");
  } catch {
    return [];
  }
}

/** 図鑑に登録。新しい系列なら true */
export function addToDex(story: StoryId, save: ServerResponse): boolean {
  const e = save.state.ending;
  if (!e) return false;
  const dex = loadDex(story);
  let entry = dex.find((d) => d.family === e.family);
  const isNew = !entry;
  if (!entry) {
    entry = { family: e.family, variants: [] };
    dex.push(entry);
  }
  entry.variants.push({ ...e, characterId: save.state.characterId, lang: save.state.lang, seenAt: new Date().toISOString() });
  entry.variants = entry.variants.slice(-20);
  localStorage.setItem(key("endings", story), JSON.stringify(dex));
  return isNew;
}
