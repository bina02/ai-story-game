// POST /api/turn  { state, sig, choiceId } → 次の場面 (またはエンディング)
import { getWorld } from "../../shared/engine";
import type { GameState, ServerResponse } from "../../shared/types";
import { stateSecret, type Env } from "../_lib/env";
import { generateEnding, generateTurn } from "../_lib/game";
import { error, json } from "../_lib/http";
import { signState, verifyState } from "../_lib/sign";

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  let body: { state?: GameState; sig?: string; choiceId?: string };
  try {
    body = await request.json();
  } catch {
    return error("bad_request", "リクエストが正しくありません。");
  }
  const { state, sig, choiceId } = body;
  if (!state || !sig || !choiceId) return error("bad_request", "リクエストが正しくありません。");

  // サーバーが署名した状態だけを受け付ける (クライアントでの改ざん防止)
  const secret = stateSecret(env);
  if (!(await verifyState(state, sig, secret))) {
    return error("bad_state", "セーブデータが壊れているか、古いバージョンです。新しく始めてください。", 409);
  }
  try {
    getWorld(state.worldId);
  } catch {
    return error("bad_world", "その世界は存在しません。");
  }
  if (state.ended) return error("ended", "この物語はもう終わっています。");

  const choice = state.choices.find((c) => c.id === choiceId);
  if (!choice) return error("bad_choice", "その選択肢は選べません。");

  // 最後の選択だった場合は、そのままエンディングへ
  if (state.endAfterChoice) {
    const ending = await generateEnding(env, state, choice.text, "クライマックスでの最後の決断");
    const ended: GameState = {
      ...state,
      ended: true,
      choices: [],
      recentScenes: state.recentScenes,
    };
    const res: ServerResponse = {
      state: ended,
      sig: await signState(ended, secret),
      view: { turn: state.turn, scene: "", changes: [], choices: [], ending, demo: !env.ANTHROPIC_API_KEY },
    };
    return json(res);
  }

  const { state: next, view } = await generateTurn(env, state, choice.text);
  const res: ServerResponse = { state: next, sig: await signState(next, secret), view };
  return json(res);
};
