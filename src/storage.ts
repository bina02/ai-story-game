// 端末内の保存 (試作版はログインなし)。
import type { EndingView, ServerResponse } from "../shared/types";

const SAVE_KEY = "asg.save.v1";
const DEX_KEY = "asg.endings.v1";
const LOG_KEY = "asg.log.v1";

export type LogEntry = { turn: number; choice: string | null; scene: string };

export type DexEntry = EndingView & {
  key: string; // worldId + category + 重要フラグ (同じ結末の判定用)
  characterId: string;
  lang?: "ja" | "ko";
  count: number;
  firstSeen: string;
};

export function loadSave(): ServerResponse | null {
  try {
    return JSON.parse(localStorage.getItem(SAVE_KEY) ?? "null");
  } catch {
    return null;
  }
}
export function writeSave(s: ServerResponse | null) {
  if (s) localStorage.setItem(SAVE_KEY, JSON.stringify(s));
  else localStorage.removeItem(SAVE_KEY);
}

export function loadLog(): LogEntry[] {
  try {
    return JSON.parse(localStorage.getItem(LOG_KEY) ?? "[]");
  } catch {
    return [];
  }
}
export function writeLog(l: LogEntry[]) {
  localStorage.setItem(LOG_KEY, JSON.stringify(l));
}

export function loadDex(): DexEntry[] {
  try {
    return JSON.parse(localStorage.getItem(DEX_KEY) ?? "[]");
  } catch {
    return [];
  }
}

/** 図鑑に登録。同じ key なら「変奏」として回数だけ増やす。新規なら true。 */
export function addToDex(save: ServerResponse, ending: EndingView, keyFlags: string[]): boolean {
  const flags = keyFlags.filter((f) => save.state.flags[f]).sort();
  const key = [save.state.worldId, ending.category, ...flags].join("|");
  const dex = loadDex();
  const found = dex.find((d) => d.key === key);
  if (found) {
    found.count++;
  } else {
    dex.push({ ...ending, key, characterId: save.state.characterId, lang: save.state.lang ?? "ja", count: 1, firstSeen: new Date().toISOString() });
  }
  localStorage.setItem(DEX_KEY, JSON.stringify(dex));
  return !found;
}
