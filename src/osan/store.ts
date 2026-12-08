import { createHash, randomBytes } from "node:crypto";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { snapshot, type Tables } from "./model";
import { checkDate, planEdit } from "./commands";
export { InputError } from "./commands";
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

export function saveDemo(db: DatabaseSync, payload: unknown) {
  return transaction(db, () => {
    const households = db.prepare("SELECT id FROM households").all().map((r) => String(r.id));
    const { changes, newHousehold, audit, id } = planEdit(tablesFrom(db), households, payload, new Date());
    if (newHousehold) db.prepare("INSERT INTO households VALUES (?)").run(newHousehold);
    for (const { table, previous, row } of changes) {
      if (previous) update(db, table, String((previous as Fields)[schema[table][0]]), row);
      else insert(db, table, row);
    }
    db.prepare("INSERT INTO audit(at,actor,action,entity,origin,reason) VALUES (?,?,?,?,?,?)").run(
      audit.at, "Operador local DEMO", audit.action, audit.entity, audit.origin, audit.reason,
    );
    return { id };
  });
}
