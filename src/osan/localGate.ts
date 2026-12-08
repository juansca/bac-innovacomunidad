import type { NextRequest } from "next/server";

// Local, synthetic preview only. Bind Next to 127.0.0.1 without a proxy.
// Browser sessions are automatic; they provide no institutional identity.
export function allowed(req: NextRequest) {
  if (process.env.OSAN_LOCAL_DEMO !== "1" || process.env.VERCEL || process.env.NEXT_PUBLIC_OSAN_WEB === "1")
    return false;
  const headers = req.headers;
  const host = headers.get("host") ?? "";
  if (!/^127\.0\.0\.1(?::\d+)?$/.test(host) || headers.get("sec-fetch-site") !== "same-origin") return false;
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded && forwarded !== "127.0.0.1" && forwarded !== "::ffff:127.0.0.1") return false;
  const origin = headers.get("origin");
  return origin === `http://${host}` || (origin === null && req.method === "GET");
}
