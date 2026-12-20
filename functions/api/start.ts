// POST /api/start  { story, characterId, lang } → オープニング場面
import { asLang } from "../../shared/i18n";
import { newSeed } from "../../shared/rng";
import { stateSecret, type Env } from "../_lib/env";
import { storyById } from "../_lib/game";
import { error, json } from "../_lib/http";
import { signState } from "../_lib/sign";

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  let body: { story?: string; characterId?: string; lang?: string };
  try {
    body = await request.json();
  } catch {
    return error("bad_request", "ja");
  }
  const lang = asLang(body.lang);
  const story = storyById(body.story);
  if (!story) return error("bad_request", lang);
  if (typeof body.characterId !== "string" || !story.isPlayable(body.characterId)) return error("bad_character", lang);
  const { state, view } = await story.start(body.characterId, lang, newSeed());
  return json({ state, sig: await signState(state, stateSecret(env)), view });
};
