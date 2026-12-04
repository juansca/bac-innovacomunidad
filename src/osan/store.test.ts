import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "@/app/api/osan/route";
import { contextAt } from "./model";
import { openStore, readCut, saveDemo } from "./store";
import seed from "./seed.json";

// Route tests open fresh connections to a temporary SQLite file only.
const sandbox = vi.hoisted(() => ({ path: "" }));
vi.mock("./store", async (importOriginal) => {
  const real = await importOriginal<typeof import("./store")>();
  return { ...real, openLocalDemo: () => real.openStore(sandbox.path) };
});

const date = "2026-11-19";
const measurement = { action: "assessment", childId: "DEMO-N006", date, weight: 21, height: 110 };
const survey = {
  action: "survey",
  householdId: "DEMO-H01",
  date,
  size: 4,
  minors: 2,
  rooms: 1,
  water: "WELL",
  sanitation: "SEWER",
};

describe("Synthetic local store", () => {
  it("loads the original fixture exactly, with foreign keys enforced", () => {
    const db = openStore(":memory:");
    expect(readCut(db, date).tables).toEqual(seed.tables);
    expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
    expect(() => db.exec("DELETE FROM dining_sites")).toThrow();
    db.close();
  });

  it("preserves both revisions and rejects a stale correction or duplicate visit", () => {
    const db = openStore(":memory:");
    const { id } = saveDemo(db, measurement);
    const edit = { ...measurement, supersedes: id, weight: 20, reason: "Error de transcripción" };
    saveDemo(db, edit);
    expect(() => saveDemo(db, edit)).toThrow(/vigente/);
    expect(() => saveDemo(db, measurement)).toThrow(/existe/);
    const data = readCut(db, date);
    expect(data.tables.assessments.filter((a) => a.assessment_event_id === id).map((a) => a.revision_status)).toEqual([
      "SUPERSEDED",
      "CURRENT",
    ]);
    const row = data.rows.find((r) => r.child.child_id === measurement.childId);
    expect(row?.assessment?.bmi_kg_m2).toBe(16.53);
    expect(row?.assessment?.z_bmi_age).toBeNull();
    expect(data.audit[0].reason).toBe("Error de transcripción");
    db.close();
  });

  it("records household surveys independently, including zero reported income", () => {
    const db = openStore(":memory:");
    const { id } = saveDemo(db, { ...survey, incomeStatus: "REPORTED", income: 0, incomeMonth: "2026-10" });
    saveDemo(db, { ...survey, supersedes: id, rooms: 3, reason: "Revisión de la fuente" });
    const data = readCut(db, date);
    expect(data.tables.assessments).toEqual(seed.tables.assessments);
    const family = data.rows.filter((r) => r.householdId === survey.householdId);
    expect(family).toHaveLength(2);
    expect(family.every((r) => r.survey?.household_income_amount === 0 && r.survey.sleeping_rooms_count === 3)).toBe(
      true,
    );
    db.close();
  });

  it("keeps the explicit survey event when both histories receive corrections and late entries", () => {
    const db = openStore(":memory:");
    const revised = saveDemo(db, {
      ...survey,
      date: "2026-10-01",
      supersedes: "DEMO-HS01",
      reason: "Revisión de la fuente",
    });
    const late = saveDemo(db, { ...survey, date: "2026-10-15", incomeStatus: "REFUSED" });
    const settings = {
      ...measurement,
      childId: "DEMO-N001",
      date: "2026-11-10",
      supersedes: "DEMO-A001",
      reason: "Error de transcripción",
    };
    saveDemo(db, settings);
    const { tables, rows } = readCut(db, settings.date);
    const child = rows.find((r) => r.child.child_id === settings.childId)!;
    expect(child.survey?.household_survey_id).toBe(late.id);
    const context = contextAt(tables, child.assessment!);
    expect(context.survey?.household_survey_id).toBe(revised.id);
    expect(context.survey?.caregiver_id).toBe("DEMO-H01-ADULT01");
    expect(context.survey?.housing_tenure).toBe("RENT");
    expect(readCut(db, date).rows.find((r) => r.child.child_id === settings.childId)?.survey?.household_survey_id).toBe(
      "DEMO-HS01-NOV",
    );
    db.close();
  });

  it("resolves late visits on either side of an existing transfer without multiplying children", () => {
    const db = openStore(":memory:");
    const childId = "DEMO-N005";
    for (const day of ["2026-10-31", "2026-11-01"]) saveDemo(db, { ...measurement, childId, date: day });
    for (const day of ["2026-10-31", "2026-11-01"]) {
      const { rows, tables } = readCut(db, day);
      const children = rows.filter((r) => r.child.child_id === childId);
      expect(children).toHaveLength(1);
      const [record] = children;
      expect(record.assessmentStatus).toBe("valid");
      expect(record.assessment?.assessment_date).toBe(day);
      const context = contextAt(tables, record.assessment!);
      expect(context.site).toEqual(record.site);
      expect(context.householdId).toBe(day === "2026-10-31" ? "DEMO-H04" : "DEMO-H05");
    }
    db.close();
  });

  it("rejects forged fields, invalid survey periods and reassignment of partial observations", () => {
    const db = openStore(":memory:");
    const before = readCut(db, date);
    for (const payload of [
      { ...measurement, role: "admin" },
      { ...measurement, z_bmi_age: 0 },
      { ...measurement, name: "example" },
      { ...measurement, weight: "22" },
      {
        ...measurement,
        childId: "DEMO-N003",
        date: "2024-01-01",
        supersedes: "DEMO-A003-Y2024",
        reason: "Revisión de la fuente",
      },
      { ...survey, incomeStatus: "REFUSED", income: 0 },
      { ...survey, incomeStatus: "REPORTED", income: 0, incomeMonth: "2026-12" },
      { ...survey, incomeStatus: "REPORTED", income: 0, incomeMonth: "2026-13" },
      { ...survey, minors: 5, incomeStatus: "NOT_COLLECTED" },
    ])
      expect(() => saveDemo(db, payload)).toThrow();
    expect(readCut(db, date)).toEqual(before);
    db.close();
  });

  it("closes a link once and rolls back overlapping dates and invalid entries", () => {
    const db = openStore(":memory:");
    const transfer = { action: "transfer", childId: "DEMO-N001", siteId: "DEMO-C03", householdId: "NEW", date };
    expect(() => saveDemo(db, { ...transfer, date: "2026-11-10" })).toThrow(/posterior/);
    saveDemo(db, transfer);
    expect(() => saveDemo(db, transfer)).toThrow(/posterior/);
    expect(readCut(db, date).rows.find((r) => r.child.child_id === "DEMO-N001")?.householdId).toBe("DEMO-H07");
    expect(readCut(db, "2026-11-18").rows.find((r) => r.child.child_id === "DEMO-N001")?.householdId).toBe("DEMO-H01");
    expect(db.prepare("SELECT COUNT(*) n FROM households").get()?.n).toBe(7);
    for (const invalid of [{ weight: 0 }, { date: "2026-02-30" }, { date: "2099-12-01" }])
      expect(() => saveDemo(db, { ...measurement, ...invalid })).toThrow();
    db.close();
  });

  it("creates a synthetic child, and validates environmental intervals", () => {
    const db = openStore(":memory:");
    const { id } = saveDemo(db, {
      action: "child",
      date,
      birthDate: "2020-01-10",
      sex: "MALE",
      householdId: "NEW",
      siteId: "DEMO-C03",
    });
    expect(id).toBe("DEMO-N007");
    const env = {
      action: "environment",
      date,
      siteId: "DEMO-C03",
      indicator: "NDVI_MEAN",
      value: 0.44,
      start: "2026-10-01",
      end: "2026-10-31",
    };
    saveDemo(db, env);
    expect(() => saveDemo(db, env)).toThrow(/superpone/);
    expect(readCut(db, date).rows).toHaveLength(7);
    expect(readCut(db, "2026-11-18").rows).toHaveLength(6);
    db.close();
  });
});

describe("Loopback API", () => {
  const host = "127.0.0.1:3000",
    origin = `http://${host}`;
  const request = (method: "GET" | "POST", headers: Record<string, string> = {}) => {
    const body = method === "POST" ? JSON.stringify(measurement) : undefined;
    return new NextRequest(`${origin}/api/osan?date=${date}`, {
      method,
      body,
      headers: {
        "sec-fetch-site": "same-origin",
        host,
        origin,
        "content-type": "application/json",
        "content-length": String(body?.length ?? 0),
        ...headers,
      },
    });
  };
  afterEach(() => vi.unstubAllEnvs());

  it("denies disabled demos, other hosts, cross-origin pages and writes without a session", async () => {
    vi.stubEnv("VERCEL", "");
    vi.stubEnv("OSAN_LOCAL_DEMO", "");
    expect(GET(request("GET")).status).toBe(403);
    vi.stubEnv("OSAN_LOCAL_DEMO", "1");
    expect(GET(request("GET", { host: "example.org" })).status).toBe(403);
    expect(GET(request("GET", { "sec-fetch-site": "cross-site" })).status).toBe(403);
    expect(GET(request("GET", { "x-forwarded-for": "192.0.2.1" })).status).toBe(403);
    expect((await POST(request("POST", { origin: "http://127.0.0.1:4444" }))).status).toBe(403);
    expect((await POST(request("POST"))).status).toBe(401);
    vi.stubEnv("VERCEL", "1");
    expect(GET(request("GET")).status).toBe(403);
  });

  it("reads the saved visit after reopening the DB and issuing a second browser session", async () => {
    vi.stubEnv("OSAN_LOCAL_DEMO", "1");
    vi.stubEnv("VERCEL", "");
    mkdirSync(".osan-data", { recursive: true });
    const dir = mkdtempSync(".osan-data/check-");
    sandbox.path = join(dir, "fixture.sqlite");
    try {
      const first = GET(request("GET"));
      expect(first.status).toBe(200);
      const token = first.cookies.get("osan-local-demo")?.value;
      expect(token).toBeTruthy();
      expect((await POST(request("POST", { cookie: "osan-local-demo=invalid" }))).status).toBe(401);
      const send = await POST(request("POST", { cookie: `osan-local-demo=${token}` }));
      expect(send.status).toBe(201);
      const second = GET(request("GET"));
      expect(second.cookies.get("osan-local-demo")?.value).not.toBe(token);
      const data: ReturnType<typeof readCut> = await second.json();
      expect(data.rows.find((r) => r.child.child_id === measurement.childId)?.assessmentStatus).toBe("valid");
      expect(data.tables.assessments.length).toBe(seed.tables.assessments.length + 1);
    } finally {
      rmSync(dir, { recursive: true });
    }
  });
});
