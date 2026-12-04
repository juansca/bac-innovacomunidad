import { calculateBmi, daysBetween, snapshot, type Tables } from "./model";

type Fields = Record<string, unknown>;
type Table = keyof Tables;
type RecordChange = {
  table: Table;
  row: Tables[Table][number];
  previous?: Tables[Table][number];
};
type Plan = {
  households: readonly string[];
  newHousehold?: string;
  changes: RecordChange[];
};

function insert<K extends Table>(plan: Plan, table: K, row: Tables[K][number]) {
  plan.changes.push({ table, row });
}

function update<K extends Table>(plan: Plan, table: K, previous: Tables[K][number], row: Tables[K][number]) {
  plan.changes.push({ table, row, previous });
}

export class InputError extends Error {}
function check(value: unknown, message: string): asserts value {
  if (!value) throw new InputError(message);
}

export function checkDate(value: unknown) {
  check(
    typeof value === "string" &&
      /^\d{4}-\d\d-\d\d$/.test(value) &&
      value >= "1900-01-01" &&
      Number.isFinite(Date.parse(value)) &&
      new Date(value).toISOString().slice(0, 10) === value,
    "Revisá la fecha. Debe incluir día, mes y año.",
  );
  return value;
}

function option<const T extends readonly string[]>(value: unknown, options: T): T[number] {
  check(typeof value === "string" && options.includes(value), "Elegí una opción válida de la lista.");
  return value;
}

function number(value: unknown, label: string, min: number, max: number, integer = false) {
  check(
    typeof value === "number" &&
      Number.isFinite(value) &&
      value >= min &&
      value <= max &&
      (!integer || Number.isInteger(value)),
    `Revisá ${label}. El valor debe estar entre ${min} y ${max}.`,
  );
  return value;
}

// Each store applies the whole plan atomically. Domain rows are never deleted.
const nextId = (prefix: string, count: number, width = 3) => `DEMO-${prefix}${String(count + 1).padStart(width, "0")}`;

function provenance(id: string, at: string) {
  return {
    recorded_at: at,
    source_dataset: "SYNTHETIC_LOCAL_FORM",
    source_record_id: id,
    source_locator: `demo/${id}`,
    collection_mode: "PROSPECTIVE",
    import_batch_id: null,
    revision_status: "CURRENT",
    superseded_at: null,
  };
}

type Edit = { plan: Plan; t: Tables; input: Fields; date: string; at: string };
function recordAssessment({ plan, t, input, date, at }: Edit) {
  const child = t.children.find((e) => e.child_id === input.childId);
  check(child, "Elegí un niño del padrón ficticio.");
  const assignment = t.child_assignments.find(
    (e) =>
      e.child_id === child.child_id &&
      e.temporal_quality === "EXACT" &&
      e.valid_from &&
      e.valid_from <= date &&
      (!e.valid_to || date < e.valid_to),
  );
  check(
    assignment && (!child.birth_date || date >= child.birth_date),
    "No hay vínculo válido con un comedor en esa fecha.",
  );
  const row = snapshot(t, date).find((e) => e.child.child_id === child.child_id);
  const previous = t.assessments.find(
    (e) => e.child_id === child.child_id && e.assessment_date === date && e.revision_status === "CURRENT",
  );
  check(
    previous?.assessment_id === (input.supersedes ?? undefined),
    previous && !input.supersedes
      ? "Ya existe una medición para este niño en esa fecha. Usá la opción de corrección."
      : "La medición cambió o la fecha no coincide. Volvé a abrir la revisión vigente.",
  );
  const weight = number(input.weight, "el peso en kg", 0.1, 300);
  const height = number(input.height, "la longitud o talla en cm", 20, 240);
  const position = option(input.position ?? previous?.measurement_position ?? "STANDING", ["STANDING", "RECUMBENT"]);
  const id = nextId("A", t.assessments.length);
  if (previous)
    update(plan, "assessments", previous, {
      ...previous,
      revision_status: "SUPERSEDED",
      superseded_at: at,
    });
  insert(plan, "assessments", {
    ...provenance(id, at),
    assessment_id: id,
    child_id: child.child_id,
    assessment_event_id: previous?.assessment_event_id ?? id,
    supersedes_assessment_id: previous?.assessment_id ?? null,
    assignment_id: assignment.assignment_id,
    // Correcting a measurement must not silently reassign its linked survey
    // if another historical survey has since been entered. contextAt resolves
    // the current revision of that same event.
    household_survey_id: previous
      ? previous.household_survey_id
      : row?.surveyStatus === "valid"
        ? (row.survey?.household_survey_id ?? null)
        : null,
    assessment_date: date,
    assessment_date_precision: "EXACT",
    assessment_date_raw: date,
    assessment_date_lower: date,
    assessment_date_upper: date,
    weight_kg: weight,
    length_height_cm: height,
    bmi_kg_m2: calculateBmi(weight, height),
    age_days: child.birth_date_precision === "EXACT" && child.birth_date ? daysBetween(child.birth_date, date) : null,
    measurement_position: position,
    oedema_status: previous?.oedema_status ?? "NOT_ASSESSED",
    measurement_quality_status: "VALID",
    anthro_protocol_id: previous?.anthro_protocol_id ?? "DEMO_ANTHRO_V1",
    growth_reference_id: null,
    growth_algorithm_version: null,
    z_bmi_age: null,
    bmi_age_class: null,
    z_height_age: null,
    height_age_class: null,
    z_weight_length_height: null,
    bmi_age_status: "NOT_CALCULATED",
    height_age_status: "NOT_CALCULATED",
    weight_length_height_status: "NOT_CALCULATED",
  });
  return { id, entity: child.child_id, action: previous ? "Corrección de medición" : "Nueva medición" };
}

function recordSurvey({ plan, t, input, date, at }: Edit) {
  const householdId = input.householdId;
  check(
    typeof householdId === "string" && plan.households.includes(householdId),
    "Elegí un hogar del padrón ficticio.",
  );
  const previous = t.household_surveys.find(
    (e) => e.household_id === householdId && e.survey_date === date && e.revision_status === "CURRENT",
  );
  check(
    previous?.household_survey_id === (input.supersedes ?? undefined),
    previous && !input.supersedes
      ? "Ya existe una encuesta para este hogar en esa fecha. Usá la opción de corrección."
      : "La encuesta cambió o la fecha no coincide. Volvé a abrir la revisión vigente.",
  );
  const size = number(input.size, "la cantidad de integrantes", 1, 50, true);
  const minors = number(input.minors, "la cantidad de menores", 0, size, true);
  const rooms = number(input.rooms, "la cantidad de habitaciones", 0, 50, true);
  const water = option(input.water, ["NETWORK", "WELL", "TANKER", "OTHER", "UNKNOWN"]);
  const sanitation = option(input.sanitation, ["SEWER", "SEPTIC", "PIT", "NONE", "OTHER", "UNKNOWN"]);
  const keepIncome = input.incomeStatus === undefined && input.income === undefined && input.incomeMonth === undefined;
  const status = option(keepIncome && previous ? previous.income_response_status : input.incomeStatus, [
    "REPORTED",
    "REFUSED",
    "DONT_KNOW",
    "NOT_COLLECTED",
  ]);
  const amount = keepIncome ? previous?.household_income_amount : input.income;
  const month = keepIncome ? previous?.income_reference_month?.slice(0, 7) : input.incomeMonth;
  check(status === "REPORTED" || amount == null, "No corresponde cargar un monto sin ingreso declarado.");
  const income = status === "REPORTED" ? number(amount, "el ingreso mensual en ARS", 0, 1e9) : null;
  check(income === null || month, "Indicá el mes de referencia del ingreso.");
  check(
    month == null || month === "" || (typeof month === "string" && /^\d{4}-\d\d$/.test(month)),
    "Indicá un mes de referencia válido.",
  );
  const reference = month ? checkDate(month + "-01") : null;
  check(!reference || reference <= date, "El mes de referencia no puede ser posterior a la encuesta.");
  const id = nextId("HS", t.household_surveys.length);
  if (previous)
    update(plan, "household_surveys", previous, {
      ...previous,
      revision_status: "SUPERSEDED",
      superseded_at: at,
    });
  insert(plan, "household_surveys", {
    ...provenance(id, at),
    household_survey_id: id,
    household_id: householdId,
    survey_date: date,
    survey_event_id: previous?.survey_event_id ?? id,
    supersedes_household_survey_id: previous?.household_survey_id ?? null,
    survey_instrument_version: previous?.survey_instrument_version ?? "DEMO_SOC_BRIEF_V1",
    survey_date_precision: "EXACT",
    survey_date_raw: date,
    survey_date_lower: date,
    survey_date_upper: date,
    household_size: size,
    household_minors_count: minors,
    sleeping_rooms_count: rooms,
    water_source: water,
    sanitation_type: sanitation,
    household_income_amount: income,
    income_response_status: status,
    income_reference_month: reference,
    income_currency: keepIncome ? (previous?.income_currency ?? null) : reference ? "ARS" : null,
    housing_tenure: previous?.housing_tenure ?? "UNKNOWN",
    caregiver_id: previous?.caregiver_id ?? null,
    caregiver_role: previous?.caregiver_role ?? "UNKNOWN",
    caregiver_education_level: previous?.caregiver_education_level ?? "UNKNOWN",
    caregiver_employment_status: previous?.caregiver_employment_status ?? "UNKNOWN",
    food_security_instrument: null,
    food_security_reference_period: null,
    survey_quality_status: rooms ? "VALID" : "REVIEW",
  });
  return { id, entity: householdId, action: previous ? "Corrección de encuesta" : "Nueva encuesta" };
}

function recordLinks({ plan, t, input, date, at }: Edit) {
  const site = t.dining_sites.find((e) => e.dining_site_id === input.siteId);
  check(site, "Elegí un comedor ficticio.");
  let householdId = input.householdId;
  if (householdId === "NEW") {
    plan.newHousehold = nextId("H", plan.households.length, 2);
    householdId = plan.newHousehold;
  }
  check(
    typeof householdId === "string" && (householdId === plan.newHousehold || plan.households.includes(householdId)),
    "Elegí un hogar ficticio o creá uno nuevo.",
  );
  const adding = input.action === "child";
  const id = adding ? nextId("N", t.children.length) : input.childId;
  check(typeof id === "string" && (adding || t.children.some((e) => e.child_id === id)), "Elegí un niño ficticio.");
  if (adding) {
    const birth = checkDate(input.birthDate);
    const age = Number(date.slice(0, 4)) - Number(birth.slice(0, 4)) - Number(date.slice(5) < birth.slice(5));
    check(birth <= date && age < 18, "El nacimiento debe corresponder a un menor de 18 años al ingresar.");
    insert(plan, "children", {
      child_id: id,
      birth_date: birth,
      birth_date_precision: "EXACT",
      sex_for_growth_reference: option(input.sex, ["FEMALE", "MALE", "UNKNOWN"]),
      enrollment_date: date,
      record_status: "ACTIVE",
      source_record_id: id,
    });
  }
  const siteLink = t.child_assignments.find((e) => e.child_id === id && !e.valid_to);
  const homeLink = t.child_household_memberships.find((e) => e.child_id === id && !e.valid_to);
  check(adding || (siteLink && homeLink), "No hay vínculos abiertos que se puedan actualizar.");
  const siteChange = siteLink?.dining_site_id !== site.dining_site_id;
  const homeChange = homeLink?.household_id !== householdId;
  check(siteChange || homeChange, "Elegí un hogar o comedor diferente.");
  // A transfer cannot invalidate an existing visit or rewrite earlier links.
  check(
    adding || [siteLink, homeLink].every((e) => e?.valid_from && date > e.valid_from),
    "El traslado debe ser posterior al inicio de los vínculos vigentes.",
  );
  check(
    !t.assessments.some((e) => e.child_id === id && (!e.assessment_date_upper || e.assessment_date_upper >= date)),
    "El traslado debe ser posterior a las mediciones registradas para preservar su contexto.",
  );
  const link = {
    child_id: id,
    valid_from: date,
    valid_to: null,
    temporal_quality: "EXACT",
    recorded_at: at,
    source_record_id: "SYNTHETIC_LOCAL_FORM",
  };
  if (siteChange) {
    if (siteLink) update(plan, "child_assignments", siteLink, { ...siteLink, valid_to: date });
    insert(plan, "child_assignments", {
      ...link,
      assignment_id: nextId("AS", t.child_assignments.length),
      dining_site_id: site.dining_site_id,
    });
  }
  if (homeChange) {
    if (homeLink) update(plan, "child_household_memberships", homeLink, { ...homeLink, valid_to: date });
    insert(plan, "child_household_memberships", {
      ...link,
      membership_id: nextId("M", t.child_household_memberships.length),
      household_id: householdId,
    });
  }
  return { id, entity: id, action: adding ? "Alta de niño" : "Cambio de vínculo" };
}

function recordEnvironment({ plan, t, input, date }: Edit) {
  const site = t.dining_sites.find((e) => e.dining_site_id === input.siteId);
  check(site, "Elegí un comedor ficticio.");
  const indicator = option(input.indicator, ["NDVI_MEAN", "LST_MEAN_C"]);
  const start = checkDate(input.start),
    end = checkDate(input.end);
  check(start <= end && end <= date, "El período debe estar ordenado y cerrar antes o en la fecha de disponibilidad.");
  check(
    !t.site_environment.some(
      (e) =>
        e.dining_site_id === site.dining_site_id &&
        e.indicator_code === indicator &&
        e.period_start <= end &&
        e.period_end >= start,
    ),
    "El período se superpone con otro registro del mismo indicador y sede.",
  );
  const ndvi = indicator === "NDVI_MEAN";
  const id = nextId("ENV", t.site_environment.length);
  insert(plan, "site_environment", {
    environment_record_id: id,
    dining_site_id: site.dining_site_id,
    indicator_code: indicator,
    value: number(input.value, "el indicador", ndvi ? -1 : -100, ndvi ? 1 : 100),
    unit: ndvi ? "1" : "degC",
    period_start: start,
    period_end: end,
    spatial_support_type: "BUFFER",
    buffer_radius_m: 1000,
    spatial_support_id: `DEMO-BUFFER-${site.dining_site_id}`,
    source_dataset: "SYNTHETIC_NOT_SATELLITE",
    source_version: "DEMO_V1",
    native_resolution_m: null,
    aggregation_method: "Valor simulado sin procesamiento de imágenes",
    valid_coverage_pct: null,
    analysis_crs: "NOT_COMPUTED_DEMO",
    quality_status: "VALID",
    available_at: date,
  });
  return { id, entity: site.dining_site_id, action: "Nuevo indicador ambiental" };
}

const actions = {
  assessment: recordAssessment,
  survey: recordSurvey,
  transfer: recordLinks,
  child: recordLinks,
  environment: recordEnvironment,
};

// Reject direct identifiers, client-supplied roles and forged derived values.
const allowedFields: Record<keyof typeof actions, readonly string[]> = {
  assessment: ["childId", "weight", "height", "position", "supersedes", "reason"],
  survey: [
    "householdId",
    "size",
    "minors",
    "rooms",
    "water",
    "sanitation",
    "income",
    "incomeStatus",
    "incomeMonth",
    "supersedes",
    "reason",
  ],
  transfer: ["childId", "siteId", "householdId"],
  child: ["birthDate", "sex", "siteId", "householdId"],
  environment: ["siteId", "start", "end", "indicator", "value"],
};

// Validate a closed command and stage domain writes without modifying the input
// tables. Only validated, scalar command fields may enter the browser journal.
export function planEdit(t: Tables, households: readonly string[], payload: unknown, now: Date) {
  check(payload && typeof payload === "object" && !Array.isArray(payload), "Formulario inválido.");
  const input: Fields = Object.fromEntries(Object.entries(payload));
  const action = option(input.action, Object.keys(actions) as (keyof typeof actions)[]);
  check(
    Object.keys(input).every((key) => key === "action" || key === "date" || allowedFields[action].includes(key)),
    "El formulario contiene campos no admitidos en la demostración.",
  );
  const date = checkDate(input.date);
  const today = now.toLocaleDateString("sv-SE", { timeZone: "America/Argentina/Cordoba" });
  check(date <= today, "No se pueden registrar observaciones ni vínculos con fecha futura.");
  const correction = input.supersedes !== undefined && input.supersedes !== null;
  check(!correction || action === "assessment" || action === "survey", "No se admite corregir ese tipo de registro.");
  check(correction || input.reason === undefined, "El motivo solo se admite en una corrección.");
  const reason = correction
    ? option(input.reason, ["Error de transcripción", "Revisión de la fuente", "Corrección de unidad"])
    : "Carga ficticia";
  const at = now.toISOString();
  const plan: Plan = { households, changes: [] };
  const saved = actions[action]({ plan, t, input, date, at });
  const audit = {
    at,
    action: saved.action,
    entity: saved.entity,
    origin: `Formulario · ${saved.id} · ${date}`,
    reason,
  };
  return { id: saved.id, changes: plan.changes, newHousehold: plan.newHousehold, audit, input };
}
