import { expect, it } from "vitest";
import { projectRelease } from "./surveyRelease";
import { checkCube, type Cube } from "./surveyCube";

function sample(): Cube {
  const source = {
    id: "kobo-cordoba-20261205",
    label: "Prueba",
    unit: "Prueba",
    design: "Prueba",
    geography: "Prueba",
    privacy: "Prueba",
    measurement: "Prueba",
    schemaVersion: 1,
  };
  const area = () => ({ n: 20, k: 10, missing: 0 });
  const areas = ["capital", "east", "rest"].map((id) => ({ id, label: id, total: 20 }));
  return {
    source,
    study: [{ n: 80, total: 96, consent: 90, adult: 85, complete: 40 }],
    areas,
    geometry: {
      type: "FeatureCollection",
      features: Array.from({ length: 26 }, (_, i) => {
        const id = String(14007 + i * 7);
        const area = id === "14014" ? "capital" : ["14140", "14182", "14063"].includes(id) ? "east" : "rest";
        return {
          type: "Feature",
          properties: { area, id, label: "Zona de prueba" },
          geometry: {
            type: "Polygon",
            coordinates: [
              [
                [-63, -32],
                [-62, -32],
                [-62, -33],
                [-63, -32],
              ],
            ],
          },
        };
      }),
    },
    metrics: [
      {
        id: "signal-322",
        sourceId: 322,
        kind: "signal",
        source: source.id,
        unit: "%",
        direction: "adverse",
        dimension: "Inseguridad alimentaria",
        label: "Indicador",
        question: "Pregunta",
        rule: "Regla",
        windows: [
          {
            id: "annual",
            label: "Anual",
            rule: "Regla",
            sourceColumns: [323],
            total: { n: 80, k: 40, missing: 0 },
            areas: { capital: area(), east: area(), rest: area() },
          },
        ],
      },
    ],
    contexts: [
      { id: 232, dim: "Economía", label: "Variable", question: "Pregunta", groups: ["A", "B"] },
      { id: 128, dim: "Hogar", label: "No utilizada", question: "Pregunta", groups: ["C", "D"] },
    ],
    pairs: [
      {
        y: 322,
        x: 232,
        period: "annual",
        groups: [
          { n: 30, k: 15, missing: null },
          { n: 30, k: 15, missing: null },
        ],
      },
    ],
  };
}

it("creates a fresh, minimal release at every level and normalizes comparison cells", () => {
  const data = sample();
  const flag = "not-for-release";
  const w = data.metrics[0].windows[0],
    f = data.geometry.features[0];
  for (const o of [
    data,
    data.source,
    data.study[0],
    data.geometry,
    f,
    f.geometry,
    f.properties,
    data.areas[0],
    data.metrics[0],
    w,
    w.areas,
    w.areas.capital,
    w.total,
    data.contexts[0],
    data.pairs[0],
    data.pairs[0].groups[0],
  ])
    Object.assign(o, { other: flag });
  Object.assign(data, { food: [flag], signals: [flag] });
  Object.assign(data.study[0], { hash: flag, run: flag });
  Object.assign(data.contexts[0], { k: 2, n: 12 });
  Reflect.deleteProperty(data.pairs[0].groups[0], "missing");
  const db = checkCube(projectRelease(data));
  expect(JSON.stringify(db)).not.toContain(flag);
  expect(db.study[0]).not.toHaveProperty("complete");
  expect(db.contexts).toHaveLength(1);
  expect(Object.keys(db.contexts[0]).sort()).toEqual(["groups", "id", "label", "question"]);
  expect(db.pairs[0].groups[0].missing).toBeNull();
  expect(db.geometry.features[0].geometry.coordinates).not.toBe(f.geometry.coordinates);
  expect(projectRelease(db)).toEqual(db);
});

it.each([
  { type: "Point", coordinates: [-62, -32] },
  {
    type: "Polygon",
    coordinates: [
      [
        [-63, -32],
        [-62, -32],
        [-62, -33],
        [-61, -32],
      ],
    ],
  },
  {
    type: "Polygon",
    coordinates: [
      [
        [-63, -32],
        [-62, -40],
        [-62, -33],
        [-63, -32],
      ],
    ],
  },
  {
    type: "Polygon",
    coordinates: [
      [
        [-63, -32],
        [-62, -32, 1],
        [-62, -33],
        [-63, -32],
      ],
    ],
  },
])("rejects points, open rings, foreign coordinates and extra dimensions", (geometry) => {
  const c = sample();
  Object.assign(c.geometry.features[0], { geometry });
  expect(() => projectRelease(c)).toThrow();
});

const windowOf = (c: Cube) => c.metrics[0].windows[0];
const invalid: Array<(c: Cube) => void> = [
  (c) => {
    c.study[0].adult = 99;
  },
  (c) => {
    c.metrics[0].label = "";
  },
  (c) => {
    Object.assign(c.metrics[0], { question: { extra: "x" } });
  },
  (c) => {
    c.areas[0].id = "rest";
  },
  (c) => {
    c.geometry.features[0].properties.area = "east";
  },
  (c) => {
    windowOf(c).areas.east.k = null;
  },
  (c) => {
    windowOf(c).areas.east.k = 4;
  },
  (c) => {
    windowOf(c).areas.east.k = 18;
  },
  (c) => {
    windowOf(c).areas.east.n = null;
  },
  (c) => {
    windowOf(c).total.k = 32;
  },
  (c) => {
    windowOf(c).total.missing = 1;
  },
  (c) => {
    windowOf(c).sourceColumns = [10];
  },
  (c) => {
    windowOf(c).id = "recent";
  },
  (c) => {
    c.pairs[0].x = 8;
  },
  (c) => {
    c.pairs[0].period = "day";
  },
  (c) => {
    c.pairs[0].groups[0].k = 10.5;
  },
  (c) => {
    c.pairs[0].groups[0].k = 22;
  },
];
it.each(invalid)("rejects incomplete, inconsistent or unsafe data (case %#)", (change) => {
  const db = sample();
  change(db);
  expect(() => projectRelease(db)).toThrow();
});
