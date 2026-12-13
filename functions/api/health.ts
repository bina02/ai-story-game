// GET /api/health → デモモードかどうか
import { isDemo, type Env } from "../_lib/env";
import { json } from "../_lib/http";

export const onRequestGet: PagesFunction<Env> = async ({ env }) => json({ ok: true, demo: isDemo(env) });
