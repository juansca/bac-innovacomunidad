import { createHash, randomBytes } from "node:crypto";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { calculateBmi, daysBetween, snapshot, type Tables } from "./model";
import seed from "./seed.json";

// SQL identifiers come exclusively from this closed schema. The JSON retains
// the v2 field names; generated columns enforce FKs on the same source values.
const schema = {
  children: ["child_id", {}],
  dining_sites: ["dining_site_id", {}],
  household_surveys: [
    "household_survey_id",
    {
      household_id: "households",
      supersedes_household_survey_id: "household_surveys?",
    },
  ],
  child_assignments: ["assignment_id", { child_id: "children", dining_site_id: "dining_sites" }],
  child_household_memberships: ["membership_id", { child_id: "children", household_id: "households" }],
  assessments: [
    "assessment_id",
    {
      child_id: "children",
      assignment_id: "child_assignments?",
      household_survey_id: "household_surveys?",
      supersedes_assessment_id: "assessments?",
    },
  ],
  site_environment: ["environment_record_id", { dining_site_id: "dining_sites" }],
} as const;
type Table = keyof typeof schema;
type Fields = Record<string, unknown>;
const tableNames = Object.keys(schema) as Table[];

function migrate(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE households (id TEXT PRIMARY KEY CHECK(id GLOB 'DEMO-*')) STRICT;
    CREATE TABLE sessions (digest TEXT PRIMARY KEY, expires INTEGER NOT NULL) STRICT;
    CREATE TABLE audit (
      id INTEGER PRIMARY KEY, at TEXT NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL,
      entity TEXT NOT NULL, origin TEXT NOT NULL, reason TEXT NOT NULL
    ) STRICT;
  `);
  for (const table of tableNames) {
    const [pk, keys] = schema[table];
    const columns = Object.entries(keys).map(
      ([field, target]) =>
        `, ${field} TEXT AS (body->>'${field}') ${target.endsWith("?") ? "" : "NOT NULL"} REFERENCES ${target.replace("?", "")}(id)`,
    );
    db.exec(`CREATE TABLE ${table} (
      id TEXT PRIMARY KEY CHECK(id GLOB 'DEMO-*'),
      body TEXT NOT NULL CHECK(json_valid(body) AND (body->>'${pk}') IS id)
      ${columns.join("")}
    ) STRICT`);
  }
  db.exec(`
    CREATE UNIQUE INDEX current_visit ON assessments(body->>'assessment_event_id') WHERE body->>'revision_status' = 'CURRENT';
    CREATE UNIQUE INDEX current_survey ON household_surveys(body->>'survey_event_id') WHERE body->>'revision_status' = 'CURRENT';
    CREATE UNIQUE INDEX visit_date ON assessments(child_id, body->>'assessment_date') WHERE body->>'revision_status' = 'CURRENT';
    CREATE UNIQUE INDEX survey_date ON household_surveys(household_id, body->>'survey_date') WHERE body->>'revision_status' = 'CURRENT';
    CREATE INDEX assignments ON child_assignments(child_id, body->>'valid_from');
    CREATE INDEX memberships ON child_household_memberships(child_id, body->>'valid_from');
    CREATE UNIQUE INDEX env_period ON site_environment(dining_site_id, body->>'indicator_code', body->>'spatial_support_id', body->>'period_start', body->>'period_end');
    PRAGMA user_version = 1;
  `);
}

function insert(db: DatabaseSync, table: Table, data: object) {
  const id = (data as Fields)[schema[table][0]] as string;
  db.prepare(`INSERT INTO ${table}(id,body) VALUES (?,?)`).run(id, JSON.stringify(data));
  return id;
}

function update(db: DatabaseSync, table: Table, id: string, data: object) {
  db.prepare(`UPDATE ${table} SET body = ? WHERE id = ?`).run(JSON.stringify(data), id);
}

function loadFixture(db: DatabaseSync) {
  if (!seed.is_synthetic) throw new Error("Synthetic seed required");
  const household = db.prepare("INSERT INTO households VALUES (?)");
  for (const id of seed.household_registry_ids) household.run(id);
  for (const table of tableNames) for (const row of seed.tables[table]) insert(db, table, row);
  db.prepare("INSERT INTO audit(at,actor,action,entity,origin,reason) VALUES (?,?,?,?,?,?)").run(
    new Date().toISOString(),
    "Sistema",
    "Carga inicial",
    "DEMO v2",
    "SEED_DEMO_OSAN_BAC_v2",
    "Muestra ficticia original",
  );
}

function transaction<T>(db: DatabaseSync, body: () => T, write = true) {
  db.exec(write ? "BEGIN IMMEDIATE" : "BEGIN");
  try {
    const result = body();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function openStore(path: string) {
  const db = new DatabaseSync(path);
  try {
    db.exec("PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000");
    const version = () => db.prepare("PRAGMA user_version").get()?.user_version;
    if (version() === 0)
      transaction(db, () => {
        if (version() !== 0) return;
        migrate(db);
        loadFixture(db);
      });
    if (version() !== 1) throw new Error("Unknown OSAN database version");
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}

export function openLocalDemo() {
  const dir = join(process.cwd(), ".osan-data");
  mkdirSync(dir, { recursive: true });
  return openStore(join(dir, process.env.OSAN_DEMO_TEST === "1" ? "test.sqlite" : "demo.sqlite"));
}

const digest = (token: string) => createHash("sha256").update(token).digest("hex");
export const sessionSeconds = 12 * 60 * 60;

export function hasSession(db: DatabaseSync, token?: string) {
  return !!token && !!db.prepare("SELECT 1 FROM sessions WHERE digest=? AND expires>?").get(digest(token), Date.now());
}

export function createSession(db: DatabaseSync) {
  const token = randomBytes(32).toString("hex");
  db.prepare("DELETE FROM sessions WHERE expires<=?").run(Date.now());
  db.prepare("INSERT INTO sessions VALUES (?,?)").run(digest(token), Date.now() + sessionSeconds * 1000);
  return token;
}

function tablesFrom(db: DatabaseSync): Tables {
  return Object.fromEntries(
    tableNames.map((table) => [
      table,
      db
        .prepare(`SELECT body FROM ${table} ORDER BY rowid`)
        .all()
        .map((row) => JSON.parse(String(row.body))),
    ]),
  ) as Tables;
}

export function readCut(db: DatabaseSync, date: string) {
  checkDate(date);
  return transaction(
    db,
    () => {
      const tables = tablesFrom(db);
      const rows = snapshot(tables, date);
      const audit = db.prepare("SELECT at,actor,action,entity,origin,reason FROM audit ORDER BY id DESC").all();
      return { tables, rows, audit };
    },
    false,
  );
}

export class InputError extends Error {}
function check(value: unknown, message: string): asserts value {
  if (!value) throw new InputError(message);
}

function checkDate(value: unknown) {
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

// Allocated inside BEGIN IMMEDIATE. Rows are never deleted.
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

type Edit = { db: DatabaseSync; t: Tables; input: Fields; date: string; at: string };
function recordAssessment({ db, t, input, date, at }: Edit) {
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
    update(db, "assessments", previous.assessment_id, {
      ...previous,
      revision_status: "SUPERSEDED",
      superseded_at: at,
    });
  insert(db, "assessments", {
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

function recordSurvey({ db, t, input, date, at }: Edit) {
  const householdId = input.householdId;
  check(
    typeof householdId === "string" && db.prepare("SELECT id FROM households WHERE id=?").get(householdId),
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
    update(db, "household_surveys", previous.household_survey_id, {
      ...previous,
      revision_status: "SUPERSEDED",
      superseded_at: at,
    });
  insert(db, "household_surveys", {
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

function recordLinks({ db, t, input, date, at }: Edit) {
  const site = t.dining_sites.find((e) => e.dining_site_id === input.siteId);
  check(site, "Elegí un comedor ficticio.");
  let householdId = input.householdId;
  if (householdId === "NEW") {
    const count = Number(db.prepare("SELECT COUNT(*) n FROM households").get()?.n);
    householdId = nextId("H", count, 2);
    db.prepare("INSERT INTO households VALUES (?)").run(String(householdId));
  }
  check(
    typeof householdId === "string" && db.prepare("SELECT id FROM households WHERE id=?").get(householdId),
    "Elegí un hogar ficticio o creá uno nuevo.",
  );
  const adding = input.action === "child";
  const id = adding ? nextId("N", t.children.length) : input.childId;
  check(typeof id === "string" && (adding || t.children.some((e) => e.child_id === id)), "Elegí un niño ficticio.");
  if (adding) {
    const birth = checkDate(input.birthDate);
    const age = Number(date.slice(0, 4)) - Number(birth.slice(0, 4)) - Number(date.slice(5) < birth.slice(5));
    check(birth <= date && age < 18, "El nacimiento debe corresponder a un menor de 18 años al ingresar.");
    insert(db, "children", {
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
    if (siteLink) update(db, "child_assignments", siteLink.assignment_id, { ...siteLink, valid_to: date });
    insert(db, "child_assignments", {
      ...link,
      assignment_id: nextId("AS", t.child_assignments.length),
      dining_site_id: site.dining_site_id,
    });
  }
  if (homeChange) {
    if (homeLink) update(db, "child_household_memberships", homeLink.membership_id, { ...homeLink, valid_to: date });
    insert(db, "child_household_memberships", {
      ...link,
      membership_id: nextId("M", t.child_household_memberships.length),
      household_id: householdId,
    });
  }
  return { id, entity: id, action: adding ? "Alta de niño" : "Cambio de vínculo" };
}

function recordEnvironment({ db, t, input, date }: Edit) {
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
  insert(db, "site_environment", {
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

export function saveDemo(db: DatabaseSync, payload: unknown) {
  check(payload && typeof payload === "object" && !Array.isArray(payload), "Formulario inválido.");
  const input = payload as Fields;
  const action = option(input.action, Object.keys(actions) as (keyof typeof actions)[]);
  check(
    Object.keys(input).every((key) => key === "action" || key === "date" || allowedFields[action].includes(key)),
    "El formulario contiene campos no admitidos en la demostración.",
  );
  const date = checkDate(input.date);
  const now = new Date();
  const today = now.toLocaleDateString("sv-SE", { timeZone: "America/Argentina/Cordoba" });
  check(date <= today, "No se pueden registrar observaciones ni vínculos con fecha futura.");
  const correction = input.supersedes !== undefined && input.supersedes !== null;
  check(!correction || action === "assessment" || action === "survey", "No se admite corregir ese tipo de registro.");
  const reason = correction
    ? option(input.reason, ["Error de transcripción", "Revisión de la fuente", "Corrección de unidad"])
    : "Carga ficticia";
  const at = now.toISOString();
  return transaction(db, () => {
    const saved = actions[action]({ db, t: tablesFrom(db), input, date, at });
    db.prepare("INSERT INTO audit(at,actor,action,entity,origin,reason) VALUES (?,?,?,?,?,?)").run(
      at,
      "Operador local DEMO",
      saved.action,
      saved.entity,
      `Formulario · ${saved.id} · ${date}`,
      reason,
    );
    return { id: saved.id };
  });
}
