// Expansions outside the USD 20.000 core, with their funding route. Nothing here is built in the prototype.
// Standalone page (the shell hides the side navigation): can be sent to the board as a link.
import type { Metadata } from "next";
import type { Tone } from "@/domain/labels";
import { Card, LinkButton, Notice, PageHeader, Tag } from "@/components/ui";

export const metadata: Metadata = { title: "Próximas etapas" };

type Route = "Contrato aparte" | "COLANSA" | "FID";

const ROUTE_TONE: Record<Route, Tone> = { "Contrato aparte": "neutral", COLANSA: "progress", FID: "ok" };

const EXPANSIONS: { name: string; adds: string; routes: Route[]; note?: string }[] = [
  {
    name: "Visitas y relevamientos desde el celular, incluso sin conexión",
    adds: "Agenda de visitas, formulario con campos validados, evidencias y seguimiento. La captura sin señal y su sincronización requieren acordar y probar los formularios y los equipos.",
    routes: ["COLANSA", "Contrato aparte"],
    note: "El núcleo ya permite consultar y actualizar la ficha operativa desde el celular con conexión; lo que no incluye es el módulo de visitas.",
  },
  {
    name: "Datos sociales y territoriales de la ficha",
    adds: "Completar servicios y población atendida, condiciones de infraestructura, agua, higiene e inocuidad, visitas, fotos y documentación de campo.",
    routes: ["COLANSA"],
  },
  {
    name: "Datos nutricionales",
    adds: "Relevamientos nutricionales supervisados sobre el núcleo. Antes de incorporar datos de hogares o infancias: permisos específicos, protección de identidades con separación de identificadores y reglas para publicar solo resultados agregados.",
    routes: ["COLANSA"],
  },
  {
    name: "Observatorio territorial y escenarios SARA",
    adds: "Comparar períodos, ubicar áreas con baja cobertura registrada, incorporar capas territoriales y satelitales, series retrospectivas e informes, y consultar escenarios SARA ya calculados y documentados (COLANSA, primer observatorio hacia el mes seis). La ejecución en la nube de un modelo SARA con escenarios delimitados, la evaluación en terreno y la trazabilidad ambiental auditable corresponden al piloto FID (hacia el mes diez).",
    routes: ["COLANSA", "FID"],
    note: "COLANSA no contempla ejecutar nuevas simulaciones ni certificar huella de carbono. FID evaluaría la viabilidad de una certificación posterior; no incluye emisión ni venta de créditos de carbono.",
  },
  {
    name: "Alertas y respuesta territorial",
    adds: "Sobre el observatorio y el modelo SARA, señales que ayuden a distinguir una caída en las entregas de un vacío en el registro y a orientar la respuesta en el territorio. Los informes distinguen resultados observados de estimaciones del modelo; toda alerta la interpreta y decide una persona del Banco.",
    routes: ["FID"],
    note: "Etapa futura: depende del piloto FID y de evidencia evaluada; no hay continuidad automática.",
  },
  {
    name: "Voluntariado y horas",
    adds: "Registro de grupos de voluntarios, asistencia y horas. Módulo opcional planteado en la presentación del Banco; se cotiza en forma independiente y no se imputa al contrato ni a las convocatorias.",
    routes: ["Contrato aparte"],
  },
  {
    name: "Donaciones económicas, campañas y agradecimientos",
    adds: "Seguimiento de donaciones económicas, flujo de fondos, campañas, cajas navideñas y agradecimientos. Módulo opcional; la administración incluida en el núcleo es operativa y no comprende facturación fiscal ni nómina.",
    routes: ["Contrato aparte"],
  },
  {
    name: "Intercambio automático con la Red (Datos que Alimentan)",
    adds: "En el primer mes se identifican los indicadores que el Banco ya informa a la Red para reutilizar sus definiciones y evitar una segunda carga. El intercambio automático requiere especificaciones y acuerdo propios.",
    routes: ["Contrato aparte"],
  },
  {
    name: "Cotizado por separado",
    adds: "Sedes adicionales, depuración manual masiva, portales externos, mensajería automática, integración contable o con balanzas, optimización de rutas y rastreo GPS, y sublotes por reenvasado (mezclar o transformar productos requiere otro diseño).",
    routes: ["Contrato aparte"],
    note: "Incorporar comida elaborada desde restaurantes requiere que el Banco defina y valide antes sus procedimientos de inocuidad, conservación y transporte.",
  },
];

const FUNDING = [
  { who: "Banco de Alimentos Córdoba", amount: "USD 20.000 · 4 meses", what: "Núcleo: oferentes, organizaciones, stock, logística y entregas confirmadas." },
  { who: "Fondo COLANSA", amount: "USD 100.000 · 18 meses", what: "Núcleo y observatorio territorial con trabajo de campo e interpretación de escenarios existentes." },
  { who: "Fondo de Innovación para el Desarrollo (FID)", amount: "EUR 200.000 · 18 meses", what: "Piloto integral: operación, observatorio, simulación, evaluación y trazabilidad ambiental." },
];

export default function NextStagesPage() {
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        back={{ href: "/", text: "Volver a la demo" }}
        title="Próximas etapas"
        subtitle="Estas capacidades no forman parte del contrato de USD 20.000 ni de este prototipo. Se describen para que nadie suponga que están incluidas."
      />

      <Notice tone="warning" title="Nada de esta página está construido">
        El prototipo navegable cubre solo el núcleo operativo. Cada ampliación indica por qué vía podría financiarse: un contrato aparte con el Banco, la convocatoria COLANSA o el piloto FID.
      </Notice>

      <div className="mt-5 grid gap-4 md:grid-cols-2">
        {EXPANSIONS.map((e) => (
          <Card key={e.name} className="flex flex-col">
            <h2 className="text-lg font-bold text-verde-900">{e.name}</h2>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {e.routes.map((r) => (
                <Tag key={r} tone={ROUTE_TONE[r]}>
                  {r}
                </Tag>
              ))}
            </div>
            <p className="mt-3 text-[15px] text-tinta-700">{e.adds}</p>
            {e.note && <p className="mt-2 text-sm text-tinta-500">{e.note}</p>}
          </Card>
        ))}
      </div>

      <div className="mt-8">
        <Notice tone="neutral" title="Cómo leer los importes">
          <ul className="mt-1 flex flex-col gap-2">
            {FUNDING.map((f) => (
              <li key={f.who}>
                <span className="font-semibold">{f.who}</span> · {f.amount}: {f.what}
              </li>
            ))}
          </ul>
          <p className="mt-3">
            Son presupuestos totales con componentes compartidos, no cuotas sucesivas ni fondos adjudicados. El precio solicitado al Banco corresponde al núcleo, y su puesta en marcha no depende del resultado de las otras gestiones.
          </p>
        </Notice>
      </div>

      <div className="mt-6 flex flex-wrap gap-2">
        <LinkButton href="/casos">Ver el catálogo de casos del núcleo</LinkButton>
        <LinkButton href="/" variant="text">
          Volver a la demo
        </LinkButton>
      </div>
    </div>
  );
}
