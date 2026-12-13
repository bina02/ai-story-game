// POST /api/act  { state, sig, action, model } → 次の状態 (場面・戦闘・地図・商店・エンディング)
import { act, ActionError } from "../../shared/game";
import { asLang } from "../../shared/i18n";
import type { Action, GameState, ServerResponse } from "../../shared/types";
import { sceneModel, stateSecret, type Env } from "../_lib/env";
import { makeAi } from "../_lib/game";
import { error, json } from "../_lib/http";
import { signState, verifyState } from "../_lib/sign";

const TYPES = new Set(["choose", "continue", "combat", "map", "buy", "sell", "leave_shop", "equip", "use", "give"]);

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  let body: { state?: GameState; sig?: string; action?: Action; model?: string };
  try {
    body = await request.json();
  } catch {
    return error("bad_request", "ja");
  }
  const { state, sig, action } = body;
  const lang = asLang(state?.lang);
  if (!state || !sig || !action || !TYPES.has(action.type)) return error("bad_request", lang);

  // サーバーが署名した状態だけを受け付ける (クライアントでの改ざん防止)
  const secret = stateSecret(env);
  if (state.v !== 2 || !(await verifyState(state, sig, secret))) return error("bad_state", lang, 409);
  if (state.ended) return error("ended", lang);

  try {
    const next = await act(state, action, makeAi(env, sceneModel(env, body.model)));
    const res: ServerResponse = { ...next, sig: await signState(next.state, secret) };
    return json(res);
  } catch (e) {
    if (e instanceof ActionError) return error("bad_action", lang);
    console.error("act failed", e);
    throw e;
  }
};
