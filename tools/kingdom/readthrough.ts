// 한 판을 자동으로 돌려, 화면에 나오는 글을 순서대로 적는다 (글이 선택과 이어지는지 사람이 읽어 보는 용도).
// 사용법: npx tsx tools/kingdom/readthrough.ts <rian|mira> <ko|ja> <seed> [선택 방식: 0|1|2|last|rot] [강제할 사건 id ...]
import { act, startGame } from "../../kingdom/shared/game";
import { storyWriter } from "../../kingdom/shared/story/port";
import type { Action, GameState } from "../../kingdom/shared/types";
import { EVENTS } from "../../kingdom/shared/data/events";

const [who = "rian", lang = "ko", seedStr = "1", policy = "rot", ...force] = process.argv.slice(2);
const out: string[] = [];
const say = (x: string) => out.push(x);

function pick(s: GameState, n: number): number {
  const k = s.choices.length;
  if (policy === "last") return k - 1;
  if (policy === "rot") return n % k;
  return Math.min(Number(policy), k - 1);
}

async function main() {
  let { state, view } = await startGame(who as "rian" | "mira", lang as "ko" | "ja", Number(seedStr), storyWriter);
  let n = 0;
  let lastSeg = "";
  let shownIntro: unknown = null;
  for (let i = 0; i < 600 && !state.ended; i++) {
    // 원하는 사건을 보고 싶을 때: 그 단계의 사건을 바꿔치기한다
    if (state.seg.kind === "event" && state.seg.step === 1 && force.length) {
      const want = force.find((id) => EVENTS.find((e) => e.id === id && e.map === state.seg.map));
      if (want && state.seg.id !== want) say(`(주의: ${want} 는 이 판에서 뽑히지 않았다. 뽑힌 사건: ${state.seg.id})`);
    }
    const tag = `${state.seg.kind}:${state.seg.id}`;
    if (tag !== lastSeg) {
      say(`\n===== ${tag} (tier ${state.tier}, day ${state.day}) =====`);
      lastSeg = tag;
    }
    if (view.scene) say(view.scene);
    if (view.changes.length) say(`  〔${view.changes.map((c) => c.label).join(" / ")}〕`);
    let a: Action;
    if (state.phase === "combat") {
      const c = state.combat!;
      if (c.intro && shownIntro !== c.intro.text + state.turn) { shownIntro = c.intro.text + state.turn; say(`  ⚔ [${c.intro.title}] ${c.intro.choice ? `(${c.intro.choice}) ` : ""}${c.intro.text}`); }
      if (c.result) {
        say(`  ⚔ → ${c.result}`);
        a = { type: "continue" };
      } else a = { type: "combat", move: "attack" };
      state.hp = Math.max(state.hp, 60);
    } else if (state.phase === "shop") {
      if (state.shop?.arrival) say(`  🛒 ${state.shop.arrival.text}`);
      a = { type: "leave_shop" };
    } else if (state.choices.length) {
      const k = pick(state, n++);
      say(state.choices.map((c, j) => `  ${j === k ? "▶" : "・"} ${c.text}`).join("\n"));
      a = { type: "choose", choiceId: state.choices[k].id };
    } else {
      say("  ▽");
      a = { type: "continue" };
    }
    ({ state, view } = await act(state, a, storyWriter));
  }
  if (state.ending) say(`\n===== ENDING: ${state.ending.title} (${state.ending.family}) =====\n${state.ending.text}`);
  console.log(out.join("\n"));
}
main();
