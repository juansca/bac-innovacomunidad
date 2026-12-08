"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { saveBrowser } from "./browser";
import { browserMode } from "./mode";
import {
  ASSESSMENT_WINDOW,
  SURVEY_WINDOW,
  contextAt,
  daysBetween,
  snapshot,
  type Assessment,
  type Survey,
  type Tables,
  type Row,
} from "./model";
import s from "./records.module.css";

type Tab = "children" | "households" | "entry";
type Props = {
  tables: Tables;
  rows: Row[];
  date: string;
  tab: Tab;
  selected: string;
  select: (id: string) => void;
  saved: (date: string, tab: Tab, id: string) => void;
};
const kinds = {
  assessment: "Medición",
  survey: "Encuesta",
  transfer: "Cambio de vínculo",
  child: "Alta de niño",
  environment: "Dato ambiental",
};
type Kind = keyof typeof kinds;
type Edit = { action: Kind; id?: string; assessment?: Assessment; survey?: Survey };
type OpenEditor = (edit: Edit) => void;

const words: Record<string, string> = {
  FEMALE: "Femenino",
  MALE: "Masculino",
  NETWORK: "Red",
  WELL: "Pozo",
  OTHER: "Otro",
  SEWER: "Cloaca",
  SEPTIC: "Cámara séptica",
  PIT: "Pozo",
  RENT: "Alquilada",
  EMPLOYED: "Con empleo",
  UNEMPLOYED: "Sin empleo",
  MOTHER: "Madre",
  SECONDARY_COMPLETE: "Secundario completo",
  SECONDARY_INCOMPLETE: "Secundario incompleto",
  PRIMARY_COMPLETE: "Primario completo",
  UNKNOWN: "Sin dato",
  NOT_APPLICABLE: "No corresponde",
  REPORTED: "Declarado",
  REFUSED: "Rehusó responder",
  STANDING: "De pie",
  RECUMBENT: "Acostado",
  DONT_KNOW: "No sabe",
  NOT_COLLECTED: "No relevado",
  TANKER: "Camión cisterna",
  NONE: "Ninguno",
  VALID: "Válido",
  INVALID: "Inválido",
  REJECTED: "Rechazado",
  REVIEW: "Revisar calidad",
  MISSING_INPUT: "Datos insuficientes",
  NOT_CALCULATED: "Cálculo pendiente",
};
const statusLabel = {
  valid: "En ventana",
  expired: "Fuera de ventana",
  transferred: "Comedor anterior",
  missing: "Sin registro",
  invalid: "Revisar calidad",
  uncertain: "Fecha incierta",
};
const label = (v?: string | null) => (v ? (words[v] ?? v) : "Sin dato");
const day = (v?: string | null) => (v ? v.slice(0, 10).split("-").reverse().join("/") : "Sin fecha");
const short = (v?: string | null) => v?.replace(/^DEMO-/, "") ?? "Sin vínculo";
const num = (v?: number | null, suffix = "") =>
  v == null ? "Sin dato" : v.toLocaleString("es-AR", { maximumFractionDigits: 4 }) + suffix;
const stamp = (v?: string | null) =>
  v
    ? new Date(v).toLocaleString("es-AR", {
        timeZone: "America/Argentina/Cordoba",
        dateStyle: "short",
        timeStyle: "short",
      })
    : "Sin fecha";
const ageLabel = (n: number | null) =>
  n == null ? "" : n === 0 ? "Del día de corte" : n === 1 ? "1 día antes del corte" : `${n} días antes del corte`;
const period = (from: string | null, to: string | null, date: string) =>
  `Desde ${day(from)}` + (to && to <= date ? ` hasta antes del ${day(to)}` : " · vigente al corte");
const income = (h: Survey) =>
  h.income_response_status === "REPORTED"
    ? `${h.income_currency ?? ""} ${num(h.household_income_amount)}`
    : label(h.income_response_status);

function Status({ value, missing }: { value: Row["assessmentStatus"]; missing: string }) {
  return (
    <span className={s.status} data-status={value}>
      {value === "missing" ? missing : statusLabel[value]}
    </span>
  );
}

function Pairs({ data }: { data: [string, ReactNode][] }) {
  return (
    <dl className={s.pairs}>
      {data.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function SurveyFacts({ survey: h }: { survey: Survey }) {
  const perRoom =
    h.sleeping_rooms_count > 0 ? num(Number((h.household_size / h.sleeping_rooms_count).toFixed(2))) : "No calculable";
  const perCapita =
    h.income_response_status === "REPORTED" && h.household_income_amount != null && h.household_size > 0
      ? `${h.income_currency ?? ""} ${num(Number((h.household_income_amount / h.household_size).toFixed(2)))}`
      : "No calculable";
  return (
    <Pairs
      data={[
        ["Integrantes", num(h.household_size)],
        ["Menores de 18 años", num(h.household_minors_count)],
        ["Cuartos para dormir", num(h.sleeping_rooms_count)],
        ["Personas por cuarto", perRoom],
        ["Agua", label(h.water_source)],
        ["Saneamiento", label(h.sanitation_type)],
        ["Vivienda", label(h.housing_tenure)],
        ["Ingreso del hogar", income(h)],
        ["Mes del ingreso", h.income_reference_month ? day(h.income_reference_month.slice(0, 7)) : "Sin dato"],
        ["Ingreso por persona", perCapita],
        ["Referente de cuidado", label(h.caregiver_role)],
        ["Educación del referente", label(h.caregiver_education_level)],
        ["Empleo del referente", label(h.caregiver_employment_status)],
      ]}
    />
  );
}

const metrics = {
  weight_kg: ["Peso", "kg"],
  length_height_cm: ["Talla", "cm"],
  bmi_kg_m2: ["IMC", "kg/m²"],
};
function Series({ visits }: { visits: Assessment[] }) {
  const [key, setKey] = useState<keyof typeof metrics>("weight_kg");
  const points = visits
    .flatMap((a) =>
      a.assessment_date &&
      a.assessment_date_precision === "EXACT" &&
      a.measurement_quality_status === "VALID" &&
      a[key] != null
        ? [{ date: a.assessment_date, value: a[key], id: a.assessment_id }]
        : [],
    )
    .reverse();
  const lo = Math.min(...points.map((p) => p.value));
  const hi = Math.max(...points.map((p) => p.value));
  const span = points.length ? daysBetween(points[0].date, points[points.length - 1].date) : 0;
  const pad = Math.max((hi - lo) * 0.34, 0.1);
  const y = (v: number) => (100 * (hi + pad - v)) / (hi - lo + 2 * pad);
  return (
    <div>
      <div className={s.split}>
        <h3>Mediciones en el tiempo</h3>
        <select
          aria-label="Medida del gráfico"
          value={key}
          onChange={(e) => setKey(e.target.value as keyof typeof metrics)}
        >
          {Object.entries(metrics).map(([k, [name, unit]]) => (
            <option key={k} value={k}>
              {name} ({unit})
            </option>
          ))}
        </select>
      </div>
      {points.length ? (
        <>
          <div
            className={s.plot}
            role="img"
            aria-label={`${metrics[key][0]} en ${metrics[key][1]}. ${points.length} observaciones. Valores en el historial.`}
          >
            {(hi === lo ? [lo] : [lo, (lo + hi) / 2, hi]).map((v) => (
              <div className={s.tick} key={v} style={{ top: y(v) + "%" }}>
                <span>{num(v)}</span>
              </div>
            ))}
            {points.map((p) => (
              <div
                key={p.id}
                className={s.point}
                title={`${day(p.date)} · ${num(p.value)} ${metrics[key][1]}`}
                style={{
                  top: y(p.value) + "%",
                  left: (span ? (daysBetween(points[0].date, p.date) / span) * 100 : 50) + "%",
                }}
              />
            ))}
            <div className={s.axis} data-single={!span}>
              <span>{day(points[0].date)}</span>
              {span > 0 && <span>{day(points[points.length - 1].date)}</span>}
            </div>
          </div>
          <p className={s.note}>
            Cada punto representa una visita con fecha exacta y medida válida. No se estiman valores entre visitas.
          </p>
        </>
      ) : (
        <p className={s.note}>No hay mediciones válidas con fecha exacta para este gráfico.</p>
      )}
    </div>
  );
}

function Visit({ a, tables, open }: { a: Assessment; tables: Tables; open: OpenEditor }) {
  const c = contextAt(tables, a);
  const history = tables.assessments.filter(
    (x) => x.assessment_event_id === a.assessment_event_id && x.revision_status === "SUPERSEDED",
  );
  const exact = a.assessment_date_precision === "EXACT" && a.assessment_date;
  return (
    <details className={s.event}>
      <summary>
        <b>{exact ? day(exact) : `${a.assessment_date_raw || "Sin fecha"} · fecha parcial`}</b>
        <span>
          {num(a.weight_kg, " kg")} · {num(a.length_height_cm, " cm")} · IMC {num(a.bmi_kg_m2)}
          {history.length > 0 && " · Corregida"}
        </span>
      </summary>
      <Pairs
        data={[
          ["Edad al medir", num(a.age_days, " días")],
          ["Posición", label(a.measurement_position)],
          ["Calidad", label(a.measurement_quality_status)],
          ["Talla para la edad", label(a.height_age_status)],
          ["IMC para la edad", label(a.bmi_age_status)],
          ["Protocolo", a.anthro_protocol_id],
          ["Registro", a.assessment_id],
          ["Carga · hora de Córdoba", stamp(a.recorded_at)],
          ["Origen", a.import_batch_id ?? a.source_dataset],
        ]}
      />
      {exact ? (
        <>
          <h4>Contexto al medir</h4>
          <p>
            {c.site?.site_name ?? "Sin comedor"} · Hogar {short(c.householdId)}
          </p>
          {c.survey?.survey_date ? (
            <details>
              <summary>
                Encuesta del {day(c.survey.survey_date)} · {daysBetween(c.survey.survey_date, exact)} días antes
              </summary>
              <SurveyFacts survey={c.survey} />
            </details>
          ) : (
            <p className={s.note}>Sin encuesta elegible para esta visita.</p>
          )}
          {c.environment.length ? (
            c.environment.map((e) => (
              <p key={e.environment_record_id} className={s.note}>
                {e.indicator_code === "NDVI_MEAN" ? "Verdor (NDVI)" : "Temperatura superficial"} ·{" "}
                {num(e.value, e.unit === "degC" ? " °C" : "")} · {day(e.period_start)} al {day(e.period_end)} · radio{" "}
                {num(e.buffer_radius_m, " m")} del comedor
              </p>
            ))
          ) : (
            <p className={s.note}>Sin datos ambientales para esa fecha.</p>
          )}
        </>
      ) : (
        <p className={s.note}>Se conserva la fecha original. Se omiten la edad exacta y el cruce temporal.</p>
      )}
      {history.map((x) => (
        <p className={s.note} key={x.assessment_id}>
          Versión reemplazada · {x.assessment_id} · {num(x.weight_kg, " kg")} · {num(x.length_height_cm, " cm")} · carga{" "}
          {stamp(x.recorded_at)}
        </p>
      ))}
      {exact && (
        <button
          type="button"
          className={s.link}
          onClick={() => open({ action: "assessment", id: a.child_id, assessment: a })}
        >
          Corregir medición
        </button>
      )}
    </details>
  );
}

type Detail = { row: Row; tables: Tables; date: string; open: OpenEditor };
function ChildDetail({ row: r, tables, date, open }: Detail) {
  const id = r.child.child_id;
  const current = tables.assessments.filter((x) => x.child_id === id && x.revision_status === "CURRENT");
  const uncertain = current.filter(
    (x) =>
      x.assessment_date_precision !== "EXACT" &&
      (!x.assessment_date_lower || x.assessment_date_lower <= date) &&
      (!x.assessment_date_upper || x.assessment_date_upper > date),
  );
  const visits = current
    .filter((x) => (x.assessment_date_upper ?? x.assessment_date ?? "9999") <= date)
    .sort((a, b) => (b.assessment_date_upper ?? "").localeCompare(a.assessment_date_upper ?? ""));
  const memberships = tables.child_household_memberships.filter(
    (x) => x.child_id === id && x.valid_from && x.valid_from <= date,
  );
  return (
    <>
      <div className={s.split}>
        <div>
          <h2>{id}</h2>
          <p className={s.note}>
            {r.site.site_name} · Hogar {short(r.householdId)}
          </p>
        </div>
        <button className="btn primary" onClick={() => open({ action: "assessment", id })}>
          Nueva medición
        </button>
      </div>
      <Pairs
        data={[
          ["Nacimiento", day(r.child.birth_date)],
          ["Sexo de referencia", label(r.child.sex_for_growth_reference)],
          [
            `Medición · ${ASSESSMENT_WINDOW} días`,
            <div key="m">
              <Status value={r.assessmentStatus} missing="Sin medición" />
              <div className={s.note}>{ageLabel(r.assessmentDays)}</div>
            </div>,
          ],
          [
            `Encuesta · ${SURVEY_WINDOW} días`,
            <div key="h">
              <Status value={r.surveyStatus} missing="Sin encuesta" />
              <div className={s.note}>{ageLabel(r.surveyDays)}</div>
            </div>,
          ],
        ]}
      />
      {r.assessmentStatus === "transferred" && (
        <p className={s.note}>
          La última medición corresponde al comedor anterior y queda fuera de la cobertura actual.
        </p>
      )}
      {visits.length ? (
        <>
          <Series key={id} visits={visits} />
          <section>
            <h3>Historial de mediciones · {visits.length}</h3>
            <p className={s.note}>
              Se incluye cada visita una sola vez. El IMC está en kg/m² y no expresa una clasificación nutricional.
            </p>
            {visits.map((a) => (
              <Visit key={a.assessment_id} a={a} tables={tables} open={open} />
            ))}
          </section>
        </>
      ) : (
        <p className={s.notice}>Sin mediciones fechadas hasta este corte. El niño permanece en el padrón.</p>
      )}
      {uncertain.length > 0 && (
        <section>
          <h3>Fecha por precisar</h3>
          <p className={s.note}>
            No se puede saber si estos registros son anteriores al corte. Quedan fuera de la cobertura.
          </p>
          {uncertain.map((a) => (
            <Visit key={a.assessment_id} a={a} tables={tables} open={open} />
          ))}
        </section>
      )}
      <section>
        <h3>Situación del hogar al corte</h3>
        {r.survey ? (
          <details className={s.event}>
            <summary>
              <b>{day(r.survey.survey_date)}</b>
              <span>
                {short(r.survey.household_id)} · {statusLabel[r.surveyStatus]}
              </span>
            </summary>
            <SurveyFacts survey={r.survey} />
          </details>
        ) : (
          <p className={s.note}>Sin encuesta disponible para el hogar vigente.</p>
        )}
      </section>
      <section>
        <div className={s.split}>
          <h3>Historia de vínculos</h3>
          <button className={s.link} onClick={() => open({ action: "transfer", id })}>
            Cambiar vínculo
          </button>
        </div>
        <div className={s.links}>
          {tables.child_assignments
            .filter((x) => x.child_id === id && x.valid_from && x.valid_from <= date)
            .map((a) => (
              <p key={a.assignment_id}>
                <b>Comedor {short(a.dining_site_id)}</b> · {period(a.valid_from, a.valid_to, date)}
              </p>
            ))}
          {memberships.map((m) => (
            <details key={m.membership_id}>
              <summary>
                <b>Hogar {short(m.household_id)}</b> · {period(m.valid_from, m.valid_to, date)}
              </summary>
              <SurveyHistory
                householdId={m.household_id}
                tables={tables}
                date={date}
                from={m.valid_from}
                to={m.valid_to}
                open={open}
              />
            </details>
          ))}
        </div>
      </section>
    </>
  );
}

function SurveyHistory({
  tables,
  householdId,
  date,
  from,
  to,
  open,
}: {
  tables: Tables;
  householdId: string;
  date: string;
  from?: string | null;
  to?: string | null;
  open: OpenEditor;
}) {
  const surveys = tables.household_surveys
    .filter(
      (x) =>
        x.household_id === householdId &&
        x.revision_status === "CURRENT" &&
        x.survey_date &&
        x.survey_date <= date &&
        (!from || x.survey_date >= from) &&
        (!to || x.survey_date < to),
    )
    .sort((a, b) => (b.survey_date ?? "").localeCompare(a.survey_date ?? ""));
  return surveys.length ? (
    surveys.map((h) => {
      const history = tables.household_surveys.filter(
        (x) => x.survey_event_id === h.survey_event_id && x.revision_status === "SUPERSEDED",
      );
      return (
        <details key={h.household_survey_id} className={s.event}>
          <summary>
            <b>{day(h.survey_date)}</b>
            <span>
              {num(h.household_size, " integrantes")} · {income(h)}
              {history.length > 0 && " · Corregida"}
            </span>
          </summary>
          <SurveyFacts survey={h} />
          <p className={s.note}>
            {h.household_survey_id} · {h.survey_instrument_version} · carga {stamp(h.recorded_at)} (hora de Córdoba)
          </p>
          <p className={s.note}>
            {h.import_batch_id ?? h.source_dataset} · {label(h.survey_quality_status)}
          </p>
          {history.map((x) => (
            <details key={x.household_survey_id}>
              <summary>Versión reemplazada · {stamp(x.recorded_at)}</summary>
              <SurveyFacts survey={x} />
            </details>
          ))}
          {h.survey_date_precision === "EXACT" && (
            <button className={s.link} onClick={() => open({ action: "survey", id: householdId, survey: h })}>
              Corregir encuesta
            </button>
          )}
        </details>
      );
    })
  ) : (
    <p className={s.note}>Sin encuestas con fecha exacta en este período.</p>
  );
}

function HouseholdDetail({
  row: r,
  date,
  tables,
  open,
  householdId,
}: Omit<Detail, "row"> & { row?: Row; householdId?: string }) {
  const id = householdId ?? r!.householdId!;
  return (
    <>
      <div className={s.split}>
        <div>
          <h2>{id}</h2>
          {r && <Status value={r.surveyStatus} missing="Sin encuesta" />}
        </div>
        <button className="btn primary" onClick={() => open({ action: "survey", id })}>
          Nueva encuesta
        </button>
      </div>
      {!r && (
        <p className={s.notice}>Sin niños vinculados al corte. Este hogar queda fuera de los indicadores del padrón.</p>
      )}
      {r?.survey && (
        <section>
          <h3>Encuesta seleccionada al corte · {day(r.survey.survey_date)}</h3>
          <p className={s.note}>
            {ageLabel(r.surveyDays)} · Ventana de {SURVEY_WINDOW} días
          </p>
          <SurveyFacts survey={r.survey} />
          <p className={s.note}>
            Los ingresos son nominales y corresponden al mes indicado. No se ajustan por inflación.
          </p>
        </section>
      )}
      <section>
        <h3>Historial de encuestas</h3>
        <p className={s.note}>
          La encuesta pertenece al hogar y se cuenta una vez, aunque haya varios niños vinculados.
        </p>
        <SurveyHistory tables={tables} date={date} householdId={id} open={open} />
      </section>
      <section>
        <h3>Niños vinculados por período</h3>
        <p className={s.note}>Historial completo del hogar hasta la fecha de corte.</p>
        <div className={s.links}>
          {tables.child_household_memberships
            .filter((m) => m.household_id === id && m.valid_from && m.valid_from <= date)
            .map((m) => (
              <p key={m.membership_id}>
                <b>{short(m.child_id)}</b> · {period(m.valid_from, m.valid_to, date)}
              </p>
            ))}
        </div>
      </section>
    </>
  );
}

export function Records(props: Props) {
  return <Directory key={props.tab + props.date} {...props} />;
}

function Directory(props: Props) {
  const { tab, rows, tables, date, selected, select } = props;
  const [query, search] = useState("");
  const [edit, setEdit] = useState<Edit | null>(tab === "entry" ? { action: "assessment" } : null);
  const choose = (v: Edit | null) => {
    setEdit(v);
    window.scrollTo({ top: 0 });
  };
  if (edit)
    return (
      <div className={s.editor}>
        {tab === "entry" ? (
          <div className={s.choices}>
            {Object.entries(kinds).map(([key, text]) => (
              <button
                className="btn"
                key={key}
                aria-pressed={edit.action === key}
                onClick={() => setEdit({ action: key as Kind })}
              >
                {text}
              </button>
            ))}
          </div>
        ) : (
          <button className={s.link} onClick={() => choose(null)}>
            ← Volver a la ficha
          </button>
        )}
        <Form
          key={edit.action}
          edit={edit}
          tables={tables}
          date={date}
          saved={(...args) => {
            choose(tab === "entry" ? { action: "assessment" } : null);
            props.saved(...args);
          }}
        />
      </div>
    );
  const child = tab === "children";
  const recordId = (r: Row) => (child ? r.child.child_id : r.householdId);
  const match = (id: string | null) => id?.toUpperCase().includes(query.trim().toUpperCase());
  const entries = [...new Map(rows.map((r) => [recordId(r), r])).entries()].filter(([id]) => match(id));
  const population = child ? [] : snapshot(tables, date);
  const archived = child
    ? []
    : [
        ...new Set(
          tables.household_surveys
            .filter(
              (h) =>
                h.survey_date &&
                h.survey_date <= date &&
                match(h.household_id) &&
                !population.some((r) => r.householdId === h.household_id),
            )
            .map((h) => h.household_id),
        ),
      ];
  const archiveId = archived.includes(selected) ? selected : null;
  const active = archiveId ? null : (entries.find(([id]) => id === selected) ?? entries[0]);
  const Detail = child ? ChildDetail : HouseholdDetail;
  return (
    <div className={s.directory}>
      <section className={s.index}>
        <label>
          Buscar por código
          <input
            type="search"
            autoComplete="off"
            maxLength={24}
            value={query}
            placeholder={child ? "Ej. N005" : "Ej. H01"}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <div className={s.list}>
          {entries.map(([id, r]) => (
            <button key={id} aria-pressed={id === active?.[0]} onClick={() => select(id!)}>
              <b>{short(id)}</b>
              <Status
                value={child ? r.assessmentStatus : r.surveyStatus}
                missing={child ? "Sin medición" : "Sin encuesta"}
              />
              <span>
                {child
                  ? r.site.site_name
                  : r.survey?.survey_date
                    ? `Encuesta · ${day(r.survey.survey_date)}`
                    : "Hogar sin encuesta"}
              </span>
            </button>
          ))}
        </div>
        {archived.length > 0 && (
          <details className={s.archive} open={!!archiveId}>
            <summary>Hogares fuera del padrón · {archived.length}</summary>
            <p className={s.note}>Archivo de encuestas. Solo aplican la fecha y el código.</p>
            {archived.map((id) => (
              <button className={s.link} key={id} onClick={() => select(id)}>
                {short(id)}
              </button>
            ))}
          </details>
        )}
      </section>
      <article className={s.ficha} key={archiveId ?? active?.[0]}>
        {archiveId ? (
          <HouseholdDetail householdId={archiveId} tables={tables} date={date} open={choose} />
        ) : active ? (
          <Detail row={active[1]} tables={tables} date={date} open={choose} />
        ) : (
          <p>No hay coincidencias. Revisá el código, la fecha de corte o los filtros.</p>
        )}
      </article>
    </div>
  );
}

const actionInfo: Record<Kind, [string, string, string]> = {
  assessment: ["Nueva medición", "Fecha de medición", "El comedor y el hogar se resuelven a la fecha en que se midió."],
  survey: [
    "Nueva encuesta",
    "Fecha de encuesta",
    "Esta ficha abreviada se guarda en el hogar. No requiere pesaje ni releva empleo, educación o tenencia de la vivienda.",
  ],
  transfer: [
    "Cambio de vínculo",
    "Fecha del cambio",
    "El nuevo vínculo rige desde ese día. Se conserva el tramo anterior.",
  ],
  child: [
    "Alta de niño",
    "Inicio del vínculo",
    "Se genera un código de demostración y se asocia a un hogar y un comedor.",
  ],
  environment: ["Dato ambiental", "Disponible desde", "Valor simulado para un radio de 1 km alrededor del comedor."],
};
function Field({ text, children }: { text: string; children: ReactNode }) {
  return (
    <label>
      {text}
      {children}
    </label>
  );
}
const options = (values: string[]) =>
  values.map((v) => (
    <option key={v} value={v}>
      {label(v)}
    </option>
  ));

function Form({ edit, tables, date, saved }: Pick<Props, "tables" | "date" | "saved"> & { edit: Edit }) {
  const { action, id, assessment: a, survey: h } = edit;
  const [title, time, hint] = actionInfo[action];
  const supersedes = a?.assessment_id ?? h?.household_survey_id;
  const [when, setWhen] = useState(a?.assessment_date ?? h?.survey_date ?? date);
  const [childId, setChildId] = useState(id ?? "");
  const [incomeStatus, setIncomeStatus] = useState<string>(h?.income_response_status ?? "NOT_COLLECTED");
  const [ndvi, setNdvi] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Argentina/Cordoba" }).format(new Date());
  const current = childId && when ? snapshot(tables, when).find((x) => x.child.child_id === childId) : undefined;
  const households = [...new Set(tables.child_household_memberships.map((m) => m.household_id))].sort();
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const fields = new FormData(e.currentTarget);
    const data: Record<string, string | number> = { action, date: when };
    for (const [name, value] of fields.entries()) {
      if (value !== "")
        data[name] = ["weight", "height", "size", "minors", "rooms", "income", "value"].includes(name)
          ? Number(value)
          : String(value);
    }
    if (supersedes) data.supersedes = supersedes;
    if (action === "assessment" || action === "transfer") data.childId = childId;
    if (action === "survey" && id) data.householdId = id;
    setError("");
    setBusy(true);
    try {
      let result: { id: string };
      if (browserMode) {
        result = saveBrowser(data);
      } else {
        const response = await fetch("/api/osan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        });
        const body = await response.json();
        if (!response.ok) {
          setError(body.error || "No se pudo guardar. Revisá los datos.");
          return;
        }
        result = body;
      }
      const next = when > date ? when : date;
      if (action === "survey") {
        saved(next, "households", String(data.householdId));
      } else if (action === "environment") saved(when, "entry", "");
      else saved(next, "children", action === "child" ? result.id : childId);
    } catch (cause) {
      setError(
        browserMode && cause instanceof Error
          ? cause.message
          : "No se pudo confirmar el guardado. Revisá el historial antes de volver a intentar.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className={s.form} onSubmit={submit} autoComplete="off">
      <header>
        <h2>{supersedes ? `Corregir ${kinds[action].toLowerCase()}` : title}</h2>
        <p className={s.note}>
          {supersedes ? "La revisión conserva la fecha y la versión anterior del registro." : hint}
        </p>
      </header>
      <div className={s.notice}>
        Ingresá solo datos ficticios.{" "}
        {browserMode
          ? "Los cambios quedan en la sesión de esta pestaña. El formulario no envía datos al servidor."
          : "Los cambios se guardan en la base local de esta computadora."}
      </div>
      <fieldset disabled={busy} className={s.fields}>
        <Field text={time}>
          <input
            type="date"
            required
            max={today}
            value={when}
            readOnly={!!supersedes}
            onChange={(e) => setWhen(e.target.value)}
          />
        </Field>
        {(action === "assessment" || action === "transfer") && (
          <>
            <Field text="Niño">
              <select value={childId} required disabled={!!id} onChange={(e) => setChildId(e.target.value)}>
                <option value="">Elegí un código</option>
                {tables.children.map((c) => (
                  <option key={c.child_id}>{c.child_id}</option>
                ))}
              </select>
            </Field>
            {childId && (
              <p className={s.full}>
                {current
                  ? `${current.site.site_name} · Hogar ${short(current.householdId)} al ${day(when)}`
                  : "Sin vínculo registrado en esa fecha."}
              </p>
            )}
          </>
        )}
        {action === "assessment" && (
          <>
            <Field text="Peso (kg)">
              <input
                type="number"
                required
                name="weight"
                min="0.1"
                max="300"
                step="0.01"
                defaultValue={a?.weight_kg ?? ""}
              />
            </Field>
            <Field text="Longitud o talla (cm)">
              <input
                type="number"
                required
                name="height"
                min="20"
                max="240"
                step="0.1"
                defaultValue={a?.length_height_cm ?? ""}
              />
            </Field>
            <Field text="Posición">
              <select name="position" defaultValue={a?.measurement_position ?? "STANDING"}>
                {options(["STANDING", "RECUMBENT"])}
              </select>
            </Field>
          </>
        )}
        {action === "child" && (
          <>
            <Field text="Fecha de nacimiento ficticia">
              <input type="date" name="birthDate" required max={when} />
            </Field>
            <Field text="Sexo de referencia">
              <select name="sex" required>
                <option value="">Elegí una opción</option>
                {options(["FEMALE", "MALE"])}
              </select>
            </Field>
          </>
        )}
        {(action === "child" || action === "transfer" || action === "environment") && (
          <Field text={action === "transfer" ? "Comedor desde esa fecha" : "Comedor"}>
            <select
              name="siteId"
              key={current?.site.dining_site_id}
              required
              defaultValue={current?.site.dining_site_id ?? ""}
            >
              <option value="">Elegí un comedor</option>
              {tables.dining_sites.map((v) => (
                <option key={v.dining_site_id} value={v.dining_site_id}>
                  {v.site_name}
                </option>
              ))}
            </select>
          </Field>
        )}
        {(action === "survey" || action === "transfer" || action === "child") && (
          <Field text={action === "transfer" ? "Hogar desde esa fecha" : "Hogar"}>
            <select
              required
              key={current?.householdId ?? ""}
              name="householdId"
              defaultValue={(action === "survey" ? id : current?.householdId) ?? ""}
              disabled={action === "survey" && !!id}
            >
              <option value="">Elegí un hogar</option>
              {households.map((v) => (
                <option key={v}>{v}</option>
              ))}
              {action !== "survey" && <option value="NEW">Crear un hogar ficticio</option>}
            </select>
          </Field>
        )}
        {action === "survey" && (
          <>
            <Field text="Integrantes">
              <input type="number" required name="size" min="1" max="50" defaultValue={h?.household_size ?? ""} />
            </Field>
            <Field text="Menores de 18 años">
              <input
                type="number"
                required
                name="minors"
                min="0"
                max="50"
                defaultValue={h?.household_minors_count ?? ""}
              />
            </Field>
            <Field text="Cuartos para dormir">
              <input
                type="number"
                required
                name="rooms"
                min="0"
                max="50"
                defaultValue={h?.sleeping_rooms_count ?? ""}
              />
            </Field>
            <Field text="Agua">
              <select name="water" defaultValue={h?.water_source ?? "UNKNOWN"}>
                {options(["NETWORK", "WELL", "TANKER", "OTHER", "UNKNOWN"])}
              </select>
            </Field>
            <Field text="Saneamiento">
              <select name="sanitation" defaultValue={h?.sanitation_type ?? "UNKNOWN"}>
                {options(["SEWER", "SEPTIC", "PIT", "NONE", "OTHER", "UNKNOWN"])}
              </select>
            </Field>
            <Field text="Ingreso del hogar">
              <select name="incomeStatus" value={incomeStatus} onChange={(e) => setIncomeStatus(e.target.value)}>
                {options(["REPORTED", "REFUSED", "DONT_KNOW", "NOT_COLLECTED"])}
              </select>
            </Field>
            {incomeStatus === "REPORTED" && (
              <Field text="Monto total (ARS)">
                <input
                  type="number"
                  required
                  min="0"
                  max="1000000000"
                  step="0.01"
                  name="income"
                  defaultValue={h?.household_income_amount ?? ""}
                />
              </Field>
            )}
            {incomeStatus !== "NOT_COLLECTED" && (
              <Field text="Mes del ingreso">
                <input
                  type="month"
                  required={incomeStatus === "REPORTED"}
                  name="incomeMonth"
                  max={when.slice(0, 7)}
                  defaultValue={h?.income_reference_month?.slice(0, 7) ?? ""}
                />
              </Field>
            )}
          </>
        )}
        {action === "environment" && (
          <>
            <Field text="Inicio del período">
              <input required name="start" type="date" max={when} />
            </Field>
            <Field text="Fin del período">
              <input required name="end" type="date" max={when} />
            </Field>
            <Field text="Indicador">
              <select name="indicator" onChange={(e) => setNdvi(e.target.value === "NDVI_MEAN")}>
                <option value="NDVI_MEAN">Verdor medio (NDVI)</option>
                <option value="LST_MEAN_C">Temperatura superficial media</option>
              </select>
            </Field>
            <Field text={ndvi ? "Valor (−1 a 1)" : "Temperatura (°C)"}>
              <input
                type="number"
                required
                name="value"
                step="any"
                key={String(ndvi)}
                min={ndvi ? -1 : -100}
                max={ndvi ? 1 : 100}
              />
            </Field>
          </>
        )}
        {supersedes && (
          <Field text="Motivo de la corrección">
            <select required name="reason">
              <option value="">Elegí el motivo</option>
              {options(["Error de transcripción", "Revisión de la fuente", "Corrección de unidad"])}
            </select>
          </Field>
        )}
      </fieldset>
      {error && (
        <p role="alert" className={s.error}>
          {error}
        </p>
      )}
      <div>
        <button className="btn primary" type="submit" disabled={busy}>
          {busy ? "Guardando…" : supersedes ? "Guardar corrección" : "Guardar registro"}
        </button>
      </div>
    </form>
  );
}
