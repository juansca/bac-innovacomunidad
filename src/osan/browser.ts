import { checkDate, planEdit } from "./commands";
import { snapshot, type Tables } from "./model";
import seed from "./seed.json";

// Store a bounded log of validated commands, never arbitrary tables or
// server records. Replay goes through the same rules as local SQLite edits.
const key = "osan-bac:demo:v2:edits-v1";
const limit = 60;
const maxLength = 32_768;
const invalid = "La sesión de prueba no es válida. Restaurá la muestra antes de guardar.";
const blocked = "El navegador no permite guardar en esta pestaña. Podés consultar la muestra original.";

type Change = ReturnType<typeof planEdit>;
type Entry = Pick<Change, "input"> & { at: string };
type State = {
  tables: Tables;
  households: string[];
  audit: (Change["audit"] & { actor: string })[];
  entries: Entry[];
};

function initial(): State {
  return {
    tables: structuredClone(seed.tables) as Tables,
    households: [...seed.household_registry_ids],
    audit: [],
    entries: [],
  };
}

function stage(state: State, payload: unknown, now: Date) {
  const { changes, newHousehold, audit, input, id } = planEdit(state.tables, state.households, payload, now);
  if (newHousehold) state.households.push(newHousehold);
  for (const { table, row, previous } of changes) {
    const list: Tables[keyof Tables][number][] = state.tables[table];
    if (previous) list[list.indexOf(previous)] = row;
    else list.push(row);
  }
  state.entries.push({ at: audit.at, input });
  state.audit.unshift({ ...audit, actor: "Operador de la demo web" });
  return id;
}

function load(): State {
  let raw: string | null;
  try {
    raw = window.sessionStorage.getItem(key);
  } catch {
    throw new Error(blocked);
  }
  const state = initial();
  if (raw === null) return state;
  if (raw.length > maxLength) throw new Error(invalid);
  try {
    const entries: unknown = JSON.parse(raw);
    if (!Array.isArray(entries) || entries.length > limit) throw new Error(invalid);
    for (const entry of entries) {
      if (typeof entry?.at !== "string") throw new Error(invalid);
      const now = new Date(entry.at);
      if (now.toISOString() !== entry.at) throw new Error(invalid);
      stage(state, entry.input, now);
    }
  } catch {
    throw new Error(invalid);
  }
  return state;
}

export function readDemo(date: string) {
  checkDate(date);
  let state: State;
  try {
    state = load();
  } catch {
    // Browsers may disable storage. Never partially replay a corrupt log.
    state = initial();
  }
  const { tables, audit } = state;
  return { tables, rows: snapshot(tables, date), audit };
}

export function saveBrowser(payload: unknown) {
  const state = load();
  if (state.entries.length >= limit)
    throw new Error(`Esta pestaña llegó al límite de ${limit} cambios. Restaurá la muestra para empezar otra prueba.`);
  const id = stage(state, payload, new Date());
  const encoded = JSON.stringify(state.entries);
  if (encoded.length > maxLength) throw new Error("La sesión es demasiado grande. Restaurá la muestra.");
  try {
    window.sessionStorage.setItem(key, encoded);
  } catch {
    throw new Error("No se pudo guardar en esta pestaña. El registro no se agregó.");
  }
  return { id };
}

export function resetBrowser(): void {
  try {
    window.sessionStorage.removeItem(key);
  } catch {
    throw new Error("No se pudo restaurar la muestra. Revisá el almacenamiento de esta pestaña.");
  }
}
