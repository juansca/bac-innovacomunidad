"use client";
// Demo state in the browser: load, persist to localStorage, reset and scenarios.
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { apply, type Action } from "@/domain/actions";
import { DomainError, STATE_VERSION, type State } from "@/domain/types";
import { buildScenario, findScenario } from "@/data/scenarios";
import { buildSeed } from "@/data/seed";

const STORAGE_KEY = "bac-demo-state-v2";

interface AppState {
  state: State;
  /** Applies an action. Returns null on success or the domain error message (Spanish, user-facing). */
  dispatch: (action: Action) => string | null;
  reset: () => void;
  loadScenario: (id: string) => string | null;
}

const Ctx = createContext<AppState | null>(null);

function realToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function readStored(): State | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as State;
    return s && s.version === STATE_VERSION && Array.isArray(s.offers) ? s : null;
  } catch {
    return null;
  }
}

export function StateProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State | null>(null);
  // Latest state, so `dispatch` can apply rules synchronously and report domain errors to the caller.
  const ref = useRef<State | null>(null);

  useEffect(() => {
    // localStorage only exists in the browser; loading here avoids a hydration mismatch.
    const initial = readStored() ?? buildSeed(realToday()).state;
    ref.current = initial;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- browser-only data source
    setState(initial);
  }, []);

  useEffect(() => {
    if (!state) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // No storage (private mode): the demo keeps working in memory.
    }
  }, [state]);

  const dispatch = useCallback((action: Action) => {
    const current = ref.current;
    if (!current) return "La demo todavía se está cargando";
    try {
      const d = new Date();
      const now = `${current.today}T${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
      const next = apply(current, action, { now });
      ref.current = next;
      setState(next);
      return null;
    } catch (err) {
      return err instanceof DomainError ? err.message : "No se pudo completar la acción";
    }
  }, []);

  const reset = useCallback(() => {
    const next = buildSeed(realToday()).state;
    ref.current = next;
    setState(next);
  }, []);

  const loadScenario = useCallback((id: string) => {
    const scenario = findScenario(id);
    if (!scenario) return null;
    const { state: next, destination } = buildScenario(scenario, realToday());
    ref.current = next;
    setState(next);
    return destination;
  }, []);

  if (!state) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-crema-50 text-tinta-500" role="status">
        Cargando la demo…
      </div>
    );
  }

  return <Ctx.Provider value={{ state, dispatch, reset, loadScenario }}>{children}</Ctx.Provider>;
}

export function useAppState(): AppState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useAppState must be used inside StateProvider");
  return ctx;
}
