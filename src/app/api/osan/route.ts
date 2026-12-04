import { NextRequest, NextResponse } from "next/server";
import { createSession, hasSession, InputError, openLocalDemo, readCut, saveDemo, sessionSeconds } from "@/osan/store";

export const runtime = "nodejs";
const cookie = "osan-local-demo";

function reply(data: object, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

// Local, synthetic preview only. Bind Next to 127.0.0.1 without a proxy.
// Browser sessions are automatic; they provide no institutional identity.
function allowed(req: NextRequest) {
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

function errorResponse(error: unknown) {
  if (error instanceof InputError) return reply({ error: error.message }, 400);
  return reply({ error: "No se pudo acceder a la base ficticia local." }, 500);
}

export function GET(req: NextRequest) {
  if (!allowed(req)) return reply({ error: "El Observatorio solo está habilitado en la vista local." }, 403);
  try {
    const db = openLocalDemo();
    try {
      const date = req.nextUrl.searchParams.get("date") ?? "2026-11-19";
      const response = reply(readCut(db, date));
      if (!hasSession(db, req.cookies.get(cookie)?.value)) {
        response.cookies.set(cookie, createSession(db), {
          httpOnly: true,
          sameSite: "strict",
          path: "/api/osan",
          maxAge: sessionSeconds,
        });
      }
      return response;
    } finally {
      db.close();
    }
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  if (!allowed(req)) return reply({ error: "Origen no autorizado." }, 403);
  const token = req.cookies.get(cookie)?.value;
  const denied = () => reply({ error: "Recargá el Observatorio para iniciar una sesión local." }, 401);
  if (!token) return denied();
  if (req.headers.get("content-type")?.split(";")[0].trim() !== "application/json")
    return reply({ error: "Formato de carga inválido." }, 415);
  const bytes = Number(req.headers.get("content-length"));
  if (bytes <= 0 || bytes > 4096 || !Number.isSafeInteger(bytes))
    return reply({ error: "Tamaño de carga inválido." }, 413);
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return reply({ error: "Formulario inválido." }, 400);
  }
  try {
    const db = openLocalDemo();
    try {
      if (!hasSession(db, token)) return denied();
      return reply(saveDemo(db, body), 201);
    } finally {
      db.close();
    }
  } catch (error) {
    return errorResponse(error);
  }
}
