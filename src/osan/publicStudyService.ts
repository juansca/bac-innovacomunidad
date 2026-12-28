import { createHmac } from "node:crypto";
import type { StudyBase, StudyRow } from "./studyLayers";
// `list` must return only what is published (publicBases in bases.ts): that catalog is the
// allowlist. A base or a variable outside it answers 404. `atlas` tells the page whether to
// draw the simulated Atlas too.
export type PublicStudyReader = { list: () => Promise<StudyBase[]>; atlas: () => Promise<boolean>; layer: (base: number, variable: number) => Promise<unknown>; detail: (base: number, point: number) => Promise<unknown> };
export type PublicStudyResult = { status: 200; data: unknown } | { status: 400 | 404 };
const parseId = (value: string | null): number | null => {
  if (value === null || !/^[0-9]+$/.test(value)) return null;
  const n = Number(value);
  return Number.isSafeInteger(n) && n <= 2147483647 ? n : null;
};
// Public positions follow density. Every record stays a point of its own, moved in a random
// direction by up to the distance to its NEAR-th nearest record, and never more than FARTHEST:
// a few metres where records are packed, up to 600 m where they are sparse. `radius` is the circle around the published
// point that still contains the home. The move is derived from `secret`, so repeating a
// request returns the same positions and averaging them reveals nothing.
export const NEAR = 4;
const FARTHEST = 600; // metres. A longer move would misplace sparse records on the map.
const DISPLACED = 300; // metres a home may already be from its stored position, see displace() in bases.ts
// shortcut: O(n²) per request, fine for a few thousand records; store the moved positions at upload if a base gets larger.
export function blur(rows: readonly StudyRow[], secret: string, near = NEAR): (StudyRow & { radius: number })[] {
  const valid = rows.filter((r) => r && Number.isFinite(r.lat) && Math.abs(r.lat) <= 90 && Number.isFinite(r.lng) && Math.abs(r.lng) <= 180);
  // Too few records to measure density.
  if (!secret || near < 1 || valid.length <= near) return [];
  const north = 111320, east = north * Math.cos((valid.reduce((sum, r) => sum + r.lat, 0) / valid.length) * Math.PI / 180);
  const at = valid.map((r) => [r.lng * east, r.lat * north]);
  const round = (x: number) => Math.round(x * 1e5) / 1e5;
  return valid.map((r, i) => {
    const closest: number[] = Array(near).fill(Infinity);
    for (let j = 0; j < at.length; j++) {
      const d = (at[j][0] - at[i][0]) ** 2 + (at[j][1] - at[i][1]) ** 2;
      if (j !== i && d < closest[near - 1]) {
        closest[near - 1] = d;
        closest.sort((x, y) => x - y);
      }
    }
    const sparse = Math.min(FARTHEST, Math.sqrt(closest[near - 1]));
    const roll = createHmac("sha256", secret).update(String(r.n)).digest();
    const reach = sparse * Math.sqrt(roll.readUInt32BE(0) / 2 ** 32), turn = (roll.readUInt32BE(4) / 2 ** 32) * 2 * Math.PI;
    return { ...r, lat: round((at[i][1] + reach * Math.cos(turn)) / north), lng: round((at[i][0] + reach * Math.sin(turn)) / east), radius: Math.ceil((sparse + DISPLACED) / 50) * 50 };
  });
}
export async function readPublicStudy(q: URLSearchParams, reader: PublicStudyReader, secret: string): Promise<PublicStudyResult> {
  let invalid = false;
  q.forEach((_value, key) => { if (!["base", "variable", "point"].includes(key) || q.getAll(key).length !== 1) invalid = true; });
  if (invalid) return { status: 400 };
  const b = q.get("base"), v = q.get("variable"), p = q.get("point");
  if (b === null && v === null && p === null) return { status: 200, data: { bases: await reader.list(), atlas: await reader.atlas() } };
  if (b === null || (v === null) === (p === null)) return { status: 400 };
  const baseId = parseId(b);
  if (baseId === null) return { status: 400 };
  const base = (await reader.list()).find(item => item.id === baseId);
  if (!base) return { status: 404 };
  if (v !== null) {
    const variable  = parseId(v);
    if (variable === null) return { status: 400 };
    if (!base.variables.some(item => item.id === variable)) return { status: 404 };
    const rows = await reader.layer(baseId, variable);
    return { status: 200, data: Array.isArray(rows) ? blur(rows, `${secret}:${baseId}`) : [] };
  }
  const point = parseId(p);
  if (point === null) return { status: 400 };
  return { status: 200, data: await reader.detail(baseId, point) };
}
