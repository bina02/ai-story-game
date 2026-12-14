// 実際の AI で最後まで自動で遊び、場面を Markdown に書き出す (開発用)。
// 使い方: GAME_API_KEY=... npx tsx tools/playtest.ts rian ko 1 [random|good|evil] [out.md]
// キーは GAME_API_KEY か ANTHROPIC_API_KEY から読む。出力にはキーを書かない。

import { writeFileSync } from "node:fs";
import { makeAi } from "../functions/_lib/game";
import { act, startGame } from "../shared/game";
import { item } from "../shared/data/items";
import { resolveSceneModel } from "../shared/models";
import { mulberry } from "./playtest-rng";
import type { Action, GameState } from "../shared/types";
import type { Lang } from "../shared/i18n";

const [char = "rian", lang = "ko", seedArg = "1", style = "random", out = `playtest-${char}-${seedArg}.md`] = process.argv.slice(2);
const key = process.env.GAME_API_KEY || process.env.ANTHROPIC_API_KEY;
const demo = process.env.DEMO === "1";
if (!key && !demo) throw new Error("GAME_API_KEY がない (DEMO=1 でデモ)");
const model = resolveSceneModel(process.env.SCENE_MODEL, undefined);
const advisorModel = process.env.ADVISOR_MODEL;
const baseAi = makeAi(demo ? {} : { ANTHROPIC_API_KEY: key, ADVISOR_MODEL: advisorModel, ADVISOR_MODE: process.env.ADVISOR_MODE }, model);
// 場面1つを待つ時間 (書き直しも含む) を測る
const sceneMs: number[] = [];
const ai: typeof baseAi = {
  ...baseAi,
  turn: async (s, b) => {
    const t = Date.now();
    try { return await baseAi.turn(s, b); } finally { sceneMs.push(Date.now() - t); }
  },
};
const adv = { calls: 0, input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
const rand = mulberry(Number(seedArg) * 7919);

const log: string[] = [];
const usage = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, calls: 0, retries: 0, fallbacks: 0 };
const ending = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
const origLog = console.log;
console.log = (...a: unknown[]) => {
  const s = String(a[0]);
  try {
    const j = JSON.parse(s);
    if (j.kind) {
      usage.calls++;
      if (String(j.kind).includes("retry")) usage.retries++;
      if (j.advisor) for (const k of ["calls", "input", "output", "cacheRead", "cacheWrite"] as const) adv[k] += j.advisor[k];
      if (String(j.kind) === "ending") { ending.input += j.input; ending.output += j.output; ending.cacheRead += j.cacheRead; ending.cacheWrite += j.cacheWrite; return; }
      usage.input += j.input; usage.output += j.output; usage.cacheRead += j.cacheRead; usage.cacheWrite += j.cacheWrite;
      return;
    }
    if (j.fatal) { log.push(`> ⚠ 검사 실패(시도 ${j.attempt}): ${j.fatal.join(" / ")}`); if (j.attempt === 1) usage.fallbacks++; return; }
    if (j.dropped) { log.push(`> (버린 변경: ${j.dropped.join(" / ")})`); return; }
  } catch { /* not json */ }
  origLog(...a);
};

function scene(st: GameState, text: string) {
  if (text) log.push(`**[턴 ${st.turn} · ${st.visited.at(-1) ?? ""} · ${st.phase}]**\n\n${text}\n`);
}

let { state, view } = await startGame(char as "rian" | "mira", lang as Lang, Number(seedArg), ai);
scene(state, view.scene);
const maxScenes = Number(process.env.MAX_SCENES || 9999);
const maxSteps = Number(process.env.MAX_STEPS || 600);
for (let i = 0; i < maxSteps && sceneMs.length < maxScenes && !state.ended; i++) {
  let a: Action;
  if (state.phase !== "combat") {
    const heal = state.bag.find((x) => item(x).heal || item(x).full);
    if (heal && state.hp < 50) {
      ({ state, view } = await act(state, { type: "use", itemId: heal }, ai));
      continue;
    }
  }
  if (state.phase === "combat") {
    const c = state.combat!;
    if (c.round === 1 && !c.result) log.push(`*— 전투: ${c.enemy} —*`);
    a = c.result ? { type: "continue" } : { type: "combat", move: "attack" };
    if (c.result) log.push(`*— 전투 결과: ${c.result} —*`);
  } else if (state.phase === "shop") {
    a = { type: "leave_shop" };
  } else if (state.choices.length) {
    const want = style === "good" ? "good" : style === "evil" ? "evil" : null;
    const c = (want && state.choices.find((x) => x.moral === want)) || state.choices[Math.floor(rand() * state.choices.length)];
    log.push(`선택지: ${state.choices.map((x) => `「${x.text}」`).join(" ")}\n\n▶ **${c.text}**\n`);
    a = { type: "choose", choiceId: c.id };
  } else {
    a = { type: "continue" };
  }
  ({ state, view } = await act(state, a, ai));
  scene(state, view.scene);
}
if (state.ending) log.push(`\n## 엔딩: ${state.ending.title}\n\n${state.ending.text}\n`);
const sorted = [...sceneMs].sort((a, b) => a - b);
const head = `# ${char} / ${lang} / seed ${seedArg} / ${style} / ${model}\n\n턴 ${state.turn}, 호출 ${usage.calls}, 재작성 ${usage.retries}, 대체 장면 ${usage.fallbacks}\n토큰 in ${usage.input} out ${usage.output} cacheRead ${usage.cacheRead} cacheWrite ${usage.cacheWrite}\n엔딩 in ${ending.input} out ${ending.output} cacheRead ${ending.cacheRead} cacheWrite ${ending.cacheWrite}\n${advisorModel ? `어드바이저 ${advisorModel} (${process.env.ADVISOR_MODE || "always"}): 상담 ${adv.calls}, in ${adv.input} out ${adv.output} cacheRead ${adv.cacheRead} cacheWrite ${adv.cacheWrite}\n` : ""}장면 대기(초): 평균 ${(sceneMs.reduce((a, b) => a + b, 0) / Math.max(1, sceneMs.length) / 1000).toFixed(1)}, 중간 ${(sorted[Math.floor(sorted.length / 2)] / 1000).toFixed(1)}, 최장 ${(sorted.at(-1)! / 1000).toFixed(1)}, 장면 ${sceneMs.length}\n\n`;
writeFileSync(out, head + log.join("\n\n"));
origLog(head);
