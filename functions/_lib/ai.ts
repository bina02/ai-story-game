// Claude API の呼び出し。API キーはサーバー (Cloudflare の Secret) にだけ置く。
// 応答は構造化出力 (JSON スキーマ) で受け取り、ゲームの規則はコード (shared/engine.ts) で検査する。

import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { OPS, type EndingProposal, type TurnProposal } from "../../shared/proposal";
import type { World } from "../../shared/world";
import type { Env } from "./env";
import type { Lang } from "../../shared/i18n";
import { canonText, endingRules, systemRules } from "./prompts";

export const DEFAULT_ENDING_MODEL = "claude-sonnet-5-5";

const nullableString = z.string().nullable();

export const TurnSchema = z.object({
  scene: z.string(),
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
    }),
  ),
  ending_signal: z.enum(["none", "approaching", "now"]),
  ending_reason: z.string(),
  summary_update: nullableString,
});

export const EndingSchema = z.object({
  title: z.string(),
  category: z.enum(["happy", "tragic", "twist", "open", "bad"]),
  text: z.string(),
  key_choice: z.string(),
});

export type Usage = { input: number; output: number; cacheRead: number; cacheWrite: number };

function client(env: Env) {
  return new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, maxRetries: 2 });
}

/** 固定部分 (規則 + 正史)。2つ目のブロックの末尾までがキャッシュされる。 */
function systemBlocks(world: World, rules: string): Anthropic.TextBlockParam[] {
  return [
    { type: "text", text: rules },
    { type: "text", text: canonText(world), cache_control: { type: "ephemeral" } },
  ];
}

export class AIOutputError extends Error {}

/** ターン呼び出し (既定 Haiku 5.5)。messages は今回の入力 (+ 再生成時の指摘)。 */
export async function callTurn(
  env: Env,
  world: World,
  lang: Lang,
  model: string,
  messages: Anthropic.MessageParam[],
): Promise<{ proposal: TurnProposal; usage: Usage }> {
  const common = {
    max_tokens: 4000,
    system: systemBlocks(world, systemRules(lang)),
    messages,
  };
  // Haiku はサーバー側フォールバックがないので通常の呼び出し。Sonnet / Opus は拒否時にフォールバックさせる。
  const res = model.startsWith("claude-haiku")
    ? await client(env).messages.parse({
        ...common,
        model,
        output_config: { effort: "low", format: zodOutputFormat(TurnSchema) },
      })
    : await client(env).beta.messages.parse({
        ...common,
        model,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "low", format: betaZodOutputFormat(TurnSchema) },
      });
  const usage = toUsage(res.usage);
  if (res.stop_reason === "refusal") throw new AIOutputError("refusal");
  if (res.stop_reason === "max_tokens") throw new AIOutputError("max_tokens");
  if (!res.parsed_output) throw new AIOutputError("no parsed output");
  return { proposal: res.parsed_output, usage };
}

/** エンディング呼び出し (既定 Sonnet 5.5)。拒否された場合はサーバー側フォールバックに任せる。 */
export async function callEnding(
  env: Env,
  world: World,
  lang: Lang,
  input: string,
): Promise<{ ending: EndingProposal; usage: Usage }> {
  const res = await client(env).beta.messages.parse({
    model: env.ENDING_MODEL || DEFAULT_ENDING_MODEL,
    max_tokens: 6000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system: systemBlocks(world, endingRules(lang)),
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
