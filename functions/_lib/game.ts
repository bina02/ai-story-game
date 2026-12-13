// 1ターンの処理: 入力の組み立て → AI 呼び出し (1回) → 検証 → (必要なら再生成1回) → 反映 → エンディング判定

import type Anthropic from "@anthropic-ai/sdk";
import { advanceTurn, applyChanges, getWorld, validateProposal } from "../../shared/engine";
import type { TurnProposal } from "../../shared/proposal";
import type { Lang } from "../../shared/i18n";
import type { EndingView, GameState, TurnView } from "../../shared/types";
import { callEnding, callTurn, type Usage } from "./ai";
import { isDemo, type Env } from "./env";
import { mockEnding, mockTurn } from "./mock";
import { endingInput, retryNote, turnInput } from "./prompts";

const FALLBACK = {
  ja: {
    scene: "あなたは一度足を止め、静かに息を整えた。雨音だけが耳に残る。焦れば道を誤る――そう自分に言い聞かせ、次の一手を考える。",
    choices: ["周りを注意深く見回す", "思い切って先へ進む", "近くの人に声をかける"],
    endingTitle: "語られざる結末",
    endingText: "物語はここで幕を閉じた。その先に何が待っていたのか、知る者はいない。（エンディングの生成に失敗しました。時間をおいてもう一度お試しください）",
  },
  ko: {
    scene: "당신은 잠시 걸음을 멈추고 조용히 숨을 골랐다. 빗소리만이 귓가에 남는다. 서두르면 길을 잃는다――그렇게 스스로에게 되뇌며 다음 수를 생각한다.",
    choices: ["주변을 주의 깊게 살핀다", "과감하게 앞으로 나아간다", "근처 사람에게 말을 건다"],
    endingTitle: "말해지지 않은 결말",
    endingText: "이야기는 여기서 막을 내렸다. 그 너머에 무엇이 기다리고 있었는지 아는 이는 없다. (엔딩 생성에 실패했습니다. 잠시 후 다시 시도해 주세요)",
  },
} satisfies Record<Lang, unknown>;

function fallbackProposal(lang: Lang): TurnProposal {
  const f = FALLBACK[lang];
  return {
    scene: f.scene,
    mentions: [],
    state_changes: [],
    choices: [
      { text: f.choices[0], tag: "careful", action: "observe", target: "none" },
      { text: f.choices[1], tag: "bold", action: "move", target: "none" },
      { text: f.choices[2], tag: "social", action: "talk", target: "none" },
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

async function propose(env: Env, state: GameState, choiceText: string | null, model: string): Promise<TurnProposal> {
  if (isDemo(env)) return mockTurn(state, choiceText);
  const world = getWorld(state.worldId, state.lang);
  const input = turnInput(state, world, choiceText);

  let problems: string[] = [];
  for (let attempt = 0; attempt < 2; attempt++) {
    const content = attempt === 0 ? input : `${input}\n\n${retryNote(problems)}`;
    const messages: Anthropic.MessageParam[] = [{ role: "user", content }];
    try {
      const { proposal, usage } = await callTurn(env, world, state.lang, model, messages);
      logUsage(`turn${attempt ? "-retry" : ""}:${model}`, usage);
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
  return fallbackProposal(state.lang);
}

export async function generateTurn(
  env: Env,
  state: GameState,
  choiceText: string | null,
  model: string,
): Promise<{ state: GameState; view: TurnView }> {
  const proposal = await propose(env, state, choiceText, model);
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
      model: isDemo(env) ? null : model,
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
  const world = getWorld(state.worldId, state.lang);
  try {
    const { ending, usage } = await callEnding(env, world, state.lang, endingInput(state, world, finalChoice, reason));
    logUsage("ending", usage);
    return { title: ending.title, category: ending.category, text: ending.text, keyChoice: ending.key_choice };
  } catch (e) {
    console.error("ending call failed", e);
    return {
      title: FALLBACK[state.lang].endingTitle,
      category: "open",
      text: FALLBACK[state.lang].endingText,
      keyChoice: finalChoice ?? "",
    };
  }
}
