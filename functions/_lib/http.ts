import { SERVER_ERRORS, type Lang } from "../../shared/i18n";

export function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

export type ErrorCode = keyof (typeof SERVER_ERRORS)["ja"];

export function error(code: ErrorCode, lang: Lang, status = 400): Response {
  return json({ error: { code, message: SERVER_ERRORS[lang][code] } }, status);
}
