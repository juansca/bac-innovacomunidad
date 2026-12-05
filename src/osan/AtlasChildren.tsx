import { useMemo, useState } from "react";
import { atlasChildren, atlasMetrics, atlasWaves, type AtlasRow, type AtlasState } from "./atlasData";
import { visitFields, weightAgeEligible, type SyntheticVisit, type VisitField } from "./atlasMeasurements";
import s from "./atlasChildren.module.css";

const labels = {
  reference: ["R", "En referencia"],
  low: ["B", "Por debajo"],
  high: ["A", "Por encima"],
  missing: ["—", "Sin dato"],
};

const responses = [
  "income",
  "crowding",
  "water",
  "transfer",
  "assistance",
  "reducedPortion",
  "skippedMeal",
  "foodRestriction",
] as const;
const fields = {
  weight: "Peso (kg)",
  height: "Talla (cm)",
  bmi: "IMC (kg/m²)",
  weightAge: "Peso/edad · desvío (kg)",
  heightAge: "Talla/edad · desvío (cm)",
  bmiAge: "IMC/edad · desvío (kg/m²)",
  fruit: "Fruta (días/sem.)",
  pallor: "Palidez",
};
const views = { history: "Trayectorias", current: "Mediciones", home: "Hogares" } as const;
type View = keyof typeof views;
const metrics = Object.fromEntries(atlasMetrics.map((m) => [m.id, m]));

function Category({ state }: { state: AtlasState | null }) {
  const key = state ?? "missing";
  const [code, text] = labels[key];
  return (
    <span className={s.badge} data-state={key} title={text} role="img" aria-label={text}>
      {code}
    </span>
  );
}

function visitValue(visit: SyntheticVisit, field: VisitField) {
  if (field === "weightAge" && !weightAgeEligible(visit.months)) return "No aplica";
  const v = visit[field];
  if (v === null) return <Category state={null} />;
  if (typeof v === "boolean") return v ? "Sí" : "No";
  return v.toFixed(field === "fruit" ? 0 : metrics[field].decimals).replace(".", ",");
}

export function AtlasChildren({ row, wave, age }: { row: AtlasRow; wave: number; age: string }) {
  const [view, setView] = useState<View>("history");
  const [outcome, setOutcome] = useState<"state" | VisitField>("state");
  const children = useMemo(() => atlasChildren(row.id, wave, age), [row.id, wave, age]);
  const history = view === "history";
  const state = history && outcome === "state";
  const notes = {
    history: state ? "Categorías asignadas por simulación, sin valor diagnóstico." : metrics[outcome]?.note,
    current:
      "Cada desvío se mide respecto de una curva ficticia por edad en meses y sexo. Peso/edad abarca de 24 a 120 meses. Sin valor diagnóstico.",
    home: "Cada hogar se cuenta una vez por corte. Las restricciones por falta de recursos abarcan los últimos 30 días y pueden referirse a cualquier integrante. El indicador conjunto requiere ambas respuestas.",
  };
  return (
    <div className={s.wrapper}>
      <div className={s.toolbar}>
        <div role="group" aria-label="Vista de las fichas">
          {(Object.keys(views) as View[]).map((key) => (
            <button key={key} type="button" aria-pressed={view === key} onClick={() => setView(key)}>
              {views[key]}
            </button>
          ))}
        </div>
        {history && (
          <select
            value={outcome}
            aria-label="Indicador de trayectorias"
            onChange={(e) => setOutcome(e.target.value as typeof outcome)}
          >
            <option value="state">Estado nutricional</option>
            {visitFields.map((field) => (
              <option value={field} key={field}>
                {fields[field]}
              </option>
            ))}
          </select>
        )}
      </div>
      <p>
        {history ? "Selección y edad al corte de" : "Datos de"} {atlasWaves[wave].toLowerCase()}. {notes[view]}
      </p>
      <div className={s.legend}>
        {state &&
          (["reference", "low", "high"] as const).map((item) => (
            <span key={item}>
              <Category state={item} />
              {labels[item][1]}
            </span>
          ))}
        <span>
          <Category state={null} />
          Sin dato
        </span>
        <span>F · femenino</span>
        <span>M · masculino</span>
      </div>
      <div
        key={view}
        className={s.scroll}
        tabIndex={0}
        role="region"
        aria-label="Tabla desplazable de niños simulados"
      >
        <table className={s.grid} aria-label={"Registros sintéticos de " + row.name}>
          <thead>
            <tr>
              <th scope="col">Niño / hogar</th>
              <th scope="col">Edad</th>
              <th scope="col">Sexo</th>
              {history &&
                atlasWaves.map((period, i) => (
                  <th scope="col" key={i} data-current={i === wave} aria-label={period}>
                    {period.slice(0, 3)}
                  </th>
                ))}
              {view === "current" &&
                visitFields.map((field) => (
                  <th scope="col" key={field}>
                    {fields[field]}
                  </th>
                ))}
              {view === "home" &&
                responses.map((id) => (
                  <th scope="col" key={id} title={metrics[id].description}>
                    {metrics[id].label}
                  </th>
                ))}
            </tr>
          </thead>
          <tbody>
            {children.map((child) => (
              <tr key={child.id}>
                <th scope="row">
                  {child.id}
                  <small>{child.householdId}</small>
                </th>
                <td aria-label={child.visits[wave].months + " meses"} title={child.visits[wave].months + " meses"}>
                  {child.ageYears}a {child.visits[wave].months % 12}m
                </td>
                <td>{child.visits[wave].sex}</td>
                {history &&
                  child.visits.map((v, i) => (
                    <td key={i} data-current={i === wave}>
                      {outcome === "state" ? <Category state={child.states[i]} /> : visitValue(v, outcome)}
                    </td>
                  ))}
                {view === "current" &&
                  visitFields.map((field) => <td key={field}>{visitValue(child.visits[wave], field)}</td>)}
                {view === "home" &&
                  responses.map((id) => (
                    <td key={id}>
                      {child.household[id] === null ? (
                        <Category state={null} />
                      ) : child.household[id] ? (
                        "Sí"
                      ) : (
                        "No"
                      )}
                    </td>
                  ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
