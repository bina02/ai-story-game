// サーバー側の AI 窓口 (AiPort)。
// 1場面 = AI 呼び出し1回 → 検証 → (必要なら再生成1回) → だめなら安全な代わりの場面。
// API キーがなければデモ (shared/demo.ts) を使う。

import type Anthropic from "@anthropic-ai/sdk";
import { demoEnding, demoTurn } from "../../shared/demo";
import { allyActive } from "../../shared/companion";
import type { AiPort } from "../../shared/game";
import type { Lang } from "../../shared/i18n";
import type { EndingBrief, EndingProposal, SceneBrief, TurnProposal } from "../../shared/proposal";
import type { GameState } from "../../shared/types";
import { validateProposal } from "../../shared/validate";
import { callEnding, callTurn, type Usage } from "./ai";
import { isDemo, type Env } from "./env";
import { endingInput, retryNote, turnInput } from "./prompts";

const FALLBACK = {
  ja: {
    scene: "あなたは一度足を止め、静かに息を整えた。焦れば道を誤る。そう自分に言い聞かせ、次の一手を考えた。",
    ally: "相棒も黙って隣に立っていた。",
    endingText: "物語はここで幕を閉じた。その先に何が待っていたのか、知る者はいない。（エンディングの生成に失敗しました。時間をおいてもう一度お試しください）",
  },
  ko: {
    scene: "당신은 잠시 걸음을 멈추고 조용히 숨을 골랐다. 서두르면 길을 잃는다. 그렇게 스스로를 다잡으며 다음 수를 생각했다.",
    ally: "동료도 말없이 곁에 서 있었다.",
    endingText: "이야기는 여기서 막을 내렸다. 그 너머에 무엇이 기다리고 있었는지 아는 이는 없다. (엔딩 생성에 실패했습니다. 잠시 후 다시 시도해 주세요)",
  },
} satisfies Record<Lang, unknown>;

/** AI が2回とも規則を守れなかったときの代わりの場面。選択肢はデモと同じ型を使う */
function fallbackProposal(s: GameState, b: SceneBrief): TurnProposal {
  const demo = demoTurn(s, b);
  const F = FALLBACK[s.lang];
  const parts = [F.scene];
  if (allyActive(s)) parts.push(F.ally);
  // 事件の結末だけは伝える (「〜した」をそのまま一文に)
  if (b.isConclusion && b.outcomeLabel) parts.push(`${b.outcomeLabel.replace(/[。.]$/u, "")}${s.lang === "ja" ? "。" : "."}`);
  return { ...demo, scene: parts.join(s.lang === "ja" ? "" : " ") };
}

function logUsage(kind: string, u: Usage) {
  // Cloudflare のログで実際のトークン数とキャッシュの効き具合を確認できる
  console.log(JSON.stringify({ kind, ...u }));
}

/** 反転の場面と最終章だけは少し深く考えさせる (それ以外は軽く速く) */
export function sceneEffort(s: GameState, b: SceneBrief): "low" | "medium" {
  const twist = b.total >= 5 && b.step === 3;
  return twist || s.tier >= 6 ? "medium" : "low";
}

export function makeAi(env: Env, model: string): AiPort {
  if (isDemo(env)) {
    return {
      demo: true,
      model: null,
      turn: async (s, b) => demoTurn(s, b),
      ending: async (s, b) => demoEnding(s, b),
    };
  }
  return {
    demo: false,
    model,
    async turn(s: GameState, b: SceneBrief): Promise<TurnProposal> {
      const input = turnInput(s, b);
      const effort = sceneEffort(s, b);
      let problems: string[] = [];
      // 小さな問題 (soft) だけの案は取っておき、書き直しがもっと悪ければこちらを使う
      let good: TurnProposal | null = null;
      for (let attempt = 0; attempt < 2; attempt++) {
        const content = attempt === 0 ? input : `${input}\n\n${retryNote(problems)}`;
        const messages: Anthropic.MessageParam[] = [{ role: "user", content }];
        try {
          const { proposal, usage } = await callTurn(env, s.lang, model, messages, effort);
          logUsage(`turn${attempt ? "-retry" : ""}:${model}`, usage);
          const v = validateProposal(s, b, proposal);
          if (v.dropped.length) console.log(JSON.stringify({ dropped: v.dropped }));
          if (!v.fatal.length && (!v.soft.length || attempt === 1)) return proposal;
          if (!v.fatal.length) good = proposal;
          problems = [...v.fatal, ...v.soft];
          console.log(JSON.stringify({ fatal: problems, attempt }));
        } catch (e) {
          console.error("turn call failed", e);
          problems = ["応答の形式が正しくなかった。"];
        }
      }
      if (good) return good;
      return fallbackProposal(s, b);
    },
    async ending(s: GameState, b: EndingBrief): Promise<EndingProposal> {
      try {
        const { ending, usage } = await callEnding(env, s.lang, endingInput(s, b));
        logUsage("ending", usage);
        return ending;
      } catch (e) {
        console.error("ending call failed", e);
        return { title: b.familyTitle, text: `${b.skeleton}\n\n${FALLBACK[s.lang].endingText}`, key_choice: s.keyChoices.at(-1)?.text ?? "" };
      }
    },
  };
}
