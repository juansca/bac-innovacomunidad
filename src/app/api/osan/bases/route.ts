import { NextRequest, NextResponse } from "next/server";
import { detail, ingest, layer, listBases, openBases, removeBase } from "@/osan/bases";
import { InputError } from "@/osan/commands";
import { allowed } from "@/osan/localGate";

export const runtime = "nodejs";
const MAX_BYTES = 8 * 1024 * 1024;

// Real study data. Local only until server-side login and permissions exist.
function run(req: NextRequest, work: (db: ReturnType<typeof openBases>) => unknown, status = 200) {
  const reply = (data: unknown, code: number) =>
    NextResponse.json(data, { status: code, headers: { "Cache-Control": "private, no-store" } });
  if (!allowed(req)) return reply({ error: "Las bases solo están habilitadas en la vista local." }, 403);
  try {
    const db = openBases();
    try {
      return reply(work(db) ?? {}, status);
    } finally {
      db.close();
    }
  } catch (error) {
    if (error instanceof InputError) return reply({ error: error.message }, 400);
    return reply({ error: "No se pudo acceder a las bases locales." }, 500);
  }
}

export function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  return run(req, (db) =>
    q.has("point")
      ? detail(db, q.get("base"), q.get("point"))
      : q.has("variable")
        ? layer(db, q.get("base"), q.get("variable"))
        : listBases(db),
  );
}

export async function POST(req: NextRequest) {
  const bytes = Number(req.headers.get("content-length"));
  if (!(bytes > 0 && bytes <= MAX_BYTES))
    return NextResponse.json({ error: "El archivo supera los 8 MB o está vacío." }, { status: 413 });
  const text = allowed(req) ? await req.text() : "";
  return run(req, (db) => ingest(db, req.nextUrl.searchParams.get("name") ?? "", text), 201);
}

export function DELETE(req: NextRequest) {
  return run(req, (db) => removeBase(db, req.nextUrl.searchParams.get("base")));
}
