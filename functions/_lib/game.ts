// 1ターンの処理: 入力の組み立て → AI 呼び出し (1回) → 検証 → (必要なら再生成1回) → 反映 → エンディング判定

import type Anthropic from "@anthropic-ai/sdk";
import { advanceTurn, applyChanges, getWorld, validateProposal } from "../../shared/engine";
import type { TurnProposal } from "../../shared/proposal";
import type { EndingView, GameState, TurnView } from "../../shared/types";
import { callEnding, callTurn, type Usage } from "./ai";
import { isDemo, type Env } from "./env";
import { mockEnding, mockTurn } from "./mock";
import { endingInput, retryNote, turnInput } from "./prompts";

const FALLBACK_SCENE =
  "あなたは一度足を止め、静かに息を整えた。雨音だけが耳に残る。焦れば道を誤る――そう自分に言い聞かせ、次の一手を考える。";

function fallbackProposal(): TurnProposal {
  return {
    scene: FALLBACK_SCENE,
    mentions: [],
    state_changes: [],
    choices: [
      { text: "周りを注意深く見回す", tag: "careful", action: "observe", target: "none" },
      { text: "思い切って先へ進む", tag: "bold", action: "move", target: "none" },
      { text: "近くの人に声をかける", tag: "social", action: "talk", target: "none" },
    ],
    ending_signal: "none",
    ending_reason: "",
    summary_update: null,
  };
}

function logUsage(kind: string, u: Usage) {
  // Cloudflare のログで実際のトークン数とキャッシュの効き具合を確認できる
  console.log(JSON.stringify({ kind, ...u }));
}

async function propose(env: Env, state: GameState, choiceText: string | null): Promise<TurnProposal> {
  if (isDemo(env)) return mockTurn(state, choiceText);
  const world = getWorld(state.worldId);
  const input = turnInput(state, world, choiceText);

  let problems: string[] = [];
  for (let attempt = 0; attempt < 2; attempt++) {
    const content = attempt === 0 ? input : `${input}\n\n${retryNote(problems)}`;
    const messages: Anthropic.MessageParam[] = [{ role: "user", content }];
    try {
      const { proposal, usage } = await callTurn(env, world, messages);
      logUsage(`turn${attempt ? "-retry" : ""}`, usage);
      const v = validateProposal(state, proposal);
      if (v.dropped.length) console.log(JSON.stringify({ dropped: v.dropped }));
      if (!v.fatal.length) return proposal;
      problems = v.fatal;
      console.log(JSON.stringify({ fatal: v.fatal, attempt }));
    } catch (e) {
      console.error("turn call failed", e);
      problems = ["応答の形式が正しくなかった。"];
    }
  }
  return fallbackProposal();
}

export async function generateTurn(
  env: Env,
  state: GameState,
  choiceText: string | null,
): Promise<{ state: GameState; view: TurnView }> {
  const proposal = await propose(env, state, choiceText);
  const v = validateProposal(state, proposal);
  const applied = applyChanges(state, v.fatal.length ? [] : v.accepted);
  const { state: next, ending } = advanceTurn(applied.state, proposal, choiceText, applied.newFlags);

  let endingView: EndingView | null = null;
  if (ending.kind === "now") endingView = await generateEnding(env, next, null, ending.reason);

  return {
    state: next,
    view: {
      turn: state.turn,
      scene: proposal.scene,
      changes: applied.changes,
      choices: next.choices,
      ending: endingView,
      demo: isDemo(env),
    },
  };
}

export async function generateEnding(
  env: Env,
  state: GameState,
  finalChoice: string | null,
  reason: string,
): Promise<EndingView> {
  if (isDemo(env)) {
    const m = mockEnding(state, finalChoice);
    return { title: m.title, category: m.category, text: m.text, keyChoice: m.key_choice };
  }
  const world = getWorld(state.worldId);
  try {
    const { ending, usage } = await callEnding(env, world, endingInput(state, world, finalChoice, reason));
    logUsage("ending", usage);
    return { title: ending.title, category: ending.category, text: ending.text, keyChoice: ending.key_choice };
  } catch (e) {
    console.error("ending call failed", e);
    return {
      title: "語られざる結末",
      category: "open",
      text: "物語はここで幕を閉じた。その先に何が待っていたのか、知る者はいない。（エンディングの生成に失敗しました。時間をおいてもう一度お試しください）",
      keyChoice: finalChoice ?? "",
    };
  }
}
