import { resolveSceneModel } from "../../shared/models";

export type Env = {
  /** Claude API キー。Cloudflare の Secret に入れる。未設定ならデモモード。 */
  ANTHROPIC_API_KEY?: string;
  /** 状態署名用の秘密の文字列。未設定なら API キーから作る。 */
  STATE_SECRET?: string;
  /** 場面用モデルの既定値 (既定: claude-haiku-5-5)。画面の設定で選んだものがあればそちらが優先。 */
  SCENE_MODEL?: string;
  /** エンディング用モデル (既定: claude-sonnet-5-5)。 */
  ENDING_MODEL?: string;
  /** 実験用: 場面モデルに付ける相談役 (advisor) のモデル。未設定なら使わない。 */
  ADVISOR_MODEL?: string;
  /** 実験用: "always" (毎場面1回相談) か "auto" (難しい場面だけ)。 */
  ADVISOR_MODE?: string;
};

export function stateSecret(env: Env): string {
  return env.STATE_SECRET || (env.ANTHROPIC_API_KEY ? `state:${env.ANTHROPIC_API_KEY}` : "dev-only-secret");
}

/** 画面から届いたモデル名を一覧で確かめる。一覧にないものは既定 (wrangler.toml の SCENE_MODEL) を使う。 */
export function sceneModel(env: Env, requested: unknown): string {
  return resolveSceneModel(requested, env.SCENE_MODEL);
}

export const isDemo = (env: Env) => !env.ANTHROPIC_API_KEY;
