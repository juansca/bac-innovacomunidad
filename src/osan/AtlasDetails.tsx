import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  atlasDimensions,
  atlasMetrics,
  formatMetric,
  type AtlasMetric,
  type AtlasRow,
  type AtlasSummary,
} from "./atlasSchema";
import { Icon } from "./Icon";
import { count, paint } from "./atlasView";
import type { TimeFrame } from "./atlasTime";
import s from "./atlas.module.css";

export function Dialog({
  title,
  caption,
  close,
  children,
}: {
  title: string;
  caption: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog ref={ref} aria-labelledby="atlas-dialog-title" onCancel={close} className={s.dialog}>
      <header>
        <div>
          <h2 id="atlas-dialog-title">{title}</h2>
          <p>{caption}</p>
        </div>
        <button onClick={close} aria-label="Cerrar ventana">
          <Icon name="close" />
        </button>
      </header>
      <div>{children}</div>
    </dialog>
  );
}

export function Profile({
  data,
  choose,
  download,
}: {
  data: AtlasSummary;
  choose: (m: AtlasMetric) => void;
  download: () => void;
}) {
  return (
    <div className={s.profile}>
      <button className={s.download} onClick={download}>
        <Icon name="download" />
        Descargar indicadores por comedor · CSV
      </button>
      {atlasDimensions.map((d, i) => (
        <section key={d}>
          <h3>{d}</h3>
          {atlasMetrics
            .filter((m) => m.dimension === d)
            .map((m) => {
              const { value, n, total } = data.metrics[m.id];
              return (
                <div key={m.id}>
                  <div>
                    <button onClick={() => choose(m)} title="Ver en el mapa">
                      {m.label} <Icon name="external" size={14} />
                    </button>
                    <p>{m.description}</p>
                  </div>
                  <aside>
                    <b>{total ? formatMetric(m, value) : "No aplica"}</b>
                    <small>
                      {count(n)} de {count(total)} {m.base}{" "}
                      {i === 0 && m.id === "coverage" ? "incluidos" : "con dato"}
                    </small>
                  </aside>
                </div>
              );
            })}
        </section>
      ))}
    </div>
  );
}

const normalize = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

export function Directory({
  history,
  rows,
  columns,
  pick,
}: {
  rows: AtlasRow[];
  history?: TimeFrame;
  columns: AtlasMetric[];
  pick: (id: string) => void;
}) {
  const [term, setTerm] = useState("");
  const values = new Map(history?.items.map((item) => [item.row.id, item]));
  const found = rows.filter((row) =>
    normalize(row.name + " " + row.locality + " " + row.id).includes(normalize(term.trim())),
  );
  return (
    <div className={s.directory}>
      <label>
        <Icon name="search" />
        <input
          type="search"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          placeholder="Nombre, localidad o código"
          aria-label="Buscar por nombre, localidad o código"
        />
      </label>
      <p role="status">{found.length} resultados en la selección actual</p>
      <div>
        <table>
          <thead>
            <tr>
              <th>Comedor</th>
              {!history && <th>Niños</th>}
              {columns.map((m) => (
                <th key={m.id}>{m.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {found.map((row) => (
              <tr key={row.id}>
                <td>
                  <button onClick={() => pick(row.id)}>
                    {row.name} <Icon name="right" size={14} />
                  </button>
                  <small>
                    {row.id} · {row.locality}
                  </small>
                </td>
                {!history && <td>{count(row.children)}</td>}
                {columns.map((m, i) => (
                  <td key={m.id}>
                    {i === 0 && (
                      <i
                        style={{
                          background: values.get(row.id)?.point.color ?? paint(m, row.metrics[m.id].value),
                        }}
                      />
                    )}
                    {values.get(row.id)?.stat.display ??
                      (row.metrics[m.id].total ? formatMetric(m, row.metrics[m.id].value) : "No aplica")}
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

export function Method() {
  return (
    <article className={s.method}>
      <h3>Una red simulada</h3>
      <p>
        Los 480 comedores, las familias y los valores son ficticios. El escenario es reproducible. No estima la
        cantidad de sedes, la cobertura ni la situación nutricional de la red real. La imagen de fondo es una
        ilustración generada.
      </p>
      <h3>Referencias territoriales</h3>
      <p>
        El <a href="https://bancodealimentoscba.org.ar/">Banco de Alimentos Córdoba</a> menciona Parque Norte y
        Monte Cristo. Una{" "}
        <a href="https://bancodealimentoscba.org.ar/ecogas-se-sumo-a-navidad-compartida/">nota del Banco</a>{" "}
        también menciona Alberdi, Villa Páez y Marechal como zonas de atención.
      </p>
      <p>
        Para dibujar la red se dispersaron puntos alrededor de centros de cinco localidades de{" "}
        <a href="https://apis.datos.gob.ar/georef/api/localidades?id=1401401003,14021290,1402115002,14105190,14147210">
          GeoRef
        </a>
        . La asignación de localidades y sus cantidades son arbitrarias. Los puntos pueden caer fuera de los
        límites urbanos. Ninguno representa la sede de una organización identificada.
      </p>
      <h3>Cómo leer el atlas</h3>
      <p>
        Desde cada dimensión del mapa elegí el indicador. Tocá los rangos de la leyenda para ocultarlos o
        activarlos. Con «Solo» aislás un rango. El filtro de colores cambia los puntos y los anillos del mapa. Los
        totales, la tabla de comedores y el CSV mantienen la selección de localidad y edad. Elegir un comedor de la
        tabla vuelve a activar su color.
      </p>
      <p>
        Los círculos numerados agrupan comedores cercanos. Cada color del anillo corresponde a una fracción de esos
        comedores. Acercá el mapa para separarlos. Las escalas son fijas por indicador y usan el valor anterior al
        redondeo.
      </p>
      <p>
        En la simulación, el verde marca el rango más favorable del indicador, el amarillo y el ámbar los
        intermedios y el rojo el menos favorable. En Cambio, el amarillo indica que el valor se mantuvo a la
        precisión mostrada. Para las medidas corporales, los índices ambientales y las prestaciones públicas, los
        azules y violetas muestran diferencias sin asignarles un sentido favorable. El gris indica que falta el
        dato, que la medida no aplica o que no hay dos fechas comparables. Los rangos son ilustrativos y carecen de
        valor diagnóstico.
      </p>
      <p>
        Los filtros cambian el conjunto analizado. Acercar o mover el mapa no modifica los totales. Al elegir un
        comedor, el panel describe sólo ese comedor. La curva muestra los cuatro cortes con escala vertical
        variable. El filtro de edad se aplica de nuevo en cada corte.
      </p>
      <h3>Resultados y variables de contexto</h3>
      <p>
        Inseguridad alimentaria muestra dos señales simuladas por hogar en los últimos 30 días. El indicador
        combinado cuenta una vez a cada hogar que respondió ambas preguntas y declaró al menos una restricción por
        falta de recursos. No es una escala validada ni una predicción individual. El modelo XGBoost sigue limitado
        al resultado nutricional.
      </p>
      <p>
        Peso, talla e IMC se generan con curvas ficticias por edad en meses y sexo. La categoría nutricional
        interviene en el peso y el IMC. Los desvíos se expresan en las unidades originales. No equivalen a
        puntuaciones Z. El peso para la edad incluye sólo a quienes tienen de 24 a 120 meses. Los días con consumo
        de fruta y la palidez son ejemplos de registros simulados.
      </p>
      <p>
        El generador introduce diferencias aleatorias compartidas dentro de cada comedor y hogar. Algunas
        asociaciones aparecen por construcción. Las dimensiones de contexto son ilustrativas y no reproducen un
        instrumento validado.
      </p>
      <p>
        El estado nutricional se asigna por simulación en tres categorías. No se aplican patrones clínicos ni se
        emiten diagnósticos. Los niños están vinculados a un hogar y a un comedor. Se cuenta una sola vez a cada
        hogar del grupo, aunque tenga varios niños. No sumes hogares entre grupos de edad.
      </p>
      <p>
        Los porcentajes se calculan con los casos que tienen dato, excepto la cobertura, cuyo denominador incluye a
        todos los niños del grupo. Ambiente y entorno alimentario se promedian entre comedores. Los faltantes
        quedan sin valor. Las bases cartográficas son reales. Los índices ambientales son sintéticos e
        independientes de las imágenes mostradas.
      </p>
      <h3>Tiempo, cruces y escenarios</h3>
      <p>
        Situación actual muestra el último corte disponible. En Historia, Cambio compara los comedores con dato en
        ambas fechas. La población con dato puede variar. El color indica la dirección de la diferencia redondeada
        a la precisión del indicador. Acumulado combina las observaciones disponibles en el intervalo, incluidas
        las repetidas.
      </p>
      <p>
        Cruces compara indicadores agrupados por comedor. En Modelado, el XGBoost predice para comedores
        sintéticos. Cambiar las entradas muestra cómo responde el modelo y no estima el efecto de una política.
      </p>
      <h3>Alcance de la prueba</h3>
      <p>
        Los tres perfiles son abiertos. Los proveedores cartográficos reciben solicitudes de imágenes del área
        visible, sin las fichas ni los indicadores. La carga de prueba usa una{" "}
        <a href="#muestra">muestra independiente</a>. No hay conexión activa a instrumentos externos ni al CRM. Usá
        exclusivamente datos ficticios.
      </p>
    </article>
  );
}
