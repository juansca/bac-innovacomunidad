// Trial import check. Pure functions, no React: read this file as the specification of how
// spreadsheet rows are compared with the register. Two organizations are never merged just
// because their names look alike; the case is flagged and a person at the Bank decides.
import type { Organization } from "@/domain/types";

/** Header strings of the Bank's spreadsheet, kept as they are. */
export const SHEET_COLUMNS = ["Nombre", "Tipo", "Referente", "Teléfono", "Dirección", "Barrio", "Estado", "Lat", "Long"] as const;
export type SheetColumn = (typeof SHEET_COLUMNS)[number];

export interface SheetRow {
  /** Tab of the spreadsheet the row came from. */
  source: string;
  rowNumber: number;
  cells: Record<SheetColumn, string>;
}

export type Classification = "matched" | "doubtfulDuplicate" | "duplicateInSample" | "newRecord";
export type MissingField = "phone" | "address" | "contact" | "type";
export type LocationIssue = "sin barrio" | "sin coordenadas" | "fuera del área esperada";
export type ImportStatus = "active" | "waiting" | "inactive" | "unknown";

export interface CheckedRow {
  source: string;
  rowNumber: number;
  /** Name exactly as written in the sheet (trimmed). */
  name: string;
  neighborhood: string;
  classification: Classification;
  /** Existing organization ("ORG-007") or earlier sample row ("Comedores 2024, fila 3") this row matches or resembles. */
  candidate?: { id: string; name: string };
  /** Explanation in Spanish, for the Bank to read. */
  reason: string;
  missingFields: MissingField[];
  locationIssues: LocationIssue[];
  status: { value: ImportStatus; original: string };
}

export interface ImportReport {
  rows: CheckedRow[];
  counts: Record<Classification, number>;
}

/** Córdoba city bounding box. */
const CORDOBA = { minLat: -31.55, maxLat: -31.25, minLng: -64.35, maxLng: -64.05 };
const SIMILARITY_THRESHOLD = 0.8;

/** For comparison only: trim, collapse spaces, lowercase, no accents, no punctuation, no parentheses content. */
export function normalizeName(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Digits only, last 10: "+54 9 351 555-1007", "0351 555 1007" and "351 555-1007" are the same number. */
// shortcut: the "0351 15 555-1007" mobile format is not recognised; handle it if the real sheet uses it.
export function normalizePhone(s: string): string {
  return s.replace(/\D/g, "").slice(-10);
}

export function normalizeStatus(s: string): ImportStatus {
  const t = normalizeName(s);
  if (/cerr|inactiv|baja/.test(t)) return "inactive";
  if (/espera|pendiente/.test(t)) return "waiting";
  if (/activ|vigente/.test(t)) return "active";
  return "unknown";
}

function bigrams(s: string): Map<string, number> {
  const out = new Map<string, number>();
  for (let i = 0; i < s.length - 1; i++) out.set(s.slice(i, i + 2), (out.get(s.slice(i, i + 2)) ?? 0) + 1);
  return out;
}

/** Dice coefficient over character bigrams, 0..1. */
export function similarity(a: string, b: string): number {
  if (a.length < 2 || b.length < 2) return a === b ? 1 : 0;
  const gb = bigrams(b);
  let shared = 0;
  for (const [g, n] of bigrams(a)) shared += Math.min(n, gb.get(g) ?? 0);
  return (2 * shared) / (a.length + b.length - 2);
}

/** What a row and an existing organization are reduced to for comparison. */
interface Known {
  id: string;
  label: string;
  name: string;
  neighborhood: string;
  phones: string[];
}

function fromOrganization(o: Organization): Known {
  return { id: o.id, label: o.name, name: normalizeName(o.name), neighborhood: normalizeName(o.neighborhood), phones: o.contacts.map((c) => normalizePhone(c.phone)).filter(Boolean) };
}

function fromRow(r: SheetRow): Known {
  const phone = normalizePhone(r.cells.Teléfono);
  return { id: `${r.source}, fila ${r.rowNumber}`, label: r.cells.Nombre.trim(), name: normalizeName(r.cells.Nombre), neighborhood: normalizeName(r.cells.Barrio), phones: phone ? [phone] : [] };
}

/** Confident match: same name in the same neighborhood, or the same phone number. */
function sameOrganization(a: Known, b: Known): "nombre y barrio" | "teléfono" | null {
  if (a.name && a.name === b.name && a.neighborhood && a.neighborhood === b.neighborhood) return "nombre y barrio";
  if (a.phones.some((p) => b.phones.includes(p))) return "teléfono";
  return null;
}

/** Names alike (one contains the other, or Dice >= 0.8) without a confident match. */
// shortcut: a one-word name such as "comedor" would look like every comedor; add a minimum length if the real sheet has such rows.
function looksAlike(a: Known, b: Known): boolean {
  return a.name.length > 0 && b.name.length > 0 && (a.name.includes(b.name) || b.name.includes(a.name) || similarity(a.name, b.name) >= SIMILARITY_THRESHOLD);
}

function whyNotMerged(row: Known, cand: Known): string {
  const differences: string[] = [];
  if (row.name !== cand.name) differences.push("el nombre no es idéntico");
  if (!row.neighborhood) differences.push("falta el barrio");
  else if (row.neighborhood !== cand.neighborhood) differences.push("el barrio es distinto");
  if (row.phones.length && cand.phones.length) differences.push("el teléfono es distinto");
  const list = differences.length > 1 ? `${differences.slice(0, -1).join(", ")} y ${differences.at(-1)}` : differences[0];
  return `Se parece a ${cand.label} (${cand.id}) pero ${list}: no se unen`;
}

function classify(row: Known, register: Known[], earlier: Known[]): Pick<CheckedRow, "classification" | "candidate" | "reason"> {
  for (const o of register) {
    const by = sameOrganization(row, o);
    if (by) return { classification: "matched", candidate: { id: o.id, name: o.label }, reason: `Coincide con ${o.label} (${o.id}) por ${by}` };
  }
  for (const r of earlier) {
    const by = sameOrganization(row, r);
    if (by) return { classification: "duplicateInSample", candidate: { id: r.id, name: r.label }, reason: `Misma organización que ${r.label} (${r.id}) por ${by}: una sola alta` };
  }
  const alike = [...register, ...earlier].find((k) => looksAlike(row, k));
  if (alike) return { classification: "doubtfulDuplicate", candidate: { id: alike.id, name: alike.label }, reason: whyNotMerged(row, alike) };
  return { classification: "newRecord", reason: "Sin coincidencias en el padrón ni en la planilla" };
}

const REQUIRED: [MissingField, SheetColumn][] = [
  ["phone", "Teléfono"],
  ["address", "Dirección"],
  ["contact", "Referente"],
  ["type", "Tipo"],
];

function parseCoordinate(s: string): number | null {
  const n = Number(s.trim().replace(",", ".")); // Argentine sheets often use comma decimals
  return s.trim() === "" || Number.isNaN(n) ? null : n;
}

function locationIssues(cells: SheetRow["cells"]): LocationIssue[] {
  const issues: LocationIssue[] = [];
  if (!cells.Barrio.trim()) issues.push("sin barrio");
  const lat = parseCoordinate(cells.Lat);
  const lng = parseCoordinate(cells.Long);
  if (lat === null || lng === null) issues.push("sin coordenadas");
  else if (lat < CORDOBA.minLat || lat > CORDOBA.maxLat || lng < CORDOBA.minLng || lng > CORDOBA.maxLng) issues.push("fuera del área esperada");
  return issues;
}

export function checkImport(rows: SheetRow[], existing: Organization[]): ImportReport {
  const register = existing.map(fromOrganization);
  const earlier: Known[] = [];
  const checked = rows.map((r) => {
    const known = fromRow(r);
    const result = classify(known, register, earlier);
    earlier.push(known);
    return {
      source: r.source,
      rowNumber: r.rowNumber,
      name: known.label,
      neighborhood: r.cells.Barrio.trim(),
      ...result,
      missingFields: REQUIRED.filter(([, column]) => !r.cells[column].trim()).map(([field]) => field),
      locationIssues: locationIssues(r.cells),
      status: { value: normalizeStatus(r.cells.Estado), original: r.cells.Estado.trim() },
    };
  });
  const counts: ImportReport["counts"] = { matched: 0, doubtfulDuplicate: 0, duplicateInSample: 0, newRecord: 0 };
  for (const c of checked) counts[c.classification]++;
  return { rows: checked, counts };
}
