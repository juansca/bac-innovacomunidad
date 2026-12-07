import { expect, test } from "vitest";
import { detail, ingest, layer, listBases, openBases, parseCsv, removeBase } from "./bases";

const csv =
  "﻿Correo;Edad;_Punto GPS_latitude;_Punto GPS_longitude;Sexo;¿Cuál es su trabajo?;NDVI\r\n" +
  Array.from({ length: 30 }, (_, i) =>
    [`p${i}@x.org`, 20 + i, i === 0 ? "" : "-31,4", i === 0 ? "" : "-64.2", i % 2 ? "F" : "M", `"texto; libre ${i}"`, i / 30].join(";"),
  ).join("\r\n");

test("reads quoted cells and both separators", () => {
  expect(parseCsv('a,"b ""c"", d"\n1,"x\ny"')).toEqual([
    ["a", 'b "c", d'],
    ["1", "x\ny"],
  ]);
});

test("stores a cleaned, displaced copy and serves one variable at a time", () => {
  const db = openBases(":memory:");
  const made = ingest(db, "Estudio (prueba).csv", csv);
  expect(made).toMatchObject({ total: 30, located: 29, variables: 3 });
  const [base] = listBases(db);
  expect(base.variables.map((v) => [v.label, v.dimension, v.kind])).toEqual([
    ["Edad", "Hogar y economía", "number"],
    ["Sexo", "Hogar y economía", "category"],
    ["NDVI", "Teledetección", "number"],
  ]);
  const stored = JSON.stringify(db.prepare("SELECT * FROM points").all());
  expect(stored).not.toMatch(/@x\.org|texto/);
  for (const p of layer(db, base.id, 0) as { lat: number; lng: number; value: number }[]) {
    const metres = Math.hypot((p.lat + 31.4) * 111320, (p.lng + 64.2) * 111320 * Math.cos((31.4 * Math.PI) / 180));
    expect(metres).toBeGreaterThan(190);
    expect(metres).toBeLessThan(310);
    expect(p.value).toBeGreaterThan(20);
  }
  expect(detail(db, base.id, 0).map((v) => v.label)).toEqual(["Edad", "Sexo", "NDVI"]);
  expect(() => layer(db, base.id, "0]; DROP")).toThrow();
  removeBase(db, base.id);
  expect(db.prepare("SELECT count(*) AS n FROM points").get()!.n).toBe(0);
});
