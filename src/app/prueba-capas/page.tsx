"use client";
import { createElement, useState } from "react";
import { StudyOverlay } from "../../osan/StudyOverlayFixtureView";
import { fixtureBases } from "../../osan/StudyOverlayFixture";

export default function FixturePage() {
  const [visible, setVisible] = useState(true);
  return createElement("main", { style: { padding: "2rem" } },
                       createElement("h1", null, "Prueba sintética de capas — sin datos reales"),
                       createElement("p", null, "Esta página usa exclusivamente registros inventados y no consulta la API del observatorio."),
                       createElement("button", { type: "button", onClick: () => setVisible((v) => !v) }, visible ? "Salir de la vista" : "Volver a la vista"),
                       visible ? createElement(StudyOverlay, { owner: "fixture", bases: fixtureBases }) : null);
}
