// Scalar types and nullability follow the OSAN v2 data dictionary.
export type Child = {
  child_id: string;
  birth_date: string | null;
  birth_date_precision: string;
  sex_for_growth_reference: string;
  enrollment_date: string;
  record_status: string;
  source_record_id: string | null;
};

export type Site = {
  dining_site_id: string;
  organization_id: string | null;
  site_name: string;
  locality: string;
  neighborhood: string | null;
  latitude: number | null;
  longitude: number | null;
  coordinate_crs: string | null;
  geocode_quality: string;
  crm_system: string | null;
  crm_entity_id: string | null;
  crm_mapping_level: string | null;
};

type Period = {
  child_id: string;
  valid_from: string | null;
  valid_to: string | null;
  temporal_quality: string;
  recorded_at: string;
  source_record_id: string | null;
};

export type Assignment = Period & {
  assignment_id: string;
  dining_site_id: string;
};

export type Membership = Period & {
  membership_id: string;
  household_id: string;
};

type Revision = {
  recorded_at: string;
  source_record_id: string | null;
  revision_status: string;
  superseded_at: string | null;
  collection_mode: string;
  source_dataset: string | null;
  source_locator: string | null;
  import_batch_id: string | null;
};

export type Assessment = Revision & {
  assessment_id: string;
  child_id: string;
  assignment_id: string | null;
  assessment_date: string | null;
  household_survey_id: string | null;
  weight_kg: number | null;
  length_height_cm: number | null;
  measurement_position: string | null;
  oedema_status: string;
  measurement_quality_status: string;
  anthro_protocol_id: string;
  age_days: number | null;
  bmi_kg_m2: number | null;
  growth_reference_id: string | null;
  growth_algorithm_version: string | null;
  z_bmi_age: number | null;
  bmi_age_class: string | null;
  z_height_age: number | null;
  height_age_class: string | null;
  z_weight_length_height: number | null;
  bmi_age_status: string;
  height_age_status: string;
  weight_length_height_status: string;
  assessment_event_id: string;
  assessment_date_precision: string;
  assessment_date_raw: string | null;
  assessment_date_lower: string | null;
  assessment_date_upper: string | null;
  supersedes_assessment_id: string | null;
};

export type Survey = Revision & {
  household_survey_id: string;
  household_id: string;
  survey_date: string | null;
  survey_instrument_version: string;
  household_size: number;
  household_minors_count: number;
  sleeping_rooms_count: number;
  water_source: string;
  sanitation_type: string;
  housing_tenure: string | null;
  caregiver_role: string;
  caregiver_education_level: string;
  caregiver_employment_status: string;
  household_income_amount: number | null;
  income_currency: string | null;
  income_reference_month: string | null;
  income_response_status: string;
  food_security_instrument: string | null;
  food_security_reference_period: string | null;
  survey_event_id: string;
  survey_date_precision: string;
  survey_date_raw: string | null;
  survey_date_lower: string | null;
  survey_date_upper: string | null;
  supersedes_household_survey_id: string | null;
  survey_quality_status: string;
  caregiver_id: string | null;
};

export type Environment = {
  environment_record_id: string;
  dining_site_id: string;
  indicator_code: string;
  value: number | null;
  unit: string;
  period_start: string;
  period_end: string;
  spatial_support_type: string;
  buffer_radius_m: number | null;
  spatial_support_id: string;
  source_dataset: string;
  source_version: string;
  native_resolution_m: number | null;
  aggregation_method: string;
  valid_coverage_pct: number | null;
  analysis_crs: string;
  quality_status: string;
  available_at: string;
};

export type Tables = {
  children: Child[];
  dining_sites: Site[];
  child_assignments: Assignment[];
  child_household_memberships: Membership[];
  assessments: Assessment[];
  household_surveys: Survey[];
  site_environment: Environment[];
};

export type SurveyStatus = "valid" | "expired" | "missing" | "invalid" | "uncertain";
export type AssessmentStatus = SurveyStatus | "transferred";

export type Row = {
  child: Child;
  site: Site;
  householdId: string | null;
  assessment: Assessment | null;
  assessmentStatus: AssessmentStatus;
  assessmentDays: number | null;
  survey: Survey | null;
  surveyStatus: SurveyStatus;
  surveyDays: number | null;
};

// Demo v2. The limits represent maximum elapsed days and are inclusive.
export const ASSESSMENT_WINDOW = 90;
export const SURVEY_WINDOW = 180;

export function daysBetween(earlier: string, later: string): number {
  // Date-only ISO input is interpreted at midnight UTC, independent of DST.
  return (Date.parse(later) - Date.parse(earlier)) / 86_400_000;
}

export function calculateBmi(weightKg: number | null, heightCm: number | null): number | null {
  if (!weightKg || !heightCm || weightKg <= 0 || heightCm <= 0) return null;
  const bmi = weightKg / (heightCm / 100) ** 2;
  return Number.isFinite(bmi) && bmi > 0 ? Number(bmi.toFixed(2)) : null;
}

export function activeAt(link: Period, date: string): boolean {
  return (
    link.temporal_quality === "EXACT" &&
    link.valid_from !== null &&
    link.valid_from <= date &&
    (link.valid_to === null || date < link.valid_to)
  );
}

function householdAt(t: Tables, childId: string, date: string): string | null {
  const links = t.child_household_memberships.filter((m) => m.child_id === childId && activeAt(m, date));
  return links.length === 1 ? links[0].household_id : null;
}

function assessmentSite(t: Tables, a: Assessment): Site | null {
  const link = t.child_assignments.find((x) => x.assignment_id === a.assignment_id && x.child_id === a.child_id);
  if (!link) return null;
  if (a.assessment_date_precision === "EXACT" && (!a.assessment_date || !activeAt(link, a.assessment_date)))
    return null;
  return t.dining_sites.find((site) => site.dining_site_id === link.dining_site_id) ?? null;
}

// Choose the newest eligible exact observation. A rejected entry never
// displaces an eligible one. Ineligible entries remain visible as history.
function selectObservation<T extends Revision>(
  records: T[],
  date: string,
  maxDays: number,
  fields: (record: T) => { day: string | null; lower: string | null; valid: boolean; id: string },
): { record: T | null; status: SurveyStatus; days: number | null } {
  const candidates = records
    .filter((record) => record.revision_status === "CURRENT")
    .map((record) => ({ record, ...fields(record) }))
    .filter((candidate) => (candidate.day ?? candidate.lower ?? "") <= date)
    .sort(
      (a, b) =>
        (b.day ?? "").localeCompare(a.day ?? "") ||
        Date.parse(b.record.recorded_at) - Date.parse(a.record.recorded_at) ||
        b.id.localeCompare(a.id),
    );
  const latest = candidates.find((c) => c.day && c.valid) ?? candidates.find((c) => c.day);
  if (!latest?.day) {
    // A partial date never supplies a value, an exact age or a temporal join.
    return { record: null, days: null, status: candidates.length ? "uncertain" : "missing" };
  }
  const days = daysBetween(latest.day, date);
  const status = !latest.valid ? "invalid" : days > maxDays ? "expired" : "valid";
  return { record: latest.record, days, status };
}

function selectSurvey(t: Tables, householdId: string | null, date: string, eventId?: string) {
  const records = t.household_surveys.filter(
    (s) => s.household_id === householdId && (eventId === undefined || eventId === s.survey_event_id),
  );
  return selectObservation(records, date, SURVEY_WINDOW, (s) => ({
    id: s.household_survey_id,
    day: s.survey_date_precision === "EXACT" ? s.survey_date : null,
    lower: s.survey_date_lower,
    valid: s.survey_quality_status === "VALID",
  }));
}

export function environmentAt(t: Tables, siteId: string, date: string): Environment[] {
  // DEMO_PROFILE_V1 compares available, closed windows for the same buffer radius.
  const records = t.site_environment.filter(
    (e) =>
      e.dining_site_id === siteId &&
      e.period_end <= date &&
      e.available_at <= date &&
      e.spatial_support_type === "BUFFER" &&
      e.buffer_radius_m === 1000 &&
      e.quality_status === "VALID" &&
      e.value !== null &&
      Number.isFinite(e.value),
  );
  records.sort(
    (a, b) =>
      b.period_end.localeCompare(a.period_end) ||
      b.available_at.localeCompare(a.available_at) ||
      b.environment_record_id.localeCompare(a.environment_record_id),
  );
  const selected = new Map<string, Environment>();
  for (const e of records) {
    if (!selected.has(e.indicator_code)) selected.set(e.indicator_code, e);
  }
  return [...selected.values()];
}

export function contextAt(
  t: Tables,
  a: Assessment,
): {
  site: Site | null;
  householdId: string | null;
  survey: Survey | null;
  environment: Environment[];
} {
  const site = assessmentSite(t, a);
  const date = a.assessment_date;
  if (a.assessment_date_precision !== "EXACT" || !date) {
    return { site, householdId: null, survey: null, environment: [] };
  }
  const householdId = householdAt(t, a.child_id, date);
  // Preserve explicit links to a historical survey event while following
  // its current revision. Infer a link only where no reference was stored.
  const linked = t.household_surveys.find((s) => s.household_survey_id === a.household_survey_id);
  const selection =
    a.household_survey_id && !linked ? null : selectSurvey(t, householdId, date, linked?.survey_event_id);
  return {
    site,
    householdId,
    survey: selection?.status === "valid" ? selection.record : null,
    environment: site ? environmentAt(t, site.dining_site_id, date) : [],
  };
}

// Reconstructed history. Eligibility comes from dated links, even if the
// child or an observation was entered into the registry after the cutoff.
export function snapshot(t: Tables, date: string): Row[] {
  const rows: Row[] = [];
  for (const child of t.children) {
    const links = t.child_assignments.filter((a) => a.child_id === child.child_id && activeAt(a, date));
    if (links.length !== 1) continue;
    const site = t.dining_sites.find((s) => s.dining_site_id === links[0].dining_site_id);
    if (!site) continue;
    const householdId = householdAt(t, child.child_id, date);
    const survey = selectSurvey(t, householdId, date);
    const records = t.assessments.filter((a) => a.child_id === child.child_id);
    const assessment = selectObservation(records, date, ASSESSMENT_WINDOW, (a) => ({
      id: a.assessment_id,
      day: a.assessment_date_precision === "EXACT" ? a.assessment_date : null,
      lower: a.assessment_date_lower,
      valid:
        a.measurement_quality_status === "VALID" &&
        assessmentSite(t, a) !== null &&
        calculateBmi(a.weight_kg, a.length_height_cm) !== null,
    }));
    const previousSite =
      assessment.status === "valid" &&
      assessment.record &&
      assessmentSite(t, assessment.record)?.dining_site_id !== site.dining_site_id;
    rows.push({
      child,
      site,
      householdId,
      assessment: assessment.record,
      assessmentStatus: previousSite ? "transferred" : assessment.status,
      assessmentDays: assessment.days,
      survey: survey.record,
      surveyStatus: survey.status,
      surveyDays: survey.days,
    });
  }
  return rows;
}
