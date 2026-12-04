import { useState } from "react";
import { type Row, type Tables, contextAt, environmentAt } from "./model";
import { labels, surveyLabels, num, when } from "./analysis";

const groups = ["Antropometría", "Encuesta del hogar", "Entorno del comedor"];
const cols = [
  ["Estado al corte", "Fecha", "Sede al medir", "Edad (días)", "Peso (kg)", "Talla (cm)", "IMC (kg/m²)"],
  ["Estado al corte", "Encuesta", "Integrantes", "Menores", "Cuartos", "Ingreso nominal", "Mes del ingreso"],
  ["NDVI", "Período del NDVI", "Superficie (°C)", "Período de temperatura"],
];
const hints = [
  "Las mediciones de otra sede o fuera de la ventana de 90 días figuran como antecedentes. El IMC es aritmético. La clasificación por edad está pendiente.",
  "Se muestra la última encuesta del hogar vigente al corte, con una ventana de 180 días. Los hermanos repiten sus datos. No sumes ingresos ni integrantes por niño.",
  "Los indicadores se repiten por sede y corresponden al último período disponible en un radio de 1 km. No describen el domicilio del niño.",
];
export function Matrix({
  tables,
  date,
  rows,
  open,
}: {
  tables: Tables;
  date: string;
  rows: Row[];
  open: (id: string) => void;
}) {
  const [group, setGroup] = useState(0);
  function cells(r: Row) {
    const a = r.assessment,
      h = r.survey;
    if (group === 0)
      return [
        labels[r.assessmentStatus],
        when(a?.assessment_date_raw),
        a ? contextAt(tables, a).site?.dining_site_id : "—",
        num(a?.age_days),
        num(a?.weight_kg),
        num(a?.length_height_cm),
        num(a?.bmi_kg_m2),
      ];
    if (group === 1)
      return [
        surveyLabels[r.surveyStatus],
        when(h?.survey_date),
        num(h?.household_size),
        num(h?.household_minors_count),
        num(h?.sleeping_rooms_count),
        h?.income_response_status === "REPORTED"
          ? h.income_currency + " " + num(h.household_income_amount)
          : h?.income_response_status === "REFUSED"
            ? "No responde"
            : "—",
        when(h?.income_reference_month?.slice(0, 7)),
      ];
    const env = environmentAt(tables, r.site.dining_site_id, date);
    return ["NDVI_MEAN", "LST_MEAN_C"].flatMap((code) => {
      const e = env.find((item) => item.indicator_code === code);
      return [num(e?.value), e ? when(e.period_start) + " – " + when(e.period_end) : "—"];
    });
  }
  return (
    <section className="panel">
      <div className="boxhead">
        <h2>Una fila por niño</h2>
        <span className="subTag">
          {rows.length} filas · {when(date)}
        </span>
      </div>
      <div className="switches">
        {groups.map((name, i) => (
          <button key={name} onClick={() => setGroup(i)} aria-pressed={i === group}>
            {name}
          </button>
        ))}
      </div>
      <p className="footNote">{hints[group]}</p>
      <div className="tableWrap">
        <table className="dataTable matrixTable">
          <thead>
            <tr>
              {["Niño", "Sede al corte", "Hogar al corte", ...cols[group]].map((c) => (
                <th key={c}>{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.child.child_id}>
                <td>
                  <button className="textLink" onClick={() => open(r.child.child_id)}>
                    {r.child.child_id}
                  </button>
                </td>
                <td>{r.site.dining_site_id}</td>
                <td>{r.householdId ?? "—"}</td>
                {cells(r).map((v, i) => (
                  <td key={i}>{v}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="footNote">
        {rows.length
          ? "Seleccioná un código para ver la historia individual. «Exportar corte» reúne los tres bloques en un CSV con las fechas y los estados. El guion indica ausencia de valor."
          : "No hay niños vinculados en esta selección."}
      </p>
    </section>
  );
}
