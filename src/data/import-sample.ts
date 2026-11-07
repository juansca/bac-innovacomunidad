// Simulated messy spreadsheet for the trial import: three tabs, invented names, real Córdoba neighborhoods.
// Header strings stay in Spanish because they are the Bank's own columns.
import { SHEET_COLUMNS, type SheetColumn, type SheetRow } from "./import-check";

type Values = [string, string, string, string, string, string, string, string, string];

/** Row 1 of every tab is the header, so data starts at row 2. */
function tab(source: string, rows: Values[]): SheetRow[] {
  return rows.map((values, i) => ({ source, rowNumber: i + 2, cells: Object.fromEntries(SHEET_COLUMNS.map((c, j) => [c, values[j]])) as Record<SheetColumn, string> }));
}

export const IMPORT_SAMPLE: SheetRow[] = [
  // Nombre, Tipo, Referente, Teléfono, Dirección, Barrio, Estado, Lat, Long
  ...tab("Comedores 2024", [
    ["Comedor Manos a la Olla", "Comedor", "Jorge Ludueña", "351 555-1007", "Manuel Lucero 5230", "Villa Siburu", "activo", "-31.4012", "-64.2392"],
    ["Comedor Semillas del Sur ", "comedor", "Marcela Quinteros", "351 555-1001", "Pje. Los Nogales 1250", "villa el libertador", "Activa", "-31.4695", "-64.1868"],
    ["COMEDOR FOGON DE YAPEYU", "COMEDOR", "Sofia Benegas", "", "", "Yapeyú", "activo", "", ""],
    ["Merendero Los Soles", "Merendero", "Lidia Carranza", "351 555-2001", "Donato Álvarez 8200", "Argüello", "activo", "-31.3602", "-64.2585"],
    ["Comedor El Algarrobo Viejo", "Comedor", "Oscar Pedernera", "351 555-1014", "San Jerónimo 3200", "San Vicente", "cerró", "-31.4245", "-64.1572"],
    ["Comedor La Esquina de Güemes", "Comedor", "", "351 555-2002", "Achával Rodríguez 450", "Güemes", "activo", "-31.4235", "-64.1915"],
  ]),
  ...tab("Comedores 2025 (nueva)", [
    ["Manos a la olla (Villa Siburu)", "Comedor", "Noemí Ocampo", "+54 9 351 555-1017", "Manuel Lucero 5230", "Villa Siburu", "Activa", "-31.4012", "-64.2392"],
    ["Merendero Los Soles del Sur", "merendero", "Carmen Ávila", "351 555-2003", "Av. de Mayo 2300", "Villa El Libertador", "activo", "-31.4702", "-64.1850"],
    ["Merendero Rayito de Luna", "Merendero", "Paola Giménez", "351 555-2004", "Jerónimo Luis de Cabrera 1800", "Alta Córdoba", "activo", "-31.3935", "-64.1792"],
    ["Centro Comunitario Brisa del Chateau", "Centro comunitario", "Carla Oviedo", "351-555-1004", "Av. Cárcano 3100", "Villa Urquiza", "activo", "-34.6037", "-58.3816"],
    ["Fogon de Yapeyu", "", "Héctor Villagra", "", "Mz 12 pasaje público", "Yapeyú", "", "-31.4218", "-64.1392"],
    ["Merendero Pan y Juego", "Merendero", "Rubén Aliaga", "351 555-1002", "Mariano Larra 2340", "", "activo", "", ""],
  ]),
  ...tab("Lista de espera", [
    ["Hogar de dia Nido de Alberdi", "Hogar de día", "Graciela Ponce", "351 555-1006", "Santa Rosa 1890", "alberdi", "en espera desde marzo", "-31,4158", "-64,2031"],
    ["merendero rayito de luna ", "merendero", "Paola Gimenez", "", "", "Alta Cordoba", "en espera", "", ""],
    ["Comedor Sol Naciente de Villa Adela", "Comedor", "Hugo Barrionuevo", "", "Río Negro 4800", "Villa Adela", "espera", "-31.4520", "-64.2310"],
    ["Centro Vecinal Horizonte Sur", "Centro vecinal", "Daniela Brizuela", "351 555-1010", "", "Coronel Olmedo", "activo", "", ""],
    ["Merendero Las Estrellitas", "merendero", "Nora Cabrera", "351 555-2005", "", "", "en espera", "", ""],
  ]),
];
