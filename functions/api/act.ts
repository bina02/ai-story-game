// POST /api/act  { state, sig, action } → 次の状態 (場面・戦闘・地図・商店・エンディング)
import { asLang } from "../../shared/i18n";
import { stateSecret, type Env } from "../_lib/env";
import { storyOfState, type Played } from "../_lib/game";
import { error, json } from "../_lib/http";
import { signState, verifyState } from "../_lib/sign";

const TYPES = new Set(["choose", "continue", "combat", "map", "buy", "sell", "leave_shop", "equip", "use", "give"]);

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  let body: { state?: Played["state"]; sig?: string; action?: { type: string } };
  try {
    body = await request.json();
  } catch {
    return error("bad_request", "ja");
  }
  const { state, sig, action } = body;
  const lang = asLang(state?.lang);
  if (!state || !sig || !action || !TYPES.has(action.type)) return error("bad_request", lang);

  // サーバーが署名した状態だけを受け付ける (クライアントでの改ざん防止)。どの物語の状態かは形式の番号 (v) で見分ける
  const secret = stateSecret(env);
  const story = storyOfState(state);
  if (!story || !(await verifyState(state, sig, secret))) return error("bad_state", lang, 409);
  if (state.ended) return error("ended", lang);

  try {
    const next = await story.act(state, action);
    return json({ ...next, sig: await signState(next.state, secret) });
  } catch (e) {
    if (story.isActionError(e)) return error("bad_action", lang);
    console.error("act failed", e);
    throw e;
  }
};
