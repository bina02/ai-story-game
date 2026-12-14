// Claude API の呼び出し。API キーはサーバー (Cloudflare の Secret) にだけ置く。
// 応答は構造化出力 (JSON スキーマ) で受け取り、ゲームの規則はコード (shared/engine.ts) で検査する。

import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { OPS, type EndingProposal, type TurnProposal } from "../../shared/proposal";
import type { Env } from "./env";
import type { Lang } from "../../shared/i18n";
import { canonText, endingRules, systemRules } from "./prompts";

export const DEFAULT_ENDING_MODEL = "claude-sonnet-5-5";

const nullableString = z.string().nullable();

export const TurnSchema = z.object({
  scene: z.string(),
  lines: z.array(z.object({ speaker: z.string(), text: z.string(), memory_refs: z.array(z.string()) })),
  mentions: z.array(z.object({ id: z.string(), acting: z.boolean() })),
  state_changes: z.array(
    z.object({
      op: z.enum(OPS),
      target: z.string(),
      key: nullableString,
      amount: z.number().int().nullable(),
      value: nullableString,
      name: nullableString,
      desc: nullableString,
      reason: z.string(),
    }),
  ),
  choices: z.array(
    z.object({
      text: z.string(),
      tag: z.enum(["bold", "careful", "social", "wild"]),
      action: z.enum(["attack", "move", "talk", "observe", "use"]),
      target: z.string(),
      moral: z.enum(["good", "neutral", "evil"]),
      moral_size: z.enum(["small", "big"]),
      starts_combat: z.boolean(),
    }),
  ),
  summary_update: nullableString,
});

export const EndingSchema = z.object({
  title: z.string(),
  text: z.string(),
  key_choice: z.string(),
});

export type AdvisorUsage = { model: string; calls: number; input: number; output: number; cacheRead: number; cacheWrite: number };
export type Usage = { input: number; output: number; cacheRead: number; cacheWrite: number; advisor?: AdvisorUsage };

/** 実験用: 場面を書く前に上位モデルへ相談させるための一文 (ADVISOR_MODEL があるときだけ足す)。 */
const ADVISOR_NUDGE: Record<string, string> = {
  always:
    "You have an `advisor` tool backed by a stronger model that sees this whole request. Before writing the JSON, call it exactly once and ask for the scene's weak points: whether the chosen action's outcome is shown, whether the events follow naturally from the previous scene, and how to make the prose and choices more vivid and less generic. Then write the JSON following its advice.",
  auto:
    "You have an `advisor` tool backed by a stronger model that sees this whole request. Call it once before writing the JSON when the scene is hard to get right: a twist, a conclusion, a boss, a reunion, a character's first appearance, or when you are unsure how the chosen action should play out. For routine scenes, write the JSON directly.",
};

function client(env: Env) {
  return new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, maxRetries: 2 });
}

/** 固定部分 (規則 + 正史)。2つ目のブロックの末尾までがキャッシュされる。 */
function systemBlocks(lang: Lang, rules: string): Anthropic.TextBlockParam[] {
  return [
    { type: "text", text: rules },
    { type: "text", text: canonText(lang), cache_control: { type: "ephemeral" } },
  ];
}

export class AIOutputError extends Error {}

/** ターン呼び出し (既定 Haiku 5.5)。messages は今回の入力 (+ 再生成時の指摘)。 */
export async function callTurn(
  env: Env,
  lang: Lang,
  model: string,
  messages: Anthropic.MessageParam[],
  effort: "low" | "medium" = "low",
): Promise<{ proposal: TurnProposal; usage: Usage }> {
  const common = {
    max_tokens: 4000,
    system: systemBlocks(lang, systemRules(lang)),
    messages,
  };
  if (env.ADVISOR_MODEL) return callTurnWithAdvisor(env, lang, model, messages, effort);
  // Haiku はサーバー側フォールバックがないので通常の呼び出し。Sonnet / Opus は拒否時にフォールバックさせる。
  const res = model.startsWith("claude-haiku")
    ? await client(env).messages.parse({
        ...common,
        model,
        output_config: { effort, format: zodOutputFormat(TurnSchema) },
      })
    : await client(env).beta.messages.parse({
        ...common,
        model,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort, format: betaZodOutputFormat(TurnSchema) },
      });
  const usage = toUsage(res.usage);
  if (res.stop_reason === "refusal") throw new AIOutputError("refusal");
  if (res.stop_reason === "max_tokens") throw new AIOutputError("max_tokens");
  if (!res.parsed_output) throw new AIOutputError("no parsed output");
  return { proposal: res.parsed_output, usage };
}

/**
 * 実験用: 場面を書くモデルに advisor ツール (上位モデルへの相談) を付けて呼ぶ。
 * 助言は暗号化されて返るので読めない。pause_turn のときは応答をそのまま付けて続きを頼む。
 */
async function callTurnWithAdvisor(
  env: Env,
  lang: Lang,
  model: string,
  messages: Anthropic.MessageParam[],
  effort: "low" | "medium",
): Promise<{ proposal: TurnProposal; usage: Usage }> {
  const advisorModel = env.ADVISOR_MODEL!;
  const nudge = ADVISOR_NUDGE[env.ADVISOR_MODE || "always"] ?? ADVISOR_NUDGE.always;
  const system: Anthropic.Beta.BetaTextBlockParam[] = [...systemBlocks(lang, systemRules(lang)), { type: "text", text: nudge }];
  const convo: Anthropic.Beta.BetaMessageParam[] = [...messages];
  const usage: Usage = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, advisor: { model: advisorModel, calls: 0, input: 0, output: 0, cacheRead: 0, cacheWrite: 0 } };
  for (let i = 0; i < 3; i++) {
    const res = await client(env).beta.messages.parse({
      model,
      max_tokens: 4000,
      betas: ["advisor-tool-2026-03-01"],
      system,
      messages: convo,
      tools: [{ type: "advisor_20260301", name: "advisor", model: advisorModel, max_uses: 1, max_tokens: 1500 }],
      output_config: { effort, format: betaZodOutputFormat(TurnSchema) },
    });
    const iterations = res.usage.iterations ?? [];
    const own = iterations.filter((it) => it.type === "message");
    // iterations があれば実行側の合計はそこから (上位の usage は最後の1回分だけのことがある)
    for (const u of own.length ? own : [res.usage]) {
      usage.input += u.input_tokens; usage.output += u.output_tokens;
      usage.cacheRead += u.cache_read_input_tokens ?? 0; usage.cacheWrite += u.cache_creation_input_tokens ?? 0;
    }
    for (const it of iterations) {
      if (it.type !== "advisor_message") continue;
      const a = usage.advisor!;
      a.calls++; a.input += it.input_tokens; a.output += it.output_tokens;
      a.cacheRead += it.cache_read_input_tokens; a.cacheWrite += it.cache_creation_input_tokens;
    }
    if (res.stop_reason === "pause_turn") { convo.push({ role: "assistant", content: res.content as Anthropic.Beta.BetaContentBlockParam[] }); continue; }
    if (res.stop_reason === "refusal") throw new AIOutputError("refusal");
    if (res.stop_reason === "max_tokens") throw new AIOutputError("max_tokens");
    if (!res.parsed_output) throw new AIOutputError("no parsed output");
    return { proposal: res.parsed_output, usage };
  }
  throw new AIOutputError("pause_turn loop");
}

/** エンディング呼び出し (既定 Sonnet 5.5)。拒否された場合はサーバー側フォールバックに任せる。 */
export async function callEnding(
  env: Env,
  lang: Lang,
  input: string,
): Promise<{ ending: EndingProposal; usage: Usage }> {
  const res = await client(env).beta.messages.parse({
    model: env.ENDING_MODEL || DEFAULT_ENDING_MODEL,
    max_tokens: 6000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: systemBlocks(lang, endingRules(lang)),
    messages: [{ role: "user", content: input }],
    output_config: { effort: "medium", format: betaZodOutputFormat(EndingSchema) },
  });
  const usage = toUsage(res.usage);
  if (res.stop_reason === "refusal") throw new AIOutputError("refusal");
  if (res.stop_reason === "max_tokens") throw new AIOutputError("max_tokens");
  if (!res.parsed_output) throw new AIOutputError("no parsed output");
  return { ending: res.parsed_output, usage };
}

function toUsage(u: {
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
}): Usage {
  return {
    input: u.input_tokens,
    output: u.output_tokens,
    cacheRead: u.cache_read_input_tokens ?? 0,
    cacheWrite: u.cache_creation_input_tokens ?? 0,
  };
}
