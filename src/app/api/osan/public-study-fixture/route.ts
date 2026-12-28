import { NextRequest, NextResponse } from "next/server";
import { readPublicStudy } from "@/osan/publicStudyService";
import { fixtureBases, api } from "@/osan/StudyOverlayFixture";
import type { PublicStudyReader } from "@/osan/publicStudyService";
// Synthetic-only endpoint: it never reads the database.
export const dynamic = "force-dynamic";
const reader: PublicStudyReader = { list: async () => fixtureBases, atlas: async () => true, layer: (base, variable) => api(`?base=${base}&variable=${variable}`), detail: (base, point) => api(`?base=${base}&point=${point}`) };
export async function GET(req: NextRequest) { const result = await readPublicStudy(req.nextUrl.searchParams, reader, "demo"); return NextResponse.json(result.status === 200 ? result.data : { error: "No disponible" }, { status: result.status, headers: { "Cache-Control": "no-store" } }); }
