import { createRoot } from "react-dom/client";
import { SurveyAtlas } from "./SurveyAtlas";
import { checkCube } from "./surveyCube";
import { ReviewRelease } from "./ReviewRelease";
async function mount() {
  const key = location.hash.slice(1);
  const root = document.getElementById("root")!;
  try {
    history.replaceState(null, "", "/");
    const response = await fetch("/data", {
      headers: { "X-OSAN-Key": key },
      credentials: "omit",
      cache: "no-store",
    });
    if (!response.ok) throw Error("No se pudo abrir la base");
    const db = checkCube(await response.json());
    createRoot(root).render(<SurveyAtlas db={db} review={<ReviewRelease db={db} />} />);
  } catch (err) {
    root.textContent =
      (err instanceof Error ? err.message : "Error de lectura") +
      ". Volvé a abrir el Observatorio desde el acceso de esta computadora.";
  }
}
void mount();
