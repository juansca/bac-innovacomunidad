import { describe, expect, test } from "vitest";
import type { Organization } from "@/domain/types";
import { checkImport, normalizeName, normalizeStatus, type SheetRow } from "./import-check";
import { IMPORT_SAMPLE } from "./import-sample";
import { ORGANIZATIONS } from "./master-data";

const org = (id: string, name: string, neighborhood: string, phone: string): Organization => ({
  id,
  name,
  type: "Merendero",
  contacts: [{ name: "Referente", role: "Referente", phone }],
  address: "Calle 123",
  neighborhood,
  lat: -31.42,
  lng: -64.18,
  hours: "",
  linkStatus: "active",
  storage: { fridge: false, freezer: false, dryNotes: "" },
  notes: "",
});

const row = (cells: Partial<SheetRow["cells"]>, source = "Comedores 2024", rowNumber = 2): SheetRow => ({
  source,
  rowNumber,
  cells: { Nombre: "Comedor X", Tipo: "Comedor", Referente: "Alguien", Teléfono: "", Dirección: "Calle 1", Barrio: "Alberdi", Estado: "activo", Lat: "-31.42", Long: "-64.18", ...cells },
});

const SOLES = org("ORG-901", "Merendero Los Soles", "Argüello", "351 555-9001");

describe("normalizeName", () => {
  test("ignores case, accents, spacing, punctuation and parentheses", () => {
    expect(normalizeName("  Manos a la olla (Villa Siburu) ")).toBe("manos a la olla");
    expect(normalizeName("COMEDOR  FOGÓN DE YAPEYÚ.")).toBe("comedor fogon de yapeyu");
  });
});

describe("checkImport", () => {
  test("confident match by name and neighborhood", () => {
    const [r] = checkImport([row({ Nombre: "merendero LOS SOLES ", Barrio: "Arguello" })], [SOLES]).rows;
    expect(r.classification).toBe("matched");
    expect(r.candidate?.id).toBe("ORG-901");
  });

  test("confident match by phone even when name and neighborhood differ", () => {
    const [r] = checkImport([row({ Nombre: "Los Soles (merendero)", Barrio: "", Teléfono: "+54 9 351 555-9001" })], [SOLES]).rows;
    expect(r.classification).toBe("matched");
    expect(r.candidate?.id).toBe("ORG-901");
  });

  test("similar names in different neighborhoods are doubtful, never matched", () => {
    const [r] = checkImport([row({ Nombre: "Merendero Los Soles del Sur", Barrio: "Villa El Libertador", Teléfono: "351 555-9002" })], [SOLES]).rows;
    expect(r.classification).toBe("doubtfulDuplicate");
    expect(r.candidate?.id).toBe("ORG-901");
    expect(r.reason).toContain("el barrio es distinto");
    expect(r.reason).toContain("no se unen");
  });

  test("the same organization in two tabs is a duplicate within the sample", () => {
    const rows = [row({ Nombre: "Merendero Rayito de Luna", Barrio: "Alta Córdoba" }, "Comedores 2025 (nueva)", 4), row({ Nombre: "merendero rayito de luna ", Barrio: "Alta Cordoba" }, "Lista de espera", 3)];
    const [first, second] = checkImport(rows, []).rows;
    expect(first.classification).toBe("newRecord");
    expect(second.classification).toBe("duplicateInSample");
    expect(second.candidate?.id).toBe("Comedores 2025 (nueva), fila 4");
  });

  test("lists missing phone, address, contact and type", () => {
    const [r] = checkImport([row({ Teléfono: " ", Dirección: "", Referente: "", Tipo: "" })], []).rows;
    expect(r.missingFields).toEqual(["phone", "address", "contact", "type"]);
  });

  test("coordinates outside Córdoba are flagged; comma decimals inside are fine", () => {
    const [outside, inside] = checkImport([row({ Lat: "-34.6037", Long: "-58.3816" }), row({ Lat: "-31,4158", Long: "-64,2031" })], []).rows;
    expect(outside.locationIssues).toEqual(["fuera del área esperada"]);
    expect(inside.locationIssues).toEqual([]);
  });

  test("empty coordinates and empty neighborhood are flagged", () => {
    const [r] = checkImport([row({ Barrio: "", Lat: "", Long: "" })], []).rows;
    expect(r.locationIssues).toEqual(["sin barrio", "sin coordenadas"]);
  });

  test("keeps the source tab, row number and original status", () => {
    const [r] = checkImport([row({ Estado: "en espera desde marzo" }, "Lista de espera", 7)], []).rows;
    expect(r).toMatchObject({ source: "Lista de espera", rowNumber: 7, status: { value: "waiting", original: "en espera desde marzo" } });
  });
});

describe("normalizeStatus", () => {
  test("maps free text to active, waiting, inactive or unknown", () => {
    expect(normalizeStatus("Activa")).toBe("active");
    expect(normalizeStatus("activo ")).toBe("active");
    expect(normalizeStatus("en espera desde marzo")).toBe("waiting");
    expect(normalizeStatus("cerró")).toBe("inactive");
    expect(normalizeStatus("inactivo")).toBe("inactive");
    expect(normalizeStatus("")).toBe("unknown");
  });
});

describe("demo sample", () => {
  test("shows every classification against the register", () => {
    const { counts, rows } = checkImport(IMPORT_SAMPLE, ORGANIZATIONS);
    expect(counts).toEqual({ matched: 9, doubtfulDuplicate: 2, duplicateInSample: 1, newRecord: 5 });
    const doubtful = rows.filter((r) => r.classification === "doubtfulDuplicate").map((r) => [r.name, r.candidate?.id]);
    expect(doubtful).toEqual([
      ["Merendero Los Soles del Sur", "Comedores 2024, fila 5"],
      ["Fogon de Yapeyu", "ORG-003"],
    ]);
  });
});
