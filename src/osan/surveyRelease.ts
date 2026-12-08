import type { Cell, Cube, Field, WindowSlice } from "./surveyCube";

// This projection only handles the reviewed Córdoba release. The caller must
// additionally pin the input digest to authenticate the text and IGN geometry.
const sourceId = "kobo-cordoba-20261205";
const areaIds = ["capital", "east", "rest"];
const contexts = new Map([
  [232, "Economía"],
  [209, "Economía"],
  [116, "Hogar"],
  [128, "Hogar"],
  [14, "Territorio"],
  [26, "Territorio"],
  [44, "Ambiente"],
  [58, "Ambiente"],
  [62, "Ambiente"],
  [215, "Políticas"],
  [326, "Políticas"],
]);

function requireValid(test: boolean): asserts test {
  if (!test) throw Error("Cubo incompatible con el mapa agregado.");
}
function label(value: string) {
  requireValid(typeof value === "string" && value.trim().length > 0 && value.length <= 500 && !/[<@]/.test(value));
  return value;
}
function count(n: number) {
  requireValid(Number.isSafeInteger(n) && n >= 0);
  return n;
}
function list<T>(entries: T[]) {
  requireValid(Array.isArray(entries));
  return Array.from(entries);
}
function unique<T>(ids: T[]) {
  requireValid(new Set(ids).size === ids.length);
}

function geometry(input: Cube["geometry"]): Cube["geometry"] {
  requireValid(input.type === "FeatureCollection" && input.features.length === 26);
  const ids = new Set(Array.from({ length: 26 }, (_, i) => String(14007 + i * 7)));
  const features = list(input.features).map((f): Cube["geometry"]["features"][number] => {
    const { id, area } = f.properties;
    const zone = id === "14014" ? "capital" : ["14140", "14182", "14063"].includes(id) ? "east" : "rest";
    requireValid(f.type === "Feature" && ids.delete(id) && zone === area);
    requireValid(f.geometry.type === "Polygon" && list(f.geometry.coordinates).length === 1);
    const ring = list(f.geometry.coordinates[0]).map((p) => {
      const [x, y] = list(p);
      requireValid(p.length === 2 && Number.isFinite(x) && Number.isFinite(y));
      requireValid(x >= -66 && x <= -61 && y >= -36 && y <= -29);
      return [x, y];
    });
    requireValid(ring.length >= 4 && new Set(ring.map((p) => p.join())).size >= 3);
    requireValid(ring[0].join() === ring[ring.length - 1].join());
    return {
      type: "Feature",
      properties: { id, label: label(f.properties.label), area },
      geometry: { type: "Polygon", coordinates: [ring] },
    };
  });
  return { type: "FeatureCollection", features };
}

function publishable(n: number, k: number) {
  return n >= 15 && k >= 5 && n - k >= 5;
}
function cell({ k, n, missing }: Cell, population: number, area: boolean): Cell {
  if (area && k === null) {
    requireValid(n === null && missing === null);
    return { k: null, n: null, missing: null };
  }
  requireValid(n !== null && count(n) <= population && missing === population - n);
  requireValid(k === null || publishable(n, count(k)));
  return { k, n, missing };
}

function columns(m: Field, windowId: string) {
  const p = m.sourceId;
  if (m.kind === "signal") {
    const annual = p === 0 ? [317, 319] : [p + 1];
    return windowId === "annual" ? annual : annual.flatMap((i) => [i, i + 1]);
  }
  if (p === 215) return [216, 217, 218, 219, 220, 221, 222, 223, 224];
  if (p === 116) return [117, 118, 119, 120, 121, 122];
  return [p + 1];
}

function variable(m: Field, zones: Cube["areas"], population: number): Field {
  const p = count(m.sourceId);
  const kind = m.kind;
  requireValid(m.id === kind + "-" + p && m.unit === "%" && m.source === sourceId);
  requireValid(["adverse", "neutral"].includes(m.direction));
  let periods: string[];
  if (kind === "signal") {
    requireValid((p === 0 || (p >= 310 && p <= 324 && p % 2 === 0)) && m.dimension === "Inseguridad alimentaria");
    periods = p === 322 ? ["annual"] : ["annual", "recent"];
  } else if (kind === "food") {
    requireValid(p >= 282 && p <= 309 && m.dimension === "Consumo");
    periods = ["day", "week"];
  } else {
    requireValid(kind === "context" && contexts.has(p) && contexts.get(p) === m.dimension);
    periods = ["current"];
  }
  const windows = list(m.windows).map((w): WindowSlice => {
    requireValid(periods.includes(w.id));
    const sourceColumns = columns(m, w.id);
    requireValid(
      list(w.sourceColumns).length === sourceColumns.length &&
        sourceColumns.every((v, i) => w.sourceColumns[i] === v),
    );
    const total = cell(w.total, population, false);
    const areas: Record<string, Cell> = {};
    let n = 0,
      k = 0,
      missing = 0;
    for (const z of zones) {
      const c = cell(w.areas[z.id], z.total, true);
      areas[z.id] = c;
      n += c.n ?? 0;
      k += c.k ?? 0;
      missing += c.missing ?? 0;
    }
    if (n) {
      requireValid(total.k !== null && missing <= total.missing!);
      requireValid((n === total.n && k === total.k) || publishable(total.n! - n, total.k - k));
    }
    return { id: w.id, label: label(w.label), rule: label(w.rule), sourceColumns, total, areas };
  });
  unique(windows.map((w) => w.id));
  requireValid(windows.length === periods.length);
  return {
    source: sourceId,
    id: m.id,
    kind,
    sourceId: p,
    label: label(m.label),
    dimension: m.dimension,
    question: label(m.question),
    rule: label(m.rule),
    direction: m.direction,
    unit: "%",
    windows,
  };
}

function comparison(pair: Cube["pairs"][number], metrics: Field[]) {
  const { x, y, period } = pair;
  requireValid(contexts.has(x) || [8, 290, 292].includes(x));
  const w = metrics.find((m) => m.kind === "signal" && m.sourceId === y)?.windows.find((w) => w.id === period);
  requireValid(!!w && w.total.k !== null && pair.groups.length === 2);
  const groups = list(pair.groups).map(({ n, k, missing }) => {
    requireValid(n !== null && k !== null && publishable(count(n), count(k)) && missing == null);
    return { n, k, missing: null };
  });
  const rest = w.total.n! - groups[0].n - groups[1].n;
  const positive = w.total.k - groups[0].k - groups[1].k;
  requireValid([positive, rest - positive].every((v) => v === 0 || v >= 5));
  if (x === 8) requireValid((w.areas.east.k === null) === (w.areas.rest.k === null));
  return { x, y, period, groups };
}

export function projectRelease(cube: Cube): Cube {
  const s = cube.source;
  requireValid(s.id === sourceId && s.schemaVersion === 1);
  const source = {
    id: sourceId,
    label: label(s.label),
    unit: label(s.unit),
    design: label(s.design),
    geography: label(s.geography),
    privacy: label(s.privacy),
    measurement: label(s.measurement),
    schemaVersion: 1,
  };
  requireValid(list(cube.study).length === 1);
  const { n, total, consent, adult } = cube.study[0];
  requireValid(count(n) <= count(adult) && adult <= count(consent) && consent <= count(total));
  const areas = list(cube.areas).map((a) => {
    requireValid(areaIds.includes(a.id) && count(a.total) >= 15);
    return { id: a.id, label: label(a.label), total: a.total };
  });
  unique(areas.map((a) => a.id));
  const unmatched = n - areas.reduce((sum, a) => sum + a.total, 0);
  requireValid(areas.length === areaIds.length && (unmatched === 0 || unmatched >= 15));
  const metrics = list(cube.metrics).map((m) => variable(m, areas, n));
  unique(metrics.map((m) => m.id));
  requireValid(metrics.length > 0);
  const pairs = list(cube.pairs).map((p) => comparison(p, metrics));
  unique(pairs.map((p) => [p.x, p.y, p.period].join("/")));
  const used = new Set(pairs.map((p) => p.x));
  const selected = list(cube.contexts)
    .filter((c) => used.has(c.id))
    .map((c) => {
      const groups = list(c.groups).map(label);
      requireValid(groups.length === 2 && groups[0] !== groups[1]);
      return { id: c.id, label: label(c.label), groups, question: label(c.question) };
    });
  unique(selected.map((c) => c.id));
  requireValid(used.size === selected.length);
  return {
    source,
    study: [{ n, total, consent, adult }],
    geometry: geometry(cube.geometry),
    areas,
    metrics,
    pairs,
    contexts: selected,
  };
}
