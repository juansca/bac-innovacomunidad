import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { expect, test } from "vitest";
import { readLog } from "./audit";
import { detail, ingest, layer, listBases, parseCsv, publicAtlas, publicBases, publicDetail, publicLayer, publish, removeBase, showAtlas } from "./bases";
import type { Member } from "./permissions";

const csv =
  "﻿Correo;Edad;_Punto GPS_latitude;_Punto GPS_longitude;Sexo;¿Cuál es su trabajo?;NDVI\r\n" +
  Array.from({ length: 30 }, (_, i) =>
    [`p${i}@x.org`, 20 + i, i === 0 ? "" : "-31,4", i === 0 ? "" : "-64.2", i % 2 ? "Femenino" : "Masculino", `"texto; libre ${i}"`, i / 30].join(";"),
  ).join("\r\n");
const admin: Member = { id: "00000000-0000-4000-8000-000000000001", email: "admin@prueba.test", role: "admin", mfa: true };
const key = (id: string) => `${id}:${randomBytes(32).toString("base64")}`;

test("reads quoted cells and both separators", () => {
  expect(parseCsv('a,"b ""c"", d"\n1,"x\ny"')).toEqual([
    ["a", 'b "c", d'],
    ["1", "x\ny"],
  ]);
});

test("stores only ciphertext, serves one variable at a time and logs every consultation", async () => {
  const first = key("1");
  process.env.OSAN_DATA_KEY = first;
  const db = new PGlite();
  await db.exec(readFileSync("supabase/osan.sql", "utf8"));
  const made = await ingest(db, admin, "Estudio (prueba).csv", csv);
  expect(made).toMatchObject({ total: 30, located: 29, variables: 3 });

  const stored = JSON.stringify([
    (await db.query("SELECT * FROM osan_points")).rows,
    (await db.query("SELECT key, variables FROM osan_bases")).rows,
  ]);
  expect(stored).not.toMatch(/@x\.org|texto|Femenino|Masculino|Edad|NDVI|Sexo|-31\.|-64\./);
  expect((await db.query("SELECT DISTINCT key FROM osan_points")).rows).toEqual([{ key: "1" }]);

  const [base] = await listBases(db);
  expect(base.located).toBe(29);
  expect(base.variables.map((v) => [v.label, v.dimension, v.kind])).toEqual([
    ["Edad", "Hogar y economía", "number"],
    ["Sexo", "Hogar y economía", "category"],
    ["NDVI", "Teledetección", "number"],
  ]);
  for (const p of await layer(db, admin, base.id, 0)) {
    const metres = Math.hypot((p.lat + 31.4) * 111320, (p.lng + 64.2) * 111320 * Math.cos((31.4 * Math.PI) / 180));
    expect(metres).toBeGreaterThan(190);
    expect(metres).toBeLessThan(310);
    expect(p.value).toBeGreaterThan(20);
  }
  expect((await layer(db, admin, base.id, 1))[0].value).toMatch(/^(Femenino|Masculino)$/);
  expect((await detail(db, admin, base.id, 0)).map((v) => v.label)).toEqual(["Edad", "Sexo", "NDVI"]);
  await expect(layer(db, admin, base.id, "0]; DROP")).rejects.toThrow();
  await expect(layer(db, admin, null, 0)).rejects.toThrow();

  // A rotated key still reads old rows. Another key alone, or a row moved elsewhere, does not.
  process.env.OSAN_DATA_KEY = `${key("2")},${first}`;
  expect(await layer(db, admin, base.id, 0)).toHaveLength(29);
  process.env.OSAN_DATA_KEY = key("1");
  await expect(layer(db, admin, base.id, 0)).rejects.toThrow();
  await expect(listBases(db)).rejects.toThrow();
  process.env.OSAN_DATA_KEY = first;
  await db.query("UPDATE osan_points SET data = (SELECT data FROM osan_points WHERE n = 1) WHERE n = 0");
  await expect(detail(db, admin, base.id, 0)).rejects.toThrow();

  await removeBase(db, admin, base.id);
  expect((await db.query("SELECT count(*)::int AS n FROM osan_points")).rows[0]).toEqual({ n: 0 });
  const log = (await readLog(db)).reverse().map((r) => [r.email, r.action, r.base, r.detail]);
  expect(log).toEqual(
    [
      ["subir", "Estudio  prueba"],
      ["variable", "variable 0"],
      ["variable", "variable 1"],
      ["ficha", "registro 0"],
      ["variable", "variable 0"],
      ["variable", "variable 0"],
      ["ficha", "registro 0"],
      ["quitar", "Estudio  prueba"],
    ].map(([action, detail]) => [admin.email, action, base.id, detail]),
  );
  expect(JSON.stringify(log)).not.toMatch(/Femenino|Edad/);
});

test("the open view shows only what an admin published", async () => {
  process.env.OSAN_DATA_KEY = key("1");
  const db = new PGlite();
  await db.exec(readFileSync("supabase/osan.sql", "utf8"));
  const { id } = await ingest(db, admin, "Estudio.csv", csv);
  expect(await publicBases(db)).toEqual([]);
  expect(await publicLayer(db, id, 0)).toEqual([]);
  expect(await publicDetail(db, id, 0)).toEqual([]);

  await expect(publish(db, admin, id, [9])).rejects.toThrow();
  await expect(publish(db, admin, id, "1")).rejects.toThrow();
  await expect(publish(db, admin, id + 1, [1])).rejects.toThrow();
  expect(await publish(db, admin, id, [1, 1])).toEqual({ id, published: [1] });
  expect((await listBases(db))[0].published).toEqual([1]);
  expect((await publicBases(db)).map((b) => b.variables.map((v) => v.label))).toEqual([["Sexo"]]);
  expect(await publicLayer(db, id, 1)).toHaveLength(29);
  expect(await publicLayer(db, id, 0)).toEqual([]);
  expect((await publicDetail(db, id, 0)).map((v) => v.label)).toEqual(["Sexo"]);

  await publish(db, admin, id, []);
  expect(await publicBases(db)).toEqual([]);

  expect(await publicAtlas(db)).toBe(true);
  await expect(showAtlas(db, admin, "no")).rejects.toThrow();
  expect(await showAtlas(db, admin, "0")).toEqual({ atlas: false });
  expect(await publicAtlas(db)).toBe(false);
  await showAtlas(db, admin, "1");
  expect(await publicAtlas(db)).toBe(true);
  expect((await readLog(db)).filter((r) => r.action === "vista").map((r) => r.detail)).toEqual(["con datos simulados", "sin datos simulados"]);
  expect((await readLog(db)).filter((r) => r.action === "publicar").map((r) => r.detail)).toEqual(["0 variables", "1 variables"]);
});
