import type { StudyBase } from "./studyLayers";
// No bases are published without an explicit approved list.
export const PUBLIC_STUDY_BASE_IDS: readonly number[] = [2, 3];
export type PublicStudyReader = { list: () => Promise<StudyBase[]>; layer: (base: number, variable: number) => Promise<unknown>; detail: (base: number, point: number) => Promise<unknown> };
export type PublicStudyResult = { status: 200; data: unknown } | { status: 400 | 404 };
const parseId = (value: string | null): number | null => {
  if (value === null || !/^[0-9]+$/.test(value)) return null;
  const n = Number(value);
  return Number.isSafeInteger(n) && n <= 2147483647 ? n : null;
};
export async function readPublicStudy(q: URLSearchParams, reader: PublicStudyReader, allowedIds: readonly number[] = PUBLIC_STUDY_BASE_IDS): Promise<PublicStudyResult> {
  const allowed = new Set(allowedIds);
  if (allowed.size === 0) return { status: 404 };
  let invalid = false;
  q.forEach((_value, key) => { if (!["base", "variable", "point"].includes(key) || q.getAll(key).length !== 1) invalid = true; });
  if (invalid) return { status: 400 };
  const b = q.get("base"), v = q.get("variable"), p = q.get("point");
  if (b === null && v === null && p === null) return { status: 200, data: (await reader.list()).filter(item => allowed.has(item.id)) };
  if (b === null || (v === null) === (p === null)) return { status: 400 };
  const baseId = parseId(b);
  if (baseId === null) return { status: 400 };
  if (!allowed.has(baseId)) return { status: 404 };
  const base = (await reader.list()).find(item => item.id === baseId);
  if (!base) return { status: 404 };
  if (v !== null) {
    const variable  = parseId(v);
    if (variable === null) return { status: 400 };
    if (!base.variables.some(item => item.id === variable)) return { status: 404 };
    return { status: 200, data: await reader.layer(baseId, variable) };
  }
  const point = parseId(p);
  if (point === null) return { status: 400 };
  return { status: 200, data: await reader.detail(baseId, point) };
}
