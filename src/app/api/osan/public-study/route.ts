import { NextRequest, NextResponse } from "next/server";
import { db } from "@/osan/access";
import { listBases, publicLayer, publicDetail } from "@/osan/bases";
import { InputError } from "@/osan/commands";
import { PUBLIC_STUDY_BASE_IDS, readPublicStudy } from "@/osan/publicStudyService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };
// Public study access for explicitly allowed bases.
const PUBLIC_STUDY_ENABLED = true;
export async function GET(req: NextRequest) {
  if (!PUBLIC_STUDY_ENABLED) return NextResponse.json({ error: "No disponible" }, { status: 404, headers });
  try {
    const result = await readPublicStudy(req.nextUrl.searchParams, {
      list: () => listBases(db()),
      layer: (base, variable) => publicLayer(db(), base, variable),
      detail: (base, point) => publicDetail(db(), base, point),
      }, PUBLIC_STUDY_BASE_IDS);
    return NextResponse.json(result.status === 200 ? result.data : { error: "No disponible" }, { status: result.status, headers });
    } catch (error) {
    return NextResponse.json({ error: "No disponible" }, { status: error instanceof InputError ? 404 : 500, headers });
    }
  }
