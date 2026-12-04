import { describe, expect, it } from "vitest";
import seed from "./seed.json";
import dictionary from "./dictionary.json";
import {
  ASSESSMENT_WINDOW,
  SURVEY_WINDOW,
  calculateBmi,
  contextAt,
  daysBetween,
  environmentAt,
  snapshot,
  type Tables,
} from "./model";

const fixture: Tables = seed.tables;
const cut = seed.snapshot_date;
const childAt = (id: string, date = cut, t = fixture) =>
  snapshot(t, date).find((r) => r.child.child_id === "DEMO-" + id)!;

describe("OSAN v2 reconstructed history", () => {
  it("preserves the seven canonical tables, one child per row and the documented site counts", () => {
    expect(seed.is_synthetic).toBe(true);
    for (const { name, fields } of dictionary.tables) {
      expect(Object.keys(fixture[name as keyof Tables][0]).sort()).toEqual(fields.map((f) => f.name).sort());
    }
    expect(ASSESSMENT_WINDOW).toBe(seed.parameters.assessment_lookback_days);
    expect(SURVEY_WINDOW).toBe(seed.parameters.household_max_age_days);
    const rows = snapshot(fixture, cut);
    expect(rows).toHaveLength(6);
    expect(new Set(rows.map((row) => row.child.child_id)).size).toBe(6);
    expect(new Set(rows.map((row) => row.householdId)).size).toBe(5);
    expect(
      fixture.dining_sites.map((site) => {
        const members = rows.filter((row) => row.site === site);
        expect(site.latitude).toBeNull();
        return [members.filter((row) => row.assessmentStatus === "valid").length, members.length];
      }),
    ).toEqual([
      [3, 3],
      [1, 2],
      [0, 1],
    ]);
    expect(rows.filter((row) => row.surveyStatus === "valid")).toHaveLength(6);
  });

  it("preserves the shared household and different survey dates at measurement and cutoff", () => {
    const siblings = [childAt("N001"), childAt("N002")];
    expect(siblings[0].survey).toBe(siblings[1].survey);
    for (const row of siblings) {
      expect(row.householdId).toBe("DEMO-H01");
      expect(row.survey?.survey_date).toBe("2026-11-16");
      expect(row.surveyDays).toBe(3);
      expect(row.assessment?.assessment_date).toBe("2026-11-10");
      expect(row.assessmentDays).toBe(9);
      expect(contextAt(fixture, row.assessment!).survey?.survey_date).toBe("2026-10-01");
    }
    expect(childAt("N006")).toMatchObject({
      assessment: null,
      assessmentStatus: "missing",
      assessmentDays: null,
      surveyStatus: "valid",
      householdId: "DEMO-H06",
    });
  });

  it("switches both memberships at the exclusive endpoint and retains the earlier site context", () => {
    const before = childAt("N005", "2026-10-31");
    const after = childAt("N005", "2026-11-01");
    expect(before).toMatchObject({
      site: { dining_site_id: "DEMO-C01" },
      householdId: "DEMO-H04",
      assessmentStatus: "valid",
    });
    expect(after).toMatchObject({
      site: { dining_site_id: "DEMO-C02" },
      householdId: "DEMO-H05",
      assessmentStatus: "transferred",
      survey: null,
    });
    expect(after.assessment).toBe(before.assessment);
    const context = contextAt(fixture, after.assessment!);
    expect(context.site?.dining_site_id).toBe("DEMO-C01");
    expect(context.survey?.household_id).toBe("DEMO-H04");
    expect(context.environment.find((e) => e.indicator_code === "NDVI_MEAN")?.value).toBe(0.31);
    expect(
      environmentAt(fixture, after.site.dining_site_id, cut).find((e) => e.indicator_code === "NDVI_MEAN")?.value,
    ).toBe(0.41);
  });

  it("uses the current revision of a historical event even before enrollment and data entry", () => {
    expect(snapshot(fixture, "2023-12-31")).toEqual([]);
    expect(childAt("N001", "2025-11-11").assessment).toBeNull();
    const selected = childAt("N001", "2025-11-12").assessment!;
    expect(selected.weight_kg).toBe(19.8);
    expect(selected.recorded_at.slice(0, 4)).toBe("2026");
    expect(fixture.assessments.find((a) => a.assessment_id === selected.supersedes_assessment_id)?.weight_kg).toBe(20);
    expect(new Set(fixture.assessments.map((a) => a.assessment_event_id)).size).toBe(10);
    expect(fixture.assessments.filter((a) => a.revision_status === "CURRENT")).toHaveLength(10);
  });

  it("does not invent a day, link, age or z-score for an incomplete date", () => {
    const partial = fixture.assessments.find((a) => a.assessment_date_precision === "YEAR")!;
    expect(partial).toMatchObject({
      assessment_date: null,
      assessment_date_raw: "2024",
      age_days: null,
      z_bmi_age: null,
    });
    expect(contextAt(fixture, partial)).toMatchObject({
      site: { dining_site_id: "DEMO-C01" },
      householdId: null,
      survey: null,
      environment: [],
    });
    expect(childAt("N003", "2024-12-31")).toMatchObject({ assessmentStatus: "uncertain", assessmentDays: null });
  });

  it("enforces the two independent maximum ages without deleting older observations", () => {
    expect(childAt("N001", "2027-02-08")).toMatchObject({ assessmentStatus: "valid", assessmentDays: 90 });
    expect(childAt("N001", "2027-02-09")).toMatchObject({ assessmentStatus: "expired", surveyStatus: "valid" });
    expect(childAt("N001", "2027-05-15")).toMatchObject({ surveyStatus: "valid", surveyDays: 180 });
    expect(childAt("N001", "2027-05-16")).toMatchObject({ surveyStatus: "expired", surveyDays: 181 });
  });

  it("keeps a valid event despite a later rejected one, and follows corrections of a linked survey", () => {
    const t = structuredClone(fixture);
    const a = childAt("N001", cut, t).assessment!;
    t.assessments.push({
      ...a,
      assessment_id: "DEMO-BAD",
      assessment_event_id: "DEMO-BAD",
      assessment_date: cut,
      measurement_quality_status: "REJECTED",
    });
    expect(childAt("N001", cut, t).assessment).toBe(a);
    const old = contextAt(t, a).survey!;
    const next = {
      ...old,
      household_survey_id: "DEMO-REVISION",
      supersedes_household_survey_id: old.household_survey_id,
    };
    t.household_surveys.push(next);
    old.revision_status = "SUPERSEDED";
    expect(contextAt(t, a).survey).toBe(next);
    expect(a.household_survey_id).toBe(old.household_survey_id);
    next.survey_date = cut;
    expect(contextAt(t, a).survey).toBeNull();
  });

  it("selects compatible available environmental records and distinguishes observed zero from missing", () => {
    const t = structuredClone(fixture);
    t.site_environment[0].value = 0;
    t.site_environment.push({ ...t.site_environment[0], value: 0.8, buffer_radius_m: 250, available_at: cut });
    const ndviAt = (date: string) => environmentAt(t, "DEMO-C01", date).find((r) => r.indicator_code === "NDVI_MEAN");
    expect(ndviAt("2026-10-31")?.value).toBe(0.31);
    expect(ndviAt(cut)?.value).toBe(0);
    expect(environmentAt(t, "DEMO-C03", cut)).toEqual([]);
    const refused = t.household_surveys.find((s) => s.income_response_status === "REFUSED");
    expect(refused?.household_income_amount).toBeNull();
  });

  it("reproduces arithmetic BMI and exact ages in the fixture and keeps clinical indicators pending", () => {
    for (const a of fixture.assessments) {
      expect(calculateBmi(a.weight_kg, a.length_height_cm)).toBe(a.bmi_kg_m2);
      if (a.assessment_date) {
        const child = fixture.children.find((c) => c.child_id === a.child_id)!;
        expect(daysBetween(child.birth_date!, a.assessment_date)).toBe(a.age_days);
      }
      expect(a.z_height_age).toBeNull();
      expect(a.z_bmi_age).toBeNull();
    }
    expect(calculateBmi(28, 0)).toBeNull();
    expect(calculateBmi(null, 130)).toBeNull();
  });
});
