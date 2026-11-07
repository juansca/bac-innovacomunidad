"use client";
// Leaflet map with OpenStreetMap tiles. Browser-only: the page loads it with next/dynamic and ssr: false.
import Link from "next/link";
import { useRef, type CSSProperties } from "react";
import { divIcon, type DivIcon, type LeafletEvent, type Marker as LeafletMarker } from "leaflet";
import { MapContainer, Marker, Polyline, Popup, TileLayer } from "react-leaflet";
import { cx } from "@/components/ui";
import { WAREHOUSE } from "@/data/master-data";
import { LINK_STATUS } from "@/domain/labels";
import type { LinkStatus, Organization, PickupPoint, Route } from "@/domain/types";

export interface MapPickupPoint extends PickupPoint {
  donorId: string;
  donorName: string;
}

const COLOR: Record<LinkStatus | "pickup" | "warehouse", string> = { active: "#1f4e45", waiting: "#7a4e00", inactive: "#a9b3af", pickup: "#b85c2f", warehouse: "#143229" };
const CORDOBA: [number, number] = [-31.42, -64.19];

/** Inline-styled shapes instead of Leaflet's default PNG icons, whose URLs break under bundlers. */
function shape(style: string, size: number, html = ""): DivIcon {
  return divIcon({
    className: "",
    html: `<div style="width:${size}px;height:${size}px;box-sizing:border-box;border:2px solid #fff;box-shadow:0 0 0 1px rgba(0,0,0,.35);${style}">${html}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
  });
}
const circle = (color: string) => `border-radius:50%;background:${color}`;
const ORG_ICON: Record<LinkStatus, DivIcon> = { active: shape(circle(COLOR.active), 16), waiting: shape(circle(COLOR.waiting), 16), inactive: shape(circle(COLOR.inactive), 16) };
const PICKUP_ICON = shape(`transform:rotate(45deg);background:${COLOR.pickup}`, 14);
const WAREHOUSE_ICON = shape(`border-radius:4px;background:${COLOR.warehouse}`, 26);
const stopIcon = (n: number) => shape(`${circle("#fff")};border-color:${COLOR.warehouse};color:${COLOR.warehouse};font-weight:700;font-size:12px;line-height:20px;text-align:center`, 24, String(n));

const LEGEND: { label: string; className: string; style: CSSProperties }[] = [
  { label: "Organización activa", className: "rounded-full", style: { background: COLOR.active } },
  { label: "Organización en espera", className: "rounded-full", style: { background: COLOR.waiting } },
  { label: "Organización dada de baja", className: "rounded-full", style: { background: COLOR.inactive } },
  { label: "Punto de retiro", className: "rotate-45", style: { background: COLOR.pickup } },
  { label: "Galpón del Banco", className: "rounded-xs", style: { background: COLOR.warehouse } },
  { label: "Parada de la ruta de hoy (numerada)", className: "rounded-full border-2 bg-white", style: { borderColor: COLOR.warehouse } },
];

export default function MapView({ organizations, pickupPoints, route, focusId }: { organizations: Organization[]; pickupPoints: MapPickupPoint[]; route?: Route; focusId?: string }) {
  const focus = [...organizations, ...pickupPoints].find((x) => x.id === focusId);
  // Opens the focused popup once, not again when a filter hides and re-shows the marker.
  const opened = useRef<string>(undefined);
  const openOnAdd = (id: string) =>
    id === focusId
      ? {
          add: (ev: LeafletEvent) => {
            if (opened.current === id) return;
            opened.current = id;
            (ev.target as LeafletMarker).openPopup();
          },
        }
      : undefined;
  const stops = route ? [...route.stops].sort((a, b) => a.order - b.order) : [];
  const path: [number, number][] = [[WAREHOUSE.lat, WAREHOUSE.lng], ...stops.map((st) => [st.lat, st.lng] as [number, number])];

  return (
    <>
      <div role="region" aria-label="Mapa de organizaciones y puntos de retiro">
        {/* key: the center prop is only read on mount, so a new focus remounts the map. z-0 keeps Leaflet panes under the sticky header. */}
        <MapContainer key={focus?.id ?? "all"} center={focus ? [focus.lat, focus.lng] : CORDOBA} zoom={focus ? 15 : 12} className="relative z-0 h-[60vh] min-h-[360px] w-full rounded-lg border border-crema-200">
          <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution="© OpenStreetMap contributors" />
          <Marker position={[WAREHOUSE.lat, WAREHOUSE.lng]} icon={WAREHOUSE_ICON} zIndexOffset={500}>
            <Popup>
              <div className="font-semibold">{WAREHOUSE.name}</div>
              <div className="text-sm text-tinta-500">{WAREHOUSE.address}</div>
            </Popup>
          </Marker>
          {organizations.map((o) => (
            <Marker key={o.id} position={[o.lat, o.lng]} icon={ORG_ICON[o.linkStatus]} eventHandlers={openOnAdd(o.id)}>
              <Popup>
                <div className="font-semibold">{o.name}</div>
                <div className="text-sm text-tinta-500">
                  {o.type} · {o.neighborhood} · {LINK_STATUS[o.linkStatus].text}
                </div>
                <Link href={`/organizaciones/${o.id}`} className="font-semibold text-verde-900 underline">
                  Ver ficha
                </Link>
              </Popup>
            </Marker>
          ))}
          {pickupPoints.map((p) => (
            <Marker key={p.id} position={[p.lat, p.lng]} icon={PICKUP_ICON} eventHandlers={openOnAdd(p.id)}>
              <Popup>
                <div className="font-semibold">{p.donorName}</div>
                <div className="text-sm text-tinta-500">
                  {p.name} · {p.address} · {p.hours}
                </div>
                <Link href={`/oferentes/${p.donorId}`} className="font-semibold text-verde-900 underline">
                  Ver oferente
                </Link>
              </Popup>
            </Marker>
          ))}
          {route && (
            <>
              <Polyline positions={path} pathOptions={{ color: COLOR.warehouse, weight: 3, dashArray: "6 6" }} />
              {stops.map((st) => (
                <Marker key={st.id} position={[st.lat, st.lng]} icon={stopIcon(st.order)} zIndexOffset={1000}>
                  <Popup>
                    <div className="font-semibold">
                      {st.order}. {st.name}
                    </div>
                    <div className="text-sm text-tinta-500">
                      {st.kind === "pickup" ? "Retiro" : "Entrega"} · {st.address} · {st.window.from} a {st.window.to} h
                    </div>
                  </Popup>
                </Marker>
              ))}
            </>
          )}
        </MapContainer>
      </div>
      <ul aria-label="Leyenda" className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm text-tinta-700">
        {LEGEND.map((l) => (
          <li key={l.label} className="flex items-center gap-2">
            <span aria-hidden="true" className={cx("inline-block h-3.5 w-3.5 shrink-0 shadow-[0_0_0_1px_rgba(0,0,0,.35)]", l.className)} style={l.style} />
            {l.label}
          </li>
        ))}
      </ul>
    </>
  );
}
