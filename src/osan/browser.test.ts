import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readDemo, resetBrowser, saveBrowser } from "./browser";
import { openStore, readCut, saveDemo } from "./store";
import seed from "./seed.json";

function tab() {
  const data = new Map<string, string>();
  const sessionStorage = {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => data.set(k, v),
    removeItem: (k: string) => data.delete(k),
  };
  vi.stubGlobal("window", { sessionStorage });
  return { data, sessionStorage };
}

const date = "2026-11-19";
const visit = { action: "assessment", childId: "DEMO-N006", date, weight: 21, height: 110 };

describe("Browser-only OSAN demo", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime("2026-12-04T12:00:00Z");
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("reconstructs the same histories and cuts as SQLite after edits and corrections", () => {
    tab();
    const db = openStore(":memory:");
    function save(command: object) {
      const saved = saveBrowser(command);
      expect(saved).toEqual(saveDemo(db, command));
      return saved;
    }
    try {
      const childId = save({
        action: "child", date: "2026-10-01", birthDate: "2020-01-10", sex: "MALE",
        householdId: "NEW", siteId: "DEMO-C03",
      }).id;
      save({
        action: "survey", date: "2026-10-30", householdId: "DEMO-H07", size: 4,
        minors: 2, rooms: 1, water: "WELL", sanitation: "SEWER", incomeStatus: "REFUSED",
      });
      save({
        action: "environment", date: "2026-11-01", siteId: "DEMO-C03", indicator: "NDVI_MEAN",
        value: 0.27, start: "2026-10-01", end: "2026-10-31",
      });
      const measurement = { ...visit, childId, date: "2026-11-10" };
      const { id } = save(measurement);
      const correction = { ...measurement, weight: 22, supersedes: id, reason: "Error de transcripción" };
      save(correction);
      expect(() => saveBrowser(correction)).toThrow(/vigente/);
      save({ action: "transfer", date, childId, householdId: "DEMO-H01", siteId: "DEMO-C01" });
      for (const cut of ["2025-11-19", "2026-11-10", date]) {
        const demo = readDemo(cut), local = readCut(db, cut);
        expect(demo.rows).toEqual(local.rows);
        expect(demo.tables).toEqual(local.tables);
        expect(demo.audit.map(a => a.action)).toEqual(local.audit.slice(0, -1).map(a => a.action));
      }
    } finally {
      db.close();
    }
  });

  it("isolates session stores and resets only OSAN records", () => {
    const a = tab();
    a.data.set("unrelated", "keep");
    saveBrowser(visit);
    const b = tab();
    expect(readDemo(date).tables).toEqual(seed.tables);
    saveBrowser({ ...visit, weight: 20 });
    vi.stubGlobal("window", a);
    expect(readDemo(date).tables.assessments.at(-1)?.weight_kg).toBe(21);
    resetBrowser();
    expect(readDemo(date).tables).toEqual(seed.tables);
    expect(a.data.get("unrelated")).toBe("keep");
    vi.stubGlobal("window", b);
    expect(readDemo(date).tables.assessments.at(-1)?.weight_kg).toBe(20);
  });

  it("keeps the sample readable and reports blocked or full storage", () => {
    vi.stubGlobal("window", { get sessionStorage() { throw new Error("Blocked"); } });
    expect(readDemo(date).tables).toEqual(seed.tables);
    expect(() => saveBrowser(visit)).toThrow(/permite guardar/);
    expect(() => resetBrowser()).toThrow(/restaurar/);
    const { sessionStorage } = tab();
    saveBrowser(visit);
    const before = readDemo(date);
    sessionStorage.setItem = () => { throw new Error("Quota exceeded"); };
    expect(() => saveBrowser({ ...visit, date: "2026-11-18" })).toThrow(/no se agregó/);
    expect(readDemo(date)).toEqual(before);
  });

  it("refuses extraneous or free-text data and never partially replays a damaged log", () => {
    const { data } = tab();
    for (const extra of [{ name: "foo" }, { reason: "foo" }, { role: "operator" }]) {
      expect(() => saveBrowser({ ...visit, ...extra })).toThrow();
    }
    expect(data.size).toBe(0);
    saveBrowser(visit);
    const [key, value] = [...data.entries()][0];
    const entries = JSON.parse(value);
    for (const broken of ["{", "x".repeat(32769), JSON.stringify([...entries, entries[0]])]) {
      data.set(key, broken);
      expect(readDemo(date).tables).toEqual(seed.tables);
      expect(() => saveBrowser(visit)).toThrow(/no es válida/);
      expect(data.get(key)).toBe(broken);
    }
    resetBrowser();
    expect(saveBrowser(visit).id).toMatch(/^DEMO-/);
  });

  it("bounds the number of changes and preserves the full session on rejection", () => {
    const { data } = tab();
    saveBrowser(visit);
    const [key, value] = [...data.entries()][0];
    const [{ at }] = JSON.parse(value);
    const entries = Array.from({ length: 60 }, (_, i) => ({
      at, input: { ...visit, childId: "DEMO-N001", date: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10) },
    }));
    data.set(key, JSON.stringify(entries));
    expect(readDemo(date).audit).toHaveLength(60);
    expect(() => saveBrowser(visit)).toThrow(/límite/);
    expect(data.get(key)).toBe(JSON.stringify(entries));
  });
});
