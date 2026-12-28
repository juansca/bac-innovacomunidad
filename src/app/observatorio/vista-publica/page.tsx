import { createElement } from "react";
import { PublicStudyView } from "@/osan/PublicStudyView";
export default function VistaPublica() { return createElement(PublicStudyView, { endpoint: "/api/osan/public-study", storageKey: "osan-vista-publica-v1" }); }
