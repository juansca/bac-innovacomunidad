"use client";
import Observatory from "./Observatory";
import { PublicStudy, usePublicView } from "./PublicStudy";

// The open study page on its own address. With the Atlas on, the layers are drawn over it.
export function PublicStudyView({ endpoint, storageKey, note }: { endpoint: string; storageKey: string; note?: string }) {
  const { view, source } = usePublicView(endpoint);
  return (
    <main style={{ padding: 24, maxWidth: "none", margin: "0 auto" }}>
      <h1 style={{ fontSize: "1.75rem", fontWeight: 700, marginBottom: 16 }}>OSAN · Vista pública de estudios</h1>
      {note && <p>{note}</p>}
      <PublicStudy view={view} source={source} storageKey={storageKey} renderMap={view?.atlas ? (state) => <Observatory study={state} /> : undefined} />
      {(view === null || (view?.atlas && view.bases.length === 0)) && <Observatory />}
    </main>
  );
}
