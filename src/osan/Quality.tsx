"use client";

import { useState } from "react";
import model from "./dictionary.json";
import { browserMode } from "./mode";
import { ASSESSMENT_WINDOW, SURVEY_WINDOW, type Row, type Tables } from "./model";
import styles from "./quality.module.css";

type Entry = { at: string; action: string; entity: string; reason: string; actor?: string; origin?: string };
type QualityProps = { tables: Tables; rows: Row[]; date: string; audit: Entry[]; publicOnly?: boolean };
const sections = ["Cobertura y método", "Diccionario", browserMode ? "Registro de cambios" : "Auditoría"];
const tableLabels: Record<string, string> = {
  children: "Niños",
  dining_sites: "Comedores",
  child_assignments: "Vínculos con comedores",
  child_household_memberships: "Vínculos con hogares",
  assessments: "Evaluaciones",
  household_surveys: "Encuestas",
  site_environment: "Ambiente",
};
const stamp = new Intl.DateTimeFormat("es-AR", {
  timeZone: "America/Argentina/Cordoba",
  dateStyle: "short",
  timeStyle: "short",
});

export function Quality({ tables, rows, date, audit, publicOnly }: QualityProps) {
  const [section, setSection] = useState(0);
  if (publicOnly) {
    return (
      <div className={styles.wrapper}>
        <Method rows={rows} date={date} publicOnly />
      </div>
    );
  }
  return (
    <div className={styles.wrapper}>
      <div className={styles.switcher} role="group" aria-label="Secciones de metodología y calidad">
        {sections.map((label, index) => (
          <button type="button" key={label} aria-pressed={section === index} onClick={() => setSection(index)}>
            {label}
          </button>
        ))}
      </div>
      {section === 0 && <Method rows={rows} date={date} />}
      {section === 1 && <Dictionary />}
      {section === 2 && <Audit tables={tables} audit={audit} />}
    </div>
  );
}

function Method({ rows, date, publicOnly }: Pick<QualityProps, "rows" | "date" | "publicOnly">) {
  const households = [...new Map(rows.filter((r) => r.householdId).map((row) => [row.householdId, row])).values()];
  const assessments = rows.map((r) => r.assessmentStatus);
  const surveys = households.map((r) => r.surveyStatus);
  const counts = [
    ["Elegible", "valid"],
    ["Fuera de plazo", "expired"],
    ["Medición en otra sede", "transferred"],
    ["Fecha incierta", "uncertain"],
    ["Calidad insuficiente", "invalid"],
    ["Sin registro al corte", "missing"],
  ];
  const unlinked = rows.filter((r) => !r.householdId).length;
  return (
    <>
      <div className={styles.grid}>
        <section className={`panel ${styles.box}`}>
          <h2>Disponibilidad al {date.split("-").reverse().join("/")}</h2>
          <p>Cada niño y cada hogar vinculado cuentan una vez dentro de los filtros elegidos.</p>
          <table className={styles.counts}>
            <thead>
              <tr>
                <th>Estado</th>
                <th>Niños</th>
                <th>Hogares</th>
              </tr>
            </thead>
            <tbody>
              {counts.map(([title, status]) => (
                <tr key={status}>
                  <th scope="row">{title}</th>
                  <td>{assessments.filter((value) => value === status).length}</td>
                  <td>
                    {status === "transferred" ? (
                      <span aria-label="No aplica">—</span>
                    ) : (
                      surveys.filter((value) => value === status).length
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">Total</th>
                <td>{rows.length}</td>
                <td>{households.length}</td>
              </tr>
            </tfoot>
          </table>
          {unlinked > 0 && (
            <p>
              Hay {unlinked} {unlinked === 1 ? "niño" : "niños"} sin hogar vinculado al corte.
            </p>
          )}
        </section>
        <section className={`panel ${styles.box}`}>
          <h2>Cómo se calcula la cobertura</h2>
          <p>
            Se divide el número elegible por el total de su columna. Con un total de cero, la proporción queda sin
            definir.
          </p>
          <h3>Evaluación por niño · {ASSESSMENT_WINDOW} días</h3>
          <p>
            Se toma la última medición válida de peso y talla con fecha exacta hasta el corte. Para contar en la
            cobertura debe corresponder al comedor vigente y estar dentro del plazo.
          </p>
          <h3>Encuesta por hogar · {SURVEY_WINDOW} días</h3>
          <p>
            Se toma la última encuesta válida con fecha exacta hasta el corte del hogar vigente. Dos hermanos pueden
            compartir la misma encuesta.
          </p>
          <p className={styles.note}>
            Los plazos incluyen el último día y son parámetros ilustrativos del modelo v{model.version}.
          </p>
        </section>
      </div>
      <section className={`panel ${styles.box}`}>
        <h2>{publicOnly ? "Cómo interpretar los resultados" : "Cómo interpretar las trayectorias"}</h2>
        <p>
          El niño es la unidad individual. El hogar y la sede del comedor aportan contextos compartidos. Al agrupar por
          sede, los resultados describen al conjunto y no permiten inferir la situación de cada persona.
        </p>
        <details>
          <summary>Fechas, vínculos y correcciones</summary>
          <p>
            Se distinguen la fecha de observación, el período al que refiere el dato y la fecha de carga. Cada vínculo
            rige desde su inicio hasta el día anterior a su fin. Una encuesta posterior al pesaje actualiza el corte y
            conserva el contexto del pesaje.
          </p>
          <p>
            La historia se reconstruye con la revisión vigente hoy, incluso para cargas tardías. Una corrección conserva
            la versión anterior y cuenta como una sola visita. El modo «qué se sabía entonces» queda pendiente. Las
            fechas parciales se conservan sin asignarles un día.
          </p>
        </details>
        <details>
          <summary>Seguimiento e interpretación nutricional</summary>
          <p>
            Los cortes sucesivos pueden incluir personas distintas. Para seguir a la misma persona se necesitan dos
            observaciones comparables. Un intervalo sin medición queda abierto. Una diferencia entre cortes no demuestra
            un efecto de la intervención.
          </p>
          <p>
            El IMC se calcula dividiendo el peso en kilogramos por la talla en metros al cuadrado. Los puntajes z de
            talla para la edad e IMC para la edad requieren una referencia y un cálculo validados. Quedan pendientes las
            clasificaciones y las prevalencias clínicas.
          </p>
        </details>
        <details>
          <summary>Condiciones del hogar y entorno del comedor</summary>
          <p>
            Se conservan la moneda, el mes de referencia y la falta de respuesta del ingreso. El cero declarado se
            distingue de un dato faltante. Comparar poder adquisitivo requiere ajustar por precios. La escala de
            inseguridad alimentaria está pendiente de selección.
          </p>
          <p>
            El índice NDVI describe el verdor y la temperatura corresponde a la superficie. Se toma, por indicador, el
            último período cerrado y disponible en un radio de 1.000 m. Para cada pesaje se usa su fecha y sede. Este
            contexto no describe el domicilio del niño.
          </p>
        </details>
        <details>
          <summary>Alcance de la demostración</summary>
          <p>
            Todos los registros son ficticios. La muestra permite probar relaciones y faltantes. No representa a la
            población del Banco. Las variables propuestas requieren contrastarse con las bases autorizadas. El
            procesamiento satelital automático queda pendiente.
          </p>
          {publicOnly ? (
            <p>
              Esta vista muestra resultados agregados y cortes sucesivos. Los grupos pequeños se muestran porque todos
              los datos son simulados. Para publicar estadísticas reales se necesitan reglas de confidencialidad.
            </p>
          ) : (
            <p>
              {browserMode
                ? "Los formularios y el registro de cambios funcionan en la sesión de esta pestaña. Los datos ingresados no se transmiten al servidor ni se comparten con otros usuarios."
                : "Los formularios actualizan la base de demostración en esta computadora. Las sesiones locales usan el mismo perfil de prueba."}{" "}
              El CRM está sin conectar. Esta versión no verifica identidades ni implementa permisos institucionales. Usá
              solo datos ficticios.
            </p>
          )}
        </details>
      </section>
    </>
  );
}

function normalize(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function Dictionary() {
  const [query, setQuery] = useState("");
  const [table, setTable] = useState("");
  const needle = normalize(query.trim());
  const matches = model.tables
    .filter((t) => !table || table === t.name)
    .map((t) => ({
      ...t,
      fields: t.fields.filter((f) =>
        normalize([tableLabels[t.name], t.name, f.name, f.label, f.unit, f.description].join(" ")).includes(needle),
      ),
    }))
    .filter((t) => t.fields.length);
  const total = matches.reduce((count, t) => count + t.fields.length, 0);
  return (
    <section className={`panel ${styles.box}`}>
      <h2>Diccionario de variables · v{model.version}</h2>
      <p>
        Incluye los siete conjuntos de datos del modelo propuesto, con independencia de los filtros del corte. Algunas
        variables están reservadas para futuras integraciones.
      </p>
      <div className={styles.search}>
        <label>
          Buscar variable
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Nombre, descripción o unidad"
            type="search"
            autoComplete="off"
          />
        </label>
        <label>
          Conjunto de datos
          <select value={table} onChange={(e) => setTable(e.target.value)}>
            <option value="">Todos</option>
            {model.tables.map((t) => (
              <option key={t.name} value={t.name}>
                {tableLabels[t.name]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p role="status">
        {total
          ? `${total} ${total === 1 ? "campo" : "campos"}`
          : "Sin coincidencias. Probá con otro término o conjunto."}
      </p>
      {matches.map((t) => (
        <details key={t.name + (needle || table ? "-filtered" : "")} open={!!(needle || table)}>
          <summary>
            {tableLabels[t.name]} · {t.fields.length}
          </summary>
          <p>{t.grain} por fila.</p>
          <dl className={styles.fields}>
            {t.fields.map((f) => (
              <div key={f.name}>
                <dt>
                  {f.label}
                  <code>{f.name}</code>
                </dt>
                <dd>
                  {f.unit && <strong>{f.unit} · </strong>}
                  {f.description || f.rule}
                  {f.options.length > 0 && <code>{f.options.join(" · ")}</code>}
                </dd>
              </div>
            ))}
          </dl>
        </details>
      ))}
    </section>
  );
}

function Audit({ tables, audit }: Pick<QualityProps, "tables" | "audit">) {
  const events = tables.assessments.filter((a) => a.revision_status === "CURRENT");
  const surveys = tables.household_surveys.filter((s) => s.revision_status === "CURRENT");
  const revisions = [...tables.assessments, ...tables.household_surveys].filter(
    (r) => r.revision_status === "SUPERSEDED",
  ).length;
  const partial =
    events.filter((a) => a.assessment_date_precision !== "EXACT").length +
    surveys.filter((s) => s.survey_date_precision !== "EXACT").length;
  const totals = [
    ["Evaluaciones vigentes", events.length],
    ["Encuestas vigentes", surveys.length],
    ["Fechas sin día exacto", partial],
    ["Revisiones reemplazadas", revisions],
    ["Sedes sin coordenadas", tables.dining_sites.filter((s) => s.latitude === null || s.longitude === null).length],
  ];
  return (
    <section className={`panel ${styles.box}`}>
      <h2>{browserMode ? "Historial de la simulación" : "Historial de toda la base"}</h2>
      <p>Abarca todas las fechas y sedes de la demostración. Los filtros del corte no se aplican aquí.</p>
      <dl className={styles.totals}>
        {totals.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <h3>{browserMode ? "Cambios de esta pestaña" : "Cambios guardados en esta computadora"}</h3>
      <p>
        {browserMode
          ? "El registro se conserva durante la sesión de esta pestaña."
          : "La muestra inicial se incorporó en una sola operación."}{" "}
        Las fechas y horas de carga se muestran en el horario de Córdoba. El perfil de prueba no identifica a una
        persona.
      </p>
      {!audit.length && <p>Todavía no hay movimientos registrados.</p>}
      <ol className={styles.entries}>
        {audit.map((entry, i) => (
          <li key={entry.at + i}>
            <div>
              <time dateTime={entry.at}>{stamp.format(new Date(entry.at))}</time>
              <p>{entry.actor}</p>
            </div>
            <div>
              <strong>
                {entry.action} · {entry.entity}
              </strong>
              <p>{entry.reason}</p>
              {entry.origin && <code>{entry.origin}</code>}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
