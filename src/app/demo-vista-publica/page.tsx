"use client";
import { StudyOverlay } from "../../osan/StudyOverlay";
import { fixtureBases, api as fixtureSource } from "../../osan/StudyOverlayFixture";
export default function DemoVistaPublica() { return <main style={{ padding: 24 }}><h1>Vista pública: demostración</h1><p>Datos inventados. Ninguna base real está conectada. Esta copia es solo una prueba de interfaz.</p><StudyOverlay bases={fixtureBases} owner="demo-publica" source={fixtureSource} storageKey="osan-demo-publica-v1" /></main>; }
