import { describe, expect, it, vi } from "vitest";
import { readPublicStudy } from "./publicStudyService";
import { fixtureBases, api } from "./StudyOverlayFixture";
const q = (value: string) => new URLSearchParams(value);
const reader = () => ({
  list: vi.fn(async () => fixtureBases),
  layer: vi.fn(async (base: number, variable: number) => api(`?base=${base}&variable=${variable}`)),
  detail: vi.fn(async (base: number, point: number) => api(`?base=${base}&point=${point}`)),
});
describe("public study service", () => {
  it("fails closed by default without reading", async () => {
    const r = reader();
    expect(await readPublicStudy(q(""), r)).toEqual({ status: 404 });
    expect(await readPublicStudy(q("base=1&variable=7"), r)).toEqual({ status: 404 });
    expect(r.list).not.toHaveBeenCalled();
    expect(r.layer).not.toHaveBeenCalled();
    expect(r.detail).not.toHaveBeenCalled();
  });
  it("limits the catalog and reads to an explicit allowlist", async () => {
    const r = reader();
    expect(await readPublicStudy(q(""), r, [1])).toEqual({ status: 200, data: [fixtureBases[0]] });
    expect(await readPublicStudy(q("base=2&variable=8"), r, [1])).toEqual({ status: 404 });
    expect(await readPublicStudy(q("base=2&point=1"), r, [1])).toEqual({ status: 404 });
    expect(r.layer).not.toHaveBeenCalled();
    expect(r.detail).not.toHaveBeenCalled();
  });
  it("rejects ambiguous, malformed and unknown requests", async () => {
    const r = reader();
    for (const input of ["other=1", "base=1", "base=1&variable=7&point=1", "base=1&base=2&variable=7", "base=-1&variable=7", "base=2147483648&point=1", "base=1&variable=1.2"]) {
      expect(await readPublicStudy(q(input), r, [1])).toEqual({ status: 400 });
    }
    expect(await readPublicStudy(q("base=1&variable=8"), r, [1])).toEqual({ status: 404 });
    expect(r.layer).not.toHaveBeenCalled();
    expect(r.detail).not.toHaveBeenCalled();
  });
  it("returns synthetic layer and detail without changing coordinates", async () => {
    const r = reader();
    const expected = structuredClone(await api("?base=1&variable=7"));
    expect(await readPublicStudy(q("base=1&variable=7"), r, [1])).toEqual({ status: 200, data: expected });
    expect(r.layer).toHaveBeenCalledWith(1, 7);
    expect(await readPublicStudy(q("base=1&point=1"), r, [1])).toEqual({ status: 200, data: await api("?base=1&point=1") });
    expect(r.detail).toHaveBeenCalledWith(1, 1);
  });
});
