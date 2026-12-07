import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { expect, test } from "vitest";
import { detail, ingest, layer, listBases, parseCsv, readLog, refusal, removeBase, type Member } from "./bases";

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

test("asks for a session with second factor, and for an admin to change anything", () => {
  const lector: Member = { ...admin, role: "lector" };
  expect([refusal(null, "sesion"), refusal(null, "lector"), refusal(null, "admin")]).toEqual([401, 401, 401]);
  // Password alone only reaches the second-factor step.
  expect([refusal({ ...lector, mfa: false }, "sesion"), refusal({ ...lector, mfa: false }, "lector")]).toEqual([0, 401]);
  expect(refusal({ ...admin, mfa: false }, "admin")).toBe(401);
  expect([refusal(lector, "lector"), refusal(lector, "admin")]).toEqual([0, 403]);
  expect(refusal(admin, "admin")).toBe(0);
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
