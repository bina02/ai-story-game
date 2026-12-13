import { DEFAULT_SCENE_MODEL, isSceneModel } from "../../shared/models";

export type Env = {
  /** Claude API キー。Cloudflare の Secret に入れる。未設定ならデモモード。 */
  ANTHROPIC_API_KEY?: string;
  /** 状態署名用の秘密の文字列。未設定なら API キーから作る。 */
  STATE_SECRET?: string;
  /** 場面用モデルの既定値 (既定: claude-haiku-5-5)。画面の設定で選んだものがあればそちらが優先。 */
  SCENE_MODEL?: string;
  /** エンディング用モデル (既定: claude-sonnet-5-5)。 */
  ENDING_MODEL?: string;
};

export function stateSecret(env: Env): string {
  return env.STATE_SECRET || (env.ANTHROPIC_API_KEY ? `state:${env.ANTHROPIC_API_KEY}` : "dev-only-secret");
}

/** 画面から届いたモデル名を一覧で確かめる。一覧にないものは既定 (wrangler.toml の SCENE_MODEL) を使う。 */
export function sceneModel(env: Env, requested: unknown): string {
  if (isSceneModel(requested)) return requested;
  return isSceneModel(env.SCENE_MODEL) ? env.SCENE_MODEL : DEFAULT_SCENE_MODEL;
}

export const isDemo = (env: Env) => !env.ANTHROPIC_API_KEY;
