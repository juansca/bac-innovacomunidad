import { atlasChildren, atlasMetrics, atlasWaves, type AtlasRow, type AtlasState } from "./atlasData";
import s from "./atlasChildren.module.css";

const labels = {
  reference: ["R", "En referencia"],
  low: ["B", "Por debajo"],
  high: ["A", "Por encima"],
  missing: ["—", "Sin dato"],
};

const responses = ["income", "crowding", "water", "transfer", "assistance"] as const;

function Category({ state }: { state: AtlasState | null }) {
  const key = state ?? "missing";
  const [code, text] = labels[key];
  return (
    <span className={s.badge} data-state={key} title={text} role="img" aria-label={text}>
      {code}
    </span>
  );
}

export function AtlasChildren({ row, wave, age }: { row: AtlasRow; wave: number; age: string }) {
  const children = atlasChildren(row.id, wave, age);
  return (
    <div className={s.wrapper}>
      <div className={s.legend} aria-label="Categorías simuladas">
        {(["reference", "low", "high", null] as const).map((state) => (
          <span key={state ?? "missing"}>
            <Category state={state} />
            {labels[state ?? "missing"][1]}
          </span>
        ))}
      </div>
      <p>
        Edad y respuestas del hogar en {atlasWaves[wave].toLowerCase()}. Los niños de un mismo hogar comparten sus
        respuestas. Cada hogar se cuenta una sola vez en los indicadores.
      </p>
      <div className={s.scroll} tabIndex={0} role="region" aria-label="Tabla desplazable de niños simulados">
        <table className={s.grid} aria-label={"Registros sintéticos de " + row.name}>
          <thead>
            <tr>
              <th scope="col">Niño / hogar</th>
              <th scope="col">Edad</th>
              {atlasWaves.map((period, i) => (
                <th scope="col" key={i} data-current={i === wave} aria-label={period}>
                  {period.slice(0, 3)}
                </th>
              ))}
              {responses.map((id) => (
                <th scope="col" key={id}>
                  {atlasMetrics.find((metric) => metric.id === id)?.label}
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
                <td>{child.ageYears}</td>
                {child.states.map((state, i) => (
                  <td key={i} data-current={i === wave}>
                    <Category state={state} />
                  </td>
                ))}
                {responses.map((id) => (
                  <td key={id}>
                    {child.household[id] === null ? <Category state={null} /> : child.household[id] ? "Sí" : "No"}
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
