"use client";

import { useMemo, useState } from "react";
import { predictors, simulate, evaluation } from "./atlasPredict";
import { atlasWaves, formatMetric, type AtlasRow } from "./atlasSchema";
import { Icon } from "./Icon";
import s from "./atlasModel.module.css";

const zero = predictors.map(() => 0);
const number = (n: number, decimals = 1) => n.toFixed(decimals).replace(".", ",");
const signed = (n: number, decimals: number) =>
  (Math.abs(n) < 0.5 * 10 ** -decimals ? "" : n > 0 ? "+" : "−") + number(Math.abs(n), decimals);

function Estimate({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div className={s.estimate}>
      <div>
        {label}
        <strong>{number(value)} %</strong>
      </div>
      <div aria-hidden="true">
        <span style={{ width: value + "%", background: tone }} />
      </div>
    </div>
  );
}

export function AtlasModel({ rows, wave, age }: { rows: AtlasRow[]; wave: number; age: string }) {
  const [shifts, change] = useState(zero);
  const { included, missing, outside, capped, estimates } = useMemo(
    () => simulate(age ? [] : rows, shifts),
    [age, rows, shifts],
  );
  if (!estimates)
    return (
      <p role="status" className={s.empty}>
        {age
          ? "Elegí el grupo completo de 2 a 17 años. El modelo sólo se entrenó para ese conjunto."
          : "En esta selección no hay comedores con todos los datos dentro de los rangos del modelo."}
      </p>
    );
  return (
    <section className={s.model} aria-label="Simulación XGBoost">
      <div className={s.inputs}>
        <header>
          <h2>Variables de contexto</h2>
          <button onClick={() => change(zero)}>
            <Icon name="reset" size={15} />
            Restablecer
          </button>
        </header>
        <p>
          Elegí un cambio para todos los comedores incluidos. La flecha muestra el promedio antes y después.
          Los cambios de porcentajes se expresan en puntos porcentuales (pp).
        </p>
        <div className={s.live} aria-hidden="true">
          Fuera de referencia · Escenario menos base <b>{signed(estimates.difference, 1)} pp</b>
        </div>
        {predictors.map(({ metric, step, limit, unit }, i) => {
          const profile = estimates.profiles[i];
          const label = signed(shifts[i], step < 1 ? 2 : 0) + " " + unit;
          const id = "scenario-" + metric.id;
          return (
            <div key={metric.id} className={s.slider}>
              <label htmlFor={id} title={metric.description}>
                {metric.label}
              </label>
              <b>{label}</b>
              <input
                id={id}
                type="range"
                min={-limit}
                max={limit}
                step={step}
                aria-valuetext={label}
                value={shifts[i]}
                onChange={(e) => {
                  const value = e.target.valueAsNumber;
                  change((current) => current.map((old, k) => (k === i ? value : old)));
                }}
              />
              <span>
                {formatMetric(metric, profile.before)} → {formatMetric(metric, profile.after)}
              </span>
            </div>
          );
        })}
        <p className={s.rule}>
          Cada variable se limita al rango de entrenamiento.{" "}
          {capped > 0 ? (
            <strong>
              Se recortaron cambios en {capped} de {included} comedores.
            </strong>
          ) : (
            "No se recortó ningún cambio."
          )}{" "}
          Algunas combinaciones pueden ser inéditas.
        </p>
      </div>
      <div className={s.output}>
        <div className={s.forecast}>
          <div className={s.stamp}>
            <span>XGBoost · Simulación</span>
            <span>{atlasWaves[wave]} · 2–17 años</span>
          </div>
          <h2>Estado nutricional fuera de referencia</h2>
          <p>
            Porcentaje de niños con categoría simulada baja o alta entre quienes tienen dato. Cada comedor
            pesa igual en este promedio.
          </p>
          <Estimate label="Dato sintético" value={estimates.observed} tone="#91bad1" />
          <Estimate label="Predicción base" value={estimates.baseline} tone="#83e2c5" />
          <Estimate label="Predicción del escenario" value={estimates.scenario} tone="#ffc76a" />
          <div className={s.delta}>
            Escenario menos base <strong aria-live="polite">{signed(estimates.difference, 1)} pp</strong>
          </div>
          <p>
            {included} de {rows.length} comedores incluidos · {missing} con datos faltantes · {outside} fuera
            de rango.
          </p>
        </div>
        <div className={s.check}>
          <h3>Error absoluto medio en la prueba</h3>
          <div>
            <span>
              XGBoost <b>{number(evaluation.mae)} pp</b>
            </span>
            <span>
              Promedio fijo <b>{number(evaluation.baselineMAE)} pp</b>
            </span>
          </div>
          <p>
            Evaluación global de los cuatro cortes en {evaluation.testSites} comedores reservados. Un error
            menor indica mayor precisión en la simulación.
          </p>
          <details>
            <summary>Cómo se evaluó</summary>
            <p>
              Se entrenó con {evaluation.trainSites} comedores. Los {evaluation.testSites} restantes quedaron
              fuera del entrenamiento en todos los cortes. Se evaluaron {evaluation.testCells} pares de
              comedor y corte con datos completos y dentro de rango. El promedio fijo se calculó en el
              entrenamiento.
            </p>
            <p>
              El escenario puede incluir comedores de ambos grupos. Las variables se refieren al mismo corte
              que el resultado. No se evalúa un pronóstico ni se estima la incertidumbre de la diferencia.
            </p>
          </details>
        </div>
      </div>
      <p className={s.limit}>
        <Icon name="info" size={17} /> Este escenario hipotético muestra cómo responde el modelo a datos
        inventados. No estima efectos causales ni sirve para asignar prestaciones.
      </p>
    </section>
  );
}
