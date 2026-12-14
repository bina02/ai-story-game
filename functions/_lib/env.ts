export type Env = {
  /** 状態署名用の秘密の文字列 (セーブの改ざん防止)。Cloudflare の Secret に入れる。 */
  STATE_SECRET?: string;
  /** 以前の版で使っていた API キー。もう AI は呼ばないが、STATE_SECRET がない環境では署名の種として読む。 */
  ANTHROPIC_API_KEY?: string;
};

export function stateSecret(env: Env): string {
  return env.STATE_SECRET || (env.ANTHROPIC_API_KEY ? `state:${env.ANTHROPIC_API_KEY}` : "dev-only-secret");
}
