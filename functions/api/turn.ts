// POST /api/turn  { state, sig, choiceId } → 次の場面 (またはエンディング)
import { getWorld } from "../../shared/engine";
import { asLang, ENDING_REASON } from "../../shared/i18n";
import type { GameState, ServerResponse } from "../../shared/types";
import { isDemo, sceneModel, stateSecret, type Env } from "../_lib/env";
import { generateEnding, generateTurn } from "../_lib/game";
import { error, json } from "../_lib/http";
import { signState, verifyState } from "../_lib/sign";

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  let body: { state?: GameState; sig?: string; choiceId?: string; model?: string };
  try {
    body = await request.json();
  } catch {
    return error("bad_request", "ja");
  }
  const { sig, choiceId } = body;
  let state = body.state;
  const lang = asLang(state?.lang);
  if (!state || !sig || !choiceId) return error("bad_request", lang);

  // サーバーが署名した状態だけを受け付ける (クライアントでの改ざん防止)
  const secret = stateSecret(env);
  if (!(await verifyState(state, sig, secret))) return error("bad_state", lang, 409);
  state = { ...state, lang }; // 言語設定より前のセーブは日本語として扱う
  try {
    getWorld(state.worldId, lang);
  } catch {
    return error("bad_world", lang);
  }
  if (state.ended) return error("ended", lang);

  const choice = state.choices.find((c) => c.id === choiceId);
  if (!choice) return error("bad_choice", lang);

  // 最後の選択だった場合は、そのままエンディングへ
  if (state.endAfterChoice) {
    const ending = await generateEnding(env, state, choice.text, ENDING_REASON[lang].lastChoice);
    const ended: GameState = { ...state, ended: true, choices: [] };
    const res: ServerResponse = {
      state: ended,
      sig: await signState(ended, secret),
      view: { turn: state.turn, scene: "", changes: [], choices: [], ending, demo: isDemo(env) },
    };
    return json(res);
  }

  const { state: next, view } = await generateTurn(env, state, choice.text, sceneModel(env, body.model));
  const res: ServerResponse = { state: next, sig: await signState(next, secret), view };
  return json(res);
};
