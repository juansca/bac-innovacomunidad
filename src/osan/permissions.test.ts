import { expect, test } from "vitest";
import { can, refusal, type Member } from "./permissions";

const admin: Member = { id: "1", email: "admin@prueba.test", role: "admin", mfa: true };
const lector: Member = { ...admin, role: "lector" };

test("without a session nothing is served", () => {
  expect((["sesion", "consultar", "cargar", "administrar"] as const).map((need) => refusal(null, need))).toEqual([
    401, 401, 401, 401,
  ]);
});

test("password alone only reaches the second-factor step", () => {
  expect(refusal({ ...lector, mfa: false }, "sesion")).toBe(0);
  expect(refusal({ ...lector, mfa: false }, "consultar")).toBe(401);
  expect(refusal({ ...admin, mfa: false }, "administrar")).toBe(401);
});

test("reading, loading and managing access are separate permissions", () => {
  expect([refusal(lector, "consultar"), refusal(lector, "cargar"), refusal(lector, "administrar")]).toEqual([0, 403, 403]);
  expect([refusal(admin, "consultar"), refusal(admin, "cargar"), refusal(admin, "administrar")]).toEqual([0, 0, 0]);
  expect([can("lector", "consultar"), can("lector", "cargar")]).toEqual([true, false]);
});
