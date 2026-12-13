// Cloudflare Workers の入口。/api/* はここで処理し、それ以外は dist の静的ファイル (画面) を返す。
// API の中身は functions/api/*.ts をそのまま使う (Pages Functions と共通)。
import { onRequestGet as health } from "../functions/api/health";
import { onRequestPost as start } from "../functions/api/start";
import { onRequestPost as turn } from "../functions/api/turn";
import type { Env } from "../functions/_lib/env";
import { error } from "../functions/_lib/http";

type WorkerEnv = Env & { ASSETS: Fetcher };
type Handler = PagesFunction<Env>;

const routes: Record<string, Partial<Record<string, Handler>>> = {
  "/api/health": { GET: health },
  "/api/start": { POST: start },
  "/api/turn": { POST: turn },
};

export default {
  async fetch(request: Request, env: WorkerEnv, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(request);

    const route = routes[url.pathname];
    if (!route) return error("not_found", "見つかりません。", 404);
    const handler = route[request.method];
    if (!handler) return error("method_not_allowed", "その操作はできません。", 405);

    // Pages Functions と同じ形の context を渡す (ハンドラーが使うのは request と env だけ)
    const context = {
      request,
      env,
      waitUntil: ctx.waitUntil.bind(ctx),
      passThroughOnException: () => {},
      next: () => env.ASSETS.fetch(request),
      params: {},
      data: {},
      functionPath: url.pathname,
    } as unknown as Parameters<Handler>[0];
    return handler(context);
  },
} satisfies ExportedHandler<WorkerEnv>;
