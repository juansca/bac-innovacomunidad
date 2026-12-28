"use client";

import { useEffect, useRef, useState } from "react";
import type { Map as LeafletMap } from "leaflet";
import { Icon } from "./Icon";
import { mapProviders, type MapProvider } from "./mapProviders";
import { diameter, groupPoints, ring, type AtlasPoint } from "./mapGroups";
import css from "./atlasMap.module.css";

type Leaflet = typeof import("leaflet");
type Props = {
  regional?: RegionMap;
  points: readonly AtlasPoint[];
  extent: readonly AtlasPoint[];
  colors?: readonly string[];
  wide?: boolean;
  noun?: string;
  mixedSources?: boolean;
  selectedId: string | null;
  onSelect: (id: string) => void;
};
export type RegionMap = {
  geometry: import("geojson").FeatureCollection<
    import("geojson").Polygon | import("geojson").MultiPolygon,
    { area: string; label: string; id: string }
  >;
  zones: Record<
    string,
    { color: string; title: string; value: string; visible: boolean; anchor: [number, number] }
  >;
  connected: boolean;
};
type Engine = { L: Leaflet; map: LeafletMap };
const MIN = 8;
const MAX = 19;

function fit({ L, map }: Engine, points: readonly AtlasPoint[]) {
  if (!points.length || map.getSize().x < 120 || map.getSize().y < 180) return;
  const wide = map.getSize().x > 750;
  map.fitBounds(L.latLngBounds(points.map((p) => L.latLng(p.lat, p.lng))), {
    paddingTopLeft: [wide ? 84 : 28, 64],
    paddingBottomRight: [69, 54],
    maxZoom: 15,
    animate: false,
  });
}

function BasePicker({
  base,
  onChange,
  areas,
  mixed,
}: {
  areas?: boolean;
  mixed?: boolean;
  base: MapProvider;
  onChange: (b: MapProvider) => void;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (e: Event) => {
      if (ref.current?.open && !ref.current.contains(e.target as Node)) ref.current.open = false;
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("focusin", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("focusin", close);
    };
  }, []);
  const dismiss = () => {
    if (!ref.current) return;
    ref.current.open = false;
    ref.current.querySelector("summary")?.focus();
  };
  return (
    <details
      ref={ref}
      className={css.picker}
      onKeyDown={(e) => {
        if (e.key === "Escape" && ref.current?.open) {
          e.stopPropagation();
          dismiss();
        }
      }}
    >
      <summary aria-label={`Cambiar mapa base · ${base.title}`}>
        <Icon name="layers" />
        {base.title}
        <Icon name="down" size={14} />
      </summary>
      <div className={css.menu}>
        <div className={css.options} role="group" aria-label="Mapa base">
          {mapProviders.map((p) => (
            <button
              type="button"
              key={p.id}
              aria-pressed={p === base}
              onClick={() => {
                onChange(p);
                dismiss();
              }}
            >
              <span className={css.swatch} data-theme={p.id} aria-hidden="true" />
              <span>
                <strong>{p.title}</strong>
                <small>{areas && !p.url ? "Límites de referencia" : p.note}</small>
              </span>
              {p === base && <Icon name="check" size={17} />}
            </button>
          ))}
        </div>
        <p>
          {areas
            ? "Las bases externas muestran cartografía de referencia. No son mediciones ambientales."
            : mixed
              ? "Las bases son reales. Los comedores y los indicadores son simulados. Los registros del estudio son reales, con la posición corrida."
              : "Las bases son reales. Los puntos y los indicadores, incluidos los ambientales, son simulados."}
        </p>
      </div>
    </details>
  );
}

export function AtlasMap({ points, extent, colors, selectedId, onSelect, regional, wide, noun = "comedores", mixedSources = false }: Props) {
  const province = !!regional;
  const min = province || wide ? 4 : MIN;
  const max = province ? 12 : MAX;
  const areaBounds = useRef<import("leaflet").LatLngBounds | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const [engine, setEngine] = useState<Engine>();
  const [failed, setFailed] = useState(false);
  const [base, setBase] = useState(province ? mapProviders[3] : mapProviders[0]);
  const [grouped, setGrouped] = useState(true);
  const [errorBase, setErrorBase] = useState<string>();
  const [zoom, setZoom] = useState(MIN);
  const [choices, setChoices] = useState<string[]>([]);
  const prior = useRef({ geometry: "", selectedId: null as string | null });

  // Leaflet needs window. Load only after hydration, and tear down on route changes.
  useEffect(() => {
    let cancelled = false;
    let release: (() => void) | undefined;
    import("leaflet")
      .then((L) => {
        if (cancelled || !ref.current) return;
        const map = L.map(ref.current, {
          minZoom: min,
          maxZoom: max,
          zoomSnap: 0.25,
          zoomControl: false,
          attributionControl: false,
          trackResize: false,
          zoomAnimation: false,
          fadeAnimation: false,
          scrollWheelZoom: false,
          boxZoom: false,
        });
        map.on("zoomend", () => {
          setZoom(map.getZoom());
          setChoices([]);
        });
        map.setView([-31.416, -64.185], 11);
        L.control.scale({ position: "bottomright", imperial: false, maxWidth: 80 }).addTo(map);
        release = () => {
          map.remove();
          map.off();
        };
        setEngine({ L, map });
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
      release?.();
    };
  }, [min, max]);

  useEffect(() => {
    if (!engine || !regional) return;
    const { L, map } = engine;
    const layer = L.featureGroup().addTo(map);
    const outline = L.geoJSON(regional.geometry, {
      style: (f) => {
        const a = f!.properties.area;
        const zone = regional.zones[a];
        const focused = a === selectedId;
        return {
          weight: focused ? 1.8 : 0.9,
          color: focused ? "#163747" : "#426573",
          fillColor: zone.visible ? zone.color : "#dce4ea",
          fillOpacity: zone.visible ? (base.url ? 0.33 : 0.53) : 0.2,
        };
      },
      onEachFeature: ({ properties: p }, poly) => {
        const zone = regional.zones[p.area];
        const label = document.createElement("span");
        label.textContent = p.label + " · Área " + zone.title + (zone.visible ? " · " + zone.value : " · Oculta");
        poly.bindTooltip(label, { sticky: true });
        if (zone.visible) poly.on("click", () => onSelect(p.area));
      },
    }).addTo(layer);
    const bounds = outline.getBounds();
    function overview() {
      map.fitBounds(bounds, { padding: [22, 20], animate: false });
    }
    if (!areaBounds.current || !areaBounds.current.equals(bounds)) overview();
    areaBounds.current = bounds;
    for (const [id, z] of Object.entries(regional.zones)) {
      if (!z.visible) continue;
      const face = document.createElement("div");
      face.className = css.regionValue;
      face.dataset.active = String(id === selectedId);
      face.style.setProperty("--category", z.color);
      face.textContent = z.value;
      L.marker(z.anchor, {
        title: z.title + " · " + z.value,
        alt: z.title + " · " + z.value,
        icon: L.divIcon({ className: css.regionPin, html: face, iconSize: [32, 30], iconAnchor: [16, 15] }),
      })
        .addTo(layer)
        .on("click", () => onSelect(id))
        .getElement()
        ?.setAttribute("aria-label", z.title + " · " + z.value);
    }
    const observer = new ResizeObserver(() => {
      const whole = map.getBounds().contains(bounds);
      const size = map.getSize();
      map.invalidateSize();
      if (whole && !map.getSize().equals(size)) overview();
    });
    observer.observe(map.getContainer());
    return () => {
      observer.disconnect();
      layer.remove();
    };
  }, [engine, regional, base, selectedId, onSelect]);

  useEffect(() => {
     if (!engine || province) return;
    const { map, L } = engine;
    const geometry = extent
      .map((p) => `${p.id},${p.lat},${p.lng}`)
      .sort()
      .join("|");
    if (prior.current.geometry !== geometry) fit(engine, extent);
    const project = (p: AtlasPoint) => map.project([p.lat, p.lng]);
    const groups = () =>
      grouped
        ? groupPoints(points, project)
        : points.map((p) => {
            const { x, y } = project(p);
            return { x, y, sites: [p] };
          });
    if (selectedId && prior.current.selectedId !== selectedId) {
      const site = points.find((p) => p.id === selectedId);
      if (site) {
        const inGroup = grouped && groups().some((g) => g.sites.length > 1 && g.sites.includes(site));
        if (inGroup || !map.getBounds().contains(site)) {
          map.setView([site.lat, site.lng], Math.max(map.getZoom(), 16), { animate: false });
        }
      }
    }
    prior.current = { geometry, selectedId };

    const layer = L.layerGroup().addTo(map);
    const focusVisible = () => {
      const bounds = map.getBounds();
      layer.eachLayer((marker) => {
        if (marker instanceof L.Marker) {
          marker.getElement()!.tabIndex = bounds.contains(marker.getLatLng()) ? 0 : -1;
        }
      });
    };
    const draw = () => {
      layer.clearLayers();
      for (const p of points) {
        if (p.radius! > 0) L.circle([p.lat, p.lng], { radius: p.radius!, interactive: false, weight: 1, color: "#426573", opacity: 0.5, fill: false }).addTo(layer);
      }
      for (const { x, y, sites } of groups()) {
        const n = sites.length,
          active = sites.some((site) => site.id === selectedId);
        const compact = !grouped && !active && map.getZoom() < 14;
        const size = compact ? (map.getZoom() < 12 ? 9 : 12) : diameter(n);
        const length = compact ? size + 2 : Math.max(24, size);
        const position = map.unproject([x, y]);
        const atlasCount = mixedSources ? sites.filter((site) => site.id.startsWith("atlas:")).length : 0;
        const studyCount = mixedSources ? sites.filter((site) => site.id.startsWith("study:")).length : 0;
        const label =
          n === 1
            ? sites[0].name + " · " + sites[0].label
            : (mixedSources ? `${atlasCount} comedores Atlas · ${studyCount} marcas de estudio` : n + " " + noun) + " · " + (map.getZoom() < MAX ? "Acercar" : "Ver lista");
        const face = document.createElement("span");
        face.className = compact ? css.face + " " + css.compact : css.face;
        face.style.width = face.style.height = size + "px";
        if (n === 1) face.style.backgroundColor = sites[0].color;
        else {
          face.style.backgroundImage = ring(sites, colors ?? []);
          const count = document.createElement("b");
          count.textContent = mixedSources ? `${atlasCount}/${studyCount}` : String(n);
          face.appendChild(count);
        }
        if (n === 1 && !compact && sites[0].layer !== undefined) { const badge = document.createElement("b"); badge.textContent = String(sites[0].layer); face.appendChild(badge); }
        const marker = L.marker(position, {
          icon: L.divIcon({ html: face, className: css.pin, iconSize: [length, length] }),
          riseOnHover: true,
          zIndexOffset: active ? 2000 : 0,
        }).addTo(layer);
        const el = marker.getElement()!;
        el.setAttribute("aria-label", label);
        el.setAttribute("aria-pressed", String(active));
        const tip = document.createElement("span");
        tip.textContent = label;
        marker.bindTooltip(tip, { direction: "top", offset: [0, -length / 2], opacity: 1 });
        marker.on("click", () => {
          if (n === 1) onSelect(sites[0].id);
          else if (map.getZoom() < MAX) {
            map.setView(position, Math.min(MAX, map.getZoom() + 2), { animate: false });
          } else setChoices(sites.map((site) => site.id));
        });
        el.addEventListener("keydown", (e) => {
          if (e.key === " " || e.key === "Enter") {
            e.preventDefault();
            marker.fire("click");
            if (n > 1) map.getContainer().focus({ preventScroll: true });
          }
        });
      }
      focusVisible();
    };
    draw(); 
    map.on("zoomend", draw);
    map.on("moveend", focusVisible);
    const observer = new ResizeObserver(() => {
      const bounds = map.getBounds();
      const wasOverview = extent.length > 1 && extent.every((p) => bounds.contains(p));
      const oldSize = map.getSize();
      map.invalidateSize();
      if (!oldSize.equals(map.getSize()) && wasOverview) fit(engine, extent);
    });
    observer.observe(map.getContainer());
    return () => {
      observer.disconnect();
      map.off("zoomend", draw);
      map.off("moveend", focusVisible);
      layer.remove();
    };
  }, [province, engine, extent, points, colors, selectedId, onSelect, grouped, noun, mixedSources]);

  useEffect(() => {
    if (!engine || !base.url) return;
    const { L, map } = engine;
    const tiles = L.tileLayer(base.url, {
      maxNativeZoom: base.maxNativeZoom,
      maxZoom: MAX,
      updateWhenIdle: true,
      updateWhenZooming: false,
      referrerPolicy: "origin",
    });
    tiles.on("tileerror", () => setErrorBase(base.id));
    tiles.on("loading", () => setErrorBase(undefined));
    tiles.addTo(map);
    // Leaflet detaches its map listeners on 'remove'. Keep them until then.
    return () => {
      tiles.remove();
      tiles.off();
    };
  }, [engine, base]);

  const overlap = points.filter((p) => choices.includes(p.id));
  return (
    <div className={css.shell} data-base={base.id}>
      <div
        ref={ref}
        className={css.canvas}
        aria-label={province ? "Mapa de entrevistas por área" : mixedSources ? "Mapa de comedores simulados y registros del estudio" : "Mapa de " + noun + (wide ? "" : " simulados")}
        role="region"
        onFocus={() => engine?.map.scrollWheelZoom.enable()}
        onBlur={() => engine?.map.scrollWheelZoom.disable()}
      />
      {!engine && (
        <span className={css.loading} role="status">
          {failed ? "No se pudo iniciar el mapa. Recargá la página." : "Cargando mapa…"}
        </span>
      )}
      <div className={css.layers}>
        {(!regional || regional.connected) && <BasePicker areas={province} mixed={mixedSources} base={base} onChange={setBase} />}
        {!regional && (
          <button
            type="button"
            className={css.switch}
            aria-label="Agrupar puntos"
            aria-pressed={grouped}
            title={"Agrupar " + noun + " cercanos · Al desactivar, algunos puntos pueden superponerse"}
            onClick={() => {
              setGrouped(!grouped);
              setChoices([]);
            }}
          >
            <i aria-hidden="true" />
            Agrupar
          </button>
        )}
      </div>
      <div className={css.tools}>
        <button
          type="button"
          aria-label="Acercar mapa"
          disabled={!engine || zoom >= max}
          onClick={() => engine?.map.zoomIn()}
        >
          <Icon name="plus" />
        </button>
        <button
          type="button"
          aria-label="Alejar mapa"
          disabled={!engine || zoom <= min}
          onClick={() => engine?.map.zoomOut()}
        >
          <Icon name="minus" />
        </button>
        <button
          type="button"
          title={province ? "Ver provincia" : "Encuadrar " + noun}
          aria-label={province ? "Ver provincia" : "Encuadrar " + noun}
          disabled={!engine || (!province && !points.length)}
          onClick={() =>
            engine &&
            (province && areaBounds.current
              ? engine.map.fitBounds(areaBounds.current, { padding: [22, 20], animate: false })
              : fit(engine, points))
          }
        >
          <Icon name="target" />
        </button>
      </div>
      {overlap.length > 0 && (
        <div className={css.overlap}>
          <button type="button" onClick={() => setChoices([])} aria-label="Cerrar lista">
            <Icon name="close" size={18} />
          </button>
          {overlap.map((p) => (
            <button
              type="button"
              key={p.id}
              onClick={() => {
                setChoices([]);
                onSelect(p.id);
              }}
            >
              {p.name} · {p.label}
            </button>
          ))}
        </div>
      )}
      <div className={css.credits}>
        {errorBase === base.id && <div role="status">La base no cargó por completo. Probá otra.</div>}
        <b>{province ? "Áreas agrupadas · Georef / IGN" : mixedSources ? "Comedores simulados · Registros del estudio reales, con posición corrida" : wide ? "Posiciones desplazadas" : "Puntos simulados"}</b>
        {!grouped && " · Pueden superponerse"}
        {zoom > base.maxNativeZoom && " · Base ampliada"}
        {base.credits.map((c) => (
          <span key={c.text}>
            {" "}
            {c.href ? (
              <a href={c.href} target="_blank" rel="noreferrer">
                {c.text}
              </a>
            ) : (
              c.text
            )}
          </span>
        ))}
      </div>
    </div>
  );
}
