import { describe, expect, it, vi } from "vitest";
import { stageSyntheticAssessment, SyntheticMemoryInbox, type Assessment } from "./intake";

const event: Assessment = {
  schemaVersion: 1,
  provider: "kobo",
  formId: "SIM-F001",
  formVersion: 1,
  submissionId: "SIM-R000001",
  revision: 1,
  siteId: "SIM-C001",
  childId: "SIM-N001-01-1",
  observedOn: "2026-11-19",
  weightKg: 22.3,
  heightCm: 114,
  position: "standing",
};
const receipt = new Date("2026-11-24T01:00:00.000Z");
function setup() {
  const inbox = new SyntheticMemoryInbox(
    (child, site, day) => child === event.childId && site === event.siteId && day >= "2026-01-01",
  );
  return (patch: Partial<Assessment> = {}, at = receipt) =>
    stageSyntheticAssessment({ ...event, ...patch }, at, inbox);
}

describe("synthetic collection boundary", () => {
  it("keeps the field date and explicit missing reasons on delayed arrival", async () => {
    const stage = vi.fn(async () => "staged" as const);
    const partial = { ...event, heightCm: "declined", position: null };
    await expect(stageSyntheticAssessment(partial, receipt, { stage })).resolves.toBe("staged");
    expect(stage).toHaveBeenCalledWith(partial, receipt.toISOString());
  });

  it("rejects unexpected data, units, dates and versions before storage", async () => {
    const stage = vi.fn(async () => "staged" as const);
    for (const patch of [
      { respondentEmail: "redacted" },
      { gps: [] },
      { childId: "12345" },
      { schemaVersion: 2 },
      { formVersion: 3 },
      { formId: "SIM-F002" },
      { provider: "other" },
      { submissionId: "x" },
      { revision: 0 },
      { revision: 1.5 },
      { weightKg: 0 },
      { weightKg: NaN },
      { heightCm: "1.14" },
      { heightCm: 1.14 },
      { weightKg: "" },
      { heightCm: "notMeasured" },
      { position: null },
      { observedOn: "2026-02-30" },
      { observedOn: "2026-11-24" },
    ]) {
      await expect(stageSyntheticAssessment({ ...event, ...patch }, receipt, { stage })).resolves.toBe("invalid");
    }
    await expect(stageSyntheticAssessment(event, new Date(NaN), { stage })).resolves.toBe("invalid");
    expect(stage).not.toHaveBeenCalled();
  });

  it("checks membership on the field date", async () => {
    const send = setup();
    expect(await send({ siteId: "SIM-C002" })).toBe("unlinked");
    expect(await send({ observedOn: "2025-12-01" })).toBe("unlinked");
    expect(await send()).toBe("staged");
  });

  it("deduplicates retries and preserves the original after a correction", async () => {
    const send = setup();
    expect(await Promise.all([send(), send()])).toEqual(["staged", "duplicate"]);
    expect(await send({ weightKg: 23 })).toBe("conflict");
    expect(await send({ revision: 3 })).toBe("conflict");
    expect(await send({ revision: 2, observedOn: "2026-11-18" })).toBe("conflict");
    expect(await send({ revision: 2, weightKg: 23 })).toBe("staged");
    expect(await send({}, new Date("2026-11-30T12:00:00Z"))).toBe("duplicate");
  });

  it("flags a second same-day source without confusing response IDs between providers", async () => {
    const send = setup();
    expect(await send()).toBe("staged");
    expect(await send({ provider: "googleForms" })).toBe("conflict");
    expect(await send({ provider: "googleForms", observedOn: "2026-11-20" })).toBe("staged");
  });
});
