export type Env = {
  /** Claude API キー。Cloudflare の Secret に入れる。未設定ならデモモード。 */
  ANTHROPIC_API_KEY?: string;
  /** 状態署名用の秘密の文字列。未設定なら API キーから作る。 */
  STATE_SECRET?: string;
  /** 場面用モデル (既定: claude-haiku-5-5)。品質が足りなければ claude-sonnet-5-5 に。 */
  SCENE_MODEL?: string;
  /** エンディング用モデル (既定: claude-sonnet-5-5)。 */
  ENDING_MODEL?: string;
};

export function stateSecret(env: Env): string {
  return env.STATE_SECRET || (env.ANTHROPIC_API_KEY ? `state:${env.ANTHROPIC_API_KEY}` : "dev-only-secret");
}

export const isDemo = (env: Env) => !env.ANTHROPIC_API_KEY;
