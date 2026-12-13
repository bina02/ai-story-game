// POST /api/start  { characterId } → オープニング場面
import { createInitialState, getWorld } from "../../shared/engine";
import type { ServerResponse } from "../../shared/types";
import { stateSecret, type Env } from "../_lib/env";
import { generateTurn } from "../_lib/game";
import { error, json } from "../_lib/http";
import { signState } from "../_lib/sign";

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  let body: { worldId?: string; characterId?: string };
  try {
    body = await request.json();
  } catch {
    return error("bad_request", "リクエストが正しくありません。");
  }
  const worldId = body.worldId ?? "fallen_kingdom";
  try {
    const world = getWorld(worldId);
    if (!body.characterId || !world.playable.includes(body.characterId)) {
      return error("bad_character", "その人物は選べません。");
    }
  } catch {
    return error("bad_world", "その世界は存在しません。");
  }

  const initial = createInitialState(worldId, body.characterId);
  const { state, view } = await generateTurn(env, initial, null);
  const res: ServerResponse = { state, sig: await signState(state, stateSecret(env)), view };
  return json(res);
};
