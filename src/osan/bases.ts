import { createCipheriv, createDecipheriv, randomBytes, randomInt } from "node:crypto";
import { LOG } from "./audit";
import { InputError } from "./commands";
import type { Member } from "./permissions";

// Private study files. The uploaded file is never stored: identifiers and
// free text are dropped, rows are shuffled and every home is displaced before saving.
// Tables live in Postgres (supabase/osan.sql) and are read only by the server, which
// encrypts variables and points before writing them.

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

// pg's Pool in the app, PGlite in tests.
export type Db = { query(text: string, params?: unknown[]): Promise<{ rows: Record<string, unknown>[] }> };
// OSAN_DATA_KEY holds "version:base64" entries separated by commas, each a 32-byte key.
// The first one writes and all of them read, so a key can be rotated.
function keys() {
  const all = (process.env.OSAN_DATA_KEY ?? "").split(",").map((entry) => {
    const [id, key] = entry.trim().split(":");
    return { id, key: Buffer.from(key ?? "", "base64") };
  });
  if (all.some((k) => !k.id || k.key.length !== 32)) throw Error("OSAN_DATA_KEY falta o no es válida.");
  return all;
}

// AES-256-GCM with a fresh IV per value. `bind` ties the text to its place, so a
// ciphertext moved to another row does not open. Stored as base64 of IV, tag and text.
function seal(value: unknown, bind: string) {
  const { id, key } = keys()[0];
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv).setAAD(Buffer.from(bind));
  const text = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return { key: id, data: Buffer.concat([iv, cipher.getAuthTag(), text]).toString("base64") };
}

function unseal(id: unknown, data: unknown, bind: string) {
  const key = keys().find((k) => k.id === id)?.key;
  if (!key) throw Error(`OSAN_DATA_KEY no incluye la versión ${id}.`);
  const raw = Buffer.from(String(data), "base64");
  const decipher = createDecipheriv("aes-256-gcm", key, raw.subarray(0, 12))
    .setAAD(Buffer.from(bind))
    .setAuthTag(raw.subarray(12, 28));
  return JSON.parse(Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8"));
}

// One statement, so the base, its points and the log row are saved together or not at all.
export async function ingest(db: Db, who: Member, name: string, text: string) {
  const { total, variables, points } = prepare(text);
  const label = name.replace(/\.csv$/i, "").replace(/[^\p{L}\p{N} _.-]/gu, " ").trim().slice(0, 80) || "Base";
  const sealed = seal(variables, "variables");
  const { rows } = await db.query(
    `WITH b AS (
       INSERT INTO osan_bases(name, total, key, variables) VALUES ($1::text, $2, $3, $4) RETURNING id
     ), p AS (
       INSERT INTO osan_points(base, n, key, data)
       SELECT b.id, t.n, t.key, t.data FROM b, jsonb_to_recordset($5::jsonb) AS t(n int, key text, data text)
     )
     ${LOG} SELECT $6::uuid, $7::text, 'subir', b.id, $1::text FROM b RETURNING base AS id`,
    [
      label,
      total,
      sealed.key,
      sealed.data,
      JSON.stringify(points.map((p, n) => ({ n, ...seal({ lat: p.at[0], lng: p.at[1], vals: p.values }, String(n)) }))),
      who.id,
      who.email,
    ],
  );
  return { id: rows[0].id as number, name: label, total, located: points.length, variables: variables.length };
}

export async function listBases(db: Db) {
  const { rows } = await db.query(
    "SELECT id, name, at, total, key, variables, published, (SELECT count(*)::int FROM osan_points WHERE base = b.id) AS located FROM osan_bases b ORDER BY id",
  );
  return rows.map(({ key, variables, ...b }) => ({
    ...(b as { id: number; name: string; at: Date; total: number; located: number; published: number[] }),
    variables: unseal(key, variables, "variables") as Variable[],
  }));
}

const whole = (x: unknown) => {
  const n = Number(x);
  if (x === null || x === "" || !Number.isInteger(n) || n < 0 || n > 2 ** 31 - 1) throw new InputError("Consulta inválida.");
  return n;
};
type Point = { lat: number; lng: number; vals: Value[] };

// One variable per request. No query returns the whole table. Each consultation is logged
// by position only: the log never holds labels or values.
export async function layer(db: Db, who: Member, base: unknown, variable: unknown) {
  const v = whole(variable);
  const { rows } = await db.query(
    `WITH l AS (${LOG} VALUES ($2::uuid, $3::text, 'variable', $1::int, $4))
     SELECT n, key, data FROM osan_points WHERE base = $1::int ORDER BY n`,
    [whole(base), who.id, who.email, "variable " + v],
  );
  return rows.map(({ n, key, data }) => {
    const { lat, lng, vals } = unseal(key, data, String(n)) as Point;
    return { n: n as number, lat, lng, value: vals[v] ?? null };
  });
}

export async function detail(db: Db, who: Member, base: unknown, n: unknown) {
  const at = whole(n);
  const { rows } = await db.query(
    `WITH l AS (${LOG} VALUES ($3::uuid, $4::text, 'ficha', $1::int, $5))
     SELECT b.key AS base_key, b.variables, p.key, p.data
     FROM osan_points p JOIN osan_bases b ON b.id = p.base WHERE p.base = $1::int AND p.n = $2::int`,
    [whole(base), at, who.id, who.email, "registro " + at],
  );
  if (!rows[0]) throw new InputError("Registro inexistente.");
  const { vals } = unseal(rows[0].key, rows[0].data, String(at)) as Point;
  return (unseal(rows[0].base_key, rows[0].variables, "variables") as Variable[])
    .map((v) => ({ label: v.label, dimension: v.dimension, value: vals[v.id] }))
    .filter((v) => v.value !== null);
}

export async function removeBase(db: Db, who: Member, base: unknown) {
  await db.query(
    `WITH d AS (DELETE FROM osan_bases WHERE id = $1::int RETURNING id, name)
     ${LOG} SELECT $2::uuid, $3::text, 'quitar', id, name FROM d`,
    [whole(base), who.id, who.email],
  );
}

// The admin's explicit choice of what the open view shows, as the full list of variable
// ids. An empty list takes the base out of the open view.
export async function publish(db: Db, who: Member, base: unknown, ids: unknown) {
  const id = whole(base);
  if (!Array.isArray(ids)) throw new InputError("Consulta inválida.");
  const chosen = [...new Set(ids.map(whole))].sort((x, y) => x - y);
  const found = (await listBases(db)).find((b) => b.id === id);
  if (!found || chosen.some((v) => !found.variables.some((known) => known.id === v)))
    throw new InputError("Base o variable inexistente.");
  await db.query(
    `WITH u AS (UPDATE osan_bases SET published = $2::int[] WHERE id = $1::int RETURNING id)
     ${LOG} SELECT $3::uuid, $4::text, 'publicar', id, $5::text FROM u`,
    [id, chosen, who.id, who.email, chosen.length + " variables"],
  );
  return { id, published: chosen };
}

// Whether the Observatorio shows the simulated Atlas. On until an admin turns it off; then the
// open pages show only the published bases.
export async function publicAtlas(db: Db) {
  return ((await db.query("SELECT value FROM osan_settings WHERE name = 'atlas'")).rows[0]?.value ?? true) as boolean;
}
export async function showAtlas(db: Db, who: Member, on: unknown) {
  if (on !== "1" && on !== "0") throw new InputError("Consulta inválida.");
  await db.query(
    `WITH s AS (INSERT INTO osan_settings(name, value) VALUES ('atlas', $1::boolean)
       ON CONFLICT (name) DO UPDATE SET value = EXCLUDED.value)
     ${LOG} VALUES ($2::uuid, $3::text, 'vista', NULL, $4::text)`,
    [on === "1", who.id, who.email, on === "1" ? "con datos simulados" : "sin datos simulados"],
  );
  return { atlas: on === "1" };
}

// Open view, no session. Nothing leaves without being in `published`: the catalog lists only
// published variables, and the layer and the record check the list again in their own query.
export async function publicBases(db: Db) {
  return (await listBases(db)).flatMap(({ id, name, total, located, variables, published }) =>
    published.length ? [{ id, name, total, located, variables: variables.filter((v) => published.includes(v.id)) }] : [],
  );
}
export async function publicLayer(db: Db, base: number, variable: number) {
  const v = whole(variable);
  const { rows } = await db.query(
    `SELECT p.n, p.key, p.data FROM osan_points p JOIN osan_bases b ON b.id = p.base
     WHERE p.base = $1::int AND $2::int = ANY(b.published) ORDER BY p.n`,
    [whole(base), v],
  );
  return rows.map(({ n, key, data }) => {
    const { lat, lng, vals } = unseal(key, data, String(n)) as Point;
    return { n: n as number, lat, lng, value: vals[v] ?? null };
  });
}
export async function publicDetail(db: Db, base: number, n: number) {
  const at = whole(n);
  const { rows } = await db.query(
    `SELECT b.key AS base_key, b.variables, b.published, p.key, p.data
     FROM osan_points p JOIN osan_bases b ON b.id = p.base WHERE p.base = $1::int AND p.n = $2::int`,
    [whole(base), at],
  );
  if (!rows[0]) throw new InputError("Registro inexistente.");
  const { vals } = unseal(rows[0].key, rows[0].data, String(at)) as Point;
  return (unseal(rows[0].base_key, rows[0].variables, "variables") as Variable[])
    .filter((v) => (rows[0].published as number[]).includes(v.id))
    .map((v) => ({ label: v.label, dimension: v.dimension, value: vals[v.id] }))
    .filter((v) => v.value !== null);
}
