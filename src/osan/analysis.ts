import {
  ASSESSMENT_WINDOW,
  SURVEY_WINDOW,
  contextAt,
  environmentAt,
  daysBetween,
  type Row,
  type Tables,
} from "./model";

export const startDate = "2026-11-19";
export const labels = {
  valid: "Evaluación vigente",
  transferred: "Evaluado en otra sede",
  expired: "Fuera de ventana",
  missing: "Sin evaluación",
  invalid: "Revisar calidad",
  uncertain: "Fecha imprecisa",
} as const;
export const colors = {
  valid: "#0b8978",
  transferred: "#cf8834",
  expired: "#bb624b",
  missing: "#7183bd",
  invalid: "#b25378",
  uncertain: "#71858c",
};
export const surveyLabels = { ...labels, valid: "Encuesta vigente", missing: "Sin encuesta" };
export const statuses = Object.keys(labels) as (keyof typeof labels)[];
export const blank = { site: "", age: "", sex: "", status: "" };
export type Filters = typeof blank;
export function filterRows(rows: Row[], f: Filters) {
  return rows.filter((r) => {
    const a = r.assessment,
      birth = r.child.birth_date,
      date = a?.assessment_date;
    let age = "unknown";
    if (date && birth && a.assessment_date_precision === "EXACT" && r.child.birth_date_precision === "EXACT") {
      const years = Number(date.slice(0, 4)) - Number(birth.slice(0, 4)) - Number(date.slice(5) < birth.slice(5));
      if (years >= 0) age = years < 5 ? "young" : years < 12 ? "school" : years < 18 ? "teen" : "adult";
    }
    return (
      (!f.site || r.site.dining_site_id === f.site) &&
      (!f.sex || r.child.sex_for_growth_reference === f.sex) &&
      (!f.age || age === f.age) &&
      (!f.status || r.assessmentStatus === f.status)
    );
  });
}
export function households(rows: Row[]) {
  return [...new Map(rows.filter((r) => r.householdId).map((r) => [r.householdId, r])).values()];
}
export function count(rows: Row[]) {
  const families = households(rows);
  return {
    n: rows.length,
    h: families.length,
    sites: new Set(rows.map((r) => r.site.dining_site_id)).size,
    assessed: rows.filter((r) => r.assessmentStatus === "valid").length,
    surveyed: families.filter((r) => r.surveyStatus === "valid").length,
  };
}
export function pct(n: number, d: number) {
  return d ? Math.round((100 * n) / d) + " %" : "—";
}
export function when(date: string | null | undefined) {
  return date ? date.split("-").reverse().join("/") : "—";
}
export function num(value: number | null | undefined) {
  return value == null ? "—" : value.toLocaleString("es-AR", { maximumFractionDigits: 2 });
}
export function paired(before: Row[], after: Row[], mode: "children" | "households") {
  const child = mode === "children";
  const key = (r: Row) => (child ? r.child.child_id : r.householdId);
  const event = (r: Row) => (child ? r.assessment?.assessment_event_id : r.survey?.survey_event_id);
  const date = (r: Row) => (child ? r.assessment?.assessment_date : r.survey?.survey_date);
  const valid = (r: Row) => (child ? r.assessmentStatus : r.surveyStatus) === "valid";
  const first = new Map(before.filter(valid).map((r) => [key(r), r]));
  return (child ? after : households(after)).filter(valid).flatMap((r) => {
    const id = key(r),
      a = first.get(id);
    if (!a || !id || event(a) === event(r)) return [];
    if (child) {
      const fields = [
        "anthro_protocol_id",
        "measurement_position",
        "growth_reference_id",
        "growth_algorithm_version",
      ] as const;
      if (!a.assessment?.measurement_position || fields.some((f) => a.assessment?.[f] !== r.assessment?.[f])) return [];
    } else if (a.survey?.survey_instrument_version !== r.survey?.survey_instrument_version) return [];
    const from = date(a),
      to = date(r);
    return from && to && from < to ? [{ id, a, b: r, from, to, days: daysBetween(from, to) }] : [];
  });
}
export function exportRows(t: Tables, rows: Row[], date: string) {
  const header = [
    "datos",
    "corte",
    "niño_id",
    "sede_al_corte",
    "hogar_al_corte",
    "estado_evaluación",
    "evaluación_id",
    "fecha_evaluación",
    "precisión",
    "antigüedad_días",
    "sede_al_medir",
    "hogar_al_medir",
    "encuesta_al_medir",
    "peso_kg",
    "talla_cm",
    "imc_kg_m2",
    "estado_encuesta",
    "encuesta_al_corte",
    "fecha_encuesta",
    "antigüedad_encuesta_días",
    "integrantes",
    "ventana_evaluación_días",
    "ventana_encuesta_días",
    "edad_medición_días",
    "sexo_referencia",
    "protocolo",
    "posición",
    "estado_talla_edad",
    "estado_imc_edad",
    "versión_encuesta",
    "menores",
    "cuartos",
    "agua",
    "saneamiento",
    "tenencia",
    "educación_cuidador",
    "empleo_cuidador",
    "estado_ingreso",
    "ingreso",
    "moneda",
    "mes_ingreso",
    "ndvi_sede_corte",
    "ndvi_inicio",
    "ndvi_fin",
    "ndvi_id",
    "temperatura_superficial_sede_corte_°C",
    "temperatura_inicio",
    "temperatura_fin",
    "temperatura_id",
    "radio_m",
  ];
  const data = rows.map((r) => {
    const a = r.assessment,
      s = r.survey,
      x = a && contextAt(t, a);
    const env = environmentAt(t, r.site.dining_site_id, date);
    const values = (code: string) => {
      const e = env.find((e) => e.indicator_code === code);
      return [e?.value, e?.period_start, e?.period_end, e?.environment_record_id];
    };
    return [
      "SIMULADOS",
      date,
      r.child.child_id,
      r.site.dining_site_id,
      r.householdId,
      labels[r.assessmentStatus],
      a?.assessment_id,
      a?.assessment_date_raw,
      a?.assessment_date_precision,
      r.assessmentDays,
      x?.site?.dining_site_id,
      x?.householdId,
      x?.survey?.household_survey_id,
      a?.weight_kg,
      a?.length_height_cm,
      a?.bmi_kg_m2,
      surveyLabels[r.surveyStatus],
      s?.household_survey_id,
      s?.survey_date_raw,
      r.surveyDays,
      s?.household_size,
      ASSESSMENT_WINDOW,
      SURVEY_WINDOW,
      a?.age_days,
      r.child.sex_for_growth_reference,
      a?.anthro_protocol_id,
      a?.measurement_position,
      a?.height_age_status,
      a?.bmi_age_status,
      s?.survey_instrument_version,
      s?.household_minors_count,
      s?.sleeping_rooms_count,
      s?.water_source,
      s?.sanitation_type,
      s?.housing_tenure,
      s?.caregiver_education_level,
      s?.caregiver_employment_status,
      s?.income_response_status,
      s?.household_income_amount,
      s?.income_currency,
      s?.income_reference_month?.slice(0, 7),
      ...values("NDVI_MEAN"),
      ...values("LST_MEAN_C"),
      env[0]?.buffer_radius_m,
    ];
  });
  return (
    "\uFEFF" +
    [header, ...data]
      .map((line) =>
        line
          .map((v) => {
            let s = typeof v === "number" ? String(v).replace(".", ",") : String(v ?? "");
            if (typeof v === "string" && /^\s*[=+@-]/.test(v)) s = "'" + s;
            return '"' + s.replaceAll('"', '""') + '"';
          })
          .join(";"),
      )
      .join("\r\n")
  );
}
