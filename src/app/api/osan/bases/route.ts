import type { NextRequest } from "next/server";
import { db, guarded, reply } from "@/osan/access";
import { detail, ingest, layer, listBases, publish, removeBase, showAtlas } from "@/osan/bases";

export const runtime = "nodejs";
// Vercel rejects request bodies over 4.5 MB.
const MAX_BYTES = 4 * 1024 * 1024;

// Real study data only: reading, uploading and removing bases. Signing in lives in
// /api/osan/session and access management in /api/osan/users.
export function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  return guarded(req, "consultar", (who) =>
    q.has("point")
      ? detail(db(), who, q.get("base"), q.get("point"))
      : q.has("variable")
        ? layer(db(), who, q.get("base"), q.get("variable"))
        : listBases(db()),
  );
}

export function POST(req: NextRequest) {
  const bytes = Number(req.headers.get("content-length"));
  if (!(bytes > 0 && bytes <= MAX_BYTES)) return reply({ error: "El archivo supera los 4 MB o está vacío." }, 413);
  // The body is read only after the session and the role are accepted.
  return guarded(
    req,
    "cargar",
    async (who) => ingest(db(), who, req.nextUrl.searchParams.get("name") ?? "", await req.text()),
    201,
  );
}

export function DELETE(req: NextRequest) {
  return guarded(req, "cargar", (who) => removeBase(db(), who, req.nextUrl.searchParams.get("base")));
}

// What the open view shows: with `base`, that base's variables (the body is the full list of
// variable ids); with `atlas`, whether the simulated Atlas is drawn too (1 or 0).
export function PUT(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  return guarded(req, "publicar", async (who) =>
    q.has("atlas")
      ? showAtlas(db(), who, q.get("atlas"))
      : publish(db(), who, q.get("base"), await req.json().catch(() => null)),
  );
}
