import { NextRequest, NextResponse } from "next/server";
import { db } from "@/osan/access";
import { publicAtlas, publicBases, publicLayer, publicDetail } from "@/osan/bases";
import { InputError } from "@/osan/commands";
import { readPublicStudy } from "@/osan/publicStudyService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };
// Open access to what an admin published. This switch closes it without touching the data.
const PUBLIC_STUDY_ENABLED = true;
export async function GET(req: NextRequest) {
  if (!PUBLIC_STUDY_ENABLED) return NextResponse.json({ error: "No disponible" }, { status: 404, headers });
  try {
    const result = await readPublicStudy(req.nextUrl.searchParams, {
      list: () => publicBases(db()),
      atlas: () => publicAtlas(db()),
      layer: (base, variable) => publicLayer(db(), base, variable),
      detail: (base, point) => publicDetail(db(), base, point),
      }, process.env.OSAN_DATA_KEY ?? "");
    return NextResponse.json(result.status === 200 ? result.data : { error: "No disponible" }, { status: result.status, headers });
    } catch (error) {
    return NextResponse.json({ error: "No disponible" }, { status: error instanceof InputError ? 404 : 500, headers });
    }
  }
