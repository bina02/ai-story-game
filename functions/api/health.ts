import type { Env } from "../_lib/env";
import { json } from "../_lib/http";

export const onRequestGet: PagesFunction<Env> = async () => json({ ok: true });
