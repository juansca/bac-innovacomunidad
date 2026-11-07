"use client";
import { useState } from "react";
import { useAppState } from "@/state/provider";
import { canView } from "@/domain/permissions";
import { LINK_STATUS, type Tone } from "@/domain/labels";
import { Button, Card, Notice, PageHeader, Stat, Table, Tabs, Tag, downloadCSV } from "@/components/ui";
import { checkImport, type CheckedRow, type Classification, type ImportReport, type ImportStatus, type MissingField } from "@/data/import-check";
import { IMPORT_SAMPLE } from "@/data/import-sample";

const CLASSIFICATION: Record<Classification, { text: string; tone: Tone }> = {
  matched: { text: "Coincide con el padrón", tone: "ok" },
  doubtfulDuplicate: { text: "Duplicado dudoso", tone: "warning" },
  duplicateInSample: { text: "Repetida en la planilla", tone: "warning" },
  newRecord: { text: "Nueva", tone: "neutral" },
};

const MISSING_FIELD: Record<MissingField, string> = { phone: "teléfono", address: "dirección", contact: "referente", type: "tipo" };

const statusText = (value: ImportStatus) => (value === "unknown" ? "Sin determinar" : LINK_STATUS[value].text);

const VIEWS: { id: string; title: string; filter: (r: CheckedRow) => boolean }[] = [
  { id: "dudosos", title: "Duplicados dudosos", filter: (r) => r.classification === "doubtfulDuplicate" || r.classification === "duplicateInSample" },
  { id: "faltantes", title: "Faltantes", filter: (r) => r.missingFields.length > 0 },
  { id: "ubicaciones", title: "Ubicaciones sin confirmar", filter: (r) => r.locationIssues.length > 0 },
  { id: "todas", title: "Todas las filas", filter: () => true },
];

const rowRef = (r: CheckedRow) => `${r.source}, fila ${r.rowNumber}`;

export default function ImportPage() {
  const { state: s } = useAppState();
  const [report, setReport] = useState<ImportReport | null>(null);
  const [view, setView] = useState("dudosos");

  if (!canView(s.role, "import")) {
    return (
      <>
        <PageHeader title="Importación de ensayo desde planillas" />
        <Notice tone="warning">La importación la gestiona Coordinación. Cambiá el rol en el selector de arriba.</Notice>
      </>
    );
  }

  const exportReport = () =>
    report &&
    downloadCSV(
      `devolucion-importacion-${s.today}.csv`,
      ["Pestaña", "Fila", "Nombre", "Barrio", "Clasificación", "Coincidencia o candidato", "Faltantes", "Ubicación", "Estado en la planilla", "Estado normalizado"],
      report.rows.map((r) => [r.source, r.rowNumber, r.name, r.neighborhood, CLASSIFICATION[r.classification].text, r.reason, r.missingFields.map((f) => MISSING_FIELD[f]).join(", "), r.locationIssues.join(", "), r.status.original, statusText(r.status.value)]),
    );

  const doubtful = report ? report.counts.doubtfulDuplicate + report.counts.duplicateInSample : 0;

  return (
    <>
      <PageHeader
        title="Importación de ensayo desde planillas"
        subtitle="Simula el paso 2 de la migración, la importación de ensayo: se carga una muestra de las planillas actuales y el sistema devuelve duplicados dudosos, faltantes y ubicaciones sin confirmar, sin tocar el padrón."
      />
      <Notice tone="neutral">El sistema no une dos organizaciones por mera similitud de nombre: señala el caso y lo decide una persona del Banco.</Notice>

      <div className="my-4 flex flex-wrap items-center gap-3">
        <Button onClick={() => setReport(checkImport(IMPORT_SAMPLE, s.organizations))}>Cargar planilla de ejemplo</Button>
        {report && (
          <Button variant="secondary" onClick={exportReport}>
            Exportar devolución (CSV)
          </Button>
        )}
        <p className="text-sm text-tinta-500">Simulación: se procesa una planilla de ejemplo incluida en la demo.</p>
      </div>

      {report && (
        <>
          <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat title="Filas leídas" value={report.rows.length} detail={`${new Set(report.rows.map((r) => r.source)).size} pestañas`} />
            <Stat title="Coinciden con el padrón" value={report.counts.matched} detail="se vinculan, no se duplican" />
            <Stat title="Duplicados dudosos" value={doubtful} detail={`incluye ${report.counts.duplicateInSample} repetidas en la planilla`} tone={doubtful ? "warning" : undefined} />
            <Stat title="Nuevas" value={report.counts.newRecord} detail="altas a confirmar" />
          </div>

          <Tabs tabs={VIEWS.map((v) => ({ ...v, count: report.rows.filter(v.filter).length }))} active={view} onChange={setView} />

          <Table
            rows={report.rows.filter(VIEWS.find((v) => v.id === view)!.filter)}
            rowKey={rowRef}
            empty="Ninguna fila en esta categoría"
            columns={[
              { key: "name", title: "Nombre en la planilla", isTitle: true, render: (r) => <span className="font-semibold">{r.name || "(sin nombre)"}</span> },
              { key: "row", title: "Fila", render: rowRef },
              { key: "neighborhood", title: "Barrio", render: (r) => r.neighborhood || "—" },
              { key: "classification", title: "Clasificación", render: (r) => <Tag tone={CLASSIFICATION[r.classification].tone}>{CLASSIFICATION[r.classification].text}</Tag> },
              { key: "reason", title: "Coincidencia o candidato", render: (r) => r.reason },
              { key: "missing", title: "Faltantes", render: (r) => (r.missingFields.length ? <span className="text-ambar-700">{r.missingFields.map((f) => MISSING_FIELD[f]).join(", ")}</span> : "—") },
              { key: "location", title: "Ubicación", render: (r) => (r.locationIssues.length ? <span className="text-ambar-700">{r.locationIssues.join(", ")}</span> : "confirmada") },
              { key: "status", title: "Estado", render: (r) => `${r.status.original || "(vacío)"} → ${statusText(r.status.value)}` },
            ]}
          />
        </>
      )}

      <Card title="Qué pasaría después" className="mt-6">
        <ul className="flex flex-col gap-2 text-tinta-700">
          <li>3. Conciliación y corte: el Banco valida el padrón y el saldo inicial por artículo, lote y ubicación.</li>
          <li>4. Carga final y control: importación final con recuento de registros, diferencias y pendientes documentados; el histórico se vincula cuando la fuente lo permite.</li>
        </ul>
      </Card>
    </>
  );
}
