import { randomInt } from "node:crypto";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { InputError } from "./commands";

// Private study files, local only. The uploaded file is never stored: identifiers and
// free text are dropped, rows are shuffled and every home is displaced before saving.

export type Variable = { id: number; label: string; dimension: string; kind: "number" | "category" };
type Value = string | number | null;

export const dimensions: [string, RegExp][] = [
  ["Teledetección", /ndvi|ndwi|\bevi\b|\blst\b|satel|sentinel|landsat|modis|precipit/],
  ["Inseguridad alimentaria", /ultimos 12 meses, .hubo alguna vez|ultimas 4 semanas|canasta/],
  ["Ambiente", /ambient|inundaci|sequia|olas? de calor|espacios? verde|agua superficial|residuo|entorno|plaza|parque|bosque|jardin|bulevar|zona de juegos/],
  ["Políticas", /programa|politica|asistencia|ayuda|tarjeta|bolson|ticket|planes|prioridad/],
  ["Salud", /salud|\bimc|peso|talla|diagnost|sangre|globulos|hemoglob|hematocr|corpuscular|eritrocit|leucocit|neutrof|linfocit|monocit|eosinof|basof|plaqueta|ferritina|glucemia|colesterol|triglicer|parto|embaraz|prenatal|nacid|nacio|lactancia|pecho|vacun|bebe|cobertura|prepaga/],
  ["Entorno digital", /redes sociales|aplicaci|plataforma|rs_apps|publicidad|contenido/],
  ["Consumo", /consum|gapa|aliment|comida|porcion|leche|liquido|compra/],
  ["Hogar y economía", /socioeconom|hogar|vivienda|ingreso|trabaj|emple|educa|nivel|primario|secundario|terciario|universitario|posgrado|bano|letrina|agua|electricidad|cocinar|heladera|internet|celular|computadora|ambientes|piso|techo|pared|calle|transporte|edad|sexo|jubila|personas|ninos|adolescentes/],
];
const identifying =
  /correo|e-?mail|direccion|nacimiento|nombre|apellido|\bdni\b|telefono|^_|^start$|^end$|^meta\/|uuid|marca temporal|codigo o id|laboratorio|foto|gps|consentimiento|estudio es dirigido/;
const plain = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const number = (s: string) => (s.trim() ? Number(s.trim().replace(",", ".")) : NaN);

export function parseCsv(input: string) {
  const text = input.replace(/^﻿/, "");
  const head = text.split("\n", 1)[0];
  const sep = head.split(";").length > head.split(",").length ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [],
    cell = "",
    quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') cell += text[i++];
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === sep) {
      row.push(cell);
      cell = "";
    } else if (c === "\n") {
      rows.push([...row, cell]);
      row = [];
      cell = "";
    } else if (c !== "\r") cell += c;
  }
  if (cell || row.length) rows.push([...row, cell]);
  return rows;
}

// 200 to 300 m in a random direction. Only the displaced position is kept.
function displace(lat: number, lng: number) {
  const d = 200 + randomInt(101),
    a = (randomInt(360) * Math.PI) / 180;
  const round = (x: number) => Math.round(x * 1e5) / 1e5;
  return [
    round(lat + (d * Math.cos(a)) / 111320),
    round(lng + (d * Math.sin(a)) / (111320 * Math.cos((lat * Math.PI) / 180))),
  ];
}

export function prepare(text: string) {
  const [header, ...rows] = parseCsv(text);
  if (!header || header.length > 2000 || rows.length > 20000) throw new InputError("Archivo demasiado grande o vacío.");
  const names = header.map(plain);
  const lats = names.flatMap((h, i) => (/^lat|_latitude$/.test(h) ? [i] : []));
  const lngs = names.flatMap((h, i) => (/^lon|^lng|_longitude$/.test(h) ? [i] : []));
  if (!lats.length || lats.length !== lngs.length)
    throw new InputError("No se encontraron columnas de latitud y longitud.");
  const located = rows.flatMap((r) => {
    for (let p = 0; p < lats.length; p++) {
      const lat = number(r[lats[p]] ?? ""),
        lng = number(r[lngs[p]] ?? "");
      if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat || lng)) return [{ r, at: displace(lat, lng) }];
    }
    return [];
  });
  if (!located.length) throw new InputError("Ninguna fila tiene una ubicación válida.");
  for (let i = located.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [located[i], located[j]] = [located[j], located[i]];
  }
  const variables: Variable[] = [];
  const columns: Value[][] = [];
  // Option columns carry bare labels. They inherit the dimension of the question before them.
  let dimension = "Otros";
  header.forEach((label, i) => {
    if (identifying.test(names[i]) || lats.includes(i) || lngs.includes(i)) return;
    dimension = dimensions.find(([, test]) => test.test(names[i]))?.[0] ?? dimension;
    const raw = located.map(({ r }) => (r[i] ?? "").trim());
    const filled = raw.filter(Boolean);
    const distinct = new Set(filled).size;
    if (distinct < 2) return;
    const numeric = filled.every((v) => Number.isFinite(number(v)));
    // Free text can name people or places. Keep only numbers and short closed lists.
    if (!numeric && (distinct > 25 || distinct * 2 > filled.length)) return;
    const kind = numeric && distinct > 6 ? "number" : "category";
    variables.push({
      id: variables.length,
      label: label.replace(/\s+/g, " ").trim().slice(0, 200),
      dimension,
      kind,
    });
    columns.push(raw.map((v) => (!v ? null : kind === "number" ? number(v) : v)));
  });
  if (!variables.length) throw new InputError("El archivo no tiene variables utilizables.");
  return {
    total: rows.length,
    variables,
    points: located.map(({ at }, n) => ({ at, values: columns.map((c) => c[n]) })),
  };
}

export function openBases(path?: string) {
  if (!path) {
    const dir = join(process.cwd(), ".osan-data");
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    path = join(dir, "bases.sqlite");
  }
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS bases (
      id INTEGER PRIMARY KEY, name TEXT NOT NULL, at TEXT NOT NULL, total INTEGER NOT NULL, variables TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS points (
      base INTEGER NOT NULL REFERENCES bases(id) ON DELETE CASCADE, n INTEGER NOT NULL,
      lat REAL NOT NULL, lng REAL NOT NULL, vals TEXT NOT NULL, PRIMARY KEY (base, n)
    ) STRICT;
  `);
  return db;
}

export function ingest(db: DatabaseSync, name: string, text: string) {
  const { total, variables, points } = prepare(text);
  const label = name.replace(/\.csv$/i, "").replace(/[^\p{L}\p{N} _.-]/gu, " ").trim().slice(0, 80) || "Base";
  db.exec("BEGIN");
  try {
    const { lastInsertRowid: id } = db
      .prepare("INSERT INTO bases(name, at, total, variables) VALUES (?,?,?,?)")
      .run(label, new Date().toISOString(), total, JSON.stringify(variables));
    const add = db.prepare("INSERT INTO points(base, n, lat, lng, vals) VALUES (?,?,?,?,?)");
    points.forEach((p, n) => add.run(id, n, p.at[0], p.at[1], JSON.stringify(p.values)));
    db.exec("COMMIT");
    return { id: Number(id), name: label, total, located: points.length, variables: variables.length };
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function listBases(db: DatabaseSync) {
  return db
    .prepare(
      "SELECT id, name, at, total, variables, (SELECT count(*) FROM points WHERE base = bases.id) AS located FROM bases ORDER BY id",
    )
    .all()
    .map((b) => ({
      ...(b as { id: number; name: string; at: string; total: number; located: number }),
      variables: JSON.parse(b.variables as string) as Variable[],
    }));
}

const whole = (x: unknown) => {
  const n = Number(x);
  if (!Number.isInteger(n) || n < 0) throw new InputError("Consulta inválida.");
  return n;
};

// One variable per request. No query returns the whole table.
export function layer(db: DatabaseSync, base: unknown, variable: unknown) {
  return db
    .prepare("SELECT n, lat, lng, vals ->> ? AS value FROM points WHERE base = ? ORDER BY n")
    .all(`$[${whole(variable)}]`, whole(base));
}

export function detail(db: DatabaseSync, base: unknown, n: unknown) {
  const id = whole(base);
  const meta = db.prepare("SELECT variables FROM bases WHERE id = ?").get(id);
  const point = db.prepare("SELECT vals FROM points WHERE base = ? AND n = ?").get(id, whole(n));
  if (!meta || !point) throw new InputError("Registro inexistente.");
  const values = JSON.parse(point.vals as string) as Value[];
  return (JSON.parse(meta.variables as string) as Variable[])
    .map((v) => ({ label: v.label, dimension: v.dimension, value: values[v.id] }))
    .filter((v) => v.value !== null);
}

export function removeBase(db: DatabaseSync, base: unknown) {
  db.prepare("DELETE FROM bases WHERE id = ?").run(whole(base));
}
