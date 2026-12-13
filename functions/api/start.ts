// POST /api/start  { characterId, lang, model } → オープニング場面
import { startGame } from "../../shared/game";
import { isPlayable } from "../../shared/data/world";
import { asLang } from "../../shared/i18n";
import { newSeed } from "../../shared/rng";
import type { ServerResponse } from "../../shared/types";
import { sceneModel, stateSecret, type Env } from "../_lib/env";
import { makeAi } from "../_lib/game";
import { error, json } from "../_lib/http";
import { signState } from "../_lib/sign";

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  let body: { characterId?: string; lang?: string; model?: string };
  try {
    body = await request.json();
  } catch {
    return error("bad_request", "ja");
  }
  const lang = asLang(body.lang);
  if (!isPlayable(body.characterId)) return error("bad_character", lang);
  const { state, view } = await startGame(body.characterId, lang, newSeed(), makeAi(env, sceneModel(env, body.model)));
  const res: ServerResponse = { state, sig: await signState(state, stateSecret(env)), view };
  return json(res);
};
