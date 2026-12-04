import { describe, expect, it } from "vitest";
import seed from "./seed.json";
import { blank, count, exportRows, filterRows, households, paired, pct, startDate } from "./analysis";
import { snapshot, type Row } from "./model";

const rows = snapshot(seed.tables, startDate);
const childIds = (selected: Row[]) => selected.map((row) => row.child.child_id);

describe("OSAN coverage and filters", () => {
  it("counts each linked household once and leaves rates undefined without a denominator", () => {
    expect(startDate).toBe(seed.snapshot_date);
    expect(count(rows)).toEqual({ n: 6, h: 5, sites: 3, assessed: 4, surveyed: 5 });
    expect(households(rows).filter((row) => row.householdId === "DEMO-H01")).toHaveLength(1);
    expect(count([])).toEqual({ n: 0, h: 0, sites: 0, assessed: 0, surveyed: 0 });
    expect(pct(4, 6)).toBe("67 %");
    expect(pct(0, 1)).toBe("0 %");
    expect(pct(0, 0)).toBe("—");
  });

  it("combines site at cutoff, sex, age at measurement and evaluation status", () => {
    const selected = filterRows(rows, { site: "DEMO-C02", age: "school", sex: "FEMALE", status: "transferred" });
    expect(childIds(selected)).toEqual(["DEMO-N005"]);
    expect(count(selected)).toEqual({ n: 1, h: 1, sites: 1, assessed: 0, surveyed: 1 });
    expect(childIds(filterRows(rows, { ...blank, age: "unknown" }))).toEqual(["DEMO-N006"]);
    expect(childIds(filterRows(rows, { ...blank, age: "young" }))).toEqual(["DEMO-N002"]);
    expect(filterRows(rows, { ...blank, site: "DEMO-C03", status: "valid" })).toEqual([]);
  });

  it("retains age at measurement after a birthday and treats incomplete birth dates as unknown", () => {
    const later = snapshot(seed.tables, "2027-03-01");
    expect(childIds(filterRows(later, { ...blank, age: "young" }))).toEqual(["DEMO-N002"]);
    const partial = { ...rows[0], child: { ...rows[0].child, birth_date_precision: "YEAR" } };
    expect(filterRows([partial], { ...blank, age: "unknown" })).toHaveLength(1);
  });
});

describe("OSAN paired observations", () => {
  it("does not compare different measurement methods or survey instruments", () => {
    const changed = rows.map((r) => ({
      ...r,
      assessment: r.assessment && { ...r.assessment, measurement_position: "CHANGED" },
      survey: r.survey && { ...r.survey, survey_instrument_version: "CHANGED" },
    }));
    const before = snapshot(seed.tables, "2026-05-19");
    expect(paired(before, changed, "children")).toHaveLength(0);
    expect(paired(before, changed, "households")).toHaveLength(0);
  });

  it("reports actual visit intervals for the same children without duplicating visits or counting missing ones", () => {
    const baseline = snapshot(seed.tables, "2026-05-19");
    const pairs = paired(baseline, rows, "children");
    expect(pairs.map((p) => p.id)).toEqual(["DEMO-N001", "DEMO-N002", "DEMO-N003"]);
    expect(pairs[0]).toMatchObject({ from: "2026-05-12", to: "2026-11-10", days: 182 });
    expect(paired(rows, rows, "children")).toEqual([]);
    expect(paired(rows, baseline, "children")).toEqual([]);
    expect(paired(snapshot(seed.tables, "2024-12-31"), rows, "children")).toEqual([]);
  });

  it("pairs households once, ignores unchanged surveys and keeps a new household separate after a move", () => {
    const before = snapshot(seed.tables, "2026-10-31");
    const pairs = paired(before, rows, "households");
    expect(pairs).toHaveLength(1);
    expect(pairs[0]).toMatchObject({ id: "DEMO-H01", from: "2026-10-01", to: "2026-11-16", days: 46 });
    expect(paired(before, rows, "children")).toEqual([]);
  });
});

describe("OSAN CSV export", () => {
  it("retains both contexts, simulated labels, decimal commas, windows and blanks for missing values", () => {
    const csv = exportRows(seed.tables, rows, startDate);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    // The original fixture has no embedded delimiters or quotes.
    const [header, ...lines] = csv
      .slice(1)
      .split("\r\n")
      .map((line) => line.slice(1, -1).split('";"'));
    expect(lines).toHaveLength(count(rows).n);
    const data = lines.map((line) => {
      expect(line.length).toBe(header.length);
      const record = Object.fromEntries(header.map((field, i) => [field, line[i]]));
      expect(record).toMatchObject({
        datos: "SIMULADOS",
        corte: startDate,
        ventana_evaluación_días: "90",
        ventana_encuesta_días: "180",
      });
      return record;
    });
    expect(data.find((r) => r.niño_id === "DEMO-N001")).toMatchObject({
      encuesta_al_medir: "DEMO-HS01",
      encuesta_al_corte: "DEMO-HS01-NOV",
      imc_kg_m2: "15,8",
    });
    expect(data.find((r) => r.niño_id === "DEMO-N005")).toMatchObject({
      sede_al_corte: "DEMO-C02",
      sede_al_medir: "DEMO-C01",
      hogar_al_corte: "DEMO-H05",
      hogar_al_medir: "DEMO-H04",
    });
    expect(data.find((r) => r.niño_id === "DEMO-N006")).toMatchObject({
      peso_kg: "",
      imc_kg_m2: "",
      antigüedad_días: "",
      encuesta_al_corte: "DEMO-HS06",
    });
  });

  it("exports only the filtered rows, escapes embedded quotes and protects against formula injection", () => {
    const selected = filterRows(rows, { ...blank, site: "DEMO-C03" });
    const csv = exportRows(seed.tables, selected, startDate);
    expect(csv).toContain("DEMO-N006");
    expect(csv).not.toContain("DEMO-N005");
    expect(exportRows(seed.tables, [], startDate).split("\r\n")).toHaveLength(1);
    const hostile = { ...rows[0], householdId: ' =HYPERLINK("local";"abrir")' };
    expect(exportRows(seed.tables, [hostile], startDate)).toContain(`"' =HYPERLINK(""local"";""abrir"")"`);
  });
});
