import {
  atlasAges,
  atlasMetrics,
  atlasWaves,
  type AtlasFilters,
  type AtlasRow,
  type AtlasState,
  type AtlasSummary,
  type Measure,
} from "./atlasSchema";
import { generateGroup, syntheticLocations, type HouseholdResponse, type SyntheticGroup } from "./atlasFixture";
import { generateVisit, visitFields, weightAgeEligible, type SyntheticVisit } from "./atlasMeasurements";

export * from "./atlasSchema";
export { atlasLocalities, atlasScenarioVersion } from "./atlasFixture";

function blank(): AtlasSummary {
  const metrics: Record<string, Measure> = {};
  for (const { id } of atlasMetrics) metrics[id] = { n: 0, total: 0, sum: 0, value: null };
  return { children: 0, households: 0, assessed: 0, states: { reference: 0, low: 0, high: 0 }, metrics };
}

function count(metric: Measure, value: boolean | number | null) {
  metric.total++;
  if (value !== null) {
    metric.n++;
    metric.sum += Number(value);
  }
}

function finish(summary: AtlasSummary) {
  for (const { id, unit } of atlasMetrics) {
    const measure = summary.metrics[id];
    measure.value = measure.n ? ((unit === "%" ? 100 : 1) * measure.sum) / measure.n : null;
  }
  return summary;
}

function ageYears(months: number, wave: number) {
  return Math.floor((months + 3 * wave) / 12);
}

function ageBand(years: number) {
  return atlasAges[years < 6 ? 0 : years < 12 ? 1 : 2];
}

function aggregate(group: SyntheticGroup, wave: number, age: string): AtlasRow {
  const row = blank();
  const { metrics } = row;
  for (const household of group.households) {
    let included = false;
    for (const child of household.members) {
      if (age && ageBand(ageYears(child.initialMonths, wave)) !== age) continue;
      included = true;
      row.children++;
      const state = child.states[wave];
      if (state !== null) {
        row.assessed++;
        row.states[state]++;
      }
      count(metrics.coverage, state !== null);
      count(metrics.outside, state === null ? null : state !== "reference");
      count(metrics.low, state === null ? null : state === "low");
      count(metrics.high, state === null ? null : state === "high");
      const visit = generateVisit(child, wave);
      for (const field of visitFields) {
        if (field === "weightAge" && !weightAgeEligible(visit.months)) continue;
        count(metrics[field], visit[field]);
      }
    }
    if (included) {
      row.households++;
      for (const [id, value] of Object.entries(household.responses[wave])) count(metrics[id], value);
    }
  }
  for (const [id, value] of Object.entries(group.context[wave])) count(metrics[id], value);
  return { ...group.location, ...finish(row) };
}

// Call only with disjoint site rows for a single wave and age filter.
// A household may have children in several age groups.
export function summarize(rows: readonly AtlasRow[]): AtlasSummary {
  const combined = blank();
  for (const row of rows) {
    combined.children += row.children;
    combined.assessed += row.assessed;
    combined.households += row.households;
    for (const key of ["reference", "low", "high"] as const) combined.states[key] += row.states[key];
    for (const { id } of atlasMetrics) {
      const target = combined.metrics[id];
      const source = row.metrics[id];
      target.n += source.n;
      target.total += source.total;
      target.sum += source.sum;
    }
  }
  return finish(combined);
}

// Cache disjoint aggregates, not member records. Key space limited to age bands.
const cache = new Map<string, AtlasRow[][]>();

function fold(text: string) {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function validSlice(wave: number, age: string) {
  return Number.isInteger(wave) && wave >= 0 && wave < atlasWaves.length && (!age || atlasAges.includes(age));
}

// Public read boundary. A live adapter must fetch server-aggregated, disclosure-checked
// rows instead of loading private records into the browser to run this computation.
export function atlasRows(wave = 3, { age = "", locality, search }: AtlasFilters = {}): AtlasRow[] {
  if (!validSlice(wave, age)) return [];
  let slices = cache.get(age);
  if (!slices) {
    slices = atlasWaves.map(() => []);
    for (const location of syntheticLocations) {
      const group = generateGroup(location);
      for (const [index, rows] of slices.entries()) {
        const row = aggregate(group, index, age);
        if (row.children) rows.push(row);
      }
    }
    cache.set(age, slices);
  }
  const query = fold(search?.trim() || "");
  return slices[wave].filter(
    (row) =>
      (!locality || row.locality === locality) &&
      (!query || fold(row.name + " " + row.id + " " + row.locality).includes(query)),
  );
}

export type AtlasChild = {
  id: string;
  householdId: string;
  ageYears: number;
  states: (AtlasState | null)[];
  visits: SyntheticVisit[];
  household: HouseholdResponse;
};

// Separate Bank demo read boundary. A real implementation needs server-side authorization.
export function atlasChildren(siteId: string, wave = 3, age = ""): AtlasChild[] {
  const location = syntheticLocations.find((site) => site.id === siteId);
  if (!location || !validSlice(wave, age)) return [];
  const result: AtlasChild[] = [];
  for (const household of generateGroup(location).households) {
    for (const child of household.members) {
      const years = ageYears(child.initialMonths, wave);
      if (!age || age === ageBand(years)) {
        result.push({
          id: child.id,
          householdId: household.id,
          ageYears: years,
          states: child.states,
          visits: atlasWaves.map((_, cut) => generateVisit(child, cut)),
          household: household.responses[wave],
        });
      }
    }
  }
  return result;
}
