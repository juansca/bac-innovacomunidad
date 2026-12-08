import type { NextRequest } from "next/server";
import { db, guarded } from "@/osan/access";
import { readLog } from "@/osan/bases";

export const runtime = "nodejs";

export function GET(req: NextRequest) {
  return guarded(req, "admin", () => readLog(db()));
}
