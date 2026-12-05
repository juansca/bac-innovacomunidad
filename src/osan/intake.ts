// Contract for a normalized, synthetic measurement. No provider payload belongs here.
export type Measurement = number | "notMeasured" | "declined" | "unknown";
export type Assessment = Readonly<{
  schemaVersion: 1;
  provider: "kobo" | "googleForms";
  formId: "SIM-F001";
  formVersion: 1;
  submissionId: string;
  revision: number;
  siteId: string;
  childId: string;
  observedOn: string;
  weightKg: Measurement;
  heightCm: Measurement;
  position: "standing" | "recumbent" | null;
}>;

export type StageResult = "staged" | "duplicate" | "conflict" | "unlinked";

// Implementations must check the assignment and append the revision atomically.
// Successful staging does not authorize inclusion in an analysis or publication.
export interface IntakeInbox {
  stage(event: Assessment, receivedAt: string): Promise<StageResult>;
}

const keys = [
  "schemaVersion",
  "provider",
  "formId",
  "formVersion",
  "submissionId",
  "revision",
  "siteId",
  "childId",
  "observedOn",
  "weightKg",
  "heightCm",
  "position",
] as const satisfies readonly (keyof Assessment)[];

function measurement(value: unknown, min: number, max: number): value is Measurement {
  return (
    value === "notMeasured" ||
    value === "declined" ||
    value === "unknown" ||
    (typeof value === "number" && Number.isFinite(value) && value >= min && value <= max)
  );
}

function validDay(day: unknown): day is string {
  return (
    typeof day === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(day) &&
    Number.isFinite(Date.parse(day)) &&
    new Date(day).toISOString().slice(0, 10) === day
  );
}

function parse(input: unknown): Assessment | null {
  if (
    !input ||
    typeof input !== "object" ||
    Array.isArray(input) ||
    Object.keys(input).length !== keys.length ||
    keys.some((key) => !Object.hasOwn(input, key))
  )
    return null;
  const {
    schemaVersion,
    provider,
    formId,
    formVersion,
    submissionId,
    revision,
    siteId,
    childId,
    observedOn,
    weightKg,
    heightCm,
    position,
  } = input as Record<string, unknown>;

  if (
    schemaVersion !== 1 ||
    (provider !== "kobo" && provider !== "googleForms") ||
    formId !== "SIM-F001" ||
    formVersion !== 1 ||
    typeof submissionId !== "string" ||
    !/^SIM-R\d{6}$/.test(submissionId) ||
    typeof revision !== "number" ||
    !Number.isSafeInteger(revision) ||
    revision < 1 ||
    typeof siteId !== "string" ||
    !/^SIM-C\d{3}$/.test(siteId) ||
    typeof childId !== "string" ||
    !/^SIM-N\d{3}-\d{2}-\d$/.test(childId) ||
    !validDay(observedOn)
  )
    return null;

  if (
    !measurement(weightKg, 0.1, 300) ||
    !measurement(heightCm, 20, 240) ||
    (position !== "standing" && position !== "recumbent" && position !== null) ||
    (typeof heightCm === "number") !== (position !== null)
  )
    return null;

  return Object.freeze({
    schemaVersion,
    provider,
    formId,
    formVersion,
    submissionId,
    revision,
    siteId,
    childId,
    observedOn,
    weightKg,
    heightCm,
    position,
  });
}

// The server supplies the receipt time. A late offline sync retains its field date.
const localDay = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Argentina/Cordoba",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export async function stageSyntheticAssessment(input: unknown, receivedAt: Date, inbox: IntakeInbox) {
  const event = parse(input);
  if (!event || !Number.isFinite(receivedAt.getTime()) || event.observedOn > localDay.format(receivedAt))
    return "invalid" as const;
  return inbox.stage(event, receivedAt.toISOString());
}

// Single-process reference implementation for tests. No durable or shared storage.
export class SyntheticMemoryInbox implements IntakeInbox {
  private revisions = new Map<string, { event: Assessment; receivedAt: string }[]>();
  private subjects = new Set<string>();

  constructor(private readonly assigned: (childId: string, siteId: string, day: string) => boolean) {}

  async stage(event: Assessment, receivedAt: string): Promise<StageResult> {
    const { provider, formId, submissionId, revision, siteId, childId, observedOn } = event;
    const key = [provider, formId, submissionId].join("/");
    const history = this.revisions.get(key) ?? [];
    const prior = history[revision - 1];
    if (prior) return keys.every((field) => event[field] === prior.event[field]) ? "duplicate" : "conflict";
    if (revision !== history.length + 1) return "conflict";
    if (!this.assigned(childId, siteId, observedOn)) return "unlinked";

    const subject = [childId, observedOn].join("/");
    const first = history[0]?.event;
    if (first) {
      if (first.childId !== childId || first.siteId !== siteId || first.observedOn !== observedOn)
        return "conflict";
    } else if (this.subjects.has(subject)) return "conflict";

    history.push({ event, receivedAt });
    this.revisions.set(key, history);
    this.subjects.add(subject);
    return "staged";
  }
}
