import { describe, expect, it, vi } from "vitest";
import { blur, readPublicStudy } from "./publicStudyService";
import type { StudyRow } from "./studyLayers";
import { fixtureBases, api } from "./StudyOverlayFixture";
const q = (value: string) => new URLSearchParams(value);
const reader = () => ({
  list: vi.fn(async () => fixtureBases),
  atlas: vi.fn(async () => false),
  layer: vi.fn(async (base: number, variable: number) => api(`?base=${base}&variable=${variable}`)),
  detail: vi.fn(async (base: number, point: number) => api(`?base=${base}&point=${point}`)),
});
type Row = StudyRow & { radius: number };
const metres = (a: StudyRow, b: StudyRow) => Math.hypot((a.lat - b.lat) * 111320, (a.lng - b.lng) * 111320 * Math.cos((31.4 * Math.PI) / 180));
describe("public study service", () => {
  it("lists what the reader publishes and nothing outside it", async () => {
    const r = { ...reader(), list: vi.fn(async () => [fixtureBases[0]]) };
    expect(await readPublicStudy(q(""), r, "s")).toEqual({ status: 200, data: { bases: [fixtureBases[0]], atlas: false } });
    expect(await readPublicStudy(q("base=2&variable=8"), r, "s")).toEqual({ status: 404 });
    expect(await readPublicStudy(q("base=2&point=1"), r, "s")).toEqual({ status: 404 });
    expect(await readPublicStudy(q("base=1&variable=8"), r, "s")).toEqual({ status: 404 });
    expect(r.layer).not.toHaveBeenCalled();
    expect(r.detail).not.toHaveBeenCalled();
  });
  it("rejects ambiguous and malformed requests without reading", async () => {
    const r = reader();
    for (const input of ["other=1", "base=1", "base=1&variable=7&point=1", "base=1&base=2&variable=7", "base=-1&variable=7", "base=2147483648&point=1", "base=1&variable=1.2"]) {
      expect(await readPublicStudy(q(input), r, "s")).toEqual({ status: 400 });
    }
    expect(r.layer).not.toHaveBeenCalled();
    expect(r.detail).not.toHaveBeenCalled();
  });
  it("moves every record on its own, farther where records are sparse", async () => {
    const r = reader();
    const source = (await api("?base=1&variable=7")) as StudyRow[];
    const result = await readPublicStudy(q("base=1&variable=7"), r, "s");
    const rows = (result.status === 200 ? result.data : []) as Row[];
    expect(rows.map((row) => [row.n, row.value])).toEqual(source.map((row) => [row.n, row.value]));
    expect(new Set(rows.map((row) => `${row.lat},${row.lng}`)).size).toBe(12);
    rows.forEach((row, i) => {
      expect([row.lat, row.lng]).not.toEqual([source[i].lat, source[i].lng]);
      // The circle drawn around the published point reaches the stored one, plus the 300 m moved at upload.
      expect(metres(row, source[i]) + 300).toBeLessThanOrEqual(row.radius + 2);
    });
    expect(Math.max(...rows.slice(0, 7).map((row) => row.radius))).toBeLessThan(Math.min(...rows.slice(7).map((row) => row.radius)));
    // The move stops at 600 m however isolated the record is.
    expect(Math.max(...rows.map((row) => row.radius))).toBe(900);
    expect(await readPublicStudy(q("base=1&point=1"), r, "s")).toEqual({ status: 200, data: await api("?base=1&point=1") });
  });
  it("repeats the same move, changes it with the secret and needs enough records", async () => {
    const source = (await api("?base=1&variable=7")) as StudyRow[];
    const place = (rows: Row[]) => rows.map(({ n, lat, lng, radius }) => [n, lat, lng, radius]);
    expect(place(blur(source.map((row) => ({ ...row, value: null })), "s"))).toEqual(place(blur(source, "s")));
    expect(place(blur(source, "t"))).not.toEqual(place(blur(source, "s")));
    expect(blur(source.slice(0, 4), "s")).toEqual([]);
    expect(blur([...source.slice(0, 4), { n: 99, lat: NaN, lng: 0, value: 1 }], "s")).toEqual([]);
    expect(blur(source, "")).toEqual([]);
  });
});
