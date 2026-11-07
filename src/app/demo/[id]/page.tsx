"use client";
// Loads a preloaded scenario (seed + role) and redirects to its screen. Used by the "Probar" buttons of the catalog.
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect } from "react";
import { useAppState } from "@/state/provider";
import { findScenario } from "@/data/scenarios";

export default function DemoScenarioPage() {
  const { id } = useParams<{ id: string }>();
  const { loadScenario } = useAppState();
  const router = useRouter();
  const scenario = findScenario(id);

  useEffect(() => {
    if (!scenario) return;
    const destination = loadScenario(scenario.id);
    if (destination) router.replace(destination);
  }, [scenario, loadScenario, router]);

  if (!scenario) {
    return (
      <div className="mx-auto max-w-lg py-10 text-center">
        <h1 className="text-2xl font-bold text-verde-950">Escenario no encontrado</h1>
        <p className="mt-2 text-tinta-700">No existe un escenario con identificador «{id}».</p>
        <Link href="/casos" className="mt-4 inline-block font-semibold text-verde-900 underline">
          Ver el catálogo de casos
        </Link>
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-lg py-10 text-center" role="status">
      <p className="text-tinta-700">Preparando el escenario «{scenario.title}»…</p>
    </div>
  );
}
