import { createElement } from "react";
import { PublicStudyView } from "@/osan/PublicStudyView";
export default function DemoVistaPublica() { return createElement(PublicStudyView, { endpoint: "/api/osan/public-study-fixture", storageKey: "osan-public-study-fixture", note: "Datos inventados para pruebas; no conecta bases reales." }); }
