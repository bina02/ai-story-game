// POST /api/start  { characterId, lang } → オープニング場面
import { createInitialState, getWorld } from "../../shared/engine";
import { asLang } from "../../shared/i18n";
import type { ServerResponse } from "../../shared/types";
import { sceneModel, stateSecret, type Env } from "../_lib/env";
import { generateTurn } from "../_lib/game";
import { error, json } from "../_lib/http";
import { signState } from "../_lib/sign";

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  let body: { worldId?: string; characterId?: string; lang?: string; model?: string };
  try {
    body = await request.json();
  } catch {
    return error("bad_request", "ja");
  }
  const lang = asLang(body.lang);
  const worldId = body.worldId ?? "fallen_kingdom";
  try {
    const world = getWorld(worldId, lang);
    if (!body.characterId || !world.playable.includes(body.characterId)) return error("bad_character", lang);
  } catch {
    return error("bad_world", lang);
  }

  const initial = createInitialState(worldId, body.characterId, lang);
  const { state, view } = await generateTurn(env, initial, null, sceneModel(env, body.model));
  const res: ServerResponse = { state, sig: await signState(state, stateSecret(env)), view };
  return json(res);
};
