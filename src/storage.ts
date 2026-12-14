// 端末内の保存 (試作版はログインなし)。
import type { EndingView, ServerResponse } from "../shared/types";

const SAVE_KEY = "asg.save.v3";
const DEX_KEY = "asg.endings.v3";
const LOG_KEY = "asg.log.v3";

export type LogEntry = { turn: number; choice: string | null; scene: string };

/** 図鑑はエンディング系列ごとの欄。同じ系列をもう一度見ると「変奏」として積み重なる */
export type DexEntry = {
  family: string;
  variants: (EndingView & { characterId: string; lang: "ja" | "ko"; seenAt: string })[];
};

export function loadSave(): ServerResponse | null {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) ?? "null") as ServerResponse | null;
    return s?.state?.v === 3 ? s : null;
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

/** 図鑑に登録。新しい系列なら true */
export function addToDex(save: ServerResponse): boolean {
  const e = save.state.ending;
  if (!e) return false;
  const dex = loadDex();
  let entry = dex.find((d) => d.family === e.family);
  const isNew = !entry;
  if (!entry) {
    entry = { family: e.family, variants: [] };
    dex.push(entry);
  }
  entry.variants.push({ ...e, characterId: save.state.characterId, lang: save.state.lang, seenAt: new Date().toISOString() });
  entry.variants = entry.variants.slice(-20);
  localStorage.setItem(DEX_KEY, JSON.stringify(dex));
  return isNew;
}
