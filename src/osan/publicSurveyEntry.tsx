import { createRoot } from "react-dom/client";
import { SurveyAtlas } from "./SurveyAtlas";
import { checkCube } from "./surveyCube";
const root = document.getElementById("root")!;
try {
  const text = document.getElementById("aggregates")!.textContent!;
  const data = checkCube(JSON.parse(text));
  createRoot(root).render(<SurveyAtlas db={data} connected />);
} catch {
  root.textContent = "No se pudo leer esta versión del Observatorio.";
}
