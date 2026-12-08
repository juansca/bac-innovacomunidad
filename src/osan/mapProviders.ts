type Credit = { text: string; href?: string };
export type MapProvider = {
  id: string;
  title: string;
  note: string;
  url: string | null;
  maxNativeZoom: number;
  credits: readonly Credit[];
};

// Public endpoints only. Layers requesting credentials belong behind a server adapter.
// Tile policy: https://operations.osmfoundation.org/policies/tiles/
const streets: MapProvider = {
  id: "streets",
  title: "Calles",
  note: "OpenStreetMap",
  url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
  maxNativeZoom: 19,
  credits: [{ text: "© OpenStreetMap contributors", href: "https://www.openstreetmap.org/copyright" }],
};

function argenmap(id: string, title: string, layer: string): MapProvider {
  return {
    id,
    title,
    note: "Argenmap · IGN",
    url: `https://wms.ign.gob.ar/geoserver/gwc/service/tms/1.0.0/${layer}@EPSG%3A3857@png/{z}/{x}/{-y}.png`,
    maxNativeZoom: 16,
    credits: [
      {
        text: "Argenmap · Instituto Geográfico Nacional",
        href: "https://www.ign.gob.ar/NuestrasActividades/InformacionGeoespacial/ServiciosOGC",
      },
      ...streets.credits,
    ],
  };
}

// https://cloudless.eox.at/documentation/license
// Reassess the non-commercial 2025 mosaic before any commercial deployment.
function satellite(year: 2016 | 2025): MapProvider {
  const key = year === 2016 ? "s2cloudless" : "s2cloudless-2025";
  const license = year === 2016 ? "by" : "by-nc-sa";
  return {
    id: key,
    title: `Satélite ${year}`,
    note: "Sentinel-2 · Color natural",
    url: `https://tiles.maps.eox.at/wmts/1.0.0/${key}_3857/default/g/{z}/{y}/{x}.jpg`,
    maxNativeZoom: 14,
    credits: [
      { text: "EOxCloudless", href: "https://cloudless.eox.at" },
      { text: "by" },
      { text: "EOX IT Services GmbH", href: "https://eox.at" },
      { text: `(Contains modified Copernicus Sentinel data ${year})` },
      { text: `CC ${license.toUpperCase()} 4.0`, href: `https://creativecommons.org/licenses/${license}/4.0/` },
    ],
  };
}

export const mapProviders: readonly MapProvider[] = [
  streets,
  argenmap("relief", "Relieve", "mapabase_topo"),
  argenmap("gray", "Plano gris", "mapabase_gris"),
  { id: "none", title: "Sin base", note: "Solo puntos", url: null, maxNativeZoom: 19, credits: [] },
  satellite(2025),
  satellite(2016),
];
